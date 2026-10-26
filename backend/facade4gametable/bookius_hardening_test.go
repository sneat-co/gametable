package facade4gametable

import (
	"context"
	"testing"

	"github.com/dal-go/dalgo/dal"
	"github.com/sneat-co/bookius/backend/facade4bookius"
	"github.com/sneat-co/bookius/backend/models4bookius"
	"github.com/sneat-co/gametable/backend/dal4gametable"
	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/sneat-go-core/coretypes"
	"github.com/sneat-co/sneat-go-core/sneatcoretesting"
)

// newAdapterFor builds the adapter over a venue spec the caller can bend, so a
// test can express a venue that must be refused.
func newAdapterFor(t *testing.T, venue models4gametable.VenueSpaceSpec) (*BookiusTableBookings, dal.DB, error) {
	t.Helper()
	db := sneatcoretesting.NewMemoryDB()
	provider := func(context.Context) (dal.DB, error) { return db, nil }
	spec := models4gametable.GetTheGatheringPilotSpec()
	svc, err := NewBookiusTableBookings(
		provider,
		dal4gametable.NewTableBookingTypeStoreWithProvider(provider),
		dal4gametable.NewCustomerPreferenceRepositoryWithProvider(provider),
		venue,
		spec.Tables,
		spec.Happenings,
	)
	return svc, db, err
}

// The grid invariants are checked where a runtime-registered venue would hit
// them, not only in a unit test of the constant: a venue whose slots overlap
// would silently double-book, because two overlapping windows are two different
// exact-window capacity keys in Bookius and both holds succeed.
func TestNewBookiusTableBookings_RefusesAnOverlappingSlotGrid(t *testing.T) {
	venue := models4gametable.GetTheGatheringPilotSpec().Venue
	venue.OperatingSlots = []models4gametable.OperatingSlot{
		{Start: "12:00", End: "15:00"},
		{Start: "14:00", End: "17:00"}, // overlaps the first
	}
	if _, _, err := newAdapterFor(t, venue); err == nil {
		t.Fatal("constructed an adapter over a venue whose slots overlap")
	}
}

// A slot crossing midnight is invisible to the day-range availability read, so
// the operator would not see the hold at all.
func TestNewBookiusTableBookings_RefusesASlotCrossingMidnight(t *testing.T) {
	venue := models4gametable.GetTheGatheringPilotSpec().Venue
	venue.OperatingSlots = []models4gametable.OperatingSlot{{Start: "22:00", End: "01:00"}}
	if _, _, err := newAdapterFor(t, venue); err == nil {
		t.Fatal("constructed an adapter over a venue whose slot crosses midnight")
	}
}

func TestNewBookiusTableBookings_RefusesAMissingOrBadTimezone(t *testing.T) {
	for name, tz := range map[string]string{"empty": "", "unknown": "Mars/Olympus_Mons"} {
		t.Run(name, func(t *testing.T) {
			venue := models4gametable.GetTheGatheringPilotSpec().Venue
			venue.Timezone = tz
			if _, _, err := newAdapterFor(t, venue); err == nil {
				t.Fatalf("constructed an adapter over a venue with a %s timezone", name)
			}
		})
	}
}

// The published pilot venue must of course be accepted, or the venue could not
// start at all.
func TestNewBookiusTableBookings_AcceptsThePublishedVenue(t *testing.T) {
	if _, _, err := newAdapterFor(t, models4gametable.GetTheGatheringPilotSpec().Venue); err != nil {
		t.Fatalf("the published pilot venue was refused: %v", err)
	}
}

// A venue that declares its own grid is booked against THAT grid, not the
// published default — otherwise a venue with different hours could not take a
// booking at all.
func TestCreateReservation_UsesTheVenuesOwnGrid(t *testing.T) {
	venue := models4gametable.GetTheGatheringPilotSpec().Venue
	venue.OperatingSlots = []models4gametable.OperatingSlot{{Start: "09:00", End: "11:00"}}
	svc, _, err := newAdapterFor(t, venue)
	if err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	table := firstTableID(t)

	req := gridRequest(table, testBookableDate, "user-ada", "Ada")
	req.StartTime, req.EndTime = "09:00", "11:00"
	if _, err = svc.CreateReservation(ctx, testVenueSpace, req); err != nil {
		t.Errorf("the venue's own slot was refused: %v", err)
	}
	// And the published default grid is no longer valid for this venue.
	off := gridRequest(table, testBookableDate, "user-grace", "Grace")
	if _, err = svc.CreateReservation(ctx, testVenueSpace, off); err == nil {
		t.Error("a slot from the default grid was accepted by a venue that publishes its own")
	}
}

