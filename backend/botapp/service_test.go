package botapp

import (
	"context"
	"testing"

	"github.com/dal-go/dalgo/dal"
	"github.com/sneat-co/gametable/backend/dal4gametable"
	"github.com/sneat-co/gametable/backend/facade4gametable"
	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/sneat-go-core/sneatcoretesting"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestFacadeVenueBotService(t *testing.T) {
	ctx := context.Background()
	db := sneatcoretesting.NewMemoryDB()
	provider := func(context.Context) (dal.DB, error) { return db, nil }
	spec := models4gametable.GetTheGatheringPilotSpec()

	bookings, err := facade4gametable.NewBookiusTableBookings(
		provider,
		dal4gametable.NewTableBookingTypeStoreWithProvider(provider),
		dal4gametable.NewCustomerPreferenceRepositoryWithProvider(provider),
		spec.Venue,
		spec.Tables,
		spec.Happenings,
	)
	require.NoError(t, err)

	svc := NewFacadeVenueBotService(
		spec.Venue,
		spec.Tables,
		spec.Games,
		spec.Happenings,
		bookings,
	)

	spaceID := spec.Venue.SpaceID

	// GetVenueSummary
	summary, err := svc.GetVenueSummary(ctx, spaceID)
	require.NoError(t, err)
	assert.Equal(t, spec.Venue.Title, summary.Title)

	// ListTables
	tables, err := svc.ListTables(ctx, spaceID)
	require.NoError(t, err)
	assert.Equal(t, len(spec.Tables), len(tables))

	// GetTable found
	tbl, err := svc.GetTable(ctx, spaceID, "t1")
	require.NoError(t, err)
	require.NotNil(t, tbl)
	assert.Equal(t, "t1", tbl.ID)

	// GetTable not found
	tblNotFound, err := svc.GetTable(ctx, spaceID, "non-existent")
	require.NoError(t, err)
	assert.Nil(t, tblNotFound)

	// ListHappenings
	happenings, err := svc.ListHappenings(ctx, spaceID)
	require.NoError(t, err)
	assert.Equal(t, len(spec.Happenings), len(happenings))

	// ListGames
	games, err := svc.ListGames(ctx, spaceID)
	require.NoError(t, err)
	assert.Equal(t, len(spec.Games), len(games))

	// GetCustomerFavourites and ToggleFavouriteTable
	userID := "usr-test-1"
	favs, err := svc.GetCustomerFavourites(ctx, spaceID, userID)
	require.NoError(t, err)
	assert.Empty(t, favs)

	isFav, err := svc.ToggleFavouriteTable(ctx, spaceID, userID, "t1")
	require.NoError(t, err)
	assert.True(t, isFav)

	favs, err = svc.GetCustomerFavourites(ctx, spaceID, userID)
	require.NoError(t, err)
	assert.Contains(t, favs, "t1")

	// GetTableAvailability
	// Tuesday (2026-09-08) is bookable
	avail, err := svc.GetTableAvailability(ctx, spaceID, "t1", "2026-09-08")
	require.NoError(t, err)
	assert.NotNil(t, avail)

	// FindAvailableTables
	availTables, err := svc.FindAvailableTables(ctx, spaceID, userID, "2026-09-08", 4, "18:00", "21:00")
	require.NoError(t, err)
	assert.NotEmpty(t, availTables)

	// CreateReservation
	req := models4gametable.CreateBookingRequest{
		TableID:         "t1",
		Date:            "2026-09-08",
		StartTime:       "18:00",
		EndTime:         "21:00",
		PartySize:       4,
		OrganizerUserID: userID,
		OrganizerName:   "Alice",
	}
	booking, err := svc.CreateReservation(ctx, spaceID, req)
	require.NoError(t, err)
	require.NotNil(t, booking)
	assert.NotEmpty(t, booking.ID)

	// GetCustomerReservations
	resList, err := svc.GetCustomerReservations(ctx, spaceID, userID)
	require.NoError(t, err)
	assert.Len(t, resList, 1)

	// CancelReservation
	err = svc.CancelReservation(ctx, spaceID, booking.ID, userID)
	require.NoError(t, err)

	// Now reservations should be empty or cancelled
	resListAfter, err := svc.GetCustomerReservations(ctx, spaceID, userID)
	require.NoError(t, err)
	assert.Empty(t, resListAfter)
}
