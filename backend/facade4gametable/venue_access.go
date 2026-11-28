package facade4gametable

import (
	"fmt"

	"github.com/dal-go/dalgo/dal"
	"github.com/sneat-co/gametable/backend/const4gametable"
	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/sneat-core-modules/spaceus/dal4spaceus"
	"github.com/sneat-co/sneat-go-core/coretypes"
	"github.com/sneat-co/sneat-go-core/facade"
	"github.com/strongo/validation"
)

// The access guards every venue-scoped GameTable operation goes through.
//
// They live together, in one file, because they are one rule with three parts:
// a caller must be signed in, the space id they name must be a space id at all,
// and they must be a member of that Space. The floor plan routes have applied
// all three since they were built; the venue bot routes applied none of them
// until now, which meant anyone who knew (or guessed) a space id could attach
// or detach a Telegram bot token to any venue on the platform.

// venueModuleID is the space-module record every GameTable feature hangs off:
// one document per Space, keyed by this extension's id. Its payload today is
// the venue floor plan, which is why reading it is also how membership is
// proven below — the space worker refuses a non-member before the read.
var venueModuleID = coretypes.ExtID(const4gametable.ExtensionID)

type venueModuleWorkerParams = dal4spaceus.ModuleSpaceWorkerParams[*models4gametable.VenueFloorPlanDbo]

// requireSignedInUser refuses a caller with no user id.
//
// Defense in depth, and it is defending against something real. dal4spaceus
// SKIPS its membership check entirely when the user id is empty — it only
// compares a NON-empty id against Space.Data.UserIDs — so the only thing
// keeping an anonymous caller out is the verify.AuthenticationRequired(true)
// option on the HTTP route. That makes the facade unsafe for any caller that
// does not come through such a route: a bot handler, a cron job, or a future
// internal call would get unauthenticated read AND write with no error at all.
// The guarantee belongs here, next to the data.
func requireSignedInUser(ctx facade.ContextWithUser) error {
	if ctx.User().GetUserID() == "" {
		return fmt.Errorf("%w: this operation requires a signed-in user", facade.ErrUnauthorized)
	}
	return nil
}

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

// RequireVenueMember refuses a caller who is not a member of the venue's Space.
//
// It is the whole authorization decision for the venue bot routes, and it is
// deliberately the SAME mechanism the floor plan uses rather than a second one:
// dal4spaceus.RunModuleSpaceWorkerWithUserCtx loads the Space before opening a
// transaction, and params.RequireSpaceMember checks Space.Data.UserIDs inside
// the transaction regardless of Space type (including SpaceTypeSystem, which
// authorizeSpaceAccess and GetRecords otherwise exempt for any signed-in user).
// A space that does not exist, an ordinary space the caller is not in, and a
// system space the caller is not in all return the unwrapped ErrNotSpaceMember
// refusal (via dal4spaceus.AsSpaceMemberRefusal, wrapping facade.ErrUnauthorized),
// so the HTTP layer answers 403 with a byte-identical body and does not reveal
// whether a space exists or its type (sneat-core-modules#416).
//
// The spaceId in the path is an untrusted lookup key and nothing more. Nothing
// here trusts it for anything but naming the record to check.
//
// Nothing is marked as changed, so the transaction this opens writes nothing.
func RequireVenueMember(ctx facade.ContextWithUser, spaceID coretypes.SpaceID) error {
	if err := requireSignedInUser(ctx); err != nil {
		return err
	}
	if err := checkSpaceID(spaceID); err != nil {
		return err
	}
	err := dal4spaceus.RunModuleSpaceWorkerWithUserCtx(ctx, spaceID, venueModuleID,
		new(models4gametable.VenueFloorPlanDbo),
		func(ctx facade.ContextWithUser, tx dal.ReadwriteTransaction, params *venueModuleWorkerParams) error {
			if err := params.RequireSpaceMember(ctx, tx); err != nil {
				return err
			}
			return params.GetRecords(ctx, tx)
		})
	return dal4spaceus.AsSpaceMemberRefusal(err)
}
