package facade4gametable

import (
	"context"
	"errors"
	"fmt"
	"strconv"
	"testing"
	"time"

	"github.com/dal-go/dalgo/dal"
	dalrecord "github.com/dal-go/record"
	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/sneat-core-modules/spaceus/dal4spaceus"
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

// anonymousUserContext is the shape an in-process caller with no signed-in user
// would arrive with. facade.NewContextWithUserID panics on an empty id, so the
// only way to reach that state — and the only way to test the guard against it
// — is a UserContext that reports one.
type anonymousUserContext struct{}

func (anonymousUserContext) GetUserID() string { return "" }

func anonymousCtx(ctx context.Context) facade.ContextWithUser {
	return facade.NewContextWithUser(ctx, anonymousUserContext{})
}

// rawFloorPlanRecord stands in for a record written by a future build.
type rawFloorPlanRecord struct {
	SchemaVersion int    `json:"schemaVersion" firestore:"schemaVersion"`
	UpdatedAt     string `json:"updatedAt" firestore:"updatedAt"`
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

func insertSystemTestSpace(t *testing.T, ctx context.Context, db dal.DB, spaceID coretypes.SpaceID, memberIDs ...string) {
	t.Helper()
	space := dbo4spaceus.NewSpaceEntry(spaceID)
	space.Data.Type = coretypes.SpaceTypeSystem
	space.Data.Title = "System Space"
	space.Data.Status = dbmodels.StatusActive
	space.Data.UserIDs = memberIDs
	space.Data.CreatedAt = testCreatedAt()
	space.Data.CreatedBy = memberIDs[0]
	space.Data.IncreaseVersion(testCreatedAt(), memberIDs[0])

	require.NoError(t, space.Data.Validate(), "the system test space itself must be valid")
	require.NoError(t, db.RunReadwriteTransaction(ctx, func(ctx context.Context, tx dal.ReadwriteTransaction) error {
		return tx.Insert(ctx, space.Record)
	}))
}

func TestVenueFloorPlan_RejectsNonMemberOnSystemSpace(t *testing.T) {
	const systemSpaceID = coretypes.SpaceID("system_catalog")
	ctx, db := newFloorPlanTestSpace(t, testMember)
	insertSystemTestSpace(t, ctx, db, systemSpaceID, testMember)

	outsider := userCtx(ctx, testOutside)

	_, getErr := GetVenueFloorPlan(outsider, systemSpaceID)
	require.ErrorIs(t, getErr, dal4spaceus.ErrNotSpaceMember)
	assert.Equal(t, dal4spaceus.ErrNotSpaceMember.Error(), getErr.Error(),
		"system space non-member read refusal must be unwrapped ErrNotSpaceMember")

	_, saveErr := SaveVenueFloorPlan(outsider, systemSpaceID, samplePlanRequest(""))
	require.ErrorIs(t, saveErr, dal4spaceus.ErrNotSpaceMember)
	assert.Equal(t, dal4spaceus.ErrNotSpaceMember.Error(), saveErr.Error(),
		"system space non-member write refusal must be unwrapped ErrNotSpaceMember")

	// Nothing was written to the system space.
	got, err := GetVenueFloorPlan(userCtx(ctx, testMember), systemSpaceID)
	require.NoError(t, err)
	assert.Empty(t, got.Placements)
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

// dal4spaceus skips its membership check entirely for an empty user id, so
// without this guard the HTTP route's AuthenticationRequired option would be
// the ONLY thing keeping an anonymous caller out — and any future in-process
// caller (a bot handler, a cron job) would get unauthenticated read and write.
func TestVenueFloorPlan_RejectsCallerWithNoUser(t *testing.T) {
	ctx, _ := newFloorPlanTestSpace(t, testMember)
	anonymous := anonymousCtx(ctx)

	_, err := GetVenueFloorPlan(anonymous, testSpaceID)
	require.Error(t, err)
	assert.True(t, errors.Is(err, facade.ErrUnauthorized), "anonymous read must be unauthorized, got: %v", err)

	_, err = SaveVenueFloorPlan(anonymous, testSpaceID, samplePlanRequest(""))
	require.Error(t, err)
	assert.True(t, errors.Is(err, facade.ErrUnauthorized), "anonymous write must be unauthorized, got: %v", err)

	// And nothing was written by the refused save.
	got, err := GetVenueFloorPlan(userCtx(ctx, testMember), testSpaceID)
	require.NoError(t, err)
	assert.Empty(t, got.Placements)
}

// The DBO's own doc comment promises a reader refuses a version it does not
// recognise. Until this test the WRITE path kept that promise and the read path
// did not.
func TestGetVenueFloorPlan_RefusesAStoredVersionItCannotRead(t *testing.T) {
	ctx, db := newFloorPlanTestSpace(t, testMember)
	member := userCtx(ctx, testMember)

	_, err := SaveVenueFloorPlan(member, testSpaceID, samplePlanRequest(""))
	require.NoError(t, err)

	// Rewrite the stored record as a future build would have left it.
	// Written through a bare struct with no Validate method, because the real
	// DBO refuses to serialise an unknown version — which is the point: only a
	// build that understood version 2 could have written this record.
	moduleKey := coretypes.NewSpaceModuleKey(testSpaceID, venueModuleID)
	future := &rawFloorPlanRecord{
		SchemaVersion: models4gametable.FloorPlanSchemaVersion + 1,
		UpdatedAt:     "2099-01-01T00:00:00Z",
	}
	require.NoError(t, db.RunReadwriteTransaction(ctx, func(ctx context.Context, tx dal.ReadwriteTransaction) error {
		return tx.Set(ctx, dalrecord.NewRecordWithData(moduleKey, future))
	}))

	_, err = GetVenueFloorPlan(member, testSpaceID)
	require.Error(t, err)
	assert.True(t, validation.IsBadRequestError(err), "expected a bad-request error, got: %v", err)
	assert.Contains(t, err.Error(), "schemaVersion")
}

// preferDecided is belt-and-braces, not a workaround: this pins down that a
// sentinel returned by the worker is still found by errors.Is at the top of the
// dal4spaceus/dalgo chain, so a dependency bump that DID sever it would fail
// here rather than silently turning every 409 into a 500.
func TestSentinelSurvivesTheWorkerChain(t *testing.T) {
	ctx, _ := newFloorPlanTestSpace(t, testMember)
	sentinel := errors.New("probe sentinel")

	err := dal4spaceus.RunModuleSpaceWorkerWithUserCtx(userCtx(ctx, testMember), testSpaceID, venueModuleID,
		new(models4gametable.VenueFloorPlanDbo),
		func(_ facade.ContextWithUser, _ dal.ReadwriteTransaction, _ *venueModuleWorkerParams) error {
			return fmt.Errorf("%w: wrapped by the worker", sentinel)
		})

	require.Error(t, err)
	assert.True(t, errors.Is(err, sentinel),
		"errors.Is no longer finds a worker sentinel through dal4spaceus/dalgo: %v", err)
}

type failedFloorPlanPreloadDB struct {
	dal.DB
	failure       error
	reads, writes int
}
type failedFloorPlanPreloadTx struct {
	dal.ReadwriteTransaction
	db *failedFloorPlanPreloadDB
}

func (db *failedFloorPlanPreloadDB) RunReadwriteTransaction(ctx context.Context, worker dal.RWTxWorker, opts ...dal.TransactionOption) error {
	return db.DB.RunReadwriteTransaction(ctx, func(ctx context.Context, tx dal.ReadwriteTransaction) error {
		return worker(ctx, &failedFloorPlanPreloadTx{ReadwriteTransaction: tx, db: db})
	}, opts...)
}
func (tx *failedFloorPlanPreloadTx) GetMulti(context.Context, []dalrecord.Record) error {
	tx.db.reads++
	return tx.db.failure
}
func (tx *failedFloorPlanPreloadTx) Set(ctx context.Context, r dalrecord.Record) error {
	tx.db.writes++
	return tx.ReadwriteTransaction.Set(ctx, r)
}
func (tx *failedFloorPlanPreloadTx) Insert(ctx context.Context, r dalrecord.Record, opts ...dal.InsertOption) error {
	tx.db.writes++
	return tx.ReadwriteTransaction.Insert(ctx, r, opts...)
}
func TestFloorPlanFailedPreloadNeverInvokesWorker(t *testing.T) {
	ctx, base := newFloorPlanTestSpace(t, testMember)
	sentinel := errors.New("transactional preload unavailable")
	db := &failedFloorPlanPreloadDB{DB: base, failure: sentinel}
	member := userCtx(facade.WithSneatDB(ctx, db), testMember)
	if plan, err := GetVenueFloorPlan(member, testSpaceID); !errors.Is(err, sentinel) || plan != nil {
		t.Fatalf("get escaped failed preload: %+v %v", plan, err)
	}
	if plan, err := SaveVenueFloorPlan(member, testSpaceID, samplePlanRequest("")); !errors.Is(err, sentinel) || plan != nil {
		t.Fatalf("save escaped failed preload: %+v %v", plan, err)
	}
	called := false
	err := dal4spaceus.RunModuleSpaceWorkerWithUserCtx(member, testSpaceID, venueModuleID, new(models4gametable.VenueFloorPlanDbo), func(facade.ContextWithUser, dal.ReadwriteTransaction, *venueModuleWorkerParams) error {
		called = true
		return nil
	})
	if !errors.Is(err, sentinel) || called || db.writes != 0 || db.reads != 3 {
		t.Fatalf("preload failure reached callback: called=%v writes=%d reads=%d err=%v", called, db.writes, db.reads, err)
	}
}
