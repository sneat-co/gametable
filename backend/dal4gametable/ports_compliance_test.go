package dal4gametable_test

import (
	"testing"

	"github.com/sneat-co/gametable/backend/dal4gametable"
	"github.com/sneat-co/gametable/backend/ports4gametable"
)

// The dalgo repository must be substitutable for the in-memory one wherever
// the port is consumed; otherwise the production wiring cannot swap.
func TestTelegramBotRepository_SatisfiesThePort(t *testing.T) {
	var _ ports4gametable.TelegramBotRepository = dal4gametable.NewTelegramBotRepositoryWithProvider(nil)
}
