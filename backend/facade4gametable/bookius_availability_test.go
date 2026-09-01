package facade4gametable

import (
	"context"
	"testing"

	"github.com/sneat-co/bookius/backend/facade4bookius"
	"github.com/sneat-co/gametable/backend/dal4gametable"
	"github.com/sneat-co/gametable/backend/models4gametable"
)

// The happening-allocation pass is the behaviour the retired local engine had
// that Bookius knows nothing about: a table allocated to Monday Board Games
// Night is not free at 18:00 even though no customer has booked it. Losing this
// would offer a player a table the venue has already committed to a games night.
func TestGetTableAvailability_HappeningAllocationMarksTheSlot(t *testing.T) {
	ctx := context.Background()
	svc := newBookiusTables(t)

	// 2026-09-07 is a Monday; t1 is allocated to evt-mon-boardgames (18:00-22:30).
	view, err := svc.GetTableAvailability(ctx, testVenueSpace, "t1", "2026-09-07")
	if err != nil {
		t.Fatalf("GetTableAvailability: %v", err)
	}
	if view.TableID != "t1" || view.Date != "2026-09-07" {
		t.Fatalf("view identifies %s on %s, want t1 on 2026-09-07", view.TableID, view.Date)
	}
	if len(view.Slots) != len(models4gametable.DefaultOperatingSlots) {
		t.Fatalf("got %d slots, want one per operating slot", len(view.Slots))
	}

	evening := findSlot(t, view, "18:00")
	if evening.Status != models4gametable.SlotEventAllocated {
		t.Errorf("18:00 status = %q, want %q", evening.Status, models4gametable.SlotEventAllocated)
	}
	if evening.HappeningID != "evt-mon-boardgames" {
		t.Errorf("18:00 HappeningID = %q, want evt-mon-boardgames", evening.HappeningID)
	}
	// The afternoon is outside the happening's window, so it stays bookable.
	if afternoon := findSlot(t, view, "12:00"); afternoon.Status != models4gametable.SlotAvailable {
		t.Errorf("12:00 status = %q, want available", afternoon.Status)
	}
}

// A one-off happening is matched on its exact date, not on a weekday.
func TestGetTableAvailability_SingleDateHappeningMatchesOnlyThatDate(t *testing.T) {
	ctx := context.Background()
	svc := newBookiusTables(t)

	// evt-rcq-qualifier is a non-recurring 2026-08-30 event allocating t1.
	on, err := svc.GetTableAvailability(ctx, testVenueSpace, "t1", "2026-08-30")
	if err != nil {
		t.Fatalf("GetTableAvailability: %v", err)
	}
	if slot := findSlot(t, on, "12:00"); slot.Status != models4gametable.SlotEventAllocated {
		t.Errorf("on the RCQ date 12:00 = %q, want event_allocated", slot.Status)
	}
	// The following Sunday is not the RCQ date and has no recurring event on t1.
	off, err := svc.GetTableAvailability(ctx, testVenueSpace, "t1", "2026-09-06")
	if err != nil {
		t.Fatalf("GetTableAvailability: %v", err)
	}
	if slot := findSlot(t, off, "12:00"); slot.Status != models4gametable.SlotAvailable {
		t.Errorf("off the RCQ date 12:00 = %q, want available", slot.Status)
	}
}

// A customer hold in Bookius shows on the floor view. This is the read that
// makes Bookius the single source of truth rather than a write-only sink.
func TestGetTableAvailability_ShowsABookiusHoldAsBooked(t *testing.T) {
	ctx := context.Background()
	svc := newBookiusTables(t)

	// Tuesday: t1 carries no happening allocation, so a booking is the only
	// thing that can make a slot unavailable.
	const tuesday = "2026-09-08"
	req := gridRequest("t1", tuesday, "user-ada", "Ada")
	if _, err := svc.CreateReservation(ctx, testVenueSpace, req); err != nil {
		t.Fatalf("CreateReservation: %v", err)
	}

	view, err := svc.GetTableAvailability(ctx, testVenueSpace, "t1", tuesday)
	if err != nil {
		t.Fatalf("GetTableAvailability: %v", err)
	}
	booked := findSlot(t, view, gridSlotStart)
	if booked.Status != models4gametable.SlotBooked {
		t.Errorf("%s status = %q, want %q", gridSlotStart, booked.Status, models4gametable.SlotBooked)
	}
	if booked.BookingID == "" {
		t.Error("a booked slot carries no booking id")
	}
	if free := findSlot(t, view, "12:00"); free.Status != models4gametable.SlotAvailable {
		t.Errorf("12:00 status = %q, want available", free.Status)
	}
}

