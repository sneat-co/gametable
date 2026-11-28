package gametableext

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/dal-go/dalgo/dal"
	"github.com/sneat-co/gametable/backend/const4gametable"
	"github.com/sneat-co/gametable/backend/facade4gametable"
	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/sneat-core-modules/spaceus/dbo4spaceus"
	"github.com/sneat-co/sneat-go-core/apicore"
	"github.com/sneat-co/sneat-go-core/apicore/verify"
	"github.com/sneat-co/sneat-go-core/coretypes"
	"github.com/sneat-co/sneat-go-core/facade"
	"github.com/sneat-co/sneat-go-core/models/dbmodels"
	"github.com/sneat-co/sneat-go-core/sneatcoretesting"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

const (
	venueRouteSpaceID  = coretypes.SpaceID("gathering_limerick")
	venueRouteMember   = "user-operator-1"
	venueRouteOutsider = "user-not-a-member"
	floorPlanURL       = "/v0/gametable/spaces/gathering_limerick/floor_plan"
)

// The verification options ARE the security contract of these routes, so they
// are asserted directly rather than inferred from handler behaviour.
//
// dal4spaceus authorizes a non-empty userID against the space's member list
// but lets an EMPTY one through, so AuthenticationRequired(true) is what
// actually keeps an anonymous caller out. And the platform's 7KB default body
// cap would reject a real venue layout, which is why the write route raises it.
func TestFloorPlanRoutes_VerificationOptions(t *testing.T) {
	assert.True(t, floorPlanReadOptions.AuthenticationRequired(),
		"the floor plan read route must require authentication")
	assert.Equal(t, int64(0), floorPlanReadOptions.MaximumContentLength(),
		"a GET carries no body")

	assert.True(t, floorPlanWriteOptions.AuthenticationRequired(),
		"the floor plan write route must require authentication")
	assert.Equal(t, verify.MinJSONRequestSize, floorPlanWriteOptions.MinimumContentLength())
	assert.Equal(t, int64(256*1024), floorPlanWriteOptions.MaximumContentLength())
	assert.Greater(t, floorPlanWriteOptions.MaximumContentLength(), verify.DefaultMaxJSONRequestSize,
		"the default JSON cap is too small for a real floor plan")
}

func TestRegisterFloorPlanRoutes(t *testing.T) {
	registered := map[string]bool{}
	registerFloorPlanRoutes(func(method, path string, handler http.HandlerFunc) {
		require.NotNil(t, handler)
		registered[method+" "+path] = true
	})
	assert.True(t, registered["GET /v0/gametable/spaces/:spaceId/floor_plan"], "GET route missing: %v", registered)
	assert.True(t, registered["PUT /v0/gametable/spaces/:spaceId/floor_plan"], "PUT route missing: %v", registered)
	assert.Len(t, registered, 2)
}

// The floor plan facade looks the extension id up through const4gametable
// because gametableext imports the facade and not the other way round. The two
// must not drift: they name the same stored record.
func TestExtensionIDsAgree(t *testing.T) {
	assert.Equal(t, const4gametable.ExtensionID, ExtensionID)
}

// stubVerification replaces apicore's verifiers for the duration of one test.
//
// The verifiers themselves are the platform's, already tested there, and they
// need a real Firebase token. What is under test here is OUR handler: does it
// read the space id out of the path, and does it turn each facade outcome into
// the right status code.
func stubVerification(t *testing.T, ctx facade.ContextWithUser) {
	t.Helper()
	originalVerify := apicore.VerifyRequestAndCreateUserContext
	originalDecode := apicore.VerifyAuthenticatedRequestAndDecodeBody
	t.Cleanup(func() {
		apicore.VerifyRequestAndCreateUserContext = originalVerify
		apicore.VerifyAuthenticatedRequestAndDecodeBody = originalDecode
	})
	apicore.VerifyRequestAndCreateUserContext = func(
		_ http.ResponseWriter, _ *http.Request, _ verify.RequestOptions,
	) (facade.ContextWithUser, error) {
		return ctx, nil
	}
	apicore.VerifyAuthenticatedRequestAndDecodeBody = func(
		_ http.ResponseWriter, r *http.Request, _ verify.RequestOptions, request facade.Request,
	) (facade.ContextWithUser, error) {
		if err := json.NewDecoder(r.Body).Decode(request); err != nil {
			return nil, err
		}
		return ctx, nil
	}
}

