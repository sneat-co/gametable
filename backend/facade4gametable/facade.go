package facade4gametable

import (
	"context"
	"fmt"

	"github.com/sneat-co/calendarius/backend/dbo4calendarius"
	"github.com/sneat-co/calendarius/backend/dto4calendarius"
	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/gametable/backend/ports4gametable"
	"github.com/sneat-co/sneat-core-modules/linkage/dbo4linkage"
	"github.com/sneat-co/sneat-core-modules/spaceus/dto4spaceus"
	"github.com/sneat-co/sneat-go-core/coretypes"
)

// Facade defines the GameTable.space application facade.
type Facade struct {
	happenings ports4gametable.HappeningCreator
	tables     ports4gametable.TableAssetWriter
	games      ports4gametable.GameAssetWriter
}

// NewFacade constructs a new GameTable Facade over injected ports.
func NewFacade(
	happenings ports4gametable.HappeningCreator,
	tables ports4gametable.TableAssetWriter,
	games ports4gametable.GameAssetWriter,
) Facade {
	return Facade{
		happenings: happenings,
		tables:     tables,
		games:      games,
	}
}

// CreateGamingHappening creates a recurring or single gaming event via the Calendarius facade,
// binding allocated table assets and game rules.
func (f Facade) CreateGamingHappening(
	ctx context.Context,
	actorUserID string,
	spaceID coretypes.SpaceID,
	spec models4gametable.GamingHappeningSpec,
) (string, error) {
	if err := spec.Validate(); err != nil {
		return "", fmt.Errorf("invalid gaming happening spec: %w", err)
	}

	happeningBase := dbo4calendarius.HappeningBase{
		Kind:    dbo4calendarius.HappeningKindEvent,
		Status:  dbo4calendarius.HappeningStatusActive,
		Title:   spec.Title,
		Summary: spec.Summary,
		Slots:   make(map[string]*dbo4calendarius.HappeningSlot, 1),
	}

	if spec.IsRecurring {
		happeningBase.Type = dbo4calendarius.HappeningTypeRecurring
		happeningBase.Slots["slot0"] = &dbo4calendarius.HappeningSlot{
			HappeningSlotTiming: dbo4calendarius.HappeningSlotTiming{
				Repeats:  dbo4calendarius.RepeatPeriodWeekly,
				Weekdays: []dbo4calendarius.WeekdayCode{spec.WeekdayCode},
				Timing: dbo4calendarius.Timing{
					Start: dbo4calendarius.DateTime{
						Time: spec.StartTime,
					},
					End: dbo4calendarius.DateTime{
						Time: spec.EndTime,
					},
				},
			},
		}
	} else {
		happeningBase.Type = dbo4calendarius.HappeningTypeSingle
		happeningBase.Slots["slot0"] = &dbo4calendarius.HappeningSlot{
			HappeningSlotTiming: dbo4calendarius.HappeningSlotTiming{
				Repeats: dbo4calendarius.RepeatPeriodOnce,
				Timing: dbo4calendarius.Timing{
					Start: dbo4calendarius.DateTime{
						Date: spec.SingleDate,
						Time: spec.StartTime,
					},
					End: dbo4calendarius.DateTime{
						Date: spec.SingleDate,
						Time: spec.EndTime,
					},
				},
			},
		}
	}

	// Link allocated table assets
	var related dbo4linkage.RelatedModules
	if len(spec.AllocatedAssetIDs) > 0 {
		related = make(dbo4linkage.RelatedModules)
		for _, assetID := range spec.AllocatedAssetIDs {
			ref := dbo4linkage.NewItemRefSameSpace("assetus", "assets", assetID)
			dbo4linkage.GetRelatedItemByRef(related, ref, true)
		}
	}

	happeningBrief := &dbo4calendarius.HappeningBrief{
		HappeningBase: happeningBase,
		WithRelated: dbo4linkage.WithRelated{
			Related: related,
		},
	}

	req := dto4calendarius.CreateHappeningRequest{
		SpaceRequest: dto4spaceus.SpaceRequest{
			SpaceID: spaceID,
		},
		Happening: happeningBrief,
	}

	happeningID, err := f.happenings.CreateHappening(ctx, actorUserID, req)
	if err != nil {
		return "", fmt.Errorf("failed to create happening via facade4calendarius: %w", err)
	}

	return happeningID, nil
}

