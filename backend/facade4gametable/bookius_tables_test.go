package facade4gametable

import (
	"context"
	"errors"
	"testing"

	"github.com/dal-go/dalgo/dal"
	"github.com/sneat-co/bookius/backend/facade4bookius"
	"github.com/sneat-co/gametable/backend/dal4gametable"
	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/sneat-go-core/coretypes"
	"github.com/sneat-co/sneat-go-core/sneatcoretesting"
	"github.com/strongo/validation"
)

const testVenueSpace = coretypes.SpaceID("space-gathering-limerick")

// gridSlot is an operating slot every reservation in these tests aligns to —
// see the slot-grid invariant in slot_grid.go. "18:00"-"21:00" is Monday Board
// Games Night's window on the venue's published grid.
const (
	gridSlotStart = "18:00"
	gridSlotEnd   = "21:00"
)

// testBookableDate is a Tuesday. The pilot spec allocates t1 to Monday Board
// Games Night, so a fixture that expects a bookable table must avoid Mondays —
// otherwise it is the happening-allocation refusal, not the behaviour under
// test, that answers.
const testBookableDate = "2026-09-08"

func newBookiusTables(t *testing.T) *BookiusTableBookings {
	t.Helper()
	svc, _ := newBookiusTablesWithDB(t)
	return svc
}

func newBookiusTablesWithDB(t *testing.T) (*BookiusTableBookings, dal.DB) {
	t.Helper()
	db := sneatcoretesting.NewMemoryDB()
	provider := func(context.Context) (dal.DB, error) { return db, nil }
	spec := models4gametable.GetTheGatheringPilotSpec()
	svc, err := NewBookiusTableBookings(
		provider,
		dal4gametable.NewTableBookingTypeStoreWithProvider(provider),
		dal4gametable.NewCustomerPreferenceRepositoryWithProvider(provider),
		spec.Venue,
		spec.Tables,
		spec.Happenings,
	)
	if err != nil {
		t.Fatalf("NewBookiusTableBookings: %v", err)
	}
	return svc, db
}

func gridRequest(tableID, date, userID, name string) models4gametable.CreateBookingRequest {
	return models4gametable.CreateBookingRequest{
		TableID: tableID, Date: date, StartTime: gridSlotStart, EndTime: gridSlotEnd,
		PartySize: 4, OrganizerUserID: userID, OrganizerName: name,
	}
}

// Each physical table becomes one Bookius BookingType with capacity 1, so
// Bookius can answer "is table 3 free at 19:00" rather than the far weaker
// "are any tables free". Provisioning must be repeatable: an operator adding a
// table, or a redeploy, must not fail on already-provisioned tables.
func TestEnsureTableBookingTypes_IsRepeatable(t *testing.T) {
	ctx := context.Background()
	svc := newBookiusTables(t)

	if err := svc.EnsureTableBookingTypes(ctx, testVenueSpace); err != nil {
		t.Fatalf("first EnsureTableBookingTypes: %v", err)
	}
	if err := svc.EnsureTableBookingTypes(ctx, testVenueSpace); err != nil {
		t.Fatalf("second EnsureTableBookingTypes must be a no-op, got: %v", err)
	}
}

// No backend path provisions a venue, so the adapter provisions on demand:
// the first reservation for a space ensures its booking types, and every later
// one reads them back out of the store rather than re-creating them.
func TestCreateReservation_ProvisionsBookingTypesOnDemand(t *testing.T) {
	ctx := context.Background()
	svc, db := newBookiusTablesWithDB(t)
	types := dal4gametable.NewTableBookingTypeStore(db)
	table := firstTableID(t)

	before, err := types.GetBookingTypeID(ctx, testVenueSpace, table)
	if err != nil {
		t.Fatalf("GetBookingTypeID before: %v", err)
	}
	if before != "" {
		t.Fatalf("expected no booking type before the first reservation, got %q", before)
	}

	if _, err = svc.CreateReservation(ctx, testVenueSpace, gridRequest(table, "2026-09-08", "user-ada", "Ada")); err != nil {
		t.Fatalf("CreateReservation: %v", err)
	}

	after, err := types.GetBookingTypeID(ctx, testVenueSpace, table)
	if err != nil {
		t.Fatalf("GetBookingTypeID after: %v", err)
	}
	if after == "" {
		t.Fatal("the first reservation did not provision the table's booking type")
	}

	// A second reservation must reuse the same booking type, not mint another:
	// a table that acquired two booking types would hold capacity twice and
	// double-book itself.
	if _, err = svc.CreateReservation(ctx, testVenueSpace, gridRequest(table, "2026-09-15", "user-grace", "Grace")); err != nil {
		t.Fatalf("second CreateReservation: %v", err)
	}
	again, err := types.GetBookingTypeID(ctx, testVenueSpace, table)
	if err != nil {
		t.Fatalf("GetBookingTypeID again: %v", err)
	}
	if again != after {
		t.Errorf("booking type changed between reservations: %q then %q", after, again)
	}
}

