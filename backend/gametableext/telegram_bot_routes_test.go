package gametableext

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/dal-go/dalgo/dal"

	"github.com/sneat-co/gametable/backend/dal4gametable"
	"github.com/sneat-co/gametable/backend/facade4gametable"
	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/sneat-core-modules/spaceus/dbo4spaceus"
	"github.com/sneat-co/sneat-go-core/apicore"
	"github.com/sneat-co/sneat-go-core/apicore/verify"
	"github.com/sneat-co/sneat-go-core/coretypes"
	"github.com/sneat-co/sneat-go-core/facade"
	"github.com/sneat-co/sneat-go-core/models/dbmodels"
	"github.com/sneat-co/sneat-go-core/sneatauth"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

const (
	telegramStatusURL     = "/v0/gametable/spaces/gathering_limerick/telegram_bot/status"
	telegramConnectURL    = "/v0/gametable/spaces/gathering_limerick/telegram_bot/connect"
	telegramDisconnectURL = "/v0/gametable/spaces/gathering_limerick/telegram_bot/disconnect"
	testBotToken          = "123456789:ABCdefGHIjklMNOpqrSTUvwxYZ"
)

// The verification options ARE the security contract of these routes, so they
// are asserted directly rather than inferred from handler behaviour.
//
// Before this stream all three options were absent entirely: the handlers
// called no verifier at all, so an anonymous caller who knew a space id could
// attach a bot token to any venue on the platform.
func TestTelegramBotRoutes_VerificationOptions(t *testing.T) {
	for name, options := range map[string]verify.RequestOptions{
		"connect":    telegramBotConnectOptions,
		"status":     telegramBotReadOptions,
		"disconnect": telegramBotDisconnectOptions,
	} {
		assert.True(t, options.AuthenticationRequired(), "the %s route must require authentication", name)
	}

	// dal4spaceus lets an EMPTY user id past its membership check, so
	// AuthenticationRequired(true) above is what keeps an anonymous caller out.
	assert.Equal(t, verify.MinJSONRequestSize, telegramBotConnectOptions.MinimumContentLength())
	assert.Equal(t, verify.DefaultMaxJSONRequestSize, telegramBotConnectOptions.MaximumContentLength(),
		"a bot token needs no raised cap")

	// A GET carries no body, and disconnect carries nothing but its path.
	assert.Equal(t, int64(0), telegramBotReadOptions.MaximumContentLength())
	assert.Equal(t, int64(0), telegramBotDisconnectOptions.MaximumContentLength())
}

func TestRegisterTelegramBotRoutes(t *testing.T) {
	registered := map[string]bool{}
	registerTelegramBotRoutes(func(method, path string, handler http.HandlerFunc) {
		require.NotNil(t, handler)
		registered[method+" "+path] = true
	})
	assert.True(t, registered["POST /v0/gametable/spaces/:spaceId/telegram_bot/connect"], "connect missing: %v", registered)
	assert.True(t, registered["GET /v0/gametable/spaces/:spaceId/telegram_bot/status"], "status missing: %v", registered)
	assert.True(t, registered["POST /v0/gametable/spaces/:spaceId/telegram_bot/disconnect"], "disconnect missing: %v", registered)
	assert.Len(t, registered, 3)
}

// stubTelegramAPI answers Telegram's HTTP API without a network, and counts the
// calls — so a test can assert that a refused request never reached Telegram.
type stubTelegramAPI struct {
	getMeBody string
	calls     int
}

func (s *stubTelegramAPI) Do(req *http.Request) (*http.Response, error) {
	s.calls++
	body := `{"ok": true}`
	if strings.Contains(req.URL.Path, "getMe") {
		body = s.getMeBody
	}
	return &http.Response{StatusCode: http.StatusOK, Body: io.NopCloser(strings.NewReader(body))}, nil
}

const stubGetMeOK = `{"ok":true,"result":{"id":123456789,"is_bot":true,"first_name":"The Gathering","username":"GatheringLimerickBot"}}`

