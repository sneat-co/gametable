package ports4gametable

import (
	"context"

	"github.com/sneat-co/calendarius/backend/dto4calendarius"
	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/sneat-go-core/coretypes"
)

// HappeningCreator defines the port for creating Calendarius Happenings.
// Concrete implementations delegate to facade4calendarius.CreateHappening.
type HappeningCreator interface {
	CreateHappening(ctx context.Context, actorUserID string, req dto4calendarius.CreateHappeningRequest) (happeningID string, err error)
}

// TableAssetWriter defines the port for persisting physical table assets into Assetus.
type TableAssetWriter interface {
	WriteTableAsset(ctx context.Context, spaceID coretypes.SpaceID, table models4gametable.TableAssetSpec) error
}

// GameAssetWriter defines the port for persisting board game library items into Assetus.
type GameAssetWriter interface {
	WriteGameAsset(ctx context.Context, spaceID coretypes.SpaceID, game models4gametable.GameAssetSpec) error
}

// CustomerPreferenceRepository defines persistence for a player's per-venue
// preferences.
//
// Favourites are GameTable's own data and are stored here. Bookings are not:
// they belong to Bookius as the capacity authority, which is why there is no
// booking repository port beside this one. A GameTable-local booking store
// could not refuse a double booking, so reintroducing one would reopen exactly
// the hole decision 0005 closed.
type CustomerPreferenceRepository interface {
	GetCustomerPreferences(ctx context.Context, spaceID coretypes.SpaceID, userID string) (*models4gametable.CustomerPreferenceRecord, error)
	ToggleFavouriteTable(ctx context.Context, spaceID coretypes.SpaceID, userID string, tableID string) (isFavourite bool, err error)
}

// TelegramBotRepository defines persistence for venue Telegram bot integrations.
type TelegramBotRepository interface {
	SaveBotSettings(ctx context.Context, settings models4gametable.TelegramBotSettings) error
	GetBotSettings(ctx context.Context, spaceID coretypes.SpaceID) (*models4gametable.TelegramBotSettings, error)
	GetBotByBotID(ctx context.Context, botID int64) (*models4gametable.TelegramBotSettings, error)
	ListActiveBots(ctx context.Context) ([]models4gametable.TelegramBotSettings, error)
}
