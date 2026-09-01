package dal4gametable_test

import (
	"context"
	"testing"
	"time"

	"github.com/sneat-co/gametable/backend/dal4gametable"
	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/sneat-go-core/coretypes"
	"github.com/sneat-co/sneat-go-core/sneatcoretesting"
)

// The production bug this repository exists to fix: venue bot connections used
// to live in a process-local map, so every Cloud Run instance recycle silently
// dropped them. Reading back through a *separate* repository value over the
// same database is what proves the settings are in the database rather than in
// one repository's memory.
func TestTelegramBotRepository_BotSettingsSurviveANewRepositoryValue(t *testing.T) {
	ctx := context.Background()
	db := sneatcoretesting.NewMemoryDB()
	const spaceID = coretypes.SpaceID("the-gathering")

	settings := models4gametable.TelegramBotSettings{
		SpaceID:        spaceID,
		BotID:          7788,
		Username:       "TheGatheringBot",
		DisplayName:    "The Gathering",
		EncryptedToken: "enc:token",
		Status:         models4gametable.BotStatusActive,
		ConnectedAt:    time.Date(2026, 9, 1, 10, 0, 0, 0, time.UTC),
	}
	if err := dal4gametable.NewTelegramBotRepository(db).SaveBotSettings(ctx, settings); err != nil {
		t.Fatalf("SaveBotSettings: %v", err)
	}

	// A brand-new repository value, as a fresh instance would build.
	got, err := dal4gametable.NewTelegramBotRepository(db).GetBotSettings(ctx, spaceID)
	if err != nil {
		t.Fatalf("GetBotSettings: %v", err)
	}
	if got == nil {
		t.Fatal("GetBotSettings returned nil — the bot connection did not survive")
	}
	if got.Username != settings.Username {
		t.Errorf("Username = %q, want %q", got.Username, settings.Username)
	}
	if got.BotID != settings.BotID {
		t.Errorf("BotID = %d, want %d", got.BotID, settings.BotID)
	}
	if got.EncryptedToken != settings.EncryptedToken {
		t.Errorf("EncryptedToken = %q, want %q", got.EncryptedToken, settings.EncryptedToken)
	}
	if got.Status != models4gametable.BotStatusActive {
		t.Errorf("Status = %q, want %q", got.Status, models4gametable.BotStatusActive)
	}
}