// THE capacity invariant. Bookius keys capacity on (bookingTypeID, EXACT start,
// EXACT end), so two overlapping-but-not-identical windows do NOT contend —
// 18:00-21:00 and 19:00-22:00 would both be accepted against the same physical
// table and the venue would seat two parties at one table. The adapter is what
// makes that impossible: every hold must align exactly to the venue's
// operating-slot grid, so "overlapping" and "identical" mean the same thing.
func TestCreateReservation_RejectsAWindowOffTheOperatingSlotGrid(t *testing.T) {
	ctx := context.Background()
	svc := newBookiusTables(t)
	table := firstTableID(t)

	offGrid := []struct {
		name       string
		start, end string
	}{
		{"overlaps two slots", "19:00", "22:00"},
		{"starts on the grid but ends off it", "18:00", "20:00"},
		{"ends on the grid but starts off it", "19:30", "21:00"},
		{"spans two whole slots", "18:00", "23:30"},
		{"not a slot at all", "09:00", "10:00"},
	}
	for _, tc := range offGrid {
		t.Run(tc.name, func(t *testing.T) {
			req := gridRequest(table, "2026-09-08", "user-ada", "Ada")
			req.StartTime, req.EndTime = tc.start, tc.end
			_, err := svc.CreateReservation(ctx, testVenueSpace, req)
			if err == nil {
				t.Fatalf("CreateReservation accepted the off-grid window %s-%s", tc.start, tc.end)
			}
			if !validation.IsValidationError(err) {
				t.Errorf("expected a validation error, got %v", err)
			}
		})
	}
}

// The other half of the invariant: every window the adapter DOES accept is an
// operating slot, so a clash is always an exact-key clash Bookius refuses.
func TestCreateReservation_AdjacentGridSlotsDoNotContend(t *testing.T) {
	ctx := context.Background()
	svc := newBookiusTables(t)
	table := firstTableID(t)

	const tuesday = testBookableDate
	first := gridRequest(table, tuesday, "user-ada", "Ada")
	first.StartTime, first.EndTime = "12:00", "15:00"
	if _, err := svc.CreateReservation(ctx, testVenueSpace, first); err != nil {
		t.Fatalf("first grid slot: %v", err)
	}
	second := gridRequest(table, tuesday, "user-grace", "Grace")
	second.StartTime, second.EndTime = "15:00", "18:00"
	if _, err := svc.CreateReservation(ctx, testVenueSpace, second); err != nil {
		t.Fatalf("adjacent grid slot must not contend with the first: %v", err)
	}
}

// The end-to-end point of task 8: the hold lives in Bookius, and Bookius —
// not the browser, and not a GameTable-local map — refuses the double booking.
func TestCreateReservation_SecondBookingOnTheSameTableIsRefusedByBookius(t *testing.T) {
	ctx := context.Background()
	svc := newBookiusTables(t)
	table := firstTableID(t)

	req := gridRequest(table, "2026-09-08", "user-ada", "Ada")
	first, err := svc.CreateReservation(ctx, testVenueSpace, req)
	if err != nil {
		t.Fatalf("first CreateReservation: %v", err)
	}
	if first.ID == "" {
		t.Error("reservation has no id")
	}

	req.OrganizerUserID, req.OrganizerName = "user-grace", "Grace"
	if _, err = svc.CreateReservation(ctx, testVenueSpace, req); !errors.Is(err, facade4bookius.ErrBookingSlotFull) {
		t.Errorf("second reservation error = %v, want ErrBookingSlotFull from Bookius", err)
	}
}

