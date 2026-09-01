package facade4gametable

import (
	"context"
	"errors"
	"strconv"
	"testing"
	"time"

	"github.com/dal-go/dalgo/dal"
	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/sneat-core-modules/spaceus/dbo4spaceus"
	"github.com/sneat-co/sneat-go-core/coretypes"
	"github.com/sneat-co/sneat-go-core/facade"
	"github.com/sneat-co/sneat-go-core/models/dbmodels"
	"github.com/sneat-co/sneat-go-core/sneatcoretesting"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/strongo/validation"
)

const (
	testSpaceID = coretypes.SpaceID("gathering_limerick")
	testMember  = "user-operator-1"
	testOutside = "user-not-a-member"
)

// newFloorPlanTestSpace puts a real venue Space in an in-memory database with
// exactly one member, so the space worker's membership check has something
// true to check against. Nothing here is a stub of the worker itself — the
// authorization path under test is the real one.
func newFloorPlanTestSpace(t *testing.T, memberIDs ...string) (context.Context, dal.DB) {
	t.Helper()
	ctx, db := sneatcoretesting.SetupMemoryDB(t)

	space := dbo4spaceus.NewSpaceEntry(testSpaceID)
	space.Data.Type = coretypes.SpaceTypeCompany
	space.Data.Title = "The Gathering"
	space.Data.Status = dbmodels.StatusActive
	space.Data.UserIDs = memberIDs
	space.Data.CreatedAt = testCreatedAt()
	space.Data.CreatedBy = memberIDs[0]
	space.Data.IncreaseVersion(testCreatedAt(), memberIDs[0])

	require.NoError(t, space.Data.Validate(), "the test space itself must be a valid space record")
	require.NoError(t, db.RunReadwriteTransaction(ctx, func(ctx context.Context, tx dal.ReadwriteTransaction) error {
		return tx.Insert(ctx, space.Record)
	}))
	return ctx, db
}

func userCtx(ctx context.Context, userID string) facade.ContextWithUser {
	return facade.NewContextWithUserID(ctx, userID)
}

func samplePlanRequest(expectedUpdatedAt string) models4gametable.SaveFloorPlanRequest {
	return models4gametable.SaveFloorPlanRequest{
		ExpectedUpdatedAt: expectedUpdatedAt,
		SchemaVersion:     models4gametable.FloorPlanSchemaVersion,
		Width:             1200,
		Height:            800,
		Rooms:             []models4gametable.FloorPlanRoom{{ID: "main", Name: "Main Hall"}},
		Placements: []models4gametable.TablePlacement{
			{
				TableID:     "tbl-1",
				Label:       "Table 1",
				RoomID:      "main",
				X:           200,
				Y:           150,
				RotationDeg: 45,
				Shape:       models4gametable.PlacementShape{Kind: models4gametable.PlacementShapeRect, Width: 120, Height: 120},
				Category:    "square_4x4",
				Status:      "available",
				Seats: []models4gametable.SeatSpec{
					{ID: "tbl-1-seat-1", Kind: models4gametable.SeatKindChair, X: 0, Y: -86, FacingDeg: 270},
					{ID: "tbl-1-seat-2", Kind: models4gametable.SeatKindChair, X: 86, Y: 0, FacingDeg: 0},
				},
			},
		},
	}
}

// A venue that has never saved a plan gets an EMPTY plan, not an error and not
// somebody else's tables.
func TestGetVenueFloorPlan_EmptyForNewVenue(t *testing.T) {
	ctx, _ := newFloorPlanTestSpace(t, testMember)

	plan, err := GetVenueFloorPlan(userCtx(ctx, testMember), testSpaceID)
	require.NoError(t, err)
	require.NotNil(t, plan)
	assert.Equal(t, models4gametable.FloorPlanSchemaVersion, plan.SchemaVersion)
	assert.Empty(t, plan.Placements)
	assert.Empty(t, plan.UpdatedAt)
}

func TestSaveVenueFloorPlan_RoundTrips(t *testing.T) {
	ctx, _ := newFloorPlanTestSpace(t, testMember)
	member := userCtx(ctx, testMember)

	saved, err := SaveVenueFloorPlan(member, testSpaceID, samplePlanRequest(""))
	require.NoError(t, err)
	require.NotNil(t, saved)
	assert.NotEmpty(t, saved.UpdatedAt, "a saved plan must carry the token the next PUT has to match")
	assert.Equal(t, testMember, saved.UpdatedBy)

	got, err := GetVenueFloorPlan(member, testSpaceID)
	require.NoError(t, err)
	require.Len(t, got.Placements, 1)
	assert.Equal(t, "tbl-1", got.Placements[0].TableID)
	assert.Equal(t, float64(45), got.Placements[0].RotationDeg)
	assert.Len(t, got.Placements[0].Seats, 2)
	assert.Equal(t, saved.UpdatedAt, got.UpdatedAt)
	require.Len(t, got.Rooms, 1)
	assert.Equal(t, "Main Hall", got.Rooms[0].Name)
}

