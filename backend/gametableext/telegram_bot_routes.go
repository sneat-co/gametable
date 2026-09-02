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

// The venue bot routes: connect, status, disconnect.
//
// WHAT THESE ROUTES USED TO BE. They called no apicore.VerifyRequest* of any
// kind and asked the facade for no user. Anyone who knew — or guessed — a space
// id could POST their own BotFather token to a venue and become that venue's
// bot, or disconnect the one it had. The space id came out of the URL path and
// was trusted for everything: identity, authorization and lookup, all at once.
//
// Two things ride on going through apicore.VerifyRequest*, and both are
// load-bearing here for the same reasons they are on the floor plan routes:
//
//  1. authentication. dal4spaceus authorizes a NON-EMPTY userID against the
//     space's member list, but it does NOT reject an EMPTY one — so
//     verify.AuthenticationRequired(true) is what actually keeps an anonymous
//     caller out. Without it an anonymous request would sail past the
//     membership check rather than fail it.
//  2. CORS. Access-Control-Allow-Origin is set inside apicore.VerifyRequest
//     (httpserver.AccessControlAllowOrigin), so a handler that skips
//     verification also produces success responses the browser refuses to read.
//     That is why the web client grew fallbacks that fabricated their answers:
//     from a browser these routes had never once returned a readable success.
//
// The spaceId in the path stays an untrusted lookup key and nothing more. The
// authorization decision belongs to facade4gametable.RequireVenueMember, which
// checks the signed-in user against Space.Data.UserIDs.

// telegramBotReadOptions: authenticated, and no request body at all.
var telegramBotReadOptions = verify.NoContentAuthRequired

// telegramBotConnectOptions: authenticated, with a small JSON body.
//
// The platform's default JSON caps are right here — the body is one bot token —
// unlike the floor plan write route, which had to raise them for a real layout.
var telegramBotConnectOptions = verify.DefaultJsonWithAuthRequired

// telegramBotDisconnectOptions: authenticated, and no body.
//
// Disconnect is a POST because it changes state, but it carries nothing: the
// space id in the path is the whole request. Accepting a body would be
// accepting something no handler reads.
var telegramBotDisconnectOptions = verify.NoContentAuthRequired

// registerTelegramBotRoutes wires the three venue bot routes.
func registerTelegramBotRoutes(handle func(method, path string, handler http.HandlerFunc)) {
	handle(http.MethodPost, "/v0/gametable/spaces/:spaceId/telegram_bot/connect", handleConnectTelegramBot)
	handle(http.MethodGet, "/v0/gametable/spaces/:spaceId/telegram_bot/status", handleGetTelegramBotStatus)
	handle(http.MethodPost, "/v0/gametable/spaces/:spaceId/telegram_bot/disconnect", handleDisconnectTelegramBot)
}

func handleConnectTelegramBot(w http.ResponseWriter, r *http.Request) {
	var request models4gametable.TelegramConnectRequest
	ctx, err := apicore.VerifyAuthenticatedRequestAndDecodeBody(w, r, telegramBotConnectOptions, &request)
	if err != nil {
		// The response has already been written by the verifier.
		return
	}
	spaceID, err := extractSpaceIDFromPath(r.URL.Path)
	if err != nil {
		writeRouteError(w, r, http.StatusBadRequest, "bad_request", err.Error())
		return
	}
	// The webhook host the connected bot is pointed at. Hardcoded because the
	// bot host is a deployment fact, not a caller's choice: taking it from the
	// request would let one venue point another venue's bot anywhere.
	const webhookBaseURL = "https://sneat-go-dot-sneat-co.ew.r.appspot.com"

	resp, err := telegramService.ValidateAndConnectBot(ctx, spaceID, request.BotToken, webhookBaseURL)
	if err != nil {
		returnTelegramBotError(w, r, err)
		return
	}
	apicore.ReturnJSON(ctx, w, r, http.StatusOK, nil, resp)
}

func handleGetTelegramBotStatus(w http.ResponseWriter, r *http.Request) {
	ctx, err := apicore.VerifyRequestAndCreateUserContext(w, r, telegramBotReadOptions)
	if err != nil {
		return
	}
	spaceID, err := extractSpaceIDFromPath(r.URL.Path)
	if err != nil {
		writeRouteError(w, r, http.StatusBadRequest, "bad_request", err.Error())
		return
	}
	resp, err := telegramService.GetBotStatus(ctx, spaceID)
	if err != nil {
		returnTelegramBotError(w, r, err)
		return
	}
	apicore.ReturnJSON(ctx, w, r, http.StatusOK, nil, resp)
}

func handleDisconnectTelegramBot(w http.ResponseWriter, r *http.Request) {
	ctx, err := apicore.VerifyRequestAndCreateUserContext(w, r, telegramBotDisconnectOptions)
	if err != nil {
		return
	}
	spaceID, err := extractSpaceIDFromPath(r.URL.Path)
	if err != nil {
		writeRouteError(w, r, http.StatusBadRequest, "bad_request", err.Error())
		return
	}
	if err = telegramService.DisconnectBot(ctx, spaceID); err != nil {
		returnTelegramBotError(w, r, err)
		return
	}
	apicore.ReturnJSON(ctx, w, r, http.StatusOK, nil, map[string]string{
		"status":  "disconnected",
		"spaceID": string(spaceID),
	})
}

// returnTelegramBotError maps a facade error onto a status the operator console
// can act on: 403 means "you are not a member of this venue", 404 means "no such
// venue", 400 means "that token is not a bot token".
//
// It goes through writeRouteError rather than apicore.ReturnStatus for the
// reasons that function documents — chiefly that ReturnStatus flattens a 403
// into a 500 and writes it in a form a browser cannot read.
func returnTelegramBotError(w http.ResponseWriter, r *http.Request, err error) {
	switch {
	case errors.Is(err, facade.ErrUnauthorized):
		writeRouteError(w, r, http.StatusForbidden, "forbidden", err.Error())
	case dalrecord.IsNotFound(err):
		// The space itself is not there. That is a fact about the URL, not a
		// fault in the request body or the caller's membership.
		writeRouteError(w, r, http.StatusNotFound, "not_found", "no such venue space")
	case validation.IsBadRequestError(err):
		writeRouteError(w, r, http.StatusBadRequest, "bad_request", err.Error())
	case errors.Is(err, facade4gametable.ErrTelegramRefused):
		// Telegram's own refusal, passed on so the operator can fix their token
		// instead of being told the server broke.
		writeRouteError(w, r, http.StatusBadRequest, "telegram_refused", err.Error())
	case errors.Is(err, facade4gametable.ErrBotAlreadyConnected):
		writeRouteError(w, r, http.StatusConflict, "bot_already_connected", err.Error())
	default:
		// An unclassified fault. Its text can carry dalgo record keys, wrapped
		// driver messages and internal call frames, so it is logged and not
		// returned — and it must never carry a bot token, which is why the
		// classified branches above are the only ones that echo err.Error().
		logus.Errorf(r.Context(), "venue bot request failed: %v", err)
		writeRouteError(w, r, http.StatusInternalServerError, "internal_error",
			"the venue bot request could not be completed")
	}
}
