package dal4gametable

import (
	"context"
	"fmt"
	"sync"
	"time"

	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/gametable/backend/ports4gametable"
	"github.com/sneat-co/sneat-go-core/coretypes"
)

// InMemoryRepository provides thread-safe in-memory storage for bookings, preferences, and bot settings.
type InMemoryRepository struct {
	mu          sync.RWMutex
	bookings    map[string]models4gametable.TableBookingRecord       // key: spaceID + ":" + bookingID
	byInvite    map[string]string                                    // key: inviteToken -> bookingKey
	preferences map[string]models4gametable.CustomerPreferenceRecord // key: spaceID + ":" + userID
	botSettings map[coretypes.SpaceID]models4gametable.TelegramBotSettings
	byBotID     map[int64]coretypes.SpaceID
}

func NewInMemoryRepository() *InMemoryRepository {
	return &InMemoryRepository{
		bookings:    make(map[string]models4gametable.TableBookingRecord),
		byInvite:    make(map[string]string),
		preferences: make(map[string]models4gametable.CustomerPreferenceRecord),
		botSettings: make(map[coretypes.SpaceID]models4gametable.TelegramBotSettings),
		byBotID:     make(map[int64]coretypes.SpaceID),
	}
}

var _ ports4gametable.TableBookingRepository = (*InMemoryRepository)(nil)
var _ ports4gametable.TelegramBotRepository = (*InMemoryRepository)(nil)

func bookingKey(spaceID coretypes.SpaceID, bookingID string) string {
	return fmt.Sprintf("%s:%s", spaceID, bookingID)
}

func prefKey(spaceID coretypes.SpaceID, userID string) string {
	return fmt.Sprintf("%s:%s", spaceID, userID)
}

func (r *InMemoryRepository) CreateBooking(_ context.Context, booking models4gametable.TableBookingRecord) error {
	r.mu.Lock()
	defer r.mu.Unlock()

	// Concurrency & double-booking conflict check:
	// Verify no active confirmed booking on same table, same date, overlapping time.
	for _, existing := range r.bookings {
		if existing.SpaceID == booking.SpaceID &&
			existing.TableID == booking.TableID &&
			existing.Date == booking.Date &&
			existing.Status == models4gametable.BookingStatusConfirmed {
			if timesOverlap(existing.StartTime, existing.EndTime, booking.StartTime, booking.EndTime) {
				return fmt.Errorf("slot conflict: table %s is already booked on %s from %s to %s",
					booking.TableID, booking.Date, existing.StartTime, existing.EndTime)
			}
		}
	}

	k := bookingKey(booking.SpaceID, booking.ID)
	r.bookings[k] = booking
	if booking.InvitationToken != "" {
		r.byInvite[booking.InvitationToken] = k
	}
	return nil
}

func (r *InMemoryRepository) GetBooking(_ context.Context, spaceID coretypes.SpaceID, bookingID string) (*models4gametable.TableBookingRecord, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()

	k := bookingKey(spaceID, bookingID)
	b, ok := r.bookings[k]
	if !ok {
		return nil, fmt.Errorf("booking not found: %s", bookingID)
	}
	copy := b
	return &copy, nil
}

func (r *InMemoryRepository) GetBookingByInviteToken(_ context.Context, token string) (*models4gametable.TableBookingRecord, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()

	k, ok := r.byInvite[token]
	if !ok {
		return nil, fmt.Errorf("booking not found for invite token")
	}
	b, ok := r.bookings[k]
	if !ok {
		return nil, fmt.Errorf("booking not found")
	}
	copy := b
	return &copy, nil
}

func (r *InMemoryRepository) ListBookingsForDate(_ context.Context, spaceID coretypes.SpaceID, date string) ([]models4gametable.TableBookingRecord, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()

	var result []models4gametable.TableBookingRecord
	for _, b := range r.bookings {
		if b.SpaceID == spaceID && b.Date == date && b.Status == models4gametable.BookingStatusConfirmed {
			result = append(result, b)
		}
	}
	return result, nil
}

func (r *InMemoryRepository) ListBookingsForTableAndDate(_ context.Context, spaceID coretypes.SpaceID, tableID string, date string) ([]models4gametable.TableBookingRecord, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()

	var result []models4gametable.TableBookingRecord
	for _, b := range r.bookings {
		if b.SpaceID == spaceID && b.TableID == tableID && b.Date == date && b.Status == models4gametable.BookingStatusConfirmed {
			result = append(result, b)
		}
	}
	return result, nil
}

func (r *InMemoryRepository) ListCustomerBookings(_ context.Context, spaceID coretypes.SpaceID, userID string) ([]models4gametable.TableBookingRecord, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()

	var result []models4gametable.TableBookingRecord
	for _, b := range r.bookings {
		if b.SpaceID == spaceID && b.OrganizerUserID == userID {
			result = append(result, b)
		}
	}
	return result, nil
}