func newVenueRouteSpace(t *testing.T, memberIDs ...string) context.Context {
	t.Helper()
	ctx, db := sneatcoretesting.SetupMemoryDB(t)

	space := dbo4spaceus.NewSpaceEntry(venueRouteSpaceID)
	space.Data.Type = coretypes.SpaceTypeCompany
	space.Data.Title = "The Gathering"
	space.Data.Status = dbmodels.StatusActive
	space.Data.UserIDs = memberIDs
	space.Data.CreatedAt = time.Date(2026, 9, 1, 12, 0, 0, 0, time.UTC)
	space.Data.CreatedBy = memberIDs[0]
	space.Data.IncreaseVersion(time.Date(2026, 9, 1, 12, 0, 0, 0, time.UTC), memberIDs[0])

	require.NoError(t, db.RunReadwriteTransaction(ctx, func(ctx context.Context, tx dal.ReadwriteTransaction) error {
		return tx.Insert(ctx, space.Record)
	}))
	return ctx
}

func floorPlanPutBody(t *testing.T, expectedUpdatedAt string) *bytes.Reader {
	t.Helper()
	body, err := json.Marshal(models4gametable.SaveFloorPlanRequest{
		ExpectedUpdatedAt: expectedUpdatedAt,
		SchemaVersion:     models4gametable.FloorPlanSchemaVersion,
		Width:             1200,
		Height:            800,
		Placements: []models4gametable.TablePlacement{{
			TableID: "tbl-1",
			Label:   "Table 1",
			X:       200,
			Y:       150,
			Shape:   models4gametable.PlacementShape{Kind: models4gametable.PlacementShapeRect, Width: 120, Height: 120},
			Seats:   []models4gametable.SeatSpec{{ID: "tbl-1-seat-1", Kind: models4gametable.SeatKindChair}},
		}},
	})
	require.NoError(t, err)
	return bytes.NewReader(body)
}

func TestHandleGetVenueFloorPlan_ReturnsEmptyPlanForNewVenue(t *testing.T) {
	ctx := newVenueRouteSpace(t, venueRouteMember)
	stubVerification(t, facade.NewContextWithUserID(ctx, venueRouteMember))

	w := httptest.NewRecorder()
	handleGetVenueFloorPlan(w, httptest.NewRequest(http.MethodGet, floorPlanURL, nil))

	require.Equal(t, http.StatusOK, w.Code, w.Body.String())
	var plan models4gametable.VenueFloorPlanDbo
	require.NoError(t, json.NewDecoder(w.Body).Decode(&plan))
	assert.Equal(t, models4gametable.FloorPlanSchemaVersion, plan.SchemaVersion)
	assert.Empty(t, plan.Placements)
}

func TestHandlePutVenueFloorPlan_SavesThenReadsBack(t *testing.T) {
	ctx := newVenueRouteSpace(t, venueRouteMember)
	stubVerification(t, facade.NewContextWithUserID(ctx, venueRouteMember))

	w := httptest.NewRecorder()
	handlePutVenueFloorPlan(w, httptest.NewRequest(http.MethodPut, floorPlanURL, floorPlanPutBody(t, "")))
	require.Equal(t, http.StatusOK, w.Code, w.Body.String())

	var saved models4gametable.VenueFloorPlanDbo
	require.NoError(t, json.NewDecoder(w.Body).Decode(&saved))
	assert.NotEmpty(t, saved.UpdatedAt)
	assert.Equal(t, venueRouteMember, saved.UpdatedBy)

	wGet := httptest.NewRecorder()
	handleGetVenueFloorPlan(wGet, httptest.NewRequest(http.MethodGet, floorPlanURL, nil))
	require.Equal(t, http.StatusOK, wGet.Code)
	var got models4gametable.VenueFloorPlanDbo
	require.NoError(t, json.NewDecoder(wGet.Body).Decode(&got))
	require.Len(t, got.Placements, 1)
	assert.Equal(t, "tbl-1", got.Placements[0].TableID)
}

// The membership test the security review asked for: a signed-in user who is
// not a member of this venue must not be able to write its layout.
func TestHandlePutVenueFloorPlan_NonMemberIsRefused(t *testing.T) {
	ctx := newVenueRouteSpace(t, venueRouteMember)
	stubVerification(t, facade.NewContextWithUserID(ctx, venueRouteOutsider))

	w := httptest.NewRecorder()
	handlePutVenueFloorPlan(w, httptest.NewRequest(http.MethodPut, floorPlanURL, floorPlanPutBody(t, "")))

	assert.Contains(t, []int{http.StatusUnauthorized, http.StatusForbidden}, w.Code,
		"a non-member PUT must be refused, got %d: %s", w.Code, w.Body.String())
}