// The half-provisioned state: the Bookius booking type exists (its slug is
// claimed) but GameTable's local reference was never written — a crash between
// the two writes, or two requests racing. Before slug resolution this wedged the
// table permanently: CreateBookingType refused the slug forever and nothing
// could recover the id.
func TestEnsureTableBookingTypes_RecoversFromAHalfProvisionedTable(t *testing.T) {
	ctx := context.Background()
	svc, db := newBookiusTablesWithDB(t)
	table := firstTableID(t)

	// Claim the slug behind the adapter's back, exactly as a crashed first
	// attempt would have left it: booking type created, local mapping absent.
	orphan, err := facade4bookius.NewFacade(db, facade4bookius.Options{}).CreateBookingType(ctx, facade4bookius.CreateBookingTypeRequest{
		SpaceID:         string(testVenueSpace),
		Title:           "Table " + table,
		Slug:            "table-" + table,
		TargetKind:      models4bookius.BookingTargetKind("table"),
		DurationMinutes: 180,
		Capacity:        1,
		// Shaped exactly as this adapter creates them. A booking type WITHOUT
		// the overlap guard is deliberately NOT adoptable — see
		// TestEnsureTableBookingTypes_RefusesToAdoptAMismatchedBookingType.
		EnforceNoOverlap: true,
	})
	if err != nil {
		t.Fatalf("seeding the orphaned booking type: %v", err)
	}
	types := dal4gametable.NewTableBookingTypeStore(db)
	if existing, err := types.GetBookingTypeID(ctx, testVenueSpace, table); err != nil || existing != "" {
		t.Fatalf("precondition: local mapping should be absent, got %q (err %v)", existing, err)
	}

	if err = svc.EnsureTableBookingTypes(ctx, testVenueSpace); err != nil {
		t.Fatalf("EnsureTableBookingTypes did not recover the half-provisioned table: %v", err)
	}

	recovered, err := types.GetBookingTypeID(ctx, testVenueSpace, table)
	if err != nil {
		t.Fatal(err)
	}
	if recovered != orphan.ID {
		t.Errorf("recorded booking type %q, want the already-claimed %q", recovered, orphan.ID)
	}

	// And the table is bookable again, which is the whole point.
	if _, err = svc.CreateReservation(ctx, testVenueSpace, gridRequest(table, testBookableDate, "user-ada", "Ada")); err != nil {
		t.Errorf("the recovered table is still not bookable: %v", err)
	}
}

// A party that does not fit is refused before a table is held for it. Seating
// six at a four-top is discovered on the night otherwise.
func TestCreateReservation_RefusesAPartyLargerThanTheTable(t *testing.T) {
	ctx := context.Background()
	svc := newBookiusTables(t)

	var small models4gametable.TableAssetSpec
	for _, tbl := range models4gametable.GetTheGatheringPilotSpec().Tables {
		if small.ID == "" || tbl.Capacity < small.Capacity {
			small = tbl
		}
	}
	req := gridRequest(small.ID, testBookableDate, "user-ada", "Ada")
	req.PartySize = small.Capacity + 1
	if _, err := svc.CreateReservation(ctx, testVenueSpace, req); err == nil {
		t.Fatalf("table %s seats %d but accepted a party of %d", small.ID, small.Capacity, req.PartySize)
	}

	req.PartySize = small.Capacity
	if _, err := svc.CreateReservation(ctx, testVenueSpace, req); err != nil {
		t.Errorf("a party of exactly the table's capacity was refused: %v", err)
	}
}

