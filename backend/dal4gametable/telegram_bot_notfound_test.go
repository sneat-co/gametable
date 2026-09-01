package dal4gametable_test

import (
	"context"
	"testing"

	"github.com/sneat-co/gametable/backend/dal4gametable"
	"github.com/sneat-co/sneat-go-core/coretypes"
	"github.com/sneat-co/sneat-go-core/sneatcoretesting"
)

// A venue that has never connected a bot is not an error condition: callers
// branch on a nil result. This preserves the contract the in-memory
// implementation had, so the swap is invisible to facade4gametable.
func TestTelegramBotRepository_GetBotSettingsReturnsNilForUnknownSpace(t *testing.T) {
	repo := dal4gametable.NewTelegramBotRepository(sneatcoretesting.NewMemoryDB())

	got, err := repo.GetBotSettings(context.Background(), coretypes.SpaceID("never-connected"))
	if err != nil {
		t.Fatalf("GetBotSettings should not error for an unknown space, got: %v", err)
	}
	if got != nil {
		t.Errorf("GetBotSettings = %+v, want nil", got)
	}
}