// stubTelegramService swaps the package's shared service for one that talks to
// a stub instead of Telegram, keeping the same dalgo-backed repository wiring
// production uses (resolved per request through facade.GetSneatDB).
func stubTelegramService(t *testing.T, getMeBody string) *stubTelegramAPI {
	t.Helper()
	_ = Extension()
	api := &stubTelegramAPI{getMeBody: getMeBody}
	original := telegramService
	t.Cleanup(func() { telegramService = original })
	telegramService = facade4gametable.NewTelegramIntegrationService(
		dal4gametable.NewTelegramBotRepositoryWithProvider(facade.GetSneatDB), api)
	return api
}

// asAnonymous runs the REAL verifier with no auth token, which is the only way
// to see what an unauthenticated caller gets.
//
// apicore.GetAuthTokenFromHttpRequest is nil in tests and VerifyRequest PANICS
// on that, so a naive "call the handler and assert 200" test does not assert
// anything — it crashes. Stubbing it to answer "no token" is what makes the
// 401 observable.
func asAnonymous(t *testing.T) {
	t.Helper()
	original := apicore.GetAuthTokenFromHttpRequest
	t.Cleanup(func() { apicore.GetAuthTokenFromHttpRequest = original })
	apicore.GetAuthTokenFromHttpRequest = func(_ *http.Request, _ bool) (*sneatauth.Token, error) {
		return nil, nil
	}
}

func connectBody(t *testing.T, token string) *bytes.Reader {
	t.Helper()
	body, err := json.Marshal(models4gametable.TelegramConnectRequest{BotToken: token})
	require.NoError(t, err)
	return bytes.NewReader(body)
}

func postConnect(t *testing.T, token string) *http.Request {
	t.Helper()
	body := connectBody(t, token)
	r := httptest.NewRequest(http.MethodPost, telegramConnectURL, body)
	r.ContentLength = int64(body.Len())
	return r
}

// --- unauthenticated --------------------------------------------------------

// The defect these three pin down: every one of these requests used to be
// served. No token, no membership, no refusal.
func TestTelegramBotRoutes_UnauthenticatedIsRefused(t *testing.T) {
	for name, call := range map[string]func(w http.ResponseWriter){
		"status": func(w http.ResponseWriter) {
			handleGetTelegramBotStatus(w, httptest.NewRequest(http.MethodGet, telegramStatusURL, nil))
		},
		"connect": func(w http.ResponseWriter) {
			handleConnectTelegramBot(w, postConnect(t, testBotToken))
		},
		"disconnect": func(w http.ResponseWriter) {
			handleDisconnectTelegramBot(w, httptest.NewRequest(http.MethodPost, telegramDisconnectURL, nil))
		},
	} {
		t.Run(name, func(t *testing.T) {
			asAnonymous(t)
			api := stubTelegramService(t, stubGetMeOK)

			w := httptest.NewRecorder()
			call(w)

			assert.Equal(t, http.StatusUnauthorized, w.Code, "body: %s", w.Body.String())
			assert.Zero(t, api.calls, "an unauthenticated request must not reach Telegram")
		})
	}
}

// --- non-member -------------------------------------------------------------

func TestHandleGetTelegramBotStatus_NonMemberIsRefused(t *testing.T) {
	ctx := newVenueRouteSpace(t, venueRouteMember)
	stubVerification(t, facade.NewContextWithUserID(ctx, venueRouteOutsider))
	stubTelegramService(t, stubGetMeOK)

	w := httptest.NewRecorder()
	handleGetTelegramBotStatus(w, httptest.NewRequest(http.MethodGet, telegramStatusURL, nil))

	assert.Equal(t, http.StatusForbidden, w.Code, w.Body.String())
	assert.Contains(t, w.Body.String(), "forbidden")
}

