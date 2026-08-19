package botapp

import (
	"context"

	"github.com/sneat-co/gametable/backend/facade4gametable"
	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/sneat-go-core/coretypes"
)

// VenueBotService defines the contract that the Telegram bot delivery layer in sneat-bots consumes.
type VenueBotService interface {
	GetVenueSummary(ctx context.Context, spaceID coretypes.SpaceID) (*models4gametable.VenueSpaceSpec, error)
	ListTables(ctx context.Context, spaceID coretypes.SpaceID) ([]models4gametable.TableAssetSpec, error)
	GetTable(ctx context.Context, spaceID coretypes.SpaceID, tableID string) (*models4gametable.TableAssetSpec, error)
	GetTableAvailability(ctx context.Context, spaceID coretypes.SpaceID, tableID string, date string) (*models4gametable.TableAvailabilityView, error)
	FindAvailableTables(ctx context.Context, spaceID coretypes.SpaceID, userID string, date string, partySize int, startTime, endTime string) ([]models4gametable.TableAssetSpec, error)
	CreateReservation(ctx context.Context, spaceID coretypes.SpaceID, req models4gametable.CreateBookingRequest) (*models4gametable.TableBookingRecord, error)
	GetBooking(ctx context.Context, spaceID coretypes.SpaceID, bookingID string) (*models4gametable.TableBookingRecord, error)
	GetBookingByInviteToken(ctx context.Context, token string) (*models4gametable.TableBookingRecord, error)
	CancelReservation(ctx context.Context, spaceID coretypes.SpaceID, bookingID string, actorUserID string) error
	RSVPToReservation(ctx context.Context, spaceID coretypes.SpaceID, bookingID string, userID string, displayName string, status models4gametable.RSVPStatus) (*models4gametable.TableBookingRecord, error)
	GetCustomerReservations(ctx context.Context, spaceID coretypes.SpaceID, userID string) ([]models4gametable.TableBookingRecord, error)
	GetCustomerFavourites(ctx context.Context, spaceID coretypes.SpaceID, userID string) ([]string, error)
	ToggleFavouriteTable(ctx context.Context, spaceID coretypes.SpaceID, userID string, tableID string) (bool, error)
	ListHappenings(ctx context.Context, spaceID coretypes.SpaceID) ([]models4gametable.GamingHappeningSpec, error)
	ListGames(ctx context.Context, spaceID coretypes.SpaceID) ([]models4gametable.GameAssetSpec, error)
}

// FacadeVenueBotService adapts Facade + TableBookingService to VenueBotService.
type FacadeVenueBotService struct {
	venueSpec      models4gametable.VenueSpaceSpec
	tables         []models4gametable.TableAssetSpec
	games          []models4gametable.GameAssetSpec
	happenings     []models4gametable.GamingHappeningSpec
	bookingService *facade4gametable.TableBookingService
}

func NewFacadeVenueBotService(
	venueSpec models4gametable.VenueSpaceSpec,
	tables []models4gametable.TableAssetSpec,
	games []models4gametable.GameAssetSpec,
	happenings []models4gametable.GamingHappeningSpec,
	bookingService *facade4gametable.TableBookingService,
) *FacadeVenueBotService {
	return &FacadeVenueBotService{
		venueSpec:      venueSpec,
		tables:         tables,
		games:          games,
		happenings:     happenings,
		bookingService: bookingService,
	}
}

var _ VenueBotService = (*FacadeVenueBotService)(nil)

func (s *FacadeVenueBotService) GetVenueSummary(_ context.Context, _ coretypes.SpaceID) (*models4gametable.VenueSpaceSpec, error) {
	copy := s.venueSpec
	return &copy, nil
}

func (s *FacadeVenueBotService) ListTables(_ context.Context, _ coretypes.SpaceID) ([]models4gametable.TableAssetSpec, error) {
	return s.tables, nil
}

func (s *FacadeVenueBotService) GetTable(_ context.Context, _ coretypes.SpaceID, tableID string) (*models4gametable.TableAssetSpec, error) {
	for _, t := range s.tables {
		if t.ID == tableID {
			copy := t
			return &copy, nil
		}
	}
	return nil, nil
}

func (s *FacadeVenueBotService) GetTableAvailability(ctx context.Context, spaceID coretypes.SpaceID, tableID string, date string) (*models4gametable.TableAvailabilityView, error) {
	return s.bookingService.GetTableAvailability(ctx, spaceID, tableID, date)
}

func (s *FacadeVenueBotService) FindAvailableTables(ctx context.Context, spaceID coretypes.SpaceID, userID string, date string, partySize int, startTime, endTime string) ([]models4gametable.TableAssetSpec, error) {
	return s.bookingService.FindAvailableTables(ctx, spaceID, userID, date, partySize, startTime, endTime)
}

func (s *FacadeVenueBotService) CreateReservation(ctx context.Context, spaceID coretypes.SpaceID, req models4gametable.CreateBookingRequest) (*models4gametable.TableBookingRecord, error) {
	return s.bookingService.CreateReservation(ctx, spaceID, req)
}

func (s *FacadeVenueBotService) GetBooking(_ context.Context, _ coretypes.SpaceID, _ string) (*models4gametable.TableBookingRecord, error) {
	return nil, nil
}

func (s *FacadeVenueBotService) GetBookingByInviteToken(_ context.Context, _ string) (*models4gametable.TableBookingRecord, error) {
	return nil, nil
}

func (s *FacadeVenueBotService) CancelReservation(ctx context.Context, spaceID coretypes.SpaceID, bookingID string, actorUserID string) error {
	return s.bookingService.CancelReservation(ctx, spaceID, bookingID, actorUserID)
}

func (s *FacadeVenueBotService) RSVPToReservation(ctx context.Context, spaceID coretypes.SpaceID, bookingID string, userID string, displayName string, status models4gametable.RSVPStatus) (*models4gametable.TableBookingRecord, error) {
	return s.bookingService.RSVPToReservation(ctx, spaceID, bookingID, userID, displayName, status)
}

func (s *FacadeVenueBotService) GetCustomerReservations(ctx context.Context, spaceID coretypes.SpaceID, userID string) ([]models4gametable.TableBookingRecord, error) {
	return s.bookingService.GetCustomerReservations(ctx, spaceID, userID)
}

func (s *FacadeVenueBotService) GetCustomerFavourites(ctx context.Context, spaceID coretypes.SpaceID, userID string) ([]string, error) {
	return s.bookingService.GetCustomerFavourites(ctx, spaceID, userID)
}

func (s *FacadeVenueBotService) ToggleFavouriteTable(ctx context.Context, spaceID coretypes.SpaceID, userID string, tableID string) (bool, error) {
	return s.bookingService.ToggleFavouriteTable(ctx, spaceID, userID, tableID)
}

func (s *FacadeVenueBotService) ListHappenings(_ context.Context, _ coretypes.SpaceID) ([]models4gametable.GamingHappeningSpec, error) {
	return s.happenings, nil
}

func (s *FacadeVenueBotService) ListGames(_ context.Context, _ coretypes.SpaceID) ([]models4gametable.GameAssetSpec, error) {
	return s.games, nil
}
