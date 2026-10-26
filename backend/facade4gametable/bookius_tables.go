package facade4gametable

import (
	"context"
	"errors"
	"fmt"
	"sort"
	"time"

	"github.com/sneat-co/bookius/backend/facade4bookius"
	"github.com/sneat-co/bookius/backend/models4bookius"
	"github.com/sneat-co/gametable/backend/dal4gametable"
	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/gametable/backend/ports4gametable"
	"github.com/sneat-co/sneat-go-core/coretypes"
	"github.com/strongo/validation"
)

// tableBookingTargetKind is what a table booking type books. It is both written
// on create and asserted before adopting an existing type, so the two can never
// drift apart.
const tableBookingTargetKind = models4bookius.BookingTargetKind("table")

// BookiusTableBookings holds a venue's tables in Bookius, which is the capacity
// authority for them.
//
// Per decision 0005 each physical table is one Bookius BookingType with
// capacity 1, so a double booking is refused inside a Bookius transaction
// rather than by the browser or by a GameTable-local map. A table booking
// carries no attendance: who is coming to a game night is an Eventius RSVP
// against the happening, not a property of a furniture reservation.
//
// Two things Bookius cannot know stay on this side of the seam:
//   - the operating-slot grid every hold must align to (see slot_grid.go for
//     why exact-window capacity keying depends on it);
//   - which tables the venue has committed to a games night, which comes from
//     the happening specs and outranks a customer hold on the floor view.
type BookiusTableBookings struct {
	// db resolves the database per request. The extension is constructed at
	// process init, before the host initialises its database, so a dal.DB
	// captured here would be nil forever — that is why this is a provider and
	// the Bookius facade is built per call, never stored.
	db         dal4gametable.DBProvider
	types      *dal4gametable.TableBookingTypeStore
	prefs      ports4gametable.CustomerPreferenceRepository
	venue      models4gametable.VenueSpaceSpec
	tables     []models4gametable.TableAssetSpec
	happenings []models4gametable.GamingHappeningSpec
	// location is the venue's timezone, resolved once at construction. Holding
	// it here rather than re-deriving it per call is what lets every read and
	// write path share one answer — and lets a bad timezone fail at start-up
	// instead of silently becoming UTC at request time.
	location *time.Location
}

// NewBookiusTableBookings constructs the adapter, refusing a venue whose
// configuration would make table holds unsafe.
//
// Both checks are here rather than in a test because they guard invariants a
// test cannot enforce for a venue registered at runtime. An overlapping slot
// grid silently reintroduces double booking (two overlapping windows are two
// different exact-window capacity keys, so both holds succeed), and a missing
// timezone silently shifts every hold by an hour for half the year. Neither
// failure is visible in the data it corrupts, so the adapter refuses to exist
// rather than start and be wrong.
func NewBookiusTableBookings(
	db dal4gametable.DBProvider,
	types *dal4gametable.TableBookingTypeStore,
	prefs ports4gametable.CustomerPreferenceRepository,
	venue models4gametable.VenueSpaceSpec,
	tables []models4gametable.TableAssetSpec,
	happenings []models4gametable.GamingHappeningSpec,
) (*BookiusTableBookings, error) {
	if err := models4gametable.ValidateOperatingSlots(venue.BookableSlots()); err != nil {
		return nil, fmt.Errorf("venue %q operating slots: %w", venue.Title, err)
	}
	location, err := loadVenueLocation(venue.Timezone)
	if err != nil {
		return nil, fmt.Errorf("venue %q: %w", venue.Title, err)
	}
	return &BookiusTableBookings{
		db:         db,
		types:      types,
		prefs:      prefs,
		venue:      venue,
		tables:     tables,
		happenings: happenings,
		location:   location,
	}, nil
}

// bookius builds the Bookius facade for one request.
func (s *BookiusTableBookings) bookius(ctx context.Context) (*facade4bookius.Facade, error) {
	db, err := s.db(ctx)
	if err != nil {
		return nil, fmt.Errorf("resolve database: %w", err)
	}
	return facade4bookius.NewFacade(db, facade4bookius.Options{}), nil
}

