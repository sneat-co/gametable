package facade4gametable

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"sort"
	"time"

	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/gametable/backend/ports4gametable"
	"github.com/sneat-co/sneat-go-core/coretypes"
)

// TableBookingService provides the domain booking and availability logic.
type TableBookingService struct {
	bookingRepo ports4gametable.TableBookingRepository
	prefRepo    ports4gametable.CustomerPreferenceRepository
	tables      []models4gametable.TableAssetSpec
	happenings  []models4gametable.GamingHappeningSpec
}

func NewTableBookingService(
	bookingRepo ports4gametable.TableBookingRepository,
	prefRepo ports4gametable.CustomerPreferenceRepository,
	tables []models4gametable.TableAssetSpec,
	happenings []models4gametable.GamingHappeningSpec,
) *TableBookingService {
	return &TableBookingService{
		bookingRepo: bookingRepo,
		prefRepo:    prefRepo,
		tables:      tables,
		happenings:  happenings,
	}
}

// GetTableAvailability returns discrete availability slots for a table on a given date.
func (s *TableBookingService) GetTableAvailability(
	ctx context.Context,
	spaceID coretypes.SpaceID,
	tableID string,
	date string,
) (*models4gametable.TableAvailabilityView, error) {
	var table *models4gametable.TableAssetSpec
	for _, t := range s.tables {
		if t.ID == tableID {
			table = &t
			break
		}
	}
	if table == nil {
		return nil, fmt.Errorf("table not found: %s", tableID)
	}

	bookings, err := s.bookingRepo.ListBookingsForTableAndDate(ctx, spaceID, tableID, date)
	if err != nil {
		return nil, fmt.Errorf("failed to list bookings: %w", err)
	}

	// Parse weekday for recurring events
	parsedDate, err := time.Parse("2006-01-02", date)
	weekdayCode := ""
	if err == nil {
		weekdayCode = getWeekdayCode(parsedDate.Weekday())
	}

	slots := make([]models4gametable.TableAvailabilitySlot, 0, len(models4gametable.DefaultOperatingSlots))

	for _, defaultSlot := range models4gametable.DefaultOperatingSlots {
		slot := models4gametable.TableAvailabilitySlot{
			StartTime: defaultSlot.Start,
			EndTime:   defaultSlot.End,
			Status:    models4gametable.SlotAvailable,
		}

		// Check if allocated to a Happening
		for _, h := range s.happenings {
			isAllocated := false
			for _, tid := range h.AllocatedTableIDs {
				if tid == tableID {
					isAllocated = true
					break
				}
			}
			if !isAllocated {
				continue
			}

			// Check date/weekday match
			if (h.IsRecurring && h.WeekdayCode == weekdayCode) || (!h.IsRecurring && h.SingleDate == date) {
				if timesOverlap(h.StartTime, h.EndTime, slot.StartTime, slot.EndTime) {
					slot.Status = models4gametable.SlotEventAllocated
					slot.Reason = fmt.Sprintf("Event: %s", h.Title)
					slot.HappeningID = h.ID
					break
				}
			}
		}

		// Check if already booked
		if slot.Status == models4gametable.SlotAvailable {
			for _, b := range bookings {
				if timesOverlap(b.StartTime, b.EndTime, slot.StartTime, slot.EndTime) {
					slot.Status = models4gametable.SlotBooked
					slot.Reason = fmt.Sprintf("Reserved for %s", b.OrganizerName)
					slot.BookingID = b.ID
					break
				}
			}
		}

		slots = append(slots, slot)
	}

	return &models4gametable.TableAvailabilityView{
		TableID:   table.ID,
		TableName: table.Name,
		Capacity:  table.Capacity,
		Date:      date,
		Slots:     slots,
	}, nil
}

// FindAvailableTables finds tables that accommodate the party size and are available on the date & slot,
// ranking favourite tables first.
func (s *TableBookingService) FindAvailableTables(
	ctx context.Context,
	spaceID coretypes.SpaceID,
	userID string,
	date string,
	partySize int,
	startTime string,
	endTime string,
) ([]models4gametable.TableAssetSpec, error) {
	prefs, err := s.prefRepo.GetCustomerPreferences(ctx, spaceID, userID)
	if err != nil {
		prefs = &models4gametable.CustomerPreferenceRecord{}
	}

	favMap := make(map[string]bool)
	for _, fid := range prefs.FavouriteTableIDs {
		favMap[fid] = true
	}

	var suitable []models4gametable.TableAssetSpec
	for _, t := range s.tables {
		if t.Capacity < partySize {
			continue
		}

		// Check availability for this slot
		avail, err := s.GetTableAvailability(ctx, spaceID, t.ID, date)
		if err != nil {
			continue
		}

		isSlotFree := true
		for _, sl := range avail.Slots {
			if timesOverlap(sl.StartTime, sl.EndTime, startTime, endTime) && sl.Status != models4gametable.SlotAvailable {
				isSlotFree = false
				break
			}
		}

		if isSlotFree {
			suitable = append(suitable, t)
		}
	}

	// Sort favourites first, then capacity closest to party size
	sort.Slice(suitable, func(i, j int) bool {
		favI := favMap[suitable[i].ID]
		favJ := favMap[suitable[j].ID]
		if favI != favJ {
			return favI // true comes first
		}
		return suitable[i].Capacity < suitable[j].Capacity
	})

	return suitable, nil
}

