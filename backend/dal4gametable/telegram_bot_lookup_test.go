package dal4gametable_test

import (
	"context"
	"testing"

	"github.com/sneat-co/gametable/backend/dal4gametable"
	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/sneat-go-core/coretypes"
	"github.com/sneat-co/sneat-go-core/sneatcoretesting"
)

func saveBot(t *testing.T, repo *dal4gametable.TelegramBotRepository, spaceID string, botID int64, status models4gametable.BotStatus) {
	t.Helper()
	err := repo.SaveBotSettings(context.Background(), models4gametable.TelegramBotSettings{
		SpaceID:  coretypes.SpaceID(spaceID),
		BotID:    botID,
		Username: spaceID + "Bot",
		Status:   status,
	})
	if err != nil {
		t.Fatalf("SaveBotSettings(%s): %v", spaceID, err)
	}
}

// Telegram webhooks arrive keyed by bot id, not by Space: this is the lookup
// that routes an inbound update to the right venue.
func TestTelegramBotRepository_GetBotByBotIDFindsTheOwningVenue(t *testing.T) {
	repo := dal4gametable.NewTelegramBotRepository(sneatcoretesting.NewMemoryDB())
	saveBot(t, repo, "the-gathering", 7788, models4gametable.BotStatusActive)
	saveBot(t, repo, "trading-post", 9900, models4gametable.BotStatusActive)

	got, err := repo.GetBotByBotID(context.Background(), 9900)
	if err != nil {
		t.Fatalf("GetBotByBotID: %v", err)
	}
	if got == nil {
		t.Fatal("GetBotByBotID returned nil for a registered bot id")
	}
	if got.SpaceID != coretypes.SpaceID("trading-post") {
		t.Errorf("SpaceID = %q, want %q", got.SpaceID, "trading-post")
	}
}

func TestTelegramBotRepository_GetBotByBotIDReturnsNilForUnknownBot(t *testing.T) {
	repo := dal4gametable.NewTelegramBotRepository(sneatcoretesting.NewMemoryDB())
	saveBot(t, repo, "the-gathering", 7788, models4gametable.BotStatusActive)

	got, err := repo.GetBotByBotID(context.Background(), 1234)
	if err != nil {
		t.Fatalf("GetBotByBotID should not error for an unknown bot, got: %v", err)
	}
	if got != nil {
		t.Errorf("GetBotByBotID = %+v, want nil", got)
	}
}

// Only active bots should receive broadcasts — a disabled or errored connection
// must not be dialled.
func TestTelegramBotRepository_ListActiveBotsExcludesInactive(t *testing.T) {
	repo := dal4gametable.NewTelegramBotRepository(sneatcoretesting.NewMemoryDB())
	saveBot(t, repo, "the-gathering", 7788, models4gametable.BotStatusActive)
	saveBot(t, repo, "trading-post", 9900, models4gametable.BotStatusDisabled)

	got, err := repo.ListActiveBots(context.Background())
	if err != nil {
		t.Fatalf("ListActiveBots: %v", err)
	}
	if len(got) != 1 {
		t.Fatalf("ListActiveBots returned %d bots, want 1: %+v", len(got), got)
	}
	if got[0].SpaceID != coretypes.SpaceID("the-gathering") {
		t.Errorf("SpaceID = %q, want %q", got[0].SpaceID, "the-gathering")
	}
}