// EnsureTableBookingTypes provisions one Bookius BookingType per physical
// table and records the returned ids.
//
// Repeatable by design: an operator adding a table, or a redeploy, must not
// fail on tables that are already provisioned.
func (s *BookiusTableBookings) EnsureTableBookingTypes(ctx context.Context, spaceID coretypes.SpaceID) error {
	bookius, err := s.bookius(ctx)
	if err != nil {
		return err
	}
	for _, table := range s.tables {
		existing, err := s.types.GetBookingTypeID(ctx, spaceID, table.ID)
		if err != nil {
			return fmt.Errorf("lookup booking type for table %s: %w", table.ID, err)
		}
		if existing != "" {
			continue
		}
		slug := "table-" + table.ID
		bookingTypeID := ""
		bt, err := bookius.CreateBookingType(ctx, facade4bookius.CreateBookingTypeRequest{
			SpaceID:    string(spaceID),
			Title:      table.Name,
			Slug:       slug,
			TargetKind: tableBookingTargetKind,
			// Nominal session length for the booking page, derived from the
			// venue's own grid. It does not constrain a hold — the grid is
			// irregular, so no single duration describes every window — which
			// is why EnforceSlotDuration stays off and the real guards are the
			// adapter's grid check plus EnforceNoOverlap below.
			DurationMinutes: s.nominalSessionMinutes(),
			// One table holds one party at a time; concurrency is what
			// ErrBookingSlotFull protects.
			Capacity: 1,
			// A table is one physical object, so any overlap is a clash.
			// Capacity alone would not catch it: Bookius keys capacity on the
			// exact window, so 18:00-21:00 and 19:00-22:00 are two different
			// keys and both would succeed. This adapter only ever creates
			// grid-aligned holds, but the booking type outlives this code path
			// — a direct facade call or a future import must be refused too.
			EnforceNoOverlap: true,
		})
		switch {
		case err == nil:
			bookingTypeID = bt.ID
		case errors.Is(err, facade4bookius.ErrBookingTypeSlugTaken):
			// The slug is already claimed, which means this table WAS
			// provisioned and only the local reference was lost — a crash
			// between the create and the save, a dropped write, two requests
			// racing to provision the same space. Recovering the id makes
			// provisioning idempotent; without it the slug stayed claimed
			// forever and the table became permanently unbookable.
			if bookingTypeID, err = bookius.ResolveBookingTypeIDBySlug(ctx, string(spaceID), slug); err != nil {
				return fmt.Errorf("resolve existing booking type for table %s: %w", table.ID, err)
			}
			// Adoption is a trust decision, not a lookup. Whatever already
			// holds this slug is about to become the capacity authority for a
			// physical table, so it must be verified to actually be one before
			// a single hold is taken against it. Adopting blindly would let
			// anything that got the slug first — a booking type made under a
			// different space, a 40-seat class, a type with the overlap guard
			// off — silently become "table t3", and the venue would double-book
			// it with nothing in the logs to explain why.
			if err = s.verifyAdoptableTableBookingType(ctx, bookius, spaceID, table, bookingTypeID); err != nil {
				return err
			}
		default:
			return fmt.Errorf("create booking type for table %s: %w", table.ID, err)
		}
		if err = s.types.SaveBookingTypeID(ctx, spaceID, table.ID, bookingTypeID); err != nil {
			return fmt.Errorf("record booking type for table %s: %w", table.ID, err)
		}
	}
	return nil
}

