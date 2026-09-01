package facade4gametable

import (
	"context"
	"errors"
	"testing"

	"github.com/sneat-co/bookius/backend/facade4bookius"
	"github.com/sneat-co/gametable/backend/dal4gametable"
	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/sneat-go-core/coretypes"
	"github.com/sneat-co/sneat-go-core/sneatcoretesting"
)

const testVenueSpace = coretypes.SpaceID("space-gathering-limerick")

func newBookiusTables(t *testing.T) *BookiusTableBookings {
	t.Helper()
	db := sneatcoretesting.NewMemoryDB()
	spec := models4gametable.GetTheGatheringPilotSpec()
	return NewBookiusTableBookings(
		facade4bookius.NewFacade(db, facade4bookius.Options{}),
		dal4gametable.NewTableBookingTypeStore(db),
		spec.Venue,
		spec.Tables,
	)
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

// The end-to-end point of task 8: the hold lives in Bookius, and Bookius —
// not the browser, and not a GameTable-local map — refuses the double booking.
func TestCreateReservation_SecondBookingOnTheSameTableIsRefusedByBookius(t *testing.T) {
	ctx := context.Background()
	svc := newBookiusTables(t)
	if err := svc.EnsureTableBookingTypes(ctx, testVenueSpace); err != nil {
		t.Fatalf("EnsureTableBookingTypes: %v", err)
	}
	table := firstTableID(t)

	req := models4gametable.CreateBookingRequest{
		TableID: table, Date: "2026-09-07", StartTime: "19:00", EndTime: "22:00",
		PartySize: 4, OrganizerUserID: "user-ada", OrganizerName: "Ada",
	}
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

// Cancelling must free the table for the next player — the behaviour that made
// a GameTable-local booking store unsafe in the first place.
func TestCancelReservation_FreesTheTable(t *testing.T) {
	ctx := context.Background()
	svc := newBookiusTables(t)
	if err := svc.EnsureTableBookingTypes(ctx, testVenueSpace); err != nil {
		t.Fatalf("EnsureTableBookingTypes: %v", err)
	}
	table := firstTableID(t)
	req := models4gametable.CreateBookingRequest{
		TableID: table, Date: "2026-09-07", StartTime: "19:00", EndTime: "22:00",
		PartySize: 4, OrganizerUserID: "user-ada", OrganizerName: "Ada",
	}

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

// "My reservations" reads through Bookius by user, so a player sees their own
// bookings and not anybody else's.
func TestGetCustomerReservations_ReturnsOnlyThatPlayersLiveBookings(t *testing.T) {
	ctx := context.Background()
	svc := newBookiusTables(t)
	if err := svc.EnsureTableBookingTypes(ctx, testVenueSpace); err != nil {
		t.Fatalf("EnsureTableBookingTypes: %v", err)
	}
	table := firstTableID(t)

	mine, err := svc.CreateReservation(ctx, testVenueSpace, models4gametable.CreateBookingRequest{
		TableID: table, Date: "2026-09-07", StartTime: "19:00", EndTime: "22:00",
		PartySize: 2, OrganizerUserID: "user-ada", OrganizerName: "Ada",
	})
	if err != nil {
		t.Fatalf("CreateReservation (mine): %v", err)
	}
	if _, err = svc.CreateReservation(ctx, testVenueSpace, models4gametable.CreateBookingRequest{
		TableID: table, Date: "2026-09-08", StartTime: "19:00", EndTime: "22:00",
		PartySize: 2, OrganizerUserID: "user-grace", OrganizerName: "Grace",
	}); err != nil {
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

	_, err := svc.CreateReservation(ctx, testVenueSpace, models4gametable.CreateBookingRequest{
		TableID: "table-that-does-not-exist", Date: "2026-09-07",
		StartTime: "19:00", EndTime: "22:00", PartySize: 2,
		OrganizerUserID: "user-ada", OrganizerName: "Ada",
	})
	if err == nil {
		t.Error("CreateReservation accepted an unprovisioned table")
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