// A request that GameTable itself considers malformed must be refused before
// it reaches Bookius, so a caller gets a field-level validation error rather
// than a confusing capacity error or a hold on a nonsense window.
func TestCreateReservation_ValidatesTheRequest(t *testing.T) {
	ctx := context.Background()
	svc := newBookiusTables(t)
	table := firstTableID(t)

	cases := map[string]func(*models4gametable.CreateBookingRequest){
		"no table":        func(r *models4gametable.CreateBookingRequest) { r.TableID = "" },
		"no date":         func(r *models4gametable.CreateBookingRequest) { r.Date = "" },
		"no organizer":    func(r *models4gametable.CreateBookingRequest) { r.OrganizerUserID = "" },
		"zero party size": func(r *models4gametable.CreateBookingRequest) { r.PartySize = 0 },
	}
	for name, break_ := range cases {
		t.Run(name, func(t *testing.T) {
			req := gridRequest(table, "2026-09-08", "user-ada", "Ada")
			break_(&req)
			if _, err := svc.CreateReservation(ctx, testVenueSpace, req); err == nil {
				t.Fatal("CreateReservation accepted an invalid request")
			}
		})
	}
}

// The party size is the whole reason B0 added the field to Bookius: a table
// hold that does not say how many people are coming tells the venue when the
// table is gone but not whether the guests fit around it.
func TestCreateReservation_PartySizeSurvivesTheRoundTrip(t *testing.T) {
	ctx := context.Background()
	svc := newBookiusTables(t)
	table := firstTableID(t)

	// 3 rather than the helper's default 4, so a dropped field cannot pass by
	// coincidence — and within t1's capacity, which CreateReservation enforces.
	req := gridRequest(table, testBookableDate, "user-ada", "Ada")
	req.PartySize = 3
	created, err := svc.CreateReservation(ctx, testVenueSpace, req)
	if err != nil {
		t.Fatalf("CreateReservation: %v", err)
	}
	if created.PartySize != 3 {
		t.Errorf("created.PartySize = %d, want 3", created.PartySize)
	}

	read, err := svc.GetCustomerReservations(ctx, testVenueSpace, "user-ada")
	if err != nil {
		t.Fatalf("GetCustomerReservations: %v", err)
	}
	if len(read) != 1 || read[0].PartySize != 3 {
		t.Errorf("read back %+v, want one booking with PartySize 3 — the party size did not survive Bookius", read)
	}
}

// Cancelling must free the table for the next player — the behaviour that made
// a GameTable-local booking store unsafe in the first place.
func TestCancelReservation_FreesTheTable(t *testing.T) {
	ctx := context.Background()
	svc := newBookiusTables(t)
	table := firstTableID(t)
	req := gridRequest(table, "2026-09-08", "user-ada", "Ada")

	booking, err := svc.CreateReservation(ctx, testVenueSpace, req)
	if err != nil {
		t.Fatalf("CreateReservation: %v", err)
	}
	if err = svc.CancelReservation(ctx, testVenueSpace, booking.ID, "user-ada"); err != nil {
		t.Fatalf("CancelReservation: %v", err)
	}

	req.OrganizerUserID, req.OrganizerName = "user-grace", "Grace"
	if _, err = svc.CreateReservation(ctx, testVenueSpace, req); err != nil {
		t.Errorf("table was not freed by cancellation: %v", err)
	}
}

// Anyone who learns a booking id must not be able to cancel it. Without this
// check a stranger could empty a venue's Friday night one id at a time.
func TestCancelReservation_RefusesAnyoneButTheOrganiser(t *testing.T) {
	ctx := context.Background()
	svc := newBookiusTables(t)
	table := firstTableID(t)

	booking, err := svc.CreateReservation(ctx, testVenueSpace, gridRequest(table, "2026-09-08", "user-ada", "Ada"))
	if err != nil {
		t.Fatalf("CreateReservation: %v", err)
	}
	if err = svc.CancelReservation(ctx, testVenueSpace, booking.ID, "user-mallory"); err == nil {
		t.Fatal("a non-organiser cancelled somebody else's booking")
	}

	// And the hold must still stand afterwards.
	if _, err = svc.CreateReservation(ctx, testVenueSpace, gridRequest(table, "2026-09-08", "user-grace", "Grace")); !errors.Is(err, facade4bookius.ErrBookingSlotFull) {
		t.Errorf("the refused cancellation released the table anyway: %v", err)
	}
}

// A booking id is global to Bookius, so a caller must not be able to reach into
// another venue's bookings by passing their own spaceID with a foreign id.
func TestCancelReservation_RefusesABookingFromAnotherSpace(t *testing.T) {
	ctx := context.Background()
	svc := newBookiusTables(t)
	table := firstTableID(t)

	const otherSpace = coretypes.SpaceID("space-some-other-venue")
	booking, err := svc.CreateReservation(ctx, otherSpace, gridRequest(table, "2026-09-08", "user-ada", "Ada"))
	if err != nil {
		t.Fatalf("CreateReservation in the other space: %v", err)
	}
	if err = svc.CancelReservation(ctx, testVenueSpace, booking.ID, "user-ada"); err == nil {
		t.Fatal("cancelled a booking that belongs to another space")
	}
}

