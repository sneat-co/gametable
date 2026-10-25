package dal4gametable

import (
	"github.com/dal-go/record"
	"github.com/sneat-co/gametable/backend/const4gametable"
	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/sneat-go-core/coretypes"
)

// TelegramBotEntry is a venue's Telegram bot settings with its dalgo key.
type TelegramBotEntry = record.DataWithID[string, *models4gametable.TelegramBotSettings]

// NewTelegramBotKey builds the global extension key ext/gametable/telegramBots/{spaceID}.
func NewTelegramBotKey(spaceID coretypes.SpaceID) *record.Key {
	return record.NewKeyWithParentAndID(gametableKey(), const4gametable.TelegramBotsCollection, string(spaceID))
}

// NewTelegramBotEntry builds an empty bot-settings entry for the given Space.
func NewTelegramBotEntry(spaceID coretypes.SpaceID) (entry TelegramBotEntry) {
	key := NewTelegramBotKey(spaceID)
	entry.ID = string(spaceID)
	entry.FullID = string(spaceID)
	entry.Key = key
	entry.Data = new(models4gametable.TelegramBotSettings)
	entry.Record = record.NewRecordWithData(key, entry.Data)
	return
}