// CreateReservation creates a table booking after immediately re-validating that the slot is still free.
func (s *TableBookingService) CreateReservation(
	ctx context.Context,
	spaceID coretypes.SpaceID,
	req models4gametable.CreateBookingRequest,
) (*models4gametable.TableBookingRecord, error) {
	if err := req.Validate(); err != nil {
		return nil, fmt.Errorf("invalid booking request: %w", err)
	}

	// Revalidate availability immediately to prevent double-booking
	avail, err := s.GetTableAvailability(ctx, spaceID, req.TableID, req.Date)
	if err != nil {
		return nil, fmt.Errorf("failed to verify availability: %w", err)
	}

	for _, sl := range avail.Slots {
		if timesOverlap(sl.StartTime, sl.EndTime, req.StartTime, req.EndTime) && sl.Status != models4gametable.SlotAvailable {
			return nil, fmt.Errorf("slot is no longer available (%s): %s", sl.Status, sl.Reason)
		}
	}

	bookingID := generateID("bk")
	inviteToken := generateID("inv")

	booking := models4gametable.TableBookingRecord{
		ID:              bookingID,
		SpaceID:         spaceID,
		TableID:         req.TableID,
		Date:            req.Date,
		StartTime:       req.StartTime,
		EndTime:         req.EndTime,
		PartySize:       req.PartySize,
		OrganizerUserID: req.OrganizerUserID,
		OrganizerName:   req.OrganizerName,
		Notes:           req.Notes,
		Status:          models4gametable.BookingStatusConfirmed,
		RSVPs: map[string]models4gametable.RSVPEntry{
			req.OrganizerUserID: {
				UserID:      req.OrganizerUserID,
				DisplayName: req.OrganizerName,
				Status:      models4gametable.RSVPGoing,
				RespondedAt: time.Now(),
			},
		},
		InvitationToken: inviteToken,
		CreatedAt:       time.Now(),
		UpdatedAt:       time.Now(),
	}

	if err := s.bookingRepo.CreateBooking(ctx, booking); err != nil {
		return nil, fmt.Errorf("failed to create booking: %w", err)
	}

	return &booking, nil
}

// CancelReservation cancels a table reservation, validating organizer ownership.
func (s *TableBookingService) CancelReservation(
	ctx context.Context,
	spaceID coretypes.SpaceID,
	bookingID string,
	actorUserID string,
) error {
	b, err := s.bookingRepo.GetBooking(ctx, spaceID, bookingID)
	if err != nil {
		return err
	}
	if b.OrganizerUserID != actorUserID {
		return fmt.Errorf("permission denied: only the organizer can cancel this booking")
	}

	return s.bookingRepo.UpdateBookingStatus(ctx, spaceID, bookingID, models4gametable.BookingStatusCancelled)
}

// RSVPToReservation updates a guest's RSVP response to a table booking.
func (s *TableBookingService) RSVPToReservation(
	ctx context.Context,
	spaceID coretypes.SpaceID,
	bookingID string,
	userID string,
	displayName string,
	status models4gametable.RSVPStatus,
) (*models4gametable.TableBookingRecord, error) {
	b, err := s.bookingRepo.GetBooking(ctx, spaceID, bookingID)
	if err != nil {
		return nil, err
	}
	if b.Status != models4gametable.BookingStatusConfirmed {
		return nil, fmt.Errorf("cannot RSVP to a cancelled or completed booking")
	}

	rsvp := models4gametable.RSVPEntry{
		UserID:      userID,
		DisplayName: displayName,
		Status:      status,
		RespondedAt: time.Now(),
	}

	if err := s.bookingRepo.SaveRSVP(ctx, spaceID, bookingID, rsvp); err != nil {
		return nil, err
	}

	return s.bookingRepo.GetBooking(ctx, spaceID, bookingID)
}

// ToggleFavouriteTable toggles favourite status for a customer.
func (s *TableBookingService) ToggleFavouriteTable(
	ctx context.Context,
	spaceID coretypes.SpaceID,
	userID string,
	tableID string,
) (bool, error) {
	return s.prefRepo.ToggleFavouriteTable(ctx, spaceID, userID, tableID)
}

// GetCustomerReservations lists upcoming bookings for a user.
func (s *TableBookingService) GetCustomerReservations(
	ctx context.Context,
	spaceID coretypes.SpaceID,
	userID string,
) ([]models4gametable.TableBookingRecord, error) {
	return s.bookingRepo.ListCustomerBookings(ctx, spaceID, userID)
}

// GetCustomerFavourites returns a user's favourite table IDs.
func (s *TableBookingService) GetCustomerFavourites(
	ctx context.Context,
	spaceID coretypes.SpaceID,
	userID string,
) ([]string, error) {
	p, err := s.prefRepo.GetCustomerPreferences(ctx, spaceID, userID)
	if err != nil {
		return []string{}, nil
	}
	return p.FavouriteTableIDs, nil
}

func getWeekdayCode(w time.Weekday) string {
	switch w {
	case time.Monday:
		return "mo"
	case time.Tuesday:
		return "tu"
	case time.Wednesday:
		return "we"
	case time.Thursday:
		return "th"
	case time.Friday:
		return "fr"
	case time.Saturday:
		return "sa"
	case time.Sunday:
		return "su"
	default:
		return ""
	}
}

func timesOverlap(start1, end1, start2, end2 string) bool {
	return start1 < end2 && start2 < end1
}

func generateID(prefix string) string {
	b := make([]byte, 6)
	_, _ = rand.Read(b)
	return fmt.Sprintf("%s_%s", prefix, hex.EncodeToString(b))
}