// A non-member's token must never be sent to Telegram, let alone stored: the
// membership check runs BEFORE getMe, so a refused connect makes no outbound
// call at all.
func TestHandleConnectTelegramBot_NonMemberIsRefusedBeforeTelegramIsCalled(t *testing.T) {
	ctx := newVenueRouteSpace(t, venueRouteMember)
	stubVerification(t, facade.NewContextWithUserID(ctx, venueRouteOutsider))
	api := stubTelegramService(t, stubGetMeOK)

	w := httptest.NewRecorder()
	handleConnectTelegramBot(w, postConnect(t, testBotToken))

	assert.Equal(t, http.StatusForbidden, w.Code, w.Body.String())
	assert.Zero(t, api.calls, "a refused connect must not reach Telegram")
}

func TestHandleDisconnectTelegramBot_NonMemberIsRefused(t *testing.T) {
	ctx := newVenueRouteSpace(t, venueRouteMember)
	stubVerification(t, facade.NewContextWithUserID(ctx, venueRouteOutsider))
	stubTelegramService(t, stubGetMeOK)

	w := httptest.NewRecorder()
	handleDisconnectTelegramBot(w, httptest.NewRequest(http.MethodPost, telegramDisconnectURL, nil))

	assert.Equal(t, http.StatusForbidden, w.Code, w.Body.String())
}

// --- member happy paths -----------------------------------------------------

func TestHandleGetTelegramBotStatus_MemberSeesAVenueWithNoBot(t *testing.T) {
	ctx := newVenueRouteSpace(t, venueRouteMember)
	stubVerification(t, facade.NewContextWithUserID(ctx, venueRouteMember))
	stubTelegramService(t, stubGetMeOK)

	w := httptest.NewRecorder()
	handleGetTelegramBotStatus(w, httptest.NewRequest(http.MethodGet, telegramStatusURL, nil))

	require.Equal(t, http.StatusOK, w.Code, w.Body.String())
	var status models4gametable.TelegramBotStatusResponse
	require.NoError(t, json.NewDecoder(w.Body).Decode(&status))
	assert.False(t, status.Connected)
	assert.Equal(t, models4gametable.BotStatusDisabled, status.Status)
}

func TestHandleConnectTelegramBot_MemberConnectsAndTheStatusAgrees(t *testing.T) {
	ctx := newVenueRouteSpace(t, venueRouteMember)
	stubVerification(t, facade.NewContextWithUserID(ctx, venueRouteMember))
	stubTelegramService(t, stubGetMeOK)

	w := httptest.NewRecorder()
	handleConnectTelegramBot(w, postConnect(t, testBotToken))

	require.Equal(t, http.StatusOK, w.Code, w.Body.String())
	var connected models4gametable.TelegramBotStatusResponse
	require.NoError(t, json.NewDecoder(w.Body).Decode(&connected))
	assert.True(t, connected.Connected)
	assert.Equal(t, "GatheringLimerickBot", connected.Username)
	// The response carries a masked reference, never the token itself.
	assert.NotContains(t, connected.MaskedToken, "ABCdefGHIjklMNOpqrSTUvwxYZ")

	wStatus := httptest.NewRecorder()
	handleGetTelegramBotStatus(wStatus, httptest.NewRequest(http.MethodGet, telegramStatusURL, nil))
	require.Equal(t, http.StatusOK, wStatus.Code, wStatus.Body.String())
	var status models4gametable.TelegramBotStatusResponse
	require.NoError(t, json.NewDecoder(wStatus.Body).Decode(&status))
	assert.True(t, status.Connected)
	assert.Equal(t, "GatheringLimerickBot", status.Username)
}

func TestHandleDisconnectTelegramBot_MemberDisconnectsAndTheStatusAgrees(t *testing.T) {
	ctx := newVenueRouteSpace(t, venueRouteMember)
	stubVerification(t, facade.NewContextWithUserID(ctx, venueRouteMember))
	stubTelegramService(t, stubGetMeOK)

	handleConnectTelegramBot(httptest.NewRecorder(), postConnect(t, testBotToken))

	w := httptest.NewRecorder()
	handleDisconnectTelegramBot(w, httptest.NewRequest(http.MethodPost, telegramDisconnectURL, nil))
	require.Equal(t, http.StatusOK, w.Code, w.Body.String())
	assert.Contains(t, w.Body.String(), "disconnected")

	wStatus := httptest.NewRecorder()
	handleGetTelegramBotStatus(wStatus, httptest.NewRequest(http.MethodGet, telegramStatusURL, nil))
	var status models4gametable.TelegramBotStatusResponse
	require.NoError(t, json.NewDecoder(wStatus.Body).Decode(&status))
	assert.False(t, status.Connected)
}