// Precedence matters: a venue that has committed a table to a games night
// should see the night, not one customer's name, when both could apply. A hold
// predating the allocation (or written straight to Bookius, as here) must not
// be able to mask the venue's own commitment on the floor view.
func TestGetTableAvailability_HappeningAllocationBeatsABooking(t *testing.T) {
	ctx := context.Background()
	svc, db := newBookiusTablesWithDB(t)

	// 2026-09-07 is a Monday; t1 is allocated to evt-mon-boardgames 18:00-22:30.
	const monday = "2026-09-07"
	if err := svc.EnsureTableBookingTypes(ctx, testVenueSpace); err != nil {
		t.Fatalf("EnsureTableBookingTypes: %v", err)
	}
	bookingTypeID, err := dal4gametable.NewTableBookingTypeStore(db).GetBookingTypeID(ctx, testVenueSpace, "t1")
	if err != nil {
		t.Fatalf("GetBookingTypeID: %v", err)
	}

	// Written directly through Bookius: CreateReservation would now refuse this
	// window, and the point is precisely what happens when a hold exists anyway.
	slotWindow, err := venueSlot(models4gametable.GetTheGatheringPilotSpec().Venue.Timezone, monday, "18:00", "21:00")
	if err != nil {
		t.Fatalf("venueSlot: %v", err)
	}
	held, err := facade4bookius.NewFacade(db, facade4bookius.Options{}).CreateBooking(ctx, facade4bookius.CreateBookingRequest{
		SpaceID:       string(testVenueSpace),
		BookingTypeID: bookingTypeID,
		RequestedSlot: slotWindow,
		UserID:        "user-ada",
		VisitorName:   "Ada",
		PartySize:     4,
	})
	if err != nil {
		t.Fatalf("CreateBooking straight into Bookius: %v", err)
	}
	if held.ID == "" {
		t.Fatal("the direct Bookius hold has no id")
	}

	view, err := svc.GetTableAvailability(ctx, testVenueSpace, "t1", monday)
	if err != nil {
		t.Fatalf("GetTableAvailability: %v", err)
	}
	slot := findSlot(t, view, "18:00")
	if slot.Status != models4gametable.SlotEventAllocated {
		t.Fatalf("18:00 status = %q, want event_allocated to take precedence over the hold", slot.Status)
	}
	if slot.HappeningID != "evt-mon-boardgames" {
		t.Errorf("18:00 HappeningID = %q, want evt-mon-boardgames", slot.HappeningID)
	}
	if slot.BookingID != "" {
		t.Errorf("an event-allocated slot reported booking id %q; the night must win", slot.BookingID)
	}
}

func TestGetTableAvailability_UnknownTableIsAnError(t *testing.T) {
	ctx := context.Background()
	svc := newBookiusTables(t)
	if _, err := svc.GetTableAvailability(ctx, testVenueSpace, "no-such-table", "2026-09-08"); err == nil {
		t.Fatal("GetTableAvailability accepted a table the venue does not have")
	}
}

// FindAvailableTables is the bot's "which table can seat us" answer: it must
// drop tables too small for the party, drop tables that are not free, and put
// the player's favourites first.
func TestFindAvailableTables_FiltersByCapacityAndRanksFavouritesFirst(t *testing.T) {
	ctx := context.Background()
	svc, db := newBookiusTablesWithDB(t)
	const tuesday = "2026-09-08"

	all, err := svc.FindAvailableTables(ctx, testVenueSpace, "user-ada", tuesday, 2, "12:00", "15:00")
	if err != nil {
		t.Fatalf("FindAvailableTables: %v", err)
	}
	if len(all) == 0 {
		t.Fatal("no tables available on a quiet Tuesday afternoon")
	}
	for _, tbl := range all {
		if tbl.Capacity < 2 {
			t.Errorf("table %s seats %d, below the party of 2", tbl.ID, tbl.Capacity)
		}
	}

	// Favourite the LAST table the unranked order returns, then prove it moves
	// to the front — a favourite that did not move would make the ranking a
	// no-op nobody noticed.
	last := all[len(all)-1]
	prefs := dal4gametable.NewCustomerPreferenceRepository(db)
	if _, err = prefs.ToggleFavouriteTable(ctx, testVenueSpace, "user-ada", last.ID); err != nil {
		t.Fatalf("ToggleFavouriteTable: %v", err)
	}
	ranked, err := svc.FindAvailableTables(ctx, testVenueSpace, "user-ada", tuesday, 2, "12:00", "15:00")
	if err != nil {
		t.Fatalf("FindAvailableTables (ranked): %v", err)
	}
	if len(ranked) == 0 || ranked[0].ID != last.ID {
		t.Errorf("favourite %s did not rank first, got %+v", last.ID, ranked)
	}
}

