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
	bt, err := bookius.GetBookingType(ctx, bookingTypeID)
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
