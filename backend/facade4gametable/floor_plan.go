package facade4gametable

import (
	"errors"
	"fmt"
	"time"

	"github.com/dal-go/dalgo/dal"
	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/sneat-core-modules/spaceus/dal4spaceus"
	"github.com/sneat-co/sneat-go-core/coretypes"
	"github.com/sneat-co/sneat-go-core/facade"
	"github.com/strongo/validation"
)

// ErrFloorPlanConflict is returned when the plan in the database has moved on
// since the operator loaded it. The HTTP layer turns this into a 409 and the
// editor offers "Reload — someone else saved changes"; nothing is overwritten.
var ErrFloorPlanConflict = errors.New("floor plan was changed by someone else")

// IsFloorPlanConflict reports whether an error is the optimistic-concurrency
// rejection, so the HTTP layer can answer 409 without string matching.
func IsFloorPlanConflict(err error) bool {
	return errors.Is(err, ErrFloorPlanConflict)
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
	if err := requireSignedInUser(ctx); err != nil {
		return nil, err
	}
	if err := checkSpaceID(spaceID); err != nil {
		return nil, err
	}
	var result *models4gametable.VenueFloorPlanDbo
	var decided error
	err := dal4spaceus.RunModuleSpaceWorkerWithUserCtx(ctx, spaceID, venueModuleID,
		new(models4gametable.VenueFloorPlanDbo),
		func(ctx facade.ContextWithUser, tx dal.ReadwriteTransaction, params *venueModuleWorkerParams) error {
			decided = nil
			if err := params.GetRecords(ctx, tx); err != nil {
				decided = err
				return fmt.Errorf("failed to read the gametable space module record: %w", err)
			}
			// Nothing is marked as changed, so this transaction writes nothing.
			plan, readErr := withDefaults(params.SpaceModuleEntry.Data)
			if readErr != nil {
				decided = readErr
				return readErr
			}
			result = plan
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
	if err := requireSignedInUser(ctx); err != nil {
		return nil, err
	}
	if err := checkSpaceID(spaceID); err != nil {
		return nil, err
	}
	if err := request.Validate(); err != nil {
		return nil, err
	}
	var saved *models4gametable.VenueFloorPlanDbo
	var decided error
	err := dal4spaceus.RunModuleSpaceWorkerWithUserCtx(ctx, spaceID, venueModuleID,
		new(models4gametable.VenueFloorPlanDbo),
		func(ctx facade.ContextWithUser, tx dal.ReadwriteTransaction, params *venueModuleWorkerParams) error {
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
// Belt-and-braces, and worth being precise about why, because an earlier
// version of this comment claimed the dal4spaceus/dalgo chain severed
// errors.Is by wrapping with %v somewhere. That claim was wrong. Every frame in
// the chain wraps with %w, and a sentinel returned from the worker is still
// found by errors.Is at the top (TestSentinelSurvivesTheWorkerChain below pins
// that down, so a future dependency bump that DID break it would be caught
// here). The 500-instead-of-409 that prompted the claim had a different and
// fully sufficient cause: apicore.ReturnStatus ignores the status code it is
// given and derives its own, which only ever yields 400, 401 or 500.
//
// What this keeps is a narrow guarantee that costs nothing: the error the
// handler maps to a status is the exact error this package decided on, not
// whatever the transaction runner chose to return around it.
func preferDecided(decided, err error) error {
	if decided != nil {
		return decided
	}
	return err
}

// withDefaults fills in the schema version for a venue with no stored plan, so
// the client always receives a well-formed (if empty) plan — and refuses a
// stored version this build does not understand.
//
// The type's own doc comment promises that "a reader that does not recognise
// the stored version refuses the record rather than guessing at its meaning",
// and until now only the WRITE path kept that promise. A record written by a
// newer build would have been read out, handed to a client, and eventually
// saved back in whatever shape this build could make of it.
func withDefaults(dbo *models4gametable.VenueFloorPlanDbo) (*models4gametable.VenueFloorPlanDbo, error) {
	if dbo.SchemaVersion != 0 && dbo.SchemaVersion != models4gametable.FloorPlanSchemaVersion {
		return nil, validation.NewErrBadRequestFieldValue("schemaVersion",
			fmt.Sprintf("the stored floor plan is schemaVersion %d and this build reads %d",
				dbo.SchemaVersion, models4gametable.FloorPlanSchemaVersion))
	}
	result := *dbo
	if result.SchemaVersion == 0 {
		result.SchemaVersion = models4gametable.FloorPlanSchemaVersion
	}
	if result.Placements == nil {
		result.Placements = []models4gametable.TablePlacement{}
	}
	return &result, nil
}
