package facade4gametable

import (
	"context"
	"testing"

	"github.com/sneat-co/calendarius/backend/dbo4calendarius"
	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/sneat-go-core/coretypes"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestCreateVenueSpace(t *testing.T) {
	ctx := context.Background()
	rig := NewInMemoryTestRig()
	facade := NewFacade(rig, rig, rig, rig)

	t.Run("fails on invalid spec", func(t *testing.T) {
		_, err := facade.CreateVenueSpace(ctx, "usr_1", models4gametable.VenueSpaceSpec{})
		assert.Error(t, err)
	})

	t.Run("successfully creates space via space facade port", func(t *testing.T) {
		spec := models4gametable.VenueSpaceSpec{
			SpaceID:        coretypes.SpaceID("space-gathering-limerick"),
			Title:          "The Gathering",
			Slug:           "the-gathering",
			City:           "Limerick",
			CountryID:      "ie",
			Address:        "13 Thomas St, Limerick",
			OperatorUserID: "usr_owner_1",
		}

		spaceID, err := facade.CreateVenueSpace(ctx, "usr_owner_1", spec)
		require.NoError(t, err)
		assert.NotEmpty(t, spaceID)

		savedReq, ok := rig.Spaces[spaceID]
		require.True(t, ok)
		assert.Equal(t, coretypes.SpaceTypeCompany, savedReq.Type)
		assert.Equal(t, "The Gathering", savedReq.Title)
	})

	t.Run("prefers the caller's RequestID as the idempotency key", func(t *testing.T) {
		spec := models4gametable.VenueSpaceSpec{
			SpaceID:        coretypes.SpaceID("space-gathering-limerick"),
			RequestID:      "gt-venue-11111111-2222-3333-4444-555555555555",
			Title:          "The Gathering",
			City:           "Limerick",
			OperatorUserID: "usr_owner_1",
		}

		spaceID, err := facade.CreateVenueSpace(ctx, "usr_owner_1", spec)
		require.NoError(t, err)

		savedReq, ok := rig.Spaces[spaceID]
		require.True(t, ok)
		assert.Equal(t, "gt-venue-11111111-2222-3333-4444-555555555555", savedReq.RequestID)
	})

	t.Run("sends no idempotency key when the spec identifies nothing", func(t *testing.T) {
		// Neither RequestID nor SpaceID is set. The key must be empty so
		// CreateSpace allocates a fresh Space: a constant key here would make
		// every venue this user registers replay their first one.
		spec := models4gametable.VenueSpaceSpec{
			Title:          "Dice & Slice",
			City:           "Cork",
			OperatorUserID: "usr_owner_2",
		}

		spaceID, err := facade.CreateVenueSpace(ctx, "usr_owner_2", spec)
		require.NoError(t, err)

		savedReq, ok := rig.Spaces[spaceID]
		require.True(t, ok)
		assert.Empty(t, savedReq.RequestID)
	})
}

func TestCreateGamingHappening(t *testing.T) {
	ctx := context.Background()
	rig := NewInMemoryTestRig()
	facade := NewFacade(rig, rig, rig, rig)
	spaceID := coretypes.SpaceID("space-gathering-limerick")

	t.Run("creates weekly recurring happening with table allocations", func(t *testing.T) {
		spec := models4gametable.GamingHappeningSpec{
			ID:                "evt-mon-boardgames",
			Title:             "Monday Board Games Night",
			Summary:           "Open casual tabletop play.",
			IsRecurring:       true,
			WeekdayCode:       "mo",
			StartTime:         "18:00",
			EndTime:           "22:30",
			MaxSeats:          24,
			AllocatedTableIDs: []string{"t1", "t2", "t3"},
			AllocatedAssetIDs: []string{"asset-tbl-gathering-t1", "asset-tbl-gathering-t2", "asset-tbl-gathering-t3"},
		}

		happeningID, err := facade.CreateGamingHappening(ctx, "usr_owner_1", spaceID, spec)
		require.NoError(t, err)
		assert.NotEmpty(t, happeningID)

		req, ok := rig.Happenings[happeningID]
		require.True(t, ok)
		assert.Equal(t, spaceID, req.SpaceID)
		assert.Equal(t, dbo4calendarius.HappeningTypeRecurring, req.Happening.Type)
		assert.Equal(t, dbo4calendarius.HappeningKindEvent, req.Happening.Kind)
		assert.Equal(t, "Monday Board Games Night", req.Happening.Title)

		slot := req.Happening.Slots["slot0"]
		require.NotNil(t, slot)
		assert.Equal(t, dbo4calendarius.RepeatPeriodWeekly, slot.Repeats)
		assert.Equal(t, []dbo4calendarius.WeekdayCode{"mo"}, slot.Weekdays)
		assert.Equal(t, "18:00", slot.Start.Time)
		assert.Equal(t, "22:30", slot.End.Time)

		assets := req.Happening.Related["assetus"]["assets"]
		assert.Len(t, assets, 3)
		assert.Contains(t, assets, "asset-tbl-gathering-t1")
	})

	t.Run("creates single date event happening", func(t *testing.T) {
		spec := models4gametable.GamingHappeningSpec{
			ID:                "evt-rcq-tournament",
			Title:             "Regional Qualifier Standard",
			Summary:           "Premier MTG RCQ.",
			IsRecurring:       false,
			SingleDate:        "2026-08-30",
			StartTime:         "10:30",
			EndTime:           "19:00",
			MaxSeats:          32,
			AllocatedTableIDs: []string{"t1", "t2", "t3", "t4"},
			AllocatedAssetIDs: []string{"asset-tbl-gathering-t1", "asset-tbl-gathering-t2", "asset-tbl-gathering-t3", "asset-tbl-gathering-t4"},
		}

		happeningID, err := facade.CreateGamingHappening(ctx, "usr_owner_1", spaceID, spec)
		require.NoError(t, err)
		assert.NotEmpty(t, happeningID)

		req, ok := rig.Happenings[happeningID]
		require.True(t, ok)
		assert.Equal(t, dbo4calendarius.HappeningTypeSingle, req.Happening.Type)
		slot := req.Happening.Slots["slot0"]
		require.NotNil(t, slot)
		assert.Equal(t, dbo4calendarius.RepeatPeriodOnce, slot.Repeats)
		assert.Equal(t, "2026-08-30", slot.Start.Date)
		assert.Equal(t, "10:30", slot.Start.Time)
	})
}
