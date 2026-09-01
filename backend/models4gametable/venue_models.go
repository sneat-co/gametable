package models4gametable

import (
	"fmt"
	"strings"

	"github.com/sneat-co/sneat-go-core/coretypes"
	"github.com/strongo/validation"
)

// TableShape defines the physical geometric shape of a gaming table.
type TableShape string

const (
	TableShapeSquare    TableShape = "square_4x4"
	TableShapeRectangle TableShape = "wargame_6x4"
	TableShapeRound     TableShape = "rpg_round"
	TableShapeBooth     TableShape = "booth_6top"
)

// TableCondition defines asset condition rating.
type TableCondition string

const (
	ConditionMint TableCondition = "Mint"
	ConditionGood TableCondition = "Good"
	ConditionWorn TableCondition = "Worn"
)

// TableAssetSpec defines a physical game table asset (Assetus category: 'table').
type TableAssetSpec struct {
	ID         string         `json:"id"`
	AssetID    string         `json:"assetId"`
	Name       string         `json:"name"`
	Shape      TableShape     `json:"shape"`
	Dimensions string         `json:"dimensions"`
	Capacity   int            `json:"capacity"`
	Room       string         `json:"room"`
	Condition  TableCondition `json:"condition"`
	Equipment  []string       `json:"equipment,omitempty"`
}

func (s *TableAssetSpec) Validate() error {
	if strings.TrimSpace(s.ID) == "" {
		return validation.NewErrRequestIsMissingRequiredField("id")
	}
	if strings.TrimSpace(s.Name) == "" {
		return validation.NewErrRequestIsMissingRequiredField("name")
	}
	if s.Capacity <= 0 {
		return validation.NewErrBadRequestFieldValue("capacity", "must be greater than 0")
	}
	return nil
}

// GameAssetSpec defines a board game library item (Assetus category: 'game').
type GameAssetSpec struct {
	ID              string         `json:"id"`
	AssetID         string         `json:"assetId"`
	Title           string         `json:"title"`
	Category        string         `json:"category"`
	MinPlayers      int            `json:"minPlayers"`
	MaxPlayers      int            `json:"maxPlayers"`
	Complexity      string         `json:"complexity"`
	Condition       TableCondition `json:"condition"`
	Copies          int            `json:"copies"`
	AvailableCopies int            `json:"availableCopies"`
	BggURL          string         `json:"bggUrl,omitempty"`
}

func (s *GameAssetSpec) Validate() error {
	if strings.TrimSpace(s.ID) == "" {
		return validation.NewErrRequestIsMissingRequiredField("id")
	}
	if strings.TrimSpace(s.Title) == "" {
		return validation.NewErrRequestIsMissingRequiredField("title")
	}
	if s.MinPlayers <= 0 {
		return validation.NewErrBadRequestFieldValue("minPlayers", "must be at least 1")
	}
	if s.MaxPlayers < s.MinPlayers {
		return validation.NewErrBadRequestFieldValue("maxPlayers", "must be greater or equal to minPlayers")
	}
	if s.Copies <= 0 {
		return validation.NewErrBadRequestFieldValue("copies", "must be at least 1")
	}
	return nil
}

// HappeningKindCategory defines the gaming event format.
type HappeningKindCategory string

const (
	HappeningCasualPlay  HappeningKindCategory = "casual_play"
	HappeningTournament  HappeningKindCategory = "tournament"
	HappeningRPGScenario HappeningKindCategory = "rpg_campaign"
	HappeningLeagueNight HappeningKindCategory = "league_night"
)

// GamingHappeningSpec defines a scheduled gaming event (Calendarius Happening).
type GamingHappeningSpec struct {
	ID                string                `json:"id"`
	Title             string                `json:"title"`
	Summary           string                `json:"summary"`
	GameCategory      string                `json:"gameCategory"`
	GameTitle         string                `json:"gameTitle,omitempty"`
	KindCategory      HappeningKindCategory `json:"kindCategory"`
	IsRecurring       bool                  `json:"isRecurring"`
	WeekdayCode       string                `json:"weekdayCode,omitempty"` // mo, tu, we, th, fr, sa, su
	StartTime         string                `json:"startTime"`             // HH:MM
	EndTime           string                `json:"endTime"`               // HH:MM
	SingleDate        string                `json:"singleDate,omitempty"`  // yyyy-mm-dd (for single events)
	MaxSeats          int                   `json:"maxSeats"`
	EntryFeeCents     int                   `json:"entryFeeCents,omitempty"`
	Currency          string                `json:"currency,omitempty"`
	AllocatedTableIDs []string              `json:"allocatedTableIds"`
	AllocatedAssetIDs []string              `json:"allocatedAssetIds"`
	PublicShareURL    string                `json:"publicShareUrl,omitempty"`
}