// The 409 store test: a second operator who loaded the plan before the first
// one saved must be refused, not silently win.
func TestSaveVenueFloorPlan_ConflictsWhenSomeoneElseSavedFirst(t *testing.T) {
	ctx, _ := newFloorPlanTestSpace(t, testMember)
	member := userCtx(ctx, testMember)

	first, err := SaveVenueFloorPlan(member, testSpaceID, samplePlanRequest(""))
	require.NoError(t, err)

	// Second operator still holds the pre-save token (empty).
	_, err = SaveVenueFloorPlan(member, testSpaceID, samplePlanRequest(""))
	require.Error(t, err)
	assert.True(t, IsFloorPlanConflict(err), "expected a floor plan conflict, got: %v", err)

	// And the first operator's plan is untouched.
	got, err := GetVenueFloorPlan(member, testSpaceID)
	require.NoError(t, err)
	assert.Equal(t, first.UpdatedAt, got.UpdatedAt)

	// Reloading and saving against the current token succeeds.
	second, err := SaveVenueFloorPlan(member, testSpaceID, samplePlanRequest(got.UpdatedAt))
	require.NoError(t, err)
	assert.NotEqual(t, first.UpdatedAt, second.UpdatedAt)
}

func TestSaveVenueFloorPlan_RejectsNonMember(t *testing.T) {
	ctx, _ := newFloorPlanTestSpace(t, testMember)

	_, err := SaveVenueFloorPlan(userCtx(ctx, testOutside), testSpaceID, samplePlanRequest(""))
	require.Error(t, err)
	assert.True(t, errors.Is(err, facade.ErrUnauthorized),
		"a non-member write must be unauthorized, got: %v", err)
}

func TestGetVenueFloorPlan_RejectsNonMember(t *testing.T) {
	ctx, _ := newFloorPlanTestSpace(t, testMember)

	_, err := GetVenueFloorPlan(userCtx(ctx, testOutside), testSpaceID)
	require.Error(t, err)
	assert.True(t, errors.Is(err, facade.ErrUnauthorized),
		"a non-member read must be unauthorized, got: %v", err)
}

func TestSaveVenueFloorPlan_RejectsOverCapPlan(t *testing.T) {
	ctx, _ := newFloorPlanTestSpace(t, testMember)
	member := userCtx(ctx, testMember)

	request := samplePlanRequest("")
	request.Placements = make([]models4gametable.TablePlacement, 0, models4gametable.MaxFloorPlanPlacements+1)
	for i := 0; i <= models4gametable.MaxFloorPlanPlacements; i++ {
		request.Placements = append(request.Placements, models4gametable.TablePlacement{
			TableID: "tbl-" + itoa(i),
			Shape:   models4gametable.PlacementShape{Kind: models4gametable.PlacementShapeRect, Width: 10, Height: 10},
		})
	}

	_, err := SaveVenueFloorPlan(member, testSpaceID, request)
	require.Error(t, err)

	// Nothing was written.
	got, err := GetVenueFloorPlan(member, testSpaceID)
	require.NoError(t, err)
	assert.Empty(t, got.Placements)
}

func TestSaveVenueFloorPlan_RejectsUnknownSchemaVersion(t *testing.T) {
	ctx, _ := newFloorPlanTestSpace(t, testMember)

	request := samplePlanRequest("")
	request.SchemaVersion = models4gametable.FloorPlanSchemaVersion + 99

	_, err := SaveVenueFloorPlan(userCtx(ctx, testMember), testSpaceID, request)
	require.Error(t, err)
}

func itoa(i int) string { return strconv.Itoa(i) }

func testCreatedAt() time.Time { return time.Date(2026, 9, 1, 12, 0, 0, 0, time.UTC) }

// The spaceId is a client-supplied path segment. coretypes.NewSpaceKey panics
// on a malformed one, so a bad id has to be refused here — a 400, never a
// crashed process.
func TestVenueFloorPlan_RejectsMalformedSpaceID(t *testing.T) {
	ctx, _ := newFloorPlanTestSpace(t, testMember)
	member := userCtx(ctx, testMember)

	for _, bad := range []coretypes.SpaceID{"", "Not-An-Id", "space-with-hyphens", "way_too_long_space_id_that_exceeds_the_limit"} {
		t.Run(string(bad), func(t *testing.T) {
			require.NotPanics(t, func() {
				_, err := GetVenueFloorPlan(member, bad)
				assert.Error(t, err)
				assert.True(t, validation.IsBadRequestError(err), "expected a bad-request error, got: %v", err)

				_, err = SaveVenueFloorPlan(member, bad, samplePlanRequest(""))
				assert.Error(t, err)
				assert.True(t, validation.IsBadRequestError(err), "expected a bad-request error, got: %v", err)
			})
		})
	}
}
