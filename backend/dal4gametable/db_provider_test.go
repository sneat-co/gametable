package dal4gametable_test

import (
	"context"
	"testing"

	"github.com/dal-go/dalgo/dal"
	"github.com/sneat-co/gametable/backend/dal4gametable"
	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/sneat-go-core/coretypes"
	"github.com/sneat-co/sneat-go-core/sneatcoretesting"
)

// The extension is constructed at process init, when facade.GetSneatDB has not
// been initialised yet — that is the original reason venue bot settings ended
// up in a process-local map. So the repository must accept a *provider* and
// call it per request, never at construction time.
func TestTelegramBotRepository_ResolvesTheDatabaseLazilyNotAtConstruction(t *testing.T) {
	calls := 0
	db := sneatcoretesting.NewMemoryDB()
	provider := func(context.Context) (dal.DB, error) {
		calls++
		return db, nil
	}

	repo := dal4gametable.NewTelegramBotRepositoryWithProvider(provider)
	if calls != 0 {
		t.Fatalf("constructing the repository resolved the database %d time(s); it must not", calls)
	}

	err := repo.SaveBotSettings(context.Background(), models4gametable.TelegramBotSettings{
		SpaceID:  coretypes.SpaceID("the-gathering"),
		BotID:    7788,
		Username: "TheGatheringBot",
		Status:   models4gametable.BotStatusActive,
	})
	if err != nil {
		t.Fatalf("SaveBotSettings: %v", err)
	}
	if calls == 0 {
		t.Error("SaveBotSettings did not resolve the database through the provider")
	}
}

// Same requirement for the preferences store.
func TestCustomerPreferenceRepository_ResolvesTheDatabaseLazilyNotAtConstruction(t *testing.T) {
	calls := 0
	db := sneatcoretesting.NewMemoryDB()
	provider := func(context.Context) (dal.DB, error) {
		calls++
		return db, nil
	}

	repo := dal4gametable.NewCustomerPreferenceRepositoryWithProvider(provider)
	if calls != 0 {
		t.Fatalf("constructing the repository resolved the database %d time(s); it must not", calls)
	}

	if _, err := repo.ToggleFavouriteTable(context.Background(), gatheringSpace, "user-1", "table-3"); err != nil {
		t.Fatalf("ToggleFavouriteTable: %v", err)
	}
	if calls == 0 {
		t.Error("ToggleFavouriteTable did not resolve the database through the provider")
	}
}
