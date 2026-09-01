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

// TableBookingRepository defines persistence for venue table bookings and customer preferences.
type TableBookingRepository interface {
	CreateBooking(ctx context.Context, booking models4gametable.TableBookingRecord) error
	GetBooking(ctx context.Context, spaceID coretypes.SpaceID, bookingID string) (*models4gametable.TableBookingRecord, error)
	GetBookingByInviteToken(ctx context.Context, token string) (*models4gametable.TableBookingRecord, error)
	ListBookingsForDate(ctx context.Context, spaceID coretypes.SpaceID, date string) ([]models4gametable.TableBookingRecord, error)
	ListBookingsForTableAndDate(ctx context.Context, spaceID coretypes.SpaceID, tableID string, date string) ([]models4gametable.TableBookingRecord, error)
	ListCustomerBookings(ctx context.Context, spaceID coretypes.SpaceID, userID string) ([]models4gametable.TableBookingRecord, error)
	UpdateBookingStatus(ctx context.Context, spaceID coretypes.SpaceID, bookingID string, status models4gametable.BookingStatus) error
	SaveRSVP(ctx context.Context, spaceID coretypes.SpaceID, bookingID string, rsvp models4gametable.RSVPEntry) error
}

// CustomerPreferenceRepository defines persistence for a player's per-venue
// preferences. Split out of TableBookingRepository because favourites are
// GameTable's own data and stay here, whereas bookings belong to Bookius as
// the capacity authority.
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