func TestFindAvailableTables_DropsATableThatIsAlreadyHeld(t *testing.T) {
	ctx := context.Background()
	svc := newBookiusTables(t)
	const tuesday = "2026-09-08"

	before, err := svc.FindAvailableTables(ctx, testVenueSpace, "user-grace", tuesday, 2, gridSlotStart, gridSlotEnd)
	if err != nil {
		t.Fatalf("FindAvailableTables: %v", err)
	}
	if len(before) == 0 {
		t.Fatal("no tables free before the booking")
	}
	target := before[0]

	if _, err = svc.CreateReservation(ctx, testVenueSpace, gridRequest(target.ID, tuesday, "user-ada", "Ada")); err != nil {
		t.Fatalf("CreateReservation: %v", err)
	}

	after, err := svc.FindAvailableTables(ctx, testVenueSpace, "user-grace", tuesday, 2, gridSlotStart, gridSlotEnd)
	if err != nil {
		t.Fatalf("FindAvailableTables (after): %v", err)
	}
	for _, tbl := range after {
		if tbl.ID == target.ID {
			t.Fatalf("table %s is held but still offered", target.ID)
		}
	}
	if len(after) != len(before)-1 {
		t.Errorf("got %d tables after holding one, want %d", len(after), len(before)-1)
	}
}

// A party larger than every table gets an honest empty answer, not the biggest
// table on offer.
func TestFindAvailableTables_ImpossiblePartySizeReturnsNothing(t *testing.T) {
	ctx := context.Background()
	svc := newBookiusTables(t)
	got, err := svc.FindAvailableTables(ctx, testVenueSpace, "user-ada", "2026-09-08", 9999, "12:00", "15:00")
	if err != nil {
		t.Fatalf("FindAvailableTables: %v", err)
	}
	if len(got) != 0 {
		t.Errorf("got %d tables for a party of 9999, want none", len(got))
	}
}

// Favourites are GameTable's own data: they stay in GameTable's preference
// store and are never pushed into Bookius, which owns capacity and nothing else.
func TestFavourites_ToggleAndReadDelegateToThePreferenceStore(t *testing.T) {
	ctx := context.Background()
	svc, db := newBookiusTablesWithDB(t)
	prefs := dal4gametable.NewCustomerPreferenceRepository(db)

	isFav, err := svc.ToggleFavouriteTable(ctx, testVenueSpace, "user-ada", "t3")
	if err != nil {
		t.Fatalf("ToggleFavouriteTable: %v", err)
	}
	if !isFav {
		t.Error("the first toggle should favourite the table")
	}
	stored, err := prefs.GetCustomerPreferences(ctx, testVenueSpace, "user-ada")
	if err != nil {
		t.Fatalf("reading the preference store: %v", err)
	}
	if len(stored.FavouriteTableIDs) != 1 || stored.FavouriteTableIDs[0] != "t3" {
		t.Errorf("preference store holds %v, want [t3] — the write did not reach it", stored.FavouriteTableIDs)
	}

	favs, err := svc.GetCustomerFavourites(ctx, testVenueSpace, "user-ada")
	if err != nil {
		t.Fatalf("GetCustomerFavourites: %v", err)
	}
	if len(favs) != 1 || favs[0] != "t3" {
		t.Errorf("GetCustomerFavourites = %v, want [t3]", favs)
	}

	if isFav, err = svc.ToggleFavouriteTable(ctx, testVenueSpace, "user-ada", "t3"); err != nil {
		t.Fatalf("second ToggleFavouriteTable: %v", err)
	}
	if isFav {
		t.Error("the second toggle should unfavourite the table")
	}
	if favs, err = svc.GetCustomerFavourites(ctx, testVenueSpace, "user-ada"); err != nil {
		t.Fatalf("GetCustomerFavourites after unfavouriting: %v", err)
	}
	if len(favs) != 0 {
		t.Errorf("GetCustomerFavourites = %v, want empty", favs)
	}
}

func findSlot(t *testing.T, view *models4gametable.TableAvailabilityView, startTime string) models4gametable.TableAvailabilitySlot {
	t.Helper()
	for _, s := range view.Slots {
		if s.StartTime == startTime {
			return s
		}
	}
	t.Fatalf("no slot starting at %s in %+v", startTime, view.Slots)
	return models4gametable.TableAvailabilitySlot{}
}

// The retired local engine refused a booking on a slot the venue had committed
// to a happening, and that refusal cannot move to Bookius: Bookius knows
// nothing about games nights. Losing it would let a player book table 1 for
// Monday 18:00 while the venue believes it is running Board Games Night there.
func TestCreateReservation_RefusesASlotCommittedToAHappening(t *testing.T) {
	ctx := context.Background()
	svc := newBookiusTables(t)

	// 2026-09-07 is a Monday; t1 is allocated to evt-mon-boardgames 18:00-22:30.
	req := gridRequest("t1", "2026-09-07", "user-ada", "Ada")
	_, err := svc.CreateReservation(ctx, testVenueSpace, req)
	if err == nil {
		t.Fatal("CreateReservation held a table the venue committed to a games night")
	}

	// The same table and slot on a Tuesday carries no happening, so it books.
	if _, err = svc.CreateReservation(ctx, testVenueSpace, gridRequest("t1", "2026-09-08", "user-ada", "Ada")); err != nil {
		t.Errorf("an uncommitted slot must remain bookable: %v", err)
	}
}