// verifyAdoptableTableBookingType refuses to adopt an existing Bookius booking
// type that is not a genuine capacity-1, overlap-guarded table in this space.
//
// Every check here is a way the venue could otherwise be quietly corrupted:
//
//   - wrong space: unreachable through Bookius' own API, which scopes slug
//     namespaces per space, so a foreign booking type cannot collide with this
//     slug in the first place. Asserted anyway because adoption is the one place
//     that trusts a record it did not create, and corrupted or hand-edited data
//     is exactly what would make the assumption false;
//   - wrong target kind: the slug "table-t3" says nothing about what the type
//     actually books;
//   - capacity above 1: a table is one physical object, and a capacity-4 type
//     would accept four parties at it;
//   - overlap guard off: without it, overlapping-but-different windows do not
//     contend at all (see facade4bookius), which is the exact double-booking
//     this whole design exists to prevent.
//
// Refusing loudly leaves the table unprovisioned and the venue visibly broken,
// which is far better than a venue that looks fine and sells the same table
// twice.
//
// MIGRATION: a table booking type created before the overlap guard existed has
// EnforceNoOverlap false and is therefore refused here. That is deliberate — it
// genuinely is unsafe — and Bookius exposes no update path, so such a type must
// be replaced rather than upgraded in place. No production venue is bootstrapped
// today, so nothing is stranded; a venue provisioned before that point would
// need its booking types recreated.
func (s *BookiusTableBookings) verifyAdoptableTableBookingType(
	ctx context.Context,
	bookius *facade4bookius.Facade,
	spaceID coretypes.SpaceID,
	table models4gametable.TableAssetSpec,
	bookingTypeID string,
) error {
	bt, err := bookius.GetBookingType(ctx, string(spaceID), bookingTypeID)
	if err != nil {
		return fmt.Errorf("load existing booking type %s for table %s: %w", bookingTypeID, table.ID, err)
	}
	switch {
	case bt.SpaceID != string(spaceID):
		return fmt.Errorf("refusing to adopt booking type %s for table %s: it belongs to space %q, not %q",
			bookingTypeID, table.ID, bt.SpaceID, spaceID)
	case bt.TargetKind != tableBookingTargetKind:
		return fmt.Errorf("refusing to adopt booking type %s for table %s: it books %q, not %q",
			bookingTypeID, table.ID, bt.TargetKind, tableBookingTargetKind)
	case bt.Capacity != 1:
		return fmt.Errorf("refusing to adopt booking type %s for table %s: capacity is %d, and a table seats one party at a time",
			bookingTypeID, table.ID, bt.Capacity)
	case !bt.EnforceNoOverlap:
		return fmt.Errorf("refusing to adopt booking type %s for table %s: the overlap guard is off, so overlapping holds would not contend",
			bookingTypeID, table.ID)
	}
	return nil
}

// bookingTypeID resolves a table's Bookius BookingType, provisioning the
// venue's tables on first use.
//
// The lazy ensure exists because nothing else provisions a venue: GameTable has
// no backend venue-creation route (venues register client-side through
// create_space), so a first reservation that demanded pre-provisioning would
// simply always fail. The TableBookingTypeStore lookup is the cache — once a
// space is provisioned this costs one read and never writes again.
func (s *BookiusTableBookings) bookingTypeID(
	ctx context.Context, spaceID coretypes.SpaceID, tableID string,
) (string, error) {
	bookingTypeID, err := s.types.GetBookingTypeID(ctx, spaceID, tableID)
	if err != nil {
		return "", fmt.Errorf("lookup booking type for table %s: %w", tableID, err)
	}
	if bookingTypeID != "" {
		return bookingTypeID, nil
	}
	if err = s.EnsureTableBookingTypes(ctx, spaceID); err != nil {
		return "", err
	}
	// Still empty means the table is not one of the venue's, not that
	// provisioning failed — EnsureTableBookingTypes only knows s.tables.
	if bookingTypeID, err = s.types.GetBookingTypeID(ctx, spaceID, tableID); err != nil {
		return "", fmt.Errorf("lookup booking type for table %s: %w", tableID, err)
	}
	return bookingTypeID, nil
}

