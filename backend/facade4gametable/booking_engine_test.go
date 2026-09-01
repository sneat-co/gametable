package facade4gametable

import (
	"context"
	"sync"
	"testing"

	"github.com/sneat-co/gametable/backend/dal4gametable"
	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/sneat-go-core/coretypes"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestTableBookingService_AvailabilityAndBooking(t *testing.T) {
	ctx := context.Background()
	repo := dal4gametable.NewInMemoryRepository()
	spaceID := coretypes.SpaceID("space-gathering-limerick")

	spec := models4gametable.GetTheGatheringPilotSpec()
	bookingService := NewTableBookingService(repo, repo, spec.Tables, spec.Happenings)

	date := "2026-08-24" // Monday

	// Step 1: Check Table 1 availability on Monday
	// Monday Night Boardgames runs 18:00 - 23:00 on Tables 1-6.
	// Slot 18:00 - 21:00 and 21:00 - 23:30 should be EventAllocated!
	avail, err := bookingService.GetTableAvailability(ctx, spaceID, "t1", date)
	require.NoError(t, err)
	assert.Equal(t, "t1", avail.TableID)
	assert.Equal(t, "Table 1 (Front Window)", avail.TableName)

	foundEventAlloc := false
	for _, sl := range avail.Slots {
		if sl.StartTime == "18:00" {
			assert.Equal(t, models4gametable.SlotEventAllocated, sl.Status)
			assert.Contains(t, sl.Reason, "Monday Board Games")
			foundEventAlloc = true
		}
	}
	assert.True(t, foundEventAlloc, "expected Monday board games allocation")

	// Step 2: Book an available afternoon slot on Table 1 (12:00 - 15:00)
	bookingReq := models4gametable.CreateBookingRequest{
		TableID:         "t1",
		Date:            date,
		StartTime:       "12:00",
		EndTime:         "15:00",
		PartySize:       4,
		OrganizerUserID: "user_alex",
		OrganizerName:   "Alex T",
		Notes:           "Terraforming Mars session",
	}

	booking, err := bookingService.CreateReservation(ctx, spaceID, bookingReq)
	require.NoError(t, err)
	assert.NotEmpty(t, booking.ID)
	assert.NotEmpty(t, booking.InvitationToken)
	assert.Equal(t, models4gametable.BookingStatusConfirmed, booking.Status)
	assert.Equal(t, models4gametable.RSVPGoing, booking.RSVPs["user_alex"].Status)

	// Step 3: Verify the slot now reports as booked
	availAfter, err := bookingService.GetTableAvailability(ctx, spaceID, "t1", date)
	require.NoError(t, err)
	for _, sl := range availAfter.Slots {
		if sl.StartTime == "12:00" {
			assert.Equal(t, models4gametable.SlotBooked, sl.Status)
			assert.Contains(t, sl.Reason, "Alex T")
		}
	}

	// Step 4: Concurrency & Double-Booking Protection
	// Trying to book the exact same slot should fail immediately
	duplicateReq := bookingReq
	duplicateReq.OrganizerUserID = "user_bob"
	duplicateReq.OrganizerName = "Bob"
	_, err = bookingService.CreateReservation(ctx, spaceID, duplicateReq)
	assert.Error(t, err, "expected error booking already reserved slot")
	assert.Contains(t, err.Error(), "slot is no longer available")

	// Step 5: Guest RSVP flow
	rsvpRecord, err := bookingService.RSVPToReservation(ctx, spaceID, booking.ID, "user_carol", "Carol", models4gametable.RSVPGoing)
	require.NoError(t, err)
	assert.Equal(t, models4gametable.RSVPGoing, rsvpRecord.RSVPs["user_carol"].Status)

	// Step 6: User Favourite Tables
	isFav, err := bookingService.ToggleFavouriteTable(ctx, spaceID, "user_alex", "t1")
	require.NoError(t, err)
	assert.True(t, isFav)

	favs, err := bookingService.GetCustomerFavourites(ctx, spaceID, "user_alex")
	require.NoError(t, err)
	assert.Contains(t, favs, "t1")

	// Favourites should sort first in FindAvailableTables
	availableTables, err := bookingService.FindAvailableTables(ctx, spaceID, "user_alex", date, 4, "15:00", "18:00")
	require.NoError(t, err)
	require.NotEmpty(t, availableTables)
	assert.Equal(t, "t1", availableTables[0].ID, "favourite table should be sorted first")

	// Step 7: Cancel Reservation
	err = bookingService.CancelReservation(ctx, spaceID, booking.ID, "user_alex")
	require.NoError(t, err)

	// Non-organizer cancel attempt should be rejected
	err = bookingService.CancelReservation(ctx, spaceID, booking.ID, "user_intruder")
	assert.Error(t, err)
}

func TestTableBookingService_ConcurrentRaceCondition(t *testing.T) {
	ctx := context.Background()
	repo := dal4gametable.NewInMemoryRepository()
	spaceID := coretypes.SpaceID("space-gathering-limerick")

	spec := models4gametable.GetTheGatheringPilotSpec()
	bookingService := NewTableBookingService(repo, repo, spec.Tables, spec.Happenings)

	date := "2026-08-25" // Tuesday
	numGoroutines := 10

	var wg sync.WaitGroup
	successCount := 0
	var mu sync.Mutex

	for i := 0; i < numGoroutines; i++ {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			req := models4gametable.CreateBookingRequest{
				TableID:         "t1",
				Date:            date,
				StartTime:       "12:00",
				EndTime:         "15:00",
				PartySize:       2,
				OrganizerUserID: "user_concurrent",
				OrganizerName:   "Concurrent User",
			}
			_, err := bookingService.CreateReservation(ctx, spaceID, req)
			if err == nil {
				mu.Lock()
				successCount++
				mu.Unlock()
			}
		}(i)
	}

	wg.Wait()

	// Exactly ONE booking must succeed for this exclusive slot!
	assert.Equal(t, 1, successCount, "exactly one concurrent booking must succeed for an exclusive slot")
}