// --- bad input --------------------------------------------------------------

// A malformed space id in the path is a 400, not a panic: coretypes.NewSpaceKey
// panics on one, and the path segment is client-supplied.
func TestTelegramBotRoutes_MalformedSpaceIDIsBadRequest(t *testing.T) {
	ctx := newVenueRouteSpace(t, venueRouteMember)
	stubVerification(t, facade.NewContextWithUserID(ctx, venueRouteMember))
	stubTelegramService(t, stubGetMeOK)

	w := httptest.NewRecorder()
	require.NotPanics(t, func() {
		handleGetTelegramBotStatus(w,
			httptest.NewRequest(http.MethodGet, "/v0/gametable/spaces/Not-An-Id/telegram_bot/status", nil))
	})
	assert.Equal(t, http.StatusBadRequest, w.Code, w.Body.String())
}

func TestHandleGetTelegramBotStatus_MissingSpaceIDIsBadRequest(t *testing.T) {
	ctx := newVenueRouteSpace(t, venueRouteMember)
	stubVerification(t, facade.NewContextWithUserID(ctx, venueRouteMember))
	stubTelegramService(t, stubGetMeOK)

	w := httptest.NewRecorder()
	handleGetTelegramBotStatus(w, httptest.NewRequest(http.MethodGet, "/v0/gametable/telegram_bot/status", nil))
	assert.Equal(t, http.StatusBadRequest, w.Code, w.Body.String())
}

// A space that does not exist gets the same 403 refusal as a space the caller
// is not a member of, so the response does not reveal whether a space exists
// (dal4spaceus / sneat-core-modules#416).
func TestHandleGetTelegramBotStatus_UnknownSpaceIsForbidden(t *testing.T) {
	ctx := newVenueRouteSpace(t, venueRouteMember)
	stubVerification(t, facade.NewContextWithUserID(ctx, venueRouteMember))
	stubTelegramService(t, stubGetMeOK)

	w := httptest.NewRecorder()
	handleGetTelegramBotStatus(w,
		httptest.NewRequest(http.MethodGet, "/v0/gametable/spaces/no_such_venue/telegram_bot/status", nil))

	assert.Equal(t, http.StatusForbidden, w.Code, w.Body.String())
	assert.Contains(t, w.Body.String(), "forbidden")
}