// CreateReservation holds a table in Bookius for the requested window.
//
// The requested window must align exactly to one of the venue's operating
// slots. That is not a UX nicety — it is what makes Bookius' exact-window
// capacity keying safe for a physical table; see slot_grid.go.
//
// Bookius refuses a clashing hold with ErrBookingSlotFull, which a caller
// should surface as a 409 — the refusal comes from the capacity authority, not
// from client-side coordination. No such caller exists yet: nothing routes an
// HTTP request to this method, so the mapping is a contract for whoever wires
// one, not a description of live behaviour.
func (s *BookiusTableBookings) CreateReservation(
	ctx context.Context, spaceID coretypes.SpaceID, req models4gametable.CreateBookingRequest,
) (*models4gametable.TableBookingRecord, error) {
	if err := req.Validate(); err != nil {
		return nil, err
	}
	table := s.findTable(req.TableID)
	if table == nil {
		return nil, validation.NewErrBadRequestFieldValue("tableId", "table not found: "+req.TableID)
	}
	// A party larger than the table seats is a booking the venue cannot honour.
	// Refusing it here beats seating six people at a four-top and discovering it
	// on the night.
	if req.PartySize > table.Capacity {
		return nil, validation.NewErrBadRequestFieldValue("partySize",
			fmt.Sprintf("table %s seats %d, party of %d does not fit", table.ID, table.Capacity, req.PartySize))
	}
	if !s.isOperatingSlot(req.StartTime, req.EndTime) {
		return nil, validation.NewErrBadRequestFieldValue("startTime",
			fmt.Sprintf("%s-%s is not one of the venue's operating slots", req.StartTime, req.EndTime))
	}
	// A table the venue has committed to a happening is not available to a
	// customer, and this refusal cannot move to Bookius: Bookius holds capacity
	// and knows nothing about games nights. Without it a player could hold
	// table 1 for Monday 18:00 while the venue believes Board Games Night is
	// running there.
	if h := s.happeningAllocating(req.TableID, req.Date, req.StartTime, req.EndTime); h != nil {
		return nil, validation.NewErrBadRequestFieldValue("startTime",
			fmt.Sprintf("the venue has allocated this table to %q", h.Title))
	}
	bookingTypeID, err := s.bookingTypeID(ctx, spaceID, req.TableID)
	if err != nil {
		return nil, err
	}
	if bookingTypeID == "" {
		return nil, validation.NewErrBadRequestFieldValue("tableId",
			"table is not provisioned for booking: "+req.TableID)
	}
	slot, err := venueSlot(s.location, req.Date, req.StartTime, req.EndTime)
	if err != nil {
		return nil, err
	}
	bookius, err := s.bookius(ctx)
	if err != nil {
		return nil, err
	}

	booking, err := bookius.CreateBooking(ctx, facade4bookius.CreateBookingRequest{
		SpaceID:       string(spaceID),
		BookingTypeID: bookingTypeID,
		RequestedSlot: slot,
		UserID:        req.OrganizerUserID,
		PartySize:     req.PartySize,
		// No visitor email: the organiser is a signed-in Sneat user, and
		// Bookius identifies them by UserID.
		VisitorName: req.OrganizerName,
		Subject:     fmt.Sprintf("Table for %d", req.PartySize),
		Message:     req.Notes,
	})
	if err != nil {
		return nil, err
	}
	return s.toTableBooking(booking, spaceID, req.TableID), nil
}

// CancelReservation releases the table back to Bookius' capacity authority.
//
// Authorization is this adapter's job, not Bookius': facade4bookius.CancelBooking
// cancels whatever id it is handed, because a generic booking store has no
// opinion about who owns a table. Two checks stand between a booking id and a
// cancellation — the actor must be the organiser, and the booking must belong
// to this space — so neither a stranger who learned an id nor a caller pointing
// at another venue's booking can empty a venue's Friday night.
func (s *BookiusTableBookings) CancelReservation(
	ctx context.Context, spaceID coretypes.SpaceID, bookingID string, actorUserID string,
) error {
	bookius, err := s.bookius(ctx)
	if err != nil {
		return err
	}
	booking, err := bookius.GetBooking(ctx, string(spaceID), bookingID)
	if err != nil {
		return err
	}
	if booking.UserID == "" || booking.UserID != actorUserID {
		return validation.NewErrBadRequestFieldValue("bookingId",
			"only the organiser can cancel this booking")
	}
	byBookingType, err := s.tableIDsByBookingType(ctx, spaceID)
	if err != nil {
		return err
	}
	if _, ours := byBookingType[booking.BookingTypeID]; !ours {
		return validation.NewErrBadRequestFieldValue("bookingId",
			"booking does not belong to this space")
	}
	return bookius.CancelBooking(ctx, string(spaceID), bookingID)
}

// GetCustomerReservations returns a player's live table bookings at this venue.
func (s *BookiusTableBookings) GetCustomerReservations(
	ctx context.Context, spaceID coretypes.SpaceID, userID string,
) ([]models4gametable.TableBookingRecord, error) {
	bookius, err := s.bookius(ctx)
	if err != nil {
		return nil, err
	}
	bookings, err := bookius.ListBookingsByUser(ctx, string(spaceID), userID)
	if err != nil {
		return nil, err
	}
	byBookingType, err := s.tableIDsByBookingType(ctx, spaceID)
	if err != nil {
		return nil, err
	}
	var out []models4gametable.TableBookingRecord
	for _, b := range bookings {
		tableID, ours := byBookingType[b.BookingTypeID]
		if !ours {
			continue // a booking at some other venue or product
		}
		out = append(out, *s.toTableBooking(b, spaceID, tableID))
	}
	return out, nil
}

