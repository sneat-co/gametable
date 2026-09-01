package dal4gametable_test

import (
	"context"
	"testing"

	"github.com/sneat-co/gametable/backend/dal4gametable"
	"github.com/sneat-co/sneat-go-core/coretypes"
	"github.com/sneat-co/sneat-go-core/sneatcoretesting"
)

const gatheringSpace = coretypes.SpaceID("the-gathering")

// Favourites used to live in a process-local map, so a player's favourite
// tables vanished on instance recycle. Reading back through a separate
// repository value proves they are in the database.
func TestCustomerPreferenceRepository_FavouritesSurviveANewRepositoryValue(t *testing.T) {
	ctx := context.Background()
	db := sneatcoretesting.NewMemoryDB()

	isFav, err := dal4gametable.NewCustomerPreferenceRepository(db).
		ToggleFavouriteTable(ctx, gatheringSpace, "user-1", "table-3")
	if err != nil {
		t.Fatalf("ToggleFavouriteTable: %v", err)
	}
	if !isFav {
		t.Error("first toggle should mark the table as a favourite")
	}

	got, err := dal4gametable.NewCustomerPreferenceRepository(db).
		GetCustomerPreferences(ctx, gatheringSpace, "user-1")
	if err != nil {
		t.Fatalf("GetCustomerPreferences: %v", err)
	}
	if got == nil {
		t.Fatal("GetCustomerPreferences returned nil")
	}
	if len(got.FavouriteTableIDs) != 1 || got.FavouriteTableIDs[0] != "table-3" {
		t.Errorf("FavouriteTableIDs = %v, want [table-3]", got.FavouriteTableIDs)
	}
}

// Toggling the same table twice removes it — the second call reports false.
func TestCustomerPreferenceRepository_ToggleTwiceRemovesTheFavourite(t *testing.T) {
	ctx := context.Background()
	repo := dal4gametable.NewCustomerPreferenceRepository(sneatcoretesting.NewMemoryDB())

	if _, err := repo.ToggleFavouriteTable(ctx, gatheringSpace, "user-1", "table-3"); err != nil {
		t.Fatalf("first toggle: %v", err)
	}
	isFav, err := repo.ToggleFavouriteTable(ctx, gatheringSpace, "user-1", "table-3")
	if err != nil {
		t.Fatalf("second toggle: %v", err)
	}
	if isFav {
		t.Error("second toggle should un-favourite the table")
	}

	got, err := repo.GetCustomerPreferences(ctx, gatheringSpace, "user-1")
	if err != nil {
		t.Fatalf("GetCustomerPreferences: %v", err)
	}
	if len(got.FavouriteTableIDs) != 0 {
		t.Errorf("FavouriteTableIDs = %v, want empty", got.FavouriteTableIDs)
	}
}

// A player with no saved preferences is not an error and not a nil record:
// callers render an empty favourites list straight from it.
func TestCustomerPreferenceRepository_UnknownUserGetsAnEmptyRecord(t *testing.T) {
	repo := dal4gametable.NewCustomerPreferenceRepository(sneatcoretesting.NewMemoryDB())

	got, err := repo.GetCustomerPreferences(context.Background(), gatheringSpace, "never-seen")
	if err != nil {
		t.Fatalf("GetCustomerPreferences: %v", err)
	}
	if got == nil {
		t.Fatal("want an empty record, got nil")
	}
	if got.UserID != "never-seen" || got.SpaceID != gatheringSpace {
		t.Errorf("record identity = (%q, %q), want (never-seen, the-gathering)", got.UserID, got.SpaceID)
	}
	if len(got.FavouriteTableIDs) != 0 {
		t.Errorf("FavouriteTableIDs = %v, want empty", got.FavouriteTableIDs)
	}
}

// Favourites are per venue: the same player at another venue is a separate
// record, so a key collision across Spaces would show up here.
func TestCustomerPreferenceRepository_FavouritesAreScopedPerVenue(t *testing.T) {
	ctx := context.Background()
	repo := dal4gametable.NewCustomerPreferenceRepository(sneatcoretesting.NewMemoryDB())

	if _, err := repo.ToggleFavouriteTable(ctx, gatheringSpace, "user-1", "table-3"); err != nil {
		t.Fatalf("toggle: %v", err)
	}

	got, err := repo.GetCustomerPreferences(ctx, coretypes.SpaceID("trading-post"), "user-1")
	if err != nil {
		t.Fatalf("GetCustomerPreferences: %v", err)
	}
	if len(got.FavouriteTableIDs) != 0 {
		t.Errorf("favourites leaked across venues: %v", got.FavouriteTableIDs)
	}
}
