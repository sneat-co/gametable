package facade4gametable

import (
	"errors"
	"fmt"
	"time"

	"github.com/dal-go/dalgo/dal"
	"github.com/sneat-co/gametable/backend/const4gametable"
	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/sneat-core-modules/spaceus/dal4spaceus"
	"github.com/sneat-co/sneat-go-core/coretypes"
	"github.com/sneat-co/sneat-go-core/facade"
	"github.com/strongo/validation"
)

// floorPlanModuleID is the space-module record the floor plan lives in.
var floorPlanModuleID = coretypes.ExtID(const4gametable.ExtensionID)

// ErrFloorPlanConflict is returned when the plan in the database has moved on
// since the operator loaded it. The HTTP layer turns this into a 409 and the
// editor offers "Reload — someone else saved changes"; nothing is overwritten.
var ErrFloorPlanConflict = errors.New("floor plan was changed by someone else")

// IsFloorPlanConflict reports whether an error is the optimistic-concurrency
// rejection, so the HTTP layer can answer 409 without string matching.
func IsFloorPlanConflict(err error) bool {
	return errors.Is(err, ErrFloorPlanConflict)
}

type floorPlanWorkerParams = dal4spaceus.ModuleSpaceWorkerParams[*models4gametable.VenueFloorPlanDbo]

// checkSpaceID rejects a malformed space id BEFORE it reaches dal4spaceus.
//
// This is not belt-and-braces. coretypes.NewSpaceKey PANICS on an id that is
// not lowercase alphanumeric-or-underscore, and the space id on these routes
// comes straight out of a client-supplied URL path — so without this check a
// request to /v0/gametable/spaces/Not-An-Id/floor_plan would take the process
// down rather than return a 400.
func checkSpaceID(spaceID coretypes.SpaceID) error {
	if err := coretypes.ValidateSpaceID(spaceID); err != nil {
		return fmt.Errorf("%w: %v", validation.NewErrBadRequestFieldValue("spaceID", err.Error()), err)
	}
	return nil
}

// GetVenueFloorPlan reads a venue's stored layout.
//
// The read goes through the space worker rather than straight to the database
// precisely because the worker is what checks membership: it refuses a caller
// who is not in Space.Data.UserIDs with facade.ErrUnauthorized. A direct
// db.Get here would be a read path with no authorization at all.
//
// A venue that has never saved a plan is not an error: it gets an EMPTY plan,
// which renders an empty room. It is never seeded from anywhere else.
func GetVenueFloorPlan(ctx facade.ContextWithUser, spaceID coretypes.SpaceID) (*models4gametable.VenueFloorPlanDbo, error) {
	if err := checkSpaceID(spaceID); err != nil {
		return nil, err
	}
	var result *models4gametable.VenueFloorPlanDbo
	var decided error
	err := dal4spaceus.RunModuleSpaceWorkerWithUserCtx(ctx, spaceID, floorPlanModuleID,
		new(models4gametable.VenueFloorPlanDbo),
		func(ctx facade.ContextWithUser, tx dal.ReadwriteTransaction, params *floorPlanWorkerParams) error {
			decided = nil
			if err := params.GetRecords(ctx, tx); err != nil {
				decided = err
				return fmt.Errorf("failed to read the gametable space module record: %w", err)
			}
			// Nothing is marked as changed, so this transaction writes nothing.
			result = withDefaults(params.SpaceModuleEntry.Data)
			return nil
		})
	if err != nil {
		return nil, preferDecided(decided, err)
	}
	return result, nil
}

// SaveVenueFloorPlan stores a venue's layout, refusing the write when someone
// else has saved since the operator loaded the plan.
//
// The stored record is read INSIDE the transaction and its UpdatedAt compared
// with the caller's expectedUpdatedAt there — a comparison made against a
// pre-transaction snapshot would be a race with a wider window than the one it
// is meant to close.
func SaveVenueFloorPlan(
	ctx facade.ContextWithUser,
	spaceID coretypes.SpaceID,
	request models4gametable.SaveFloorPlanRequest,
) (*models4gametable.VenueFloorPlanDbo, error) {
	if err := checkSpaceID(spaceID); err != nil {
		return nil, err
	}
	if err := request.Validate(); err != nil {
		return nil, err
	}
	var saved *models4gametable.VenueFloorPlanDbo
	var decided error
	err := dal4spaceus.RunModuleSpaceWorkerWithUserCtx(ctx, spaceID, floorPlanModuleID,
		new(models4gametable.VenueFloorPlanDbo),
		func(ctx facade.ContextWithUser, tx dal.ReadwriteTransaction, params *floorPlanWorkerParams) error {
			decided = nil
			if err := params.GetRecords(ctx, tx); err != nil {
				decided = err
				return fmt.Errorf("failed to read the gametable space module record: %w", err)
			}
			stored := params.SpaceModuleEntry.Data
			if stored.UpdatedAt != request.ExpectedUpdatedAt {
				decided = fmt.Errorf(
					"%w: the stored plan was last saved at %q but this editor started from %q",
					ErrFloorPlanConflict, stored.UpdatedAt, request.ExpectedUpdatedAt)
				return decided
			}

			next := request.ToDbo(params.UserID(), models4gametable.FormatFloorPlanTimestamp(time.Now()))
			*stored = *next
			// No field-path updates: this record IS the floor plan, so the whole
			// of it is rewritten. dal4spaceus turns a changed record into an
			// Insert or a Set, and calls Validate() before either.
			params.SpaceModuleEntry.Record.MarkAsChanged()

			copied := *stored
			saved = &copied
			return nil
		})
	if err != nil {
		return nil, preferDecided(decided, err)
	}
	return saved, nil
}

// preferDecided returns the error the worker itself decided on, in preference
// to the one that came back out of the transaction runner.
//
// This is not tidiness. The dal4spaceus/dalgo call chain re-formats a worker
// error through several layers, and at least one of them uses %v rather than
// %w — which silently severs errors.Is from the sentinel underneath. Carrying
// the decided error out by hand is what keeps a conflict a 409 and a
// membership refusal a 403 instead of both collapsing into 500.
func preferDecided(decided, err error) error {
	if decided != nil {
		return decided
	}
	return err
}

// withDefaults fills in the schema version for a venue with no stored plan, so
// the client always receives a well-formed (if empty) plan.
func withDefaults(dbo *models4gametable.VenueFloorPlanDbo) *models4gametable.VenueFloorPlanDbo {
	result := *dbo
	if result.SchemaVersion == 0 {
		result.SchemaVersion = models4gametable.FloorPlanSchemaVersion
	}
	if result.Placements == nil {
		result.Placements = []models4gametable.TablePlacement{}
	}
	return &result
}