// GetTableBookingsForWindow returns the live holds on one table between two
// instants — the availability read behind the operator's floor view.
//
// KNOWN EDGE, not handled: the day window is built as 00:00-23:59 local, which
// is a 23h59m window, not the full day. A hold starting in that final minute
// (23:59:00-23:59:59) would not be returned. No published operating slot starts
// then — the latest begins at 21:00 — and ValidateOperatingSlots refuses a grid
// crossing midnight, so nothing bookable falls in the gap today. Widening this
// to an exclusive next-midnight bound is the correct fix whenever a venue
// publishes a late-night grid; it is left alone tonight rather than changed
// speculatively under a released capacity guard.
func (s *BookiusTableBookings) GetTableBookingsForWindow(
	ctx context.Context, spaceID coretypes.SpaceID, tableID, date string,
) ([]models4gametable.TableBookingRecord, error) {
	bookingTypeID, err := s.types.GetBookingTypeID(ctx, spaceID, tableID)
	if err != nil {
		return nil, err
	}
	if bookingTypeID == "" {
		// Nothing provisioned means nothing booked. Reading availability must
		// not provision a venue as a side effect — only a write does that.
		return nil, nil
	}
	dayStart, err := venueSlot(s.location, date, "00:00", "23:59")
	if err != nil {
		return nil, err
	}
	bookius, err := s.bookius(ctx)
	if err != nil {
		return nil, err
	}
	// Start-only filter: see the ListBookingsForSlotRange trap in slot_grid.go.
	bookings, err := bookius.ListBookingsForSlotRange(ctx, string(spaceID), bookingTypeID, dayStart.Start, dayStart.End)
	if err != nil {
		return nil, err
	}
	out := make([]models4gametable.TableBookingRecord, 0, len(bookings))
	for _, b := range bookings {
		out = append(out, *s.toTableBooking(b, spaceID, tableID))
	}
	return out, nil
}

// GetTableAvailability returns the venue's operating slots for one table on one
// date, marked with what stands in the way of booking each.
//
// Two sources feed it, and their order is the point. A slot the venue has
// committed to a happening (Monday Board Games Night allocates t1-t3, t7-t8) is
// event-allocated even when no customer has booked it — that allocation lives
// in GameTable's happening specs and Bookius knows nothing about it. Only a
// slot no happening claims is then checked against Bookius' live holds.
func (s *BookiusTableBookings) GetTableAvailability(
	ctx context.Context, spaceID coretypes.SpaceID, tableID, date string,
) (*models4gametable.TableAvailabilityView, error) {
	table := s.findTable(tableID)
	if table == nil {
		return nil, validation.NewErrBadRequestFieldValue("tableId", "table not found: "+tableID)
	}

	bookings, err := s.GetTableBookingsForWindow(ctx, spaceID, tableID, date)
	if err != nil {
		return nil, fmt.Errorf("failed to list bookings: %w", err)
	}
	return s.buildAvailability(table, date, bookings), nil
}

// buildAvailability marks up one table's day from data already read. It does no
// I/O, which is what lets the multi-table search evaluate a whole venue from a
// single pair of reads instead of one pair per table.
func (s *BookiusTableBookings) buildAvailability(
	table *models4gametable.TableAssetSpec, date string, bookings []models4gametable.TableBookingRecord,
) *models4gametable.TableAvailabilityView {
	grid := s.venue.BookableSlots()
	slots := make([]models4gametable.TableAvailabilitySlot, 0, len(grid))
	for _, gridSlot := range grid {
		slot := models4gametable.TableAvailabilitySlot{
			StartTime: gridSlot.Start,
			EndTime:   gridSlot.End,
			Status:    models4gametable.SlotAvailable,
		}

		// The venue's own commitments come first.
		if h := s.happeningAllocating(table.ID, date, slot.StartTime, slot.EndTime); h != nil {
			slot.Status = models4gametable.SlotEventAllocated
			slot.Reason = fmt.Sprintf("Event: %s", h.Title)
			slot.HappeningID = h.ID
		}

		// Only then a customer's hold in Bookius.
		if slot.Status == models4gametable.SlotAvailable {
			for _, b := range bookings {
				if timesOverlap(b.StartTime, b.EndTime, slot.StartTime, slot.EndTime) {
					slot.Status = models4gametable.SlotBooked
					slot.Reason = fmt.Sprintf("Reserved for %s", b.OrganizerName)
					slot.BookingID = b.ID
					break
				}
			}
		}

		slots = append(slots, slot)
	}

	return &models4gametable.TableAvailabilityView{
		TableID:   table.ID,
		TableName: table.Name,
		Capacity:  table.Capacity,
		Date:      date,
		Slots:     slots,
	}
}