func TestHandleGetVenueFloorPlan_NonMemberIsRefused(t *testing.T) {
	ctx := newVenueRouteSpace(t, venueRouteMember)
	stubVerification(t, facade.NewContextWithUserID(ctx, venueRouteOutsider))

	w := httptest.NewRecorder()
	handleGetVenueFloorPlan(w, httptest.NewRequest(http.MethodGet, floorPlanURL, nil))

	assert.Contains(t, []int{http.StatusUnauthorized, http.StatusForbidden}, w.Code,
		"a non-member GET must be refused, got %d: %s", w.Code, w.Body.String())
}

// The 409 handler test: a stale expectedUpdatedAt must come back as Conflict,
// so the editor can offer "Reload — someone else saved changes".
func TestHandlePutVenueFloorPlan_StaleExpectedUpdatedAtIsConflict(t *testing.T) {
	ctx := newVenueRouteSpace(t, venueRouteMember)
	stubVerification(t, facade.NewContextWithUserID(ctx, venueRouteMember))

	first := httptest.NewRecorder()
	handlePutVenueFloorPlan(first, httptest.NewRequest(http.MethodPut, floorPlanURL, floorPlanPutBody(t, "")))
	require.Equal(t, http.StatusOK, first.Code, first.Body.String())

	stale := httptest.NewRecorder()
	handlePutVenueFloorPlan(stale, httptest.NewRequest(http.MethodPut, floorPlanURL, floorPlanPutBody(t, "")))
	assert.Equal(t, http.StatusConflict, stale.Code, stale.Body.String())
}

// A malformed space id in the path is a 400, not a panic: coretypes.NewSpaceKey
// panics on one, and the path segment is client-supplied.
func TestHandleGetVenueFloorPlan_MalformedSpaceIDIsBadRequest(t *testing.T) {
	ctx := newVenueRouteSpace(t, venueRouteMember)
	stubVerification(t, facade.NewContextWithUserID(ctx, venueRouteMember))

	w := httptest.NewRecorder()
	require.NotPanics(t, func() {
		handleGetVenueFloorPlan(w, httptest.NewRequest(http.MethodGet, "/v0/gametable/spaces/Not-An-Id/floor_plan", nil))
	})
	assert.Equal(t, http.StatusBadRequest, w.Code, w.Body.String())
}

func TestHandleGetVenueFloorPlan_MissingSpaceIDIsBadRequest(t *testing.T) {
	ctx := newVenueRouteSpace(t, venueRouteMember)
	stubVerification(t, facade.NewContextWithUserID(ctx, venueRouteMember))

	w := httptest.NewRecorder()
	handleGetVenueFloorPlan(w, httptest.NewRequest(http.MethodGet, "/v0/gametable/floor_plan", nil))
	assert.Equal(t, http.StatusBadRequest, w.Code, w.Body.String())
}

func insertSystemRouteSpace(t *testing.T, ctx context.Context, spaceID coretypes.SpaceID, memberIDs ...string) {
	t.Helper()
	db, err := facade.GetSneatDB(ctx)
	require.NoError(t, err)

	space := dbo4spaceus.NewSpaceEntry(spaceID)
	space.Data.Type = coretypes.SpaceTypeSystem
	space.Data.Title = "System Space"
	space.Data.Status = dbmodels.StatusActive
	space.Data.UserIDs = memberIDs
	space.Data.CreatedAt = time.Date(2026, 9, 1, 12, 0, 0, 0, time.UTC)
	space.Data.CreatedBy = memberIDs[0]
	space.Data.IncreaseVersion(time.Date(2026, 9, 1, 12, 0, 0, 0, time.UTC), memberIDs[0])

	require.NoError(t, space.Data.Validate())
	require.NoError(t, db.RunReadwriteTransaction(ctx, func(ctx context.Context, tx dal.ReadwriteTransaction) error {
		return tx.Insert(ctx, space.Record)
	}))
}

// A space that does not exist gets the same 403 refusal as a space the caller
// is not a member of, so the response does not reveal whether a space exists
// (dal4spaceus / sneat-core-modules#416).
func TestHandleGetVenueFloorPlan_UnknownSpaceIsForbidden(t *testing.T) {
	ctx := newVenueRouteSpace(t, venueRouteMember)
	stubVerification(t, facade.NewContextWithUserID(ctx, venueRouteMember))

	w := httptest.NewRecorder()
	handleGetVenueFloorPlan(w, httptest.NewRequest(http.MethodGet, "/v0/gametable/spaces/no_such_venue/floor_plan", nil))

	assert.Equal(t, http.StatusForbidden, w.Code, w.Body.String())
	assert.Contains(t, w.Body.String(), "forbidden")
}