// Bookius itself must refuse an overlapping hold on a table booking type, even
// one created outside this adapter — the booking type outlives this code path.
func TestEnsureTableBookingTypes_OptsIntoTheBookiusOverlapGuard(t *testing.T) {
	ctx := context.Background()
	svc, db := newBookiusTablesWithDB(t)
	if err := svc.EnsureTableBookingTypes(ctx, testVenueSpace); err != nil {
		t.Fatal(err)
	}
	table := firstTableID(t)
	bookingTypeID, err := dal4gametable.NewTableBookingTypeStore(db).GetBookingTypeID(ctx, testVenueSpace, table)
	if err != nil {
		t.Fatal(err)
	}
	bookius := facade4bookius.NewFacade(db, facade4bookius.Options{})
	bt, err := bookius.GetBookingType(ctx, string(testVenueSpace), bookingTypeID)
	if err != nil {
		t.Fatal(err)
	}
	if !bt.EnforceNoOverlap {
		t.Error("table booking types must opt into the Bookius overlap guard")
	}
	if bt.DurationMinutes != svc.nominalSessionMinutes() {
		t.Errorf("DurationMinutes = %d, want the venue's longest slot %d", bt.DurationMinutes, svc.nominalSessionMinutes())
	}

	// Going straight to Bookius with an off-grid overlapping window — the case
	// the adapter's own grid check would never produce — must still be refused.
	first, err := venueSlot(svc.location, testBookableDate, "18:00", "21:00")
	if err != nil {
		t.Fatal(err)
	}
	if _, err = bookius.CreateBooking(ctx, facade4bookius.CreateBookingRequest{
		SpaceID: string(testVenueSpace), BookingTypeID: bookingTypeID, RequestedSlot: first,
		UserID: "user-ada", VisitorName: "Ada", PartySize: 2,
	}); err != nil {
		t.Fatal(err)
	}
	overlapping, err := venueSlot(svc.location, testBookableDate, "19:00", "22:00")
	if err != nil {
		t.Fatal(err)
	}
	if _, err = bookius.CreateBooking(ctx, facade4bookius.CreateBookingRequest{
		SpaceID: string(testVenueSpace), BookingTypeID: bookingTypeID, RequestedSlot: overlapping,
		UserID: "user-grace", VisitorName: "Grace", PartySize: 2,
	}); err == nil {
		t.Error("Bookius accepted an overlapping hold on a single table")
	}
}

// An unreadable data store must not read as "no tables free": a player would
// see a full venue and an operator a quiet night, when in fact the search is
// broken.
func TestFindAvailableTables_ReportsAFailingPreferenceRead(t *testing.T) {
	db := sneatcoretesting.NewMemoryDB()
	provider := func(context.Context) (dal.DB, error) { return db, nil }
	spec := models4gametable.GetTheGatheringPilotSpec()
	svc, err := NewBookiusTableBookings(
		provider,
		dal4gametable.NewTableBookingTypeStoreWithProvider(provider),
		failingPreferences{},
		spec.Venue,
		spec.Tables,
		spec.Happenings,
	)
	if err != nil {
		t.Fatal(err)
	}
	got, err := svc.FindAvailableTables(context.Background(), testVenueSpace, "user-ada", testBookableDate, 2, "12:00", "15:00")
	if err == nil {
		t.Fatalf("a failing preference read was swallowed; got %d tables and no error", len(got))
	}
}

type failingPreferences struct{}

func (failingPreferences) GetCustomerPreferences(context.Context, coretypes.SpaceID, string) (*models4gametable.CustomerPreferenceRecord, error) {
	return nil, context.DeadlineExceeded
}

func (failingPreferences) ToggleFavouriteTable(context.Context, coretypes.SpaceID, string, string) (bool, error) {
	return false, context.DeadlineExceeded
}

