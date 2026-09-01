package facade4gametable

import (
	"context"
	"testing"

	"github.com/sneat-co/gametable/backend/dal4gametable"
	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/sneat-go-core/coretypes"
	"github.com/sneat-co/sneat-go-core/sneatcoretesting"
)

// Favourites are GameTable's own data and must land in the durable
// preferences store, not in whatever transient store still backs bookings.
// Reading the record straight out of the dalgo repository is what proves the
// service routed the write there.
func TestTableBookingService_FavouritesArePersistedInThePreferencesStore(t *testing.T) {
	ctx := context.Background()
	db := sneatcoretesting.NewMemoryDB()
	spec := models4gametable.GetTheGatheringPilotSpec()
	prefs := dal4gametable.NewCustomerPreferenceRepository(db)

	svc := NewTableBookingService(
		dal4gametable.NewInMemoryRepository(),
		prefs,
		spec.Tables,
		spec.Happenings,
	)

	spaceID := coretypes.SpaceID("space-gathering-limerick")
	isFav, err := svc.ToggleFavouriteTable(ctx, spaceID, "user-1", "table-3")
	if err != nil {
		t.Fatalf("ToggleFavouriteTable: %v", err)
	}
	if !isFav {
		t.Error("first toggle should favourite the table")
	}

	stored, err := prefs.GetCustomerPreferences(ctx, spaceID, "user-1")
	if err != nil {
		t.Fatalf("reading the preferences store: %v", err)
	}
	if len(stored.FavouriteTableIDs) != 1 || stored.FavouriteTableIDs[0] != "table-3" {
		t.Errorf("preferences store holds %v, want [table-3] — the write did not reach it",
			stored.FavouriteTableIDs)
	}

	favs, err := svc.GetCustomerFavourites(ctx, spaceID, "user-1")
	if err != nil {
		t.Fatalf("GetCustomerFavourites: %v", err)
	}
	if len(favs) != 1 || favs[0] != "table-3" {
		t.Errorf("GetCustomerFavourites = %v, want [table-3]", favs)
	}
}
