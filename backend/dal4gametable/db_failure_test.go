package dal4gametable_test

import (
	"context"
	"errors"
	"testing"

	"github.com/dal-go/dalgo/dal"
	"github.com/sneat-co/gametable/backend/dal4gametable"
	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/sneat-go-core/coretypes"
	"github.com/sneat-co/sneat-go-core/sneatcoretesting"
)

var errNoDB = errors.New("database unavailable")

func failingProvider(context.Context) (dal.DB, error) { return nil, errNoDB }

// A database outage must surface to the caller. Silently reporting "no bot
// connected" would make a venue's bot look deliberately disconnected and send
// an operator hunting for a problem that is not theirs.
func TestTelegramBotRepository_PropagatesADatabaseFailure(t *testing.T) {
	repo := dal4gametable.NewTelegramBotRepositoryWithProvider(failingProvider)
	ctx := context.Background()

	if _, err := repo.GetBotSettings(ctx, coretypes.SpaceID("the-gathering")); !errors.Is(err, errNoDB) {
		t.Errorf("GetBotSettings error = %v, want %v", err, errNoDB)
	}
	if _, err := repo.GetBotByBotID(ctx, 7788); !errors.Is(err, errNoDB) {
		t.Errorf("GetBotByBotID error = %v, want %v", err, errNoDB)
	}
	if _, err := repo.ListActiveBots(ctx); !errors.Is(err, errNoDB) {
		t.Errorf("ListActiveBots error = %v, want %v", err, errNoDB)
	}
	err := repo.SaveBotSettings(ctx, models4gametable.TelegramBotSettings{
		SpaceID: coretypes.SpaceID("the-gathering"), BotID: 7788, Username: "b",
	})
	if !errors.Is(err, errNoDB) {
		t.Errorf("SaveBotSettings error = %v, want %v", err, errNoDB)
	}
}

func TestCustomerPreferenceRepository_PropagatesADatabaseFailure(t *testing.T) {
	repo := dal4gametable.NewCustomerPreferenceRepositoryWithProvider(failingProvider)
	ctx := context.Background()

	if _, err := repo.GetCustomerPreferences(ctx, gatheringSpace, "user-1"); !errors.Is(err, errNoDB) {
		t.Errorf("GetCustomerPreferences error = %v, want %v", err, errNoDB)
	}
	if _, err := repo.ToggleFavouriteTable(ctx, gatheringSpace, "user-1", "table-3"); !errors.Is(err, errNoDB) {
		t.Errorf("ToggleFavouriteTable error = %v, want %v", err, errNoDB)
	}
}

// An invalid record must be rejected before it reaches the database: a bot
// row with no username or bot id can never be routed to, and once written it
// would sit there looking like a real connection.
func TestTelegramBotRepository_RejectsInvalidSettingsWithoutWriting(t *testing.T) {
	db := sneatcoretesting.NewMemoryDB()
	repo := dal4gametable.NewTelegramBotRepository(db)
	ctx := context.Background()

	err := repo.SaveBotSettings(ctx, models4gametable.TelegramBotSettings{
		SpaceID: coretypes.SpaceID("the-gathering"), // no BotID, no Username
	})
	if err == nil {
		t.Fatal("SaveBotSettings accepted a record with no bot id or username")
	}

	got, getErr := repo.GetBotSettings(ctx, coretypes.SpaceID("the-gathering"))
	if getErr != nil {
		t.Fatalf("GetBotSettings: %v", getErr)
	}
	if got != nil {
		t.Errorf("an invalid record was written anyway: %+v", got)
	}
}
