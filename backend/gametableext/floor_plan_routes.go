package gametableext

import (
	"errors"
	"net/http"

	dalrecord "github.com/dal-go/record"
	"github.com/sneat-co/gametable/backend/facade4gametable"
	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/sneat-go-core/apicore"
	"github.com/sneat-co/sneat-go-core/apicore/verify"
	"github.com/sneat-co/sneat-go-core/facade"
	"github.com/strongo/logus"
	"github.com/strongo/validation"
)

// The floor plan routes are VERIFIED requests. So, since this stream, are the
// venue bot routes next door in telegram_bot_routes.go — they were not, and
// this comment used to say so.
//
// Two things ride on going through apicore.VerifyRequest*:
//  1. authentication. dal4spaceus authorizes a NON-EMPTY userID against the
//     space's member list, but it does not reject an EMPTY one — so
//     verify.AuthenticationRequired(true) here is load-bearing, not decoration.
//     Without it an anonymous caller would sail past the membership check.
//  2. CORS. Access-Control-Allow-Origin is set inside apicore.VerifyRequest
//     (httpserver.AccessControlAllowOrigin), so a handler that skips
//     verification also produces responses the browser refuses to read.
//
// The spaceId in the path is an untrusted lookup key and nothing more. The
// authorization decision belongs to the space worker, which checks the signed
// -in user against Space.Data.UserIDs — never to the path.

// maxFloorPlanRequestBytes caps a floor-plan PUT body.
//
// The platform default for a JSON request is verify.DefaultMaxJSONRequestSize
// (7KB), which a real venue layout exceeds long before it is interesting: 300
// placements with seats and custom outlines is comfortably past it. 256KB is
// the outer bound; the meaningful limits are the per-plan caps enforced by
// VenueFloorPlanDbo.Validate().
const maxFloorPlanRequestBytes = 256 * 1024

// floorPlanReadOptions: authenticated, and no request body at all.
var floorPlanReadOptions = verify.NoContentAuthRequired

// floorPlanWriteOptions: authenticated, JSON body, raised size cap.
var floorPlanWriteOptions = verify.Request(
	verify.AuthenticationRequired(true),
	verify.MinimumContentLength(verify.MinJSONRequestSize),
	verify.MaximumContentLength(maxFloorPlanRequestBytes),
)

// registerFloorPlanRoutes wires the two floor-plan routes.
//
// Kept in its own file so route registration for this feature does not have to
// grow module.go beyond the two lines that call it.
func registerFloorPlanRoutes(handle func(method, path string, handler http.HandlerFunc)) {
	handle(http.MethodGet, "/v0/gametable/spaces/:spaceId/floor_plan", handleGetVenueFloorPlan)
	handle(http.MethodPut, "/v0/gametable/spaces/:spaceId/floor_plan", handlePutVenueFloorPlan)
}

func handleGetVenueFloorPlan(w http.ResponseWriter, r *http.Request) {
	ctx, err := apicore.VerifyRequestAndCreateUserContext(w, r, floorPlanReadOptions)
	if err != nil {
		// The response has already been written by the verifier.
		return
	}
	spaceID, err := extractSpaceIDFromPath(r.URL.Path)
	if err != nil {
		writeRouteError(w, r, http.StatusBadRequest, "bad_request", err.Error())
		return
	}
	plan, err := facade4gametable.GetVenueFloorPlan(ctx, spaceID)
	if err != nil {
		returnFloorPlanError(w, r, err)
		return
	}
	apicore.ReturnJSON(ctx, w, r, http.StatusOK, nil, plan)
}

func handlePutVenueFloorPlan(w http.ResponseWriter, r *http.Request) {
	var request models4gametable.SaveFloorPlanRequest
	ctx, err := apicore.VerifyAuthenticatedRequestAndDecodeBody(w, r, floorPlanWriteOptions, &request)
	if err != nil {
		return
	}
	spaceID, err := extractSpaceIDFromPath(r.URL.Path)
	if err != nil {
		writeRouteError(w, r, http.StatusBadRequest, "bad_request", err.Error())
		return
	}
	saved, err := facade4gametable.SaveVenueFloorPlan(ctx, spaceID, request)
	if err != nil {
		returnFloorPlanError(w, r, err)
		return
	}
	apicore.ReturnJSON(ctx, w, r, http.StatusOK, nil, saved)
}

// returnFloorPlanError maps a facade error onto the status an editor can act
// on: 409 means "reload, someone else saved", 403 means "you are not a member
// of this venue", 400 means "this plan is not storable".
func returnFloorPlanError(w http.ResponseWriter, r *http.Request, err error) {
	switch {
	case facade4gametable.IsFloorPlanConflict(err):
		writeRouteError(w, r, http.StatusConflict, "floor_plan_conflict", err.Error())
	case errors.Is(err, facade.ErrUnauthorized):
		writeRouteError(w, r, http.StatusForbidden, "forbidden", err.Error())
	case dalrecord.IsNotFound(err):
		// The space itself is not there. That is a fact about the URL, not a
		// fault in the request body or the caller's membership.
		writeRouteError(w, r, http.StatusNotFound, "not_found", "no such venue space")
	case validation.IsBadRequestError(err):
		writeRouteError(w, r, http.StatusBadRequest, "bad_request", err.Error())
	default:
		// A 500 is an unclassified internal fault, and its error text is the
		// one thing here that has not been shaped for an audience. It can carry
		// dalgo record keys, wrapped driver messages and internal call frames,
		// so it is logged and not returned. The classified branches above are
		// deliberate messages and are safe to send.
		logus.Errorf(r.Context(), "floor plan request failed: %v", err)
		writeRouteError(w, r, http.StatusInternalServerError, "internal_error",
			"the floor plan request could not be completed")
	}
}