// A system Space is still member-gated on venue bot routes: a signed-in
// non-member gets 403 with a body byte-identical to an unknown Space so neither
// space existence nor space type leaks, and Telegram is never called.
func TestTelegramBotRoutes_SystemSpaceNonMemberMatchesUnknownSpace(t *testing.T) {
	const systemSpaceID = coretypes.SpaceID("system_catalog")
	const unknownSpaceID = coretypes.SpaceID("no_such_venue")

	ctx := newVenueRouteSpace(t, venueRouteMember)
	insertSystemRouteSpace(t, ctx, systemSpaceID, venueRouteMember)
	stubVerification(t, facade.NewContextWithUserID(ctx, venueRouteOutsider))

	postConnectFor := func(spaceID coretypes.SpaceID) *http.Request {
		body := connectBody(t, testBotToken)
		r := httptest.NewRequest(http.MethodPost, "/v0/gametable/spaces/"+string(spaceID)+"/telegram_bot/connect", body)
		r.ContentLength = int64(body.Len())
		return r
	}

	t.Run("connect", func(t *testing.T) {
		api := stubTelegramService(t, stubGetMeOK)

		wSys := httptest.NewRecorder()
		handleConnectTelegramBot(wSys, postConnectFor(systemSpaceID))

		wUnknown := httptest.NewRecorder()
		handleConnectTelegramBot(wUnknown, postConnectFor(unknownSpaceID))

		assert.Equal(t, http.StatusForbidden, wSys.Code, wSys.Body.String())
		assert.Equal(t, http.StatusForbidden, wUnknown.Code, wUnknown.Body.String())
		assert.Equal(t, wUnknown.Body.String(), wSys.Body.String())
		assert.Zero(t, api.calls, "a refused connect must not reach Telegram")
	})

	t.Run("status", func(t *testing.T) {
		api := stubTelegramService(t, stubGetMeOK)

		wSys := httptest.NewRecorder()
		handleGetTelegramBotStatus(wSys, httptest.NewRequest(http.MethodGet, "/v0/gametable/spaces/"+string(systemSpaceID)+"/telegram_bot/status", nil))

		wUnknown := httptest.NewRecorder()
		handleGetTelegramBotStatus(wUnknown, httptest.NewRequest(http.MethodGet, "/v0/gametable/spaces/"+string(unknownSpaceID)+"/telegram_bot/status", nil))

		assert.Equal(t, http.StatusForbidden, wSys.Code, wSys.Body.String())
		assert.Equal(t, http.StatusForbidden, wUnknown.Code, wUnknown.Body.String())
		assert.Equal(t, wUnknown.Body.String(), wSys.Body.String())
		assert.Zero(t, api.calls)
	})

	t.Run("disconnect", func(t *testing.T) {
		api := stubTelegramService(t, stubGetMeOK)

		wSys := httptest.NewRecorder()
		handleDisconnectTelegramBot(wSys, httptest.NewRequest(http.MethodPost, "/v0/gametable/spaces/"+string(systemSpaceID)+"/telegram_bot/disconnect", nil))

		wUnknown := httptest.NewRecorder()
		handleDisconnectTelegramBot(wUnknown, httptest.NewRequest(http.MethodPost, "/v0/gametable/spaces/"+string(unknownSpaceID)+"/telegram_bot/disconnect", nil))

		assert.Equal(t, http.StatusForbidden, wSys.Code, wSys.Body.String())
		assert.Equal(t, http.StatusForbidden, wUnknown.Code, wUnknown.Body.String())
		assert.Equal(t, wUnknown.Body.String(), wSys.Body.String())
		assert.Zero(t, api.calls)
	})
}

// Telegram's own refusal reaches the operator, who is the only one who can fix
// it. It used to be flattened into an unclassified failure.
func TestHandleConnectTelegramBot_TelegramRefusalIsABadRequest(t *testing.T) {
	ctx := newVenueRouteSpace(t, venueRouteMember)
	stubVerification(t, facade.NewContextWithUserID(ctx, venueRouteMember))
	stubTelegramService(t, `{"ok":false,"description":"Unauthorized"}`)

	w := httptest.NewRecorder()
	handleConnectTelegramBot(w, postConnect(t, testBotToken))

	assert.Equal(t, http.StatusBadRequest, w.Code, w.Body.String())
	assert.Contains(t, w.Body.String(), "telegram_refused")
	assert.Contains(t, w.Body.String(), "Unauthorized")
}

func TestHandleConnectTelegramBot_AMalformedTokenIsABadRequest(t *testing.T) {
	ctx := newVenueRouteSpace(t, venueRouteMember)
	stubVerification(t, facade.NewContextWithUserID(ctx, venueRouteMember))
	api := stubTelegramService(t, stubGetMeOK)

	w := httptest.NewRecorder()
	handleConnectTelegramBot(w, postConnect(t, "not-a-bot-token"))

	assert.Equal(t, http.StatusBadRequest, w.Code, w.Body.String())
	assert.Zero(t, api.calls, "a token that is not a token must not be sent anywhere")
}