// A system Space is still member-gated on GameTable routes: a signed-in
// non-member gets 403 with a body byte-identical to an unknown Space so neither
// space existence nor space type leaks, and PUT writes nothing.
func TestFloorPlanRoutes_SystemSpaceNonMemberMatchesUnknownSpace(t *testing.T) {
	const systemSpaceID = coretypes.SpaceID("system_catalog")
	const unknownSpaceID = coretypes.SpaceID("no_such_venue")

	ctx := newVenueRouteSpace(t, venueRouteMember)
	insertSystemRouteSpace(t, ctx, systemSpaceID, venueRouteMember)
	stubVerification(t, facade.NewContextWithUserID(ctx, venueRouteOutsider))

	t.Run("GET", func(t *testing.T) {
		wSys := httptest.NewRecorder()
		handleGetVenueFloorPlan(wSys, httptest.NewRequest(http.MethodGet, "/v0/gametable/spaces/"+string(systemSpaceID)+"/floor_plan", nil))

		wUnknown := httptest.NewRecorder()
		handleGetVenueFloorPlan(wUnknown, httptest.NewRequest(http.MethodGet, "/v0/gametable/spaces/"+string(unknownSpaceID)+"/floor_plan", nil))

		assert.Equal(t, http.StatusForbidden, wSys.Code, wSys.Body.String())
		assert.Equal(t, http.StatusForbidden, wUnknown.Code, wUnknown.Body.String())
		assert.Equal(t, wUnknown.Body.String(), wSys.Body.String())
	})

	t.Run("PUT", func(t *testing.T) {
		wSys := httptest.NewRecorder()
		handlePutVenueFloorPlan(wSys, httptest.NewRequest(http.MethodPut, "/v0/gametable/spaces/"+string(systemSpaceID)+"/floor_plan", floorPlanPutBody(t, "")))

		wUnknown := httptest.NewRecorder()
		handlePutVenueFloorPlan(wUnknown, httptest.NewRequest(http.MethodPut, "/v0/gametable/spaces/"+string(unknownSpaceID)+"/floor_plan", floorPlanPutBody(t, "")))

		assert.Equal(t, http.StatusForbidden, wSys.Code, wSys.Body.String())
		assert.Equal(t, http.StatusForbidden, wUnknown.Code, wUnknown.Body.String())
		assert.Equal(t, wUnknown.Body.String(), wSys.Body.String())

		// Verify the refused PUT wrote nothing to the system Space.
		stubVerification(t, facade.NewContextWithUserID(ctx, venueRouteMember))
		wCheck := httptest.NewRecorder()
		handleGetVenueFloorPlan(wCheck, httptest.NewRequest(http.MethodGet, "/v0/gametable/spaces/"+string(systemSpaceID)+"/floor_plan", nil))
		require.Equal(t, http.StatusOK, wCheck.Code, wCheck.Body.String())
		var plan models4gametable.VenueFloorPlanDbo
		require.NoError(t, json.NewDecoder(wCheck.Body).Decode(&plan))
		assert.Empty(t, plan.Placements)
	})
}

// A 500 is the one branch whose error text has not been shaped for an audience:
// it can carry dalgo record keys and wrapped driver messages. It is logged, not
// returned.
func TestFloorPlanErrors_DoNotLeakInternalDetailOnA500(t *testing.T) {
	w := httptest.NewRecorder()
	r := httptest.NewRequest(http.MethodGet, floorPlanURL, nil)

	returnFloorPlanError(w, r, errors.New("dalgo: key /spaces/x/ext/gametable exploded at internal/driver.go:412"))

	assert.Equal(t, http.StatusInternalServerError, w.Code)
	body := w.Body.String()
	assert.Contains(t, body, "internal_error")
	assert.NotContains(t, body, "driver.go")
	assert.NotContains(t, body, "/spaces/x/ext/gametable")
}

// The classified branches ARE deliberate messages, and the editor needs them.
func TestFloorPlanErrors_ExplainTheClassifiedCases(t *testing.T) {
	w := httptest.NewRecorder()
	returnFloorPlanError(w, httptest.NewRequest(http.MethodGet, floorPlanURL, nil),
		fmt.Errorf("%w: stored at X, editor started from Y", facade4gametable.ErrFloorPlanConflict))
	assert.Equal(t, http.StatusConflict, w.Code)
	assert.Contains(t, w.Body.String(), "editor started from Y")
}