// FindAvailableTables returns the tables that seat the party and are free for
// the requested window, the player's favourites first and then the smallest
// table that still fits — a party of two should not be handed the eight-seater
// while a two-seater stands empty.
//
// Every read happens once, before the loop. The per-table version cost one
// booking-type lookup and one full scan of the bookings collection PER TABLE —
// for this venue, sixteen reads to answer one search — because the underlying
// Bookius range read filters in Go over the whole collection.
//
// An error is returned, never absorbed. A search that cannot see the data must
// say so: silently dropping an unreadable table reports "no tables free", which
// a player reads as a full venue and an operator reads as a quiet night. An
// outage must not be indistinguishable from a fully booked Friday.
func (s *BookiusTableBookings) FindAvailableTables(
	ctx context.Context,
	spaceID coretypes.SpaceID,
	userID string,
	date string,
	partySize int,
	startTime string,
	endTime string,
) ([]models4gametable.TableAssetSpec, error) {
	// A player with no stored preferences is not an error — the repository
	// returns an empty record — so anything that does come back is a real
	// database failure and ranking silently by "no favourites" would hide it.
	prefs, err := s.prefs.GetCustomerPreferences(ctx, spaceID, userID)
	if err != nil {
		return nil, fmt.Errorf("read customer preferences: %w", err)
	}
	favMap := make(map[string]bool, len(prefs.FavouriteTableIDs))
	for _, fid := range prefs.FavouriteTableIDs {
		favMap[fid] = true
	}

	candidates := make([]models4gametable.TableAssetSpec, 0, len(s.tables))
	for _, t := range s.tables {
		if t.Capacity >= partySize {
			candidates = append(candidates, t)
		}
	}
	if len(candidates) == 0 {
		return nil, nil
	}

	bookingsByTable, err := s.dayBookingsByTable(ctx, spaceID, date, candidates)
	if err != nil {
		return nil, err
	}

	var suitable []models4gametable.TableAssetSpec
	for i := range candidates {
		table := &candidates[i]
		avail := s.buildAvailability(table, date, bookingsByTable[table.ID])
		isSlotFree := true
		for _, sl := range avail.Slots {
			if timesOverlap(sl.StartTime, sl.EndTime, startTime, endTime) && sl.Status != models4gametable.SlotAvailable {
				isSlotFree = false
				break
			}
		}
		if isSlotFree {
			suitable = append(suitable, *table)
		}
	}

	sort.Slice(suitable, func(i, j int) bool {
		favI, favJ := favMap[suitable[i].ID], favMap[suitable[j].ID]
		if favI != favJ {
			return favI // favourites first
		}
		return suitable[i].Capacity < suitable[j].Capacity
	})

	return suitable, nil
}

// dayBookingsByTable reads one day's live holds for a set of tables, grouped by
// table id, using one booking-type lookup and one bookings read for the whole
// set.
func (s *BookiusTableBookings) dayBookingsByTable(
	ctx context.Context, spaceID coretypes.SpaceID, date string, tables []models4gametable.TableAssetSpec,
) (map[string][]models4gametable.TableBookingRecord, error) {
	byTable, err := s.types.ListForSpace(ctx, spaceID)
	if err != nil {
		return nil, fmt.Errorf("list booking types for space: %w", err)
	}
	tableIDByBookingType := make(map[string]string, len(tables))
	bookingTypeIDs := make([]string, 0, len(tables))
	for _, t := range tables {
		bookingTypeID := byTable[t.ID]
		if bookingTypeID == "" {
			continue // not provisioned yet, so nothing is booked against it
		}
		tableIDByBookingType[bookingTypeID] = t.ID
		bookingTypeIDs = append(bookingTypeIDs, bookingTypeID)
	}
	out := make(map[string][]models4gametable.TableBookingRecord, len(tables))
	if len(bookingTypeIDs) == 0 {
		return out, nil
	}

	day, err := venueSlot(s.location, date, "00:00", "23:59")
	if err != nil {
		return nil, err
	}
	bookius, err := s.bookius(ctx)
	if err != nil {
		return nil, err
	}
	// Start-only filter: see the ListBookingsForSlotRange trap in slot_grid.go.
	bookings, err := bookius.ListBookingsForSlotRangeByTypes(ctx, string(spaceID), bookingTypeIDs, day.Start, day.End)
	if err != nil {
		return nil, fmt.Errorf("list bookings for the day: %w", err)
	}
	for _, b := range bookings {
		tableID := tableIDByBookingType[b.BookingTypeID]
		out[tableID] = append(out[tableID], *s.toTableBooking(b, spaceID, tableID))
	}
	return out, nil
}

