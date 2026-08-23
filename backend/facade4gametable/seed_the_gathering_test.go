package facade4gametable

import (
	"context"
	"testing"

	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/sneat-go-core/coretypes"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestProvisionTheGatheringPilot(t *testing.T) {
	ctx := context.Background()
	rig := NewInMemoryTestRig()
	facade := NewFacade(rig, rig, rig)

	pilotSpec := models4gametable.GetTheGatheringPilotSpec()
	require.NoError(t, pilotSpec.Validate())

	// The Space is registered by the platform before provisioning; this only
	// fills an already-registered venue with its content.
	const spaceID = coretypes.SpaceID("space-gathering-limerick")
	result, err := facade.ProvisionVenuePilot(ctx, "usr_gathering_owner", spaceID, pilotSpec)
	require.NoError(t, err)
	assert.Equal(t, spaceID, result.SpaceID)

	// Validate Table Assets provisioned
	assert.Equal(t, 8, result.TableCount)
	assert.Len(t, rig.TableAssets, 8)
	assert.Equal(t, "Table 1 (Front Window)", rig.TableAssets["t1"].Name)
	assert.Equal(t, models4gametable.TableShapeRectangle, rig.TableAssets["t4"].Shape)
	assert.Equal(t, models4gametable.TableShapeRound, rig.TableAssets["t6"].Shape)
	assert.Equal(t, models4gametable.ConditionMint, rig.TableAssets["t1"].Condition)

	// Validate Game Library Assets provisioned
	assert.Equal(t, 4, result.GameCount)
	assert.Len(t, rig.GameAssets, 4)
	assert.Equal(t, "Catan (Base Game + 5-6 Ext)", rig.GameAssets["g1"].Title)
	assert.Equal(t, "Wingspan", rig.GameAssets["g2"].Title)

	// Validate Happenings created
	assert.Len(t, result.HappeningIDs, 6)
	assert.Len(t, rig.Happenings, 6)

	// Verify all 6 specific happenings from gathering.ie
	happeningTitles := make([]string, 0, len(rig.Happenings))
	for _, hReq := range rig.Happenings {
		happeningTitles = append(happeningTitles, hReq.Happening.Title)
	}

	assert.Contains(t, happeningTitles, "Monday Board Games Night")
	assert.Contains(t, happeningTitles, "Battletech Alpha Strike League")
	assert.Contains(t, happeningTitles, "Wednesday D&D 5e Adventurers League")
	assert.Contains(t, happeningTitles, "Friday Night Magic (FNM Booster Draft)")
	assert.Contains(t, happeningTitles, "Saturday Pokémon TCG League & Learn-to-Play")
	assert.Contains(t, happeningTitles, "Regional Championship Qualifier (RCQ) Standard")
}