func TestCancelReservation_UnknownBookingIsRefused(t *testing.T) {
	ctx := context.Background()
	svc := newBookiusTables(t)
	if err := svc.CancelReservation(ctx, testVenueSpace, "no-such-booking", "user-ada"); err == nil {
		t.Fatal("cancelled a booking that does not exist")
	}
}

// "My reservations" reads through Bookius by user, so a player sees their own
// bookings and not anybody else's.
func TestGetCustomerReservations_ReturnsOnlyThatPlayersLiveBookings(t *testing.T) {
	ctx := context.Background()
	svc := newBookiusTables(t)
	table := firstTableID(t)

	mine, err := svc.CreateReservation(ctx, testVenueSpace, gridRequest(table, "2026-09-08", "user-ada", "Ada"))
	if err != nil {
		t.Fatalf("CreateReservation (mine): %v", err)
	}
	if _, err = svc.CreateReservation(ctx, testVenueSpace, gridRequest(table, "2026-09-15", "user-grace", "Grace")); err != nil {
		t.Fatalf("CreateReservation (theirs): %v", err)
	}

	got, err := svc.GetCustomerReservations(ctx, testVenueSpace, "user-ada")
	if err != nil {
		t.Fatalf("GetCustomerReservations: %v", err)
	}
	if len(got) != 1 || got[0].ID != mine.ID {
		t.Errorf("got %+v, want only %s", got, mine.ID)
	}
	if got[0].TableID != table {
		t.Errorf("TableID = %q, want %q — the Bookius booking did not map back to a table", got[0].TableID, table)
	}
}

// A table nobody provisioned cannot be booked; failing loudly beats silently
// holding capacity against the wrong resource.
func TestCreateReservation_UnprovisionedTableIsRejected(t *testing.T) {
	ctx := context.Background()
	svc := newBookiusTables(t)

	req := gridRequest("table-that-does-not-exist", "2026-09-08", "user-ada", "Ada")
	if _, err := svc.CreateReservation(ctx, testVenueSpace, req); err == nil {
		t.Error("CreateReservation accepted an unprovisioned table")
	}
}

func TestGetTableBookingsForWindow_ReturnsTheDaysHolds(t *testing.T) {
	ctx := context.Background()
	svc := newBookiusTables(t)
	table := firstTableID(t)

	if _, err := svc.CreateReservation(ctx, testVenueSpace, gridRequest(table, "2026-09-08", "user-ada", "Ada")); err != nil {
		t.Fatalf("CreateReservation: %v", err)
	}
	got, err := svc.GetTableBookingsForWindow(ctx, testVenueSpace, table, "2026-09-08")
	if err != nil {
		t.Fatalf("GetTableBookingsForWindow: %v", err)
	}
	if len(got) != 1 || got[0].StartTime != gridSlotStart || got[0].EndTime != gridSlotEnd {
		t.Errorf("got %+v, want one hold at %s-%s", got, gridSlotStart, gridSlotEnd)
	}
	// A table with no bookings that day is empty, not an error.
	none, err := svc.GetTableBookingsForWindow(ctx, testVenueSpace, table, "2026-09-22")
	if err != nil {
		t.Fatalf("GetTableBookingsForWindow (empty day): %v", err)
	}
	if len(none) != 0 {
		t.Errorf("got %+v, want no holds", none)
	}
}

func TestGetTableBookingsForWindow_UnprovisionedTableIsEmpty(t *testing.T) {
	ctx := context.Background()
	svc := newBookiusTables(t)
	got, err := svc.GetTableBookingsForWindow(ctx, testVenueSpace, "table-that-does-not-exist", "2026-09-08")
	if err != nil {
		t.Fatalf("GetTableBookingsForWindow: %v", err)
	}
	if len(got) != 0 {
		t.Errorf("got %+v, want nothing for an unprovisioned table", got)
	}
}

func firstTableID(t *testing.T) string {
	t.Helper()
	tables := models4gametable.GetTheGatheringPilotSpec().Tables
	if len(tables) == 0 {
		t.Fatal("pilot spec has no tables")
	}
	return tables[0].ID
}
