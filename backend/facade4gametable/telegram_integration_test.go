package facade4gametable

import (
	"bytes"
	"context"
	"errors"
	"io"
	"net/http"
	"strings"
	"testing"

	"github.com/dal-go/dalgo/dal"
	"github.com/sneat-co/gametable/backend/dal4gametable"
	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/sneat-core-modules/spaceus/dal4spaceus"
	"github.com/sneat-co/sneat-core-modules/spaceus/dbo4spaceus"
	"github.com/sneat-co/sneat-go-core/coretypes"
	"github.com/sneat-co/sneat-go-core/facade"
	"github.com/sneat-co/sneat-go-core/models/dbmodels"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

type mockHTTPClient struct {
	getMeBody []byte
	calls     int
	// transportErr, when set, is returned instead of a response — the shape a
	// dead network or a refused dial arrives in.
	transportErr error
	lastURL      string
}

func (m *mockHTTPClient) Do(req *http.Request) (*http.Response, error) {
	m.calls++
	m.lastURL = req.URL.String()
	if m.transportErr != nil {
		return nil, m.transportErr
	}
	if strings.Contains(req.URL.Path, "getMe") {
		return &http.Response{
			StatusCode: http.StatusOK,
			Body:       io.NopCloser(bytes.NewReader(m.getMeBody)),
		}, nil
	}
	return &http.Response{
		StatusCode: http.StatusOK,
		Body:       io.NopCloser(bytes.NewReader([]byte(`{"ok": true}`))),
	}, nil
}

const testBotToken = "123456789:ABCdefGHIjklMNOpqrSTUvwxYZ"

func getMeOK() []byte {
	return []byte(`{
		"ok": true,
		"result": {
			"id": 123456789,
			"is_bot": true,
			"first_name": "The Gathering Limerick Bot",
			"username": "GatheringLimerickBot"
		}
	}`)
}

// newTelegramService builds the service over the same dalgo-backed repository
// production uses, resolved per call from the context's database.
func newTelegramService(client TelegramHTTPClient) *TelegramIntegrationService {
	return NewTelegramIntegrationService(
		dal4gametable.NewTelegramBotRepositoryWithProvider(facade.GetSneatDB), client)
}

func TestTelegramIntegrationService_ConnectAndStatus(t *testing.T) {
	ctx, _ := newFloorPlanTestSpace(t, testMember)
	member := userCtx(ctx, testMember)
	service := newTelegramService(&mockHTTPClient{getMeBody: getMeOK()})

	// Step 1: Connect bot
	res, err := service.ValidateAndConnectBot(member, testSpaceID, testBotToken, "https://sneat.app")
	require.NoError(t, err)
	assert.True(t, res.Connected)
	assert.Equal(t, int64(123456789), res.BotID)
	assert.Equal(t, "GatheringLimerickBot", res.Username)
	assert.Equal(t, "The Gathering Limerick Bot", res.DisplayName)
	assert.Contains(t, res.MaskedToken, "123456789:ABC••••xYZ")
	assert.True(t, res.WebhookActive)

	// Step 2: Query status
	status, err := service.GetBotStatus(member, testSpaceID)
	require.NoError(t, err)
	assert.True(t, status.Connected)
	assert.Equal(t, models4gametable.BotStatusActive, status.Status)
	assert.Equal(t, "GatheringLimerickBot", status.Username)

	// Step 3: Disconnect bot
	require.NoError(t, service.DisconnectBot(member, testSpaceID))

	statusAfter, err := service.GetBotStatus(member, testSpaceID)
	require.NoError(t, err)
	assert.False(t, statusAfter.Connected)
	assert.Equal(t, models4gametable.BotStatusDisabled, statusAfter.Status)
}

// The same bot cannot serve two venues: the second venue is refused, and the
// refusal does not name the venue that has it.
func TestTelegramIntegrationService_RefusesABotAnotherVenueOwns(t *testing.T) {
	ctx, db := newFloorPlanTestSpace(t, testMember)
	member := userCtx(ctx, testMember)
	service := newTelegramService(&mockHTTPClient{getMeBody: getMeOK()})

	_, err := service.ValidateAndConnectBot(member, testSpaceID, testBotToken, "https://sneat.app")
	require.NoError(t, err)

	other := coretypes.SpaceID("dice_meeple")
	insertVenueSpace(t, ctx, db, other, "Dice & Meeple", testMember)

	_, err = service.ValidateAndConnectBot(member, other, testBotToken, "https://sneat.app")
	require.Error(t, err)
	assert.True(t, errors.Is(err, ErrBotAlreadyConnected), "got: %v", err)
	assert.NotContains(t, err.Error(), string(testSpaceID), "the refusal must not name the venue that owns the bot")
}

// --- membership -------------------------------------------------------------

// The hole this stream closes. Every one of these calls used to succeed: the
// service took a plain context.Context, asked nobody who the caller was, and
// wrote whatever it was given.
func TestTelegramIntegrationService_RefusesANonMember(t *testing.T) {
	ctx, _ := newFloorPlanTestSpace(t, testMember)
	outsider := userCtx(ctx, testOutside)
	client := &mockHTTPClient{getMeBody: getMeOK()}
	service := newTelegramService(client)

	_, err := service.ValidateAndConnectBot(outsider, testSpaceID, testBotToken, "https://sneat.app")
	require.Error(t, err)
	assert.True(t, errors.Is(err, facade.ErrUnauthorized), "connect: %v", err)
	assert.Zero(t, client.calls, "a non-member's token must never reach Telegram")

	_, err = service.GetBotStatus(outsider, testSpaceID)
	require.Error(t, err)
	assert.True(t, errors.Is(err, facade.ErrUnauthorized), "status: %v", err)

	err = service.DisconnectBot(outsider, testSpaceID)
	require.Error(t, err)
	assert.True(t, errors.Is(err, facade.ErrUnauthorized), "disconnect: %v", err)
}

func TestTelegramIntegrationService_RefusesNonMemberOnSystemSpace(t *testing.T) {
	const systemSpaceID = coretypes.SpaceID("system_catalog")
	ctx, db := newFloorPlanTestSpace(t, testMember)
	insertSystemTestSpace(t, ctx, db, systemSpaceID, testMember)

	outsider := userCtx(ctx, testOutside)
	client := &mockHTTPClient{getMeBody: getMeOK()}
	service := newTelegramService(client)

	_, err := service.ValidateAndConnectBot(outsider, systemSpaceID, testBotToken, "https://sneat.app")
	require.ErrorIs(t, err, dal4spaceus.ErrNotSpaceMember)
	assert.Equal(t, dal4spaceus.ErrNotSpaceMember.Error(), err.Error())
	assert.Zero(t, client.calls, "a non-member's token must never reach Telegram")

	_, err = service.GetBotStatus(outsider, systemSpaceID)
	require.ErrorIs(t, err, dal4spaceus.ErrNotSpaceMember)
	assert.Equal(t, dal4spaceus.ErrNotSpaceMember.Error(), err.Error())

	err = service.DisconnectBot(outsider, systemSpaceID)
	require.ErrorIs(t, err, dal4spaceus.ErrNotSpaceMember)
	assert.Equal(t, dal4spaceus.ErrNotSpaceMember.Error(), err.Error())
}

// dal4spaceus SKIPS its membership check for an EMPTY user id, so without an
// explicit guard an in-process caller with no user would get full access.
func TestTelegramIntegrationService_RefusesAnAnonymousCaller(t *testing.T) {
	ctx, _ := newFloorPlanTestSpace(t, testMember)
	anonymous := anonymousCtx(ctx)
	service := newTelegramService(&mockHTTPClient{getMeBody: getMeOK()})

	_, err := service.GetBotStatus(anonymous, testSpaceID)
	require.Error(t, err)
	assert.True(t, errors.Is(err, facade.ErrUnauthorized), "got: %v", err)
}

// A malformed space id must not reach coretypes.NewSpaceKey, which panics.
func TestTelegramIntegrationService_RefusesAMalformedSpaceID(t *testing.T) {
	ctx, _ := newFloorPlanTestSpace(t, testMember)
	member := userCtx(ctx, testMember)
	service := newTelegramService(&mockHTTPClient{getMeBody: getMeOK()})

	require.NotPanics(t, func() {
		_, err := service.GetBotStatus(member, coretypes.SpaceID("Not-An-Id"))
		require.Error(t, err)
	})
}

// --- what Telegram said -----------------------------------------------------

func TestTelegramIntegrationService_PassesOnTelegramsRefusal(t *testing.T) {
	ctx, _ := newFloorPlanTestSpace(t, testMember)
	member := userCtx(ctx, testMember)
	service := newTelegramService(&mockHTTPClient{getMeBody: []byte(`{"ok":false,"description":"Unauthorized"}`)})

	_, err := service.ValidateAndConnectBot(member, testSpaceID, testBotToken, "")
	require.Error(t, err)
	assert.True(t, errors.Is(err, ErrTelegramRefused), "got: %v", err)
	assert.Contains(t, err.Error(), "Unauthorized")
}

func TestTelegramIntegrationService_RefusesATokenThatIsNotABots(t *testing.T) {
	ctx, _ := newFloorPlanTestSpace(t, testMember)
	member := userCtx(ctx, testMember)
	service := newTelegramService(&mockHTTPClient{
		getMeBody: []byte(`{"ok":true,"result":{"id":7,"is_bot":false,"first_name":"A Person"}}`)})

	_, err := service.ValidateAndConnectBot(member, testSpaceID, testBotToken, "")
	require.Error(t, err)
	assert.True(t, errors.Is(err, ErrTelegramRefused), "got: %v", err)
}

// The token is IN the request URL, so an unredacted transport error would carry
// a live venue credential into the logs and, on the connect route, into an HTTP
// response body.
func TestTelegramIntegrationService_NeverPutsTheTokenInAnError(t *testing.T) {
	ctx, _ := newFloorPlanTestSpace(t, testMember)
	member := userCtx(ctx, testMember)
	client := &mockHTTPClient{
		transportErr: errors.New(`Get "https://api.telegram.org/bot` + testBotToken + `/getMe": dial tcp: refused`),
	}
	service := newTelegramService(client)

	_, err := service.ValidateAndConnectBot(member, testSpaceID, testBotToken, "")
	require.Error(t, err)
	require.Contains(t, client.lastURL, testBotToken, "the token really is in the URL this redacts")
	assert.NotContains(t, err.Error(), testBotToken)
	assert.NotContains(t, err.Error(), "ABCdefGHIjklMNOpqrSTUvwxYZ")
	assert.Contains(t, err.Error(), "«bot token»")
}

func TestBotIDFromToken(t *testing.T) {
	assert.Equal(t, int64(123456789), BotIDFromToken(testBotToken))
	assert.Equal(t, int64(0), BotIDFromToken("not-a-token"))
}

func TestListConnectedBots_ReturnsWhatIsStored(t *testing.T) {
	ctx, _ := newFloorPlanTestSpace(t, testMember)
	member := userCtx(ctx, testMember)
	service := newTelegramService(&mockHTTPClient{getMeBody: getMeOK()})

	_, err := service.ValidateAndConnectBot(member, testSpaceID, testBotToken, "https://sneat.app")
	require.NoError(t, err)

	// Platform-wide and deliberately not user-scoped: it is the shape a bot
	// host needs at startup, and it is not reachable over HTTP.
	bots, err := service.ListConnectedBots(ctx)
	require.NoError(t, err)
	require.Len(t, bots, 1)
	assert.Equal(t, testSpaceID, bots[0].SpaceID)
}

// insertVenueSpace puts a second real venue Space in the test database, for the
// cross-venue cases. Same shape as newFloorPlanTestSpace's, under another id.
func insertVenueSpace(t *testing.T, ctx context.Context, db dal.DB, spaceID coretypes.SpaceID, title, memberID string) {
	t.Helper()
	space := dbo4spaceus.NewSpaceEntry(spaceID)
	space.Data.Type = coretypes.SpaceTypeCompany
	space.Data.Title = title
	space.Data.Status = dbmodels.StatusActive
	space.Data.UserIDs = []string{memberID}
	space.Data.CreatedAt = testCreatedAt()
	space.Data.CreatedBy = memberID
	space.Data.IncreaseVersion(testCreatedAt(), memberID)

	require.NoError(t, db.RunReadwriteTransaction(ctx, func(ctx context.Context, tx dal.ReadwriteTransaction) error {
		return tx.Insert(ctx, space.Record)
	}))
}