// A bot another venue already owns is a conflict, and the answer does not name
// that venue: the caller has proven only that they hold the token.
func TestHandleConnectTelegramBot_ABotOwnedByAnotherVenueIsAConflict(t *testing.T) {
	ctx := newVenueRouteSpace(t, venueRouteMember)
	member := facade.NewContextWithUserID(ctx, venueRouteMember)
	stubVerification(t, member)
	stubTelegramService(t, stubGetMeOK)

	// Another venue connects the bot first, straight through the facade.
	otherSpace := newOtherVenueSpace(t, ctx, "dice_meeple", venueRouteMember)
	_, err := telegramService.ValidateAndConnectBot(
		facade.NewContextWithUserID(ctx, venueRouteMember), otherSpace, testBotToken, "")
	require.NoError(t, err)

	w := httptest.NewRecorder()
	handleConnectTelegramBot(w, postConnect(t, testBotToken))

	assert.Equal(t, http.StatusConflict, w.Code, w.Body.String())
	assert.Contains(t, w.Body.String(), "bot_already_connected")
	assert.NotContains(t, w.Body.String(), "dice_meeple", "the answer must not name the other venue")
}

// --- error shaping ----------------------------------------------------------

// A 500 is the one branch whose error text has not been shaped for an audience:
// it can carry dalgo record keys, wrapped driver messages — and, on this route,
// a bot token. It is logged, not returned.
func TestTelegramBotErrors_DoNotLeakInternalDetailOnA500(t *testing.T) {
	w := httptest.NewRecorder()
	r := httptest.NewRequest(http.MethodGet, telegramStatusURL, nil)

	returnTelegramBotError(w, r, errors.New(`Get "https://api.telegram.org/bot123:SECRET/getMe": dial tcp: refused`))

	assert.Equal(t, http.StatusInternalServerError, w.Code)
	body := w.Body.String()
	assert.Contains(t, body, "internal_error")
	assert.NotContains(t, body, "SECRET")
	assert.NotContains(t, body, "api.telegram.org")
}

// The classified branches ARE deliberate messages, and the console needs them.
func TestTelegramBotErrors_ExplainTheClassifiedCases(t *testing.T) {
	w := httptest.NewRecorder()
	returnTelegramBotError(w, httptest.NewRequest(http.MethodGet, telegramStatusURL, nil),
		fmt.Errorf("%w: user is not a member of the space", facade.ErrUnauthorized))
	assert.Equal(t, http.StatusForbidden, w.Code)
	assert.Contains(t, w.Body.String(), "not a member")
}

// Every error a browser is meant to read has to carry the origin back, because
// apicore.ReturnStatus would not: it writes the status before the header.
func TestTelegramBotErrors_AreReadableByTheBrowserThatAsked(t *testing.T) {
	w := httptest.NewRecorder()
	r := httptest.NewRequest(http.MethodGet, telegramStatusURL, nil)
	r.Header.Set("Origin", "https://gametable.space")

	returnTelegramBotError(w, r, fmt.Errorf("%w: nope", facade.ErrUnauthorized))

	assert.Equal(t, "https://gametable.space", w.Header().Get("Access-Control-Allow-Origin"))
}

// newOtherVenueSpace inserts a second venue Space, for the cross-venue tests.
func newOtherVenueSpace(t *testing.T, ctx context.Context, spaceID coretypes.SpaceID, memberID string) coretypes.SpaceID {
	t.Helper()
	db, err := facade.GetSneatDB(ctx)
	require.NoError(t, err)

	space := dbo4spaceus.NewSpaceEntry(spaceID)
	space.Data.Type = coretypes.SpaceTypeCompany
	space.Data.Title = "Dice & Meeple"
	space.Data.Status = dbmodels.StatusActive
	space.Data.UserIDs = []string{memberID}
	space.Data.CreatedAt = time.Date(2026, 9, 1, 12, 0, 0, 0, time.UTC)
	space.Data.CreatedBy = memberID
	space.Data.IncreaseVersion(time.Date(2026, 9, 1, 12, 0, 0, 0, time.UTC), memberID)

	require.NoError(t, db.RunReadwriteTransaction(ctx, func(ctx context.Context, tx dal.ReadwriteTransaction) error {
		return tx.Insert(ctx, space.Record)
	}))
	return spaceID
}