// ToggleFavouriteTable flips a player's favourite mark on a table.
//
// Favourites are GameTable's own data, so they go to GameTable's preference
// store — Bookius owns capacity and nothing else.
func (s *BookiusTableBookings) ToggleFavouriteTable(
	ctx context.Context, spaceID coretypes.SpaceID, userID string, tableID string,
) (bool, error) {
	return s.prefs.ToggleFavouriteTable(ctx, spaceID, userID, tableID)
}

// GetCustomerFavourites returns a player's favourite table IDs at this venue.
func (s *BookiusTableBookings) GetCustomerFavourites(
	ctx context.Context, spaceID coretypes.SpaceID, userID string,
) ([]string, error) {
	p, err := s.prefs.GetCustomerPreferences(ctx, spaceID, userID)
	if err != nil || p == nil {
		return []string{}, nil
	}
	return p.FavouriteTableIDs, nil
}

func (s *BookiusTableBookings) findTable(tableID string) *models4gametable.TableAssetSpec {
	for i := range s.tables {
		if s.tables[i].ID == tableID {
			return &s.tables[i]
		}
	}
	return nil
}

// happeningAllocating returns the happening that has committed this table over
// the given window on the given date, or nil when the table is the customer's
// to book.
//
// One helper serves both the floor view and the write path on purpose: if
// availability said "event allocated" and CreateReservation disagreed, the
// venue would be shown one thing and sold another.
func (s *BookiusTableBookings) happeningAllocating(
	tableID, date, startTime, endTime string,
) *models4gametable.GamingHappeningSpec {
	weekdayCode := ""
	if parsedDate, err := time.Parse("2006-01-02", date); err == nil {
		weekdayCode = getWeekdayCode(parsedDate.Weekday())
	}
	for i := range s.happenings {
		h := &s.happenings[i]
		if !allocatesTable(h, tableID) || !happeningRunsOn(h, date, weekdayCode) {
			continue
		}
		if timesOverlap(h.StartTime, h.EndTime, startTime, endTime) {
			return h
		}
	}
	return nil
}

func allocatesTable(h *models4gametable.GamingHappeningSpec, tableID string) bool {
	for _, tid := range h.AllocatedTableIDs {
		if tid == tableID {
			return true
		}
	}
	return false
}

func happeningRunsOn(h *models4gametable.GamingHappeningSpec, date, weekdayCode string) bool {
	if h.IsRecurring {
		return weekdayCode != "" && h.WeekdayCode == weekdayCode
	}
	return h.SingleDate == date
}

func (s *BookiusTableBookings) tableIDsByBookingType(ctx context.Context, spaceID coretypes.SpaceID) (map[string]string, error) {
	byTable, err := s.types.ListForSpace(ctx, spaceID)
	if err != nil {
		return nil, err
	}
	out := make(map[string]string, len(byTable))
	for tableID, bookingTypeID := range byTable {
		out[bookingTypeID] = tableID
	}
	return out, nil
}

// toTableBooking projects a Bookius booking back into GameTable's view of it.
// The venue's wall-clock times are rendered from the venue timezone, so the
// operator sees the times they published.
func (s *BookiusTableBookings) toTableBooking(
	b facade4bookius.Booking, spaceID coretypes.SpaceID, tableID string,
) *models4gametable.TableBookingRecord {
	loc := s.location
	start := b.RequestedSlot.Start.In(loc)
	end := b.RequestedSlot.End.In(loc)
	return &models4gametable.TableBookingRecord{
		ID:              b.ID,
		SpaceID:         spaceID,
		TableID:         tableID,
		Date:            start.Format("2006-01-02"),
		StartTime:       start.Format("15:04"),
		EndTime:         end.Format("15:04"),
		PartySize:       b.PartySize,
		OrganizerUserID: b.UserID,
		OrganizerName:   b.VisitorName,
		Notes:           b.Message,
		Status:          models4gametable.BookingStatus(b.State),
		CreatedAt:       b.CreatedAt,
		UpdatedAt:       b.UpdatedAt,
	}
}