// The hoisted multi-table read and the single-table read must agree. They are
// two paths to the same answer — one optimised, one not — and a divergence
// would mean the search offers a table the floor view shows as held, or hides
// one it shows as free.
func TestFindAvailableTables_AgreesWithPerTableAvailability(t *testing.T) {
	ctx := context.Background()
	svc := newBookiusTables(t)

	// Hold one table, leave the rest, and include a happening-allocated day so
	// both sources of unavailability are in play.
	held := firstTableID(t)
	if _, err := svc.CreateReservation(ctx, testVenueSpace, gridRequest(held, testBookableDate, "user-ada", "Ada")); err != nil {
		t.Fatal(err)
	}

	for _, date := range []string{testBookableDate, "2026-09-07" /* Monday: happenings allocate t1-t3, t7, t8 */} {
		t.Run(date, func(t *testing.T) {
			found, err := svc.FindAvailableTables(ctx, testVenueSpace, "user-grace", date, 1, gridSlotStart, gridSlotEnd)
			if err != nil {
				t.Fatal(err)
			}
			offered := map[string]bool{}
			for _, tbl := range found {
				offered[tbl.ID] = true
			}

			for _, tbl := range models4gametable.GetTheGatheringPilotSpec().Tables {
				avail, err := svc.GetTableAvailability(ctx, testVenueSpace, tbl.ID, date)
				if err != nil {
					t.Fatalf("GetTableAvailability(%s): %v", tbl.ID, err)
				}
				free := true
				for _, sl := range avail.Slots {
					if timesOverlap(sl.StartTime, sl.EndTime, gridSlotStart, gridSlotEnd) && sl.Status != models4gametable.SlotAvailable {
						free = false
						break
					}
				}
				if free != offered[tbl.ID] {
					t.Errorf("table %s: floor view says free=%v, search offered=%v", tbl.ID, free, offered[tbl.ID])
				}
			}
		})
	}
}

// seedForeignBookingType claims a table's slug in Bookius with a booking type
// the caller shapes, simulating whatever got there first.
func seedForeignBookingType(
	t *testing.T, db dal.DB, spaceID coretypes.SpaceID, tableID string,
	shape func(*facade4bookius.CreateBookingTypeRequest),
) {
	t.Helper()
	req := facade4bookius.CreateBookingTypeRequest{
		SpaceID:          string(spaceID),
		Title:            "Table " + tableID,
		Slug:             "table-" + tableID,
		TargetKind:       models4bookius.BookingTargetKind("table"),
		DurationMinutes:  180,
		Capacity:         1,
		EnforceNoOverlap: true,
	}
	shape(&req)
	if _, err := facade4bookius.NewFacade(db, facade4bookius.Options{}).CreateBookingType(context.Background(), req); err != nil {
		t.Fatalf("seeding the pre-existing booking type: %v", err)
	}
}

// Adoption recovers a half-provisioned table, which means whatever already
// holds the slug becomes the capacity authority for a physical table. That is a
// trust decision: a type made under another space, or one that books something
// else, or one that would happily seat four parties at once, must be refused
// rather than silently adopted and double-booked.
func TestEnsureTableBookingTypes_RefusesToAdoptAMismatchedBookingType(t *testing.T) {
	table := firstTableID(t)
	cases := map[string]func(*facade4bookius.CreateBookingTypeRequest){
		"books something other than a table": func(r *facade4bookius.CreateBookingTypeRequest) {
			r.TargetKind = models4bookius.BookingTargetKind("workshop")
		},
		"seats more than one party": func(r *facade4bookius.CreateBookingTypeRequest) {
			r.Capacity = 4
			r.EnforceNoOverlap = false // capacity>1 and the guard are contradictory
		},
		"overlap guard is off": func(r *facade4bookius.CreateBookingTypeRequest) {
			r.EnforceNoOverlap = false
		},
	}
	for name, shape := range cases {
		t.Run(name, func(t *testing.T) {
			ctx := context.Background()
			svc, db := newBookiusTablesWithDB(t)
			// Seeded in THIS venue's space, so the slug genuinely collides and
			// the adapter takes its adoption path. (A booking type under another
			// space cannot collide at all — Bookius scopes slug namespaces per
			// space — which is why there is no subtest for it; see
			// verifyAdoptableTableBookingType on why the check still exists.)
			seedForeignBookingType(t, db, testVenueSpace, table, shape)

			err := svc.EnsureTableBookingTypes(ctx, testVenueSpace)
			if err == nil {
				t.Fatal("adopted a booking type that is not a genuine table for this venue")
			}
			// And the table must be left unprovisioned rather than wired to it.
			got, lookupErr := dal4gametable.NewTableBookingTypeStore(db).GetBookingTypeID(ctx, testVenueSpace, table)
			if lookupErr != nil {
				t.Fatal(lookupErr)
			}
			if got != "" {
				t.Errorf("the refused booking type %q was recorded anyway", got)
			}
		})
	}
}