// ProvisionTableAssets registers physical tables in the space as Assetus assets.
func (f Facade) ProvisionTableAssets(
	ctx context.Context,
	_ string,
	spaceID coretypes.SpaceID,
	tables []models4gametable.TableAssetSpec,
) error {
	if f.tables == nil {
		return nil
	}
	for _, table := range tables {
		if err := table.Validate(); err != nil {
			return fmt.Errorf("invalid table asset %s: %w", table.ID, err)
		}
		if err := f.tables.WriteTableAsset(ctx, spaceID, table); err != nil {
			return fmt.Errorf("failed to write table asset %s: %w", table.ID, err)
		}
	}
	return nil
}

// ProvisionGameAssets registers board game titles in the space as Assetus assets.
func (f Facade) ProvisionGameAssets(
	ctx context.Context,
	_ string,
	spaceID coretypes.SpaceID,
	games []models4gametable.GameAssetSpec,
) error {
	if f.games == nil {
		return nil
	}
	for _, game := range games {
		if err := game.Validate(); err != nil {
			return fmt.Errorf("invalid game asset %s: %w", game.ID, err)
		}
		if err := f.games.WriteGameAsset(ctx, spaceID, game); err != nil {
			return fmt.Errorf("failed to write game asset %s: %w", game.ID, err)
		}
	}
	return nil
}

// ProvisionVenuePilot fills an already-registered venue Space with its content:
// 1. Registers all physical tables (Assetus assets).
// 2. Registers all board game library items (Assetus assets).
// 3. Creates all recurring & single gaming happenings (via facade4calendarius).
//
// Registering the Space itself is no longer part of this: it is the platform's
// POST /v0/spaces/register_space, driven by the profile in gametableext (see
// sneat-specs decision 0006). Callers register first and pass the Space in, so
// there is exactly one code path that can create a venue.
func (f Facade) ProvisionVenuePilot(
	ctx context.Context,
	actorUserID string,
	spaceID coretypes.SpaceID,
	pilotSpec models4gametable.VenuePilotSpec,
) (models4gametable.VenuePilotResult, error) {
	result := models4gametable.VenuePilotResult{}

	if spaceID == "" {
		return result, fmt.Errorf("spaceID is required: register the venue Space before provisioning it")
	}
	if err := pilotSpec.Validate(); err != nil {
		return result, fmt.Errorf("invalid pilot spec: %w", err)
	}
	result.SpaceID = spaceID

	// 1. Provision Table Assets
	if err := f.ProvisionTableAssets(ctx, actorUserID, spaceID, pilotSpec.Tables); err != nil {
		return result, fmt.Errorf("pilot step 1 (Table assets) failed: %w", err)
	}
	result.TableCount = len(pilotSpec.Tables)

	// 2. Provision Game Assets
	if err := f.ProvisionGameAssets(ctx, actorUserID, spaceID, pilotSpec.Games); err != nil {
		return result, fmt.Errorf("pilot step 2 (Game assets) failed: %w", err)
	}
	result.GameCount = len(pilotSpec.Games)

	// 3. Create Happenings
	for _, happeningSpec := range pilotSpec.Happenings {
		happeningID, err := f.CreateGamingHappening(ctx, actorUserID, spaceID, happeningSpec)
		if err != nil {
			return result, fmt.Errorf("pilot step 3 (Happening %s) failed: %w", happeningSpec.ID, err)
		}
		result.HappeningIDs = append(result.HappeningIDs, happeningID)
	}

	return result, nil
}