func (s *GamingHappeningSpec) Validate() error {
	if strings.TrimSpace(s.ID) == "" {
		return validation.NewErrRequestIsMissingRequiredField("id")
	}
	if strings.TrimSpace(s.Title) == "" {
		return validation.NewErrRequestIsMissingRequiredField("title")
	}
	if s.IsRecurring && strings.TrimSpace(s.WeekdayCode) == "" {
		return validation.NewErrRequestIsMissingRequiredField("weekdayCode")
	}
	if !s.IsRecurring && strings.TrimSpace(s.SingleDate) == "" {
		return validation.NewErrRequestIsMissingRequiredField("singleDate")
	}
	if strings.TrimSpace(s.StartTime) == "" {
		return validation.NewErrRequestIsMissingRequiredField("startTime")
	}
	if strings.TrimSpace(s.EndTime) == "" {
		return validation.NewErrRequestIsMissingRequiredField("endTime")
	}
	if s.MaxSeats <= 0 {
		return validation.NewErrBadRequestFieldValue("maxSeats", "must be greater than 0")
	}
	return nil
}

// VenueSpaceSpec defines the input specification for creating a gaming venue Space.
type VenueSpaceSpec struct {
	SpaceID coretypes.SpaceID `json:"spaceId"`
	// RequestID makes one registration attempt idempotent. The registering
	// client mints it when the operator opens the form and resends the same
	// value on every retry, so a resubmit replays the original request instead
	// of registering a second venue. Optional: an empty RequestID means "not
	// idempotent" and each call allocates a new Space.
	RequestID      string   `json:"requestId,omitempty"`
	Title          string   `json:"title"`
	Slug           string   `json:"slug"`
	City           string   `json:"city"`
	CountryID      string   `json:"countryId"`
	Address        string   `json:"address"`
	Website        string   `json:"website,omitempty"`
	Timezone       string   `json:"timezone"`
	OperatorUserID string   `json:"operatorUserId"`
	OpeningHours   string   `json:"openingHours,omitempty"`
	ActiveModules  []string `json:"activeModules"`
	// OperatingSlots is the venue's bookable grid. Empty means the published
	// default (DefaultOperatingSlots) — see VenueSpaceSpec.BookableSlots.
	//
	// It lives on the venue rather than as a package-level constant because the
	// grid is what makes table capacity safe: Bookius keys a hold on the exact
	// window, so only a non-overlapping grid makes "overlaps" and "contends"
	// the same thing. A venue with different hours needs its own grid, and it
	// must be validated (ValidateOperatingSlots) before any hold is taken
	// against it.
	OperatingSlots []OperatingSlot `json:"operatingSlots,omitempty"`
}

// BookableSlots returns the venue's operating grid, falling back to the
// published default when the venue declares none.
func (s *VenueSpaceSpec) BookableSlots() []OperatingSlot {
	if len(s.OperatingSlots) == 0 {
		return DefaultOperatingSlots
	}
	return s.OperatingSlots
}

func (s *VenueSpaceSpec) Validate() error {
	if strings.TrimSpace(s.Title) == "" {
		return validation.NewErrRequestIsMissingRequiredField("title")
	}
	if strings.TrimSpace(s.City) == "" {
		return validation.NewErrRequestIsMissingRequiredField("city")
	}
	if strings.TrimSpace(s.OperatorUserID) == "" {
		return validation.NewErrRequestIsMissingRequiredField("operatorUserId")
	}
	return nil
}

// VenuePilotSpec bundles all domain entities needed to provision a founding venue pilot.
type VenuePilotSpec struct {
	Venue      VenueSpaceSpec        `json:"venue"`
	Tables     []TableAssetSpec      `json:"tables"`
	Games      []GameAssetSpec       `json:"games"`
	Happenings []GamingHappeningSpec `json:"happenings"`
}

func (s *VenuePilotSpec) Validate() error {
	if err := s.Venue.Validate(); err != nil {
		return fmt.Errorf("invalid venue spec: %w", err)
	}
	if len(s.Tables) == 0 {
		return validation.NewErrRequestIsMissingRequiredField("tables")
	}
	for i, t := range s.Tables {
		if err := t.Validate(); err != nil {
			return fmt.Errorf("invalid table spec at [%d]: %w", i, err)
		}
	}
	for i, g := range s.Games {
		if err := g.Validate(); err != nil {
			return fmt.Errorf("invalid game spec at [%d]: %w", i, err)
		}
	}
	for i, h := range s.Happenings {
		if err := h.Validate(); err != nil {
			return fmt.Errorf("invalid happening spec at [%d]: %w", i, err)
		}
	}
	return nil
}

// VenuePilotResult contains the outcomes of pilot provisioning.
type VenuePilotResult struct {
	SpaceID      coretypes.SpaceID `json:"spaceId"`
	TableCount   int               `json:"tableCount"`
	GameCount    int               `json:"gameCount"`
	HappeningIDs []string          `json:"happeningIds"`
}