// The legitimate adoption — a booking type this adapter itself created, whose
// local reference was lost — must still be adopted.
func TestEnsureTableBookingTypes_AdoptsAGenuineTableBookingType(t *testing.T) {
	ctx := context.Background()
	svc, db := newBookiusTablesWithDB(t)
	table := firstTableID(t)
	seedForeignBookingType(t, db, testVenueSpace, table, func(r *facade4bookius.CreateBookingTypeRequest) {
		r.DurationMinutes = svc.nominalSessionMinutes()
	})

	if err := svc.EnsureTableBookingTypes(ctx, testVenueSpace); err != nil {
		t.Fatalf("refused to adopt a genuine table booking type: %v", err)
	}
	if _, err := svc.CreateReservation(ctx, testVenueSpace, gridRequest(table, testBookableDate, "user-ada", "Ada")); err != nil {
		t.Errorf("the adopted table is not bookable: %v", err)
	}
}

// Favourites degrade to "none" when the store cannot be read, and that is
// deliberate — unlike FindAvailableTables, which now fails loudly.
//
// The difference is what the caller does with the answer. An availability
// search that silently returns nothing reads as "the venue is full" and turns
// an outage into lost business. Favourites only re-order a list that is already
// correct, so losing them degrades ranking, never truth. Stated as a test so
// the asymmetry is a decision rather than an oversight.
func TestGetCustomerFavourites_DegradesToEmptyWhenThePreferenceStoreFails(t *testing.T) {
	db := sneatcoretesting.NewMemoryDB()
	provider := func(context.Context) (dal.DB, error) { return db, nil }
	spec := models4gametable.GetTheGatheringPilotSpec()
	svc, err := NewBookiusTableBookings(
		provider,
		dal4gametable.NewTableBookingTypeStoreWithProvider(provider),
		failingPreferences{},
		spec.Venue,
		spec.Tables,
		spec.Happenings,
	)
	if err != nil {
		t.Fatal(err)
	}
	favs, err := svc.GetCustomerFavourites(context.Background(), testVenueSpace, "user-ada")
	if err != nil {
		t.Fatalf("GetCustomerFavourites surfaced an error instead of degrading: %v", err)
	}
	if len(favs) != 0 {
		t.Errorf("got %v, want an empty list", favs)
	}
}

func TestCancelReservationRefusesSameSpaceNonTableBooking(t *testing.T) {
	svc, db := newBookiusTablesWithDB(t)
	if err := svc.EnsureTableBookingTypes(t.Context(), testVenueSpace); err != nil {
		t.Fatal(err)
	}
	bookius := facade4bookius.NewFacade(db, facade4bookius.Options{})
	typ, err := bookius.CreateBookingType(t.Context(), facade4bookius.CreateBookingTypeRequest{SpaceID: string(testVenueSpace), Title: "Room", Slug: "same-space-room", DurationMinutes: 180, TargetKind: "meeting-room"})
	if err != nil {
		t.Fatal(err)
	}
	requested, err := venueSlot(svc.location, testBookableDate, gridSlotStart, gridSlotEnd)
	if err != nil {
		t.Fatal(err)
	}
	booking, err := bookius.CreateBooking(t.Context(), facade4bookius.CreateBookingRequest{SpaceID: string(testVenueSpace), BookingTypeID: typ.ID, RequestedSlot: requested, UserID: "organizer", VisitorName: "Organizer"})
	if err != nil {
		t.Fatal(err)
	}
	if err := svc.CancelReservation(t.Context(), testVenueSpace, booking.ID, "organizer"); err == nil {
		t.Fatal("table adapter cancelled another resource's booking")
	}
	stored, err := bookius.GetBooking(t.Context(), string(testVenueSpace), booking.ID)
	if err != nil {
		t.Fatal(err)
	}
	if stored.State != booking.State {
		t.Fatal("refused cancellation changed reservation")
	}
}