func (r *InMemoryRepository) UpdateBookingStatus(_ context.Context, spaceID coretypes.SpaceID, bookingID string, status models4gametable.BookingStatus) error {
	r.mu.Lock()
	defer r.mu.Unlock()

	k := bookingKey(spaceID, bookingID)
	b, ok := r.bookings[k]
	if !ok {
		return fmt.Errorf("booking not found: %s", bookingID)
	}
	b.Status = status
	b.UpdatedAt = time.Now()
	r.bookings[k] = b
	return nil
}

func (r *InMemoryRepository) SaveRSVP(_ context.Context, spaceID coretypes.SpaceID, bookingID string, rsvp models4gametable.RSVPEntry) error {
	r.mu.Lock()
	defer r.mu.Unlock()

	k := bookingKey(spaceID, bookingID)
	b, ok := r.bookings[k]
	if !ok {
		return fmt.Errorf("booking not found: %s", bookingID)
	}
	if b.RSVPs == nil {
		b.RSVPs = make(map[string]models4gametable.RSVPEntry)
	}
	rsvp.RespondedAt = time.Now()
	b.RSVPs[rsvp.UserID] = rsvp
	b.UpdatedAt = time.Now()
	r.bookings[k] = b
	return nil
}

func (r *InMemoryRepository) GetCustomerPreferences(_ context.Context, spaceID coretypes.SpaceID, userID string) (*models4gametable.CustomerPreferenceRecord, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()

	k := prefKey(spaceID, userID)
	p, ok := r.preferences[k]
	if !ok {
		return &models4gametable.CustomerPreferenceRecord{
			UserID:            userID,
			SpaceID:           spaceID,
			FavouriteTableIDs: []string{},
		}, nil
	}
	copy := p
	return &copy, nil
}

func (r *InMemoryRepository) ToggleFavouriteTable(_ context.Context, spaceID coretypes.SpaceID, userID string, tableID string) (bool, error) {
	r.mu.Lock()
	defer r.mu.Unlock()

	k := prefKey(spaceID, userID)
	p, ok := r.preferences[k]
	if !ok {
		p = models4gametable.CustomerPreferenceRecord{
			UserID:            userID,
			SpaceID:           spaceID,
			FavouriteTableIDs: []string{tableID},
			UpdatedAt:         time.Now(),
		}
		r.preferences[k] = p
		return true, nil
	}

	foundIdx := -1
	for i, fid := range p.FavouriteTableIDs {
		if fid == tableID {
			foundIdx = i
			break
		}
	}

	var isFav bool
	if foundIdx >= 0 {
		p.FavouriteTableIDs = append(p.FavouriteTableIDs[:foundIdx], p.FavouriteTableIDs[foundIdx+1:]...)
		isFav = false
	} else {
		p.FavouriteTableIDs = append(p.FavouriteTableIDs, tableID)
		isFav = true
	}
	p.UpdatedAt = time.Now()
	r.preferences[k] = p
	return isFav, nil
}

// TelegramBotRepository implementation

func (r *InMemoryRepository) SaveBotSettings(_ context.Context, settings models4gametable.TelegramBotSettings) error {
	r.mu.Lock()
	defer r.mu.Unlock()

	r.botSettings[settings.SpaceID] = settings
	if settings.BotID > 0 {
		r.byBotID[settings.BotID] = settings.SpaceID
	}
	return nil
}

func (r *InMemoryRepository) GetBotSettings(_ context.Context, spaceID coretypes.SpaceID) (*models4gametable.TelegramBotSettings, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()

	s, ok := r.botSettings[spaceID]
	if !ok {
		return nil, nil
	}
	copy := s
	return &copy, nil
}

func (r *InMemoryRepository) GetBotByBotID(_ context.Context, botID int64) (*models4gametable.TelegramBotSettings, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()

	spaceID, ok := r.byBotID[botID]
	if !ok {
		return nil, nil
	}
	s, ok := r.botSettings[spaceID]
	if !ok {
		return nil, fmt.Errorf("bot settings missing for space: %s", spaceID)
	}
	copy := s
	return &copy, nil
}

func (r *InMemoryRepository) ListActiveBots(_ context.Context) ([]models4gametable.TelegramBotSettings, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()

	var result []models4gametable.TelegramBotSettings
	for _, s := range r.botSettings {
		if s.Status == models4gametable.BotStatusActive {
			result = append(result, s)
		}
	}
	return result, nil
}

func timesOverlap(start1, end1, start2, end2 string) bool {
	return start1 < end2 && start2 < end1
}
