package models4gametable

import (
	"math"
	"testing"

	"github.com/sneat-co/sneat-go-core/coretypes"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestBookingModels_Validate(t *testing.T) {
	req := CreateBookingRequest{}
	assert.Error(t, req.Validate())

	req.TableID = "t1"
	assert.Error(t, req.Validate())

	req.Date = "2026-10-20"
	assert.Error(t, req.Validate())

	req.StartTime = "18:00"
	assert.Error(t, req.Validate())

	req.EndTime = "20:00"
	assert.Error(t, req.Validate())

	req.PartySize = 0
	assert.Error(t, req.Validate())

	req.PartySize = 4
	assert.Error(t, req.Validate())

	req.OrganizerUserID = "user-123"
	assert.NoError(t, req.Validate())
}

func TestTelegramBotModels_Validate(t *testing.T) {
	settings := TelegramBotSettings{}
	assert.Error(t, settings.Validate())

	settings.SpaceID = "space-1"
	assert.Error(t, settings.Validate())

	settings.BotID = 12345
	assert.Error(t, settings.Validate())

	settings.Username = "my_bot"
	assert.NoError(t, settings.Validate())

	// Connect request
	connReq := TelegramConnectRequest{}
	assert.Error(t, connReq.Validate())

	connReq.BotToken = "invalid_token_no_colon"
	assert.Error(t, connReq.Validate())

	connReq.BotToken = "12345:"
	assert.Error(t, connReq.Validate())

	connReq.BotToken = ":abcdef"
	assert.Error(t, connReq.Validate())

	connReq.BotToken = "12345:ABCDEF"
	assert.NoError(t, connReq.Validate())
}

func TestVenueModels_Validate(t *testing.T) {
	// TableAssetSpec
	tbl := TableAssetSpec{}
	assert.Error(t, tbl.Validate())
	tbl.ID = "t1"
	assert.Error(t, tbl.Validate())
	tbl.Name = "Table 1"
	assert.Error(t, tbl.Validate())
	tbl.Capacity = 4
	assert.NoError(t, tbl.Validate())

	// GameAssetSpec
	game := GameAssetSpec{}
	assert.Error(t, game.Validate())
	game.ID = "g1"
	assert.Error(t, game.Validate())
	game.Title = "Catan"
	assert.Error(t, game.Validate())
	game.MinPlayers = 2
	game.MaxPlayers = 1
	assert.Error(t, game.Validate())
	game.MaxPlayers = 4
	assert.Error(t, game.Validate())
	game.Copies = 2
	assert.NoError(t, game.Validate())

	// GamingHappeningSpec
	h := GamingHappeningSpec{}
	assert.Error(t, h.Validate())
	h.ID = "h1"
	assert.Error(t, h.Validate())
	h.Title = "Board Game Night"
	h.IsRecurring = true
	assert.Error(t, h.Validate())
	h.WeekdayCode = "mo"
	h.IsRecurring = false
	assert.Error(t, h.Validate())
	h.SingleDate = "2026-10-20"
	assert.Error(t, h.Validate())
	h.StartTime = "18:00"
	assert.Error(t, h.Validate())
	h.EndTime = "22:00"
	assert.Error(t, h.Validate())
	h.MaxSeats = 10
	assert.NoError(t, h.Validate())

	// VenueSpaceSpec
	v := VenueSpaceSpec{}
	assert.Error(t, v.Validate())
	v.Title = "The Gathering"
	assert.Error(t, v.Validate())
	v.City = "Limerick"
	assert.Error(t, v.Validate())
	v.OperatorUserID = "usr_owner"
	assert.NoError(t, v.Validate())

	assert.Equal(t, DefaultOperatingSlots, v.BookableSlots())
	customSlots := []OperatingSlot{{Start: "10:00", End: "12:00"}}
	v.OperatingSlots = customSlots
	assert.Equal(t, customSlots, v.BookableSlots())

	// VenuePilotSpec
	pilot := VenuePilotSpec{}
	assert.Error(t, pilot.Validate())
	pilot.Venue = v
	assert.Error(t, pilot.Validate())
	pilot.Tables = []TableAssetSpec{tbl}
	assert.NoError(t, pilot.Validate())

	// Table error in pilot
	pilot.Tables = []TableAssetSpec{{}}
	assert.Error(t, pilot.Validate())
	pilot.Tables = []TableAssetSpec{tbl}

	// Game error in pilot
	pilot.Games = []GameAssetSpec{{}}
	assert.Error(t, pilot.Validate())
	pilot.Games = []GameAssetSpec{game}

	// Happening error in pilot
	pilot.Happenings = []GamingHappeningSpec{{}}
	assert.Error(t, pilot.Validate())
	pilot.Happenings = []GamingHappeningSpec{h}
	assert.NoError(t, pilot.Validate())

	// The Gathering Pilot Spec
	gatheringSpec := GetTheGatheringPilotSpec()
	assert.Equal(t, coretypes.SpaceID("space-gathering-limerick"), gatheringSpec.Venue.SpaceID)
	require.NoError(t, gatheringSpec.Validate())
}

func TestFloorPlan_MissingBranches(t *testing.T) {
	// PlacementShapeCircle with diameter > MaxPlanCoordinate
	shape := PlacementShape{Kind: PlacementShapeCircle, Diameter: MaxPlanCoordinate + 1}
	err := shape.Validate()
	require.Error(t, err)
	assert.Contains(t, err.Error(), "circle diameter must be within")

	// TotalTurning with identical consecutive vertices
	turn := TotalTurning([]PlanPoint{
		{X: 0, Y: 0},
		{X: 0, Y: 0},
		{X: 10, Y: 0},
		{X: 10, Y: 10},
	})
	assert.False(t, math.IsNaN(turn))

	// TablePlacement with empty TableID
	placement := TablePlacement{TableID: "  "}
	err = placement.Validate()
	require.Error(t, err)
	assert.Contains(t, err.Error(), "tableId")

	// FloorPlan with too many rooms
	plan := validPlan()
	for i := 0; i <= MaxFloorPlanRooms; i++ {
		plan.Rooms = append(plan.Rooms, FloorPlanRoom{ID: "r" + itoa(i), Name: "Room"})
	}
	err = plan.Validate()
	require.Error(t, err)
	assert.Contains(t, err.Error(), "rooms")
}
