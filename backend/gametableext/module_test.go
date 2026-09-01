package gametableext

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/sneat-go-core/coretypes"
	"github.com/sneat-co/sneat-go-core/extension"
	"github.com/sneat-co/sneat-go-core/facade"
	"github.com/sneat-co/sneat-go-core/sneatcoretesting"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestGametableExtension_Initialization(t *testing.T) {
	ext := Extension()
	assert.Equal(t, coretypes.ExtID(ExtensionID), ext.ID())
	assert.NotNil(t, GetSharedVenueBotService())
	assert.NotNil(t, GetSharedTelegramService())
}

func TestGetVenueSummary_Endpoint(t *testing.T) {
	_ = Extension()

	req := httptest.NewRequest(http.MethodGet, "/v0/gametable/spaces/space-gathering-limerick/summary", nil)
	w := httptest.NewRecorder()

	handleGetVenueSummary(w, req)

	resp := w.Result()
	defer func() { _ = resp.Body.Close() }()

	assert.Equal(t, http.StatusOK, resp.StatusCode)

	var payload struct {
		Venue      models4gametable.VenueSpaceSpec        `json:"venue"`
		Tables     []models4gametable.TableAssetSpec      `json:"tables"`
		Games      []models4gametable.GameAssetSpec       `json:"games"`
		Happenings []models4gametable.GamingHappeningSpec `json:"happenings"`
	}

	err := json.NewDecoder(resp.Body).Decode(&payload)
	require.NoError(t, err)
	assert.Equal(t, "The Gathering", payload.Venue.Title)
	assert.NotEmpty(t, payload.Tables)
	assert.NotEmpty(t, payload.Games)
	assert.NotEmpty(t, payload.Happenings)
}

func TestTelegramBot_StatusAndDisconnect(t *testing.T) {
	_ = Extension()

	// Bot settings are persisted through facade.GetSneatDB now, so the request
	// context must carry a database. One shared db across the three steps, so
	// they see each other's writes exactly as a real request sequence would.
	db := sneatcoretesting.NewMemoryDB()
	withDB := func(r *http.Request) *http.Request {
		return r.WithContext(facade.WithSneatDB(r.Context(), db))
	}

	// 1. Initial status -> not configured
	reqStatus := httptest.NewRequest(http.MethodGet, "/v0/gametable/spaces/space-gathering-limerick/telegram_bot/status", nil)
	wStatus := httptest.NewRecorder()
	handleGetTelegramBotStatus(wStatus, withDB(reqStatus))
	assert.Equal(t, http.StatusOK, wStatus.Code)

	var statusResp models4gametable.TelegramBotStatusResponse
	err := json.NewDecoder(wStatus.Body).Decode(&statusResp)
	require.NoError(t, err)
	assert.False(t, statusResp.Connected)

	// 2. Connect with invalid token -> Bad Request
	connectReqBody, _ := json.Marshal(models4gametable.TelegramConnectRequest{
		BotToken: "invalid_token_123",
	})
	reqConn := httptest.NewRequest(http.MethodPost, "/v0/gametable/spaces/space-gathering-limerick/telegram_bot/connect", bytes.NewReader(connectReqBody))
	wConn := httptest.NewRecorder()
	handleConnectTelegramBot(wConn, withDB(reqConn))
	assert.Equal(t, http.StatusBadRequest, wConn.Code)

	// 3. Disconnect
	reqDis := httptest.NewRequest(http.MethodPost, "/v0/gametable/spaces/space-gathering-limerick/telegram_bot/disconnect", nil)
	wDis := httptest.NewRecorder()
	handleDisconnectTelegramBot(wDis, withDB(reqDis))
	assert.Equal(t, http.StatusOK, wDis.Code)
}

// TestExtension_DeclaresSpaceProfile proves the venue registration profile
// actually reaches the platform: RegisterSpace looks it up by extension id, so
// an extension that builds fine but declares nothing would fail only when an
// operator tried to register.
func TestExtension_DeclaresSpaceProfile(t *testing.T) {
	extension.ResetSpaceProfilesForTest()
	t.Cleanup(extension.ResetSpaceProfilesForTest)

	ext := Extension()

	declared := ext.SpaceProfile()
	if declared == nil {
		t.Fatal("Extension() declares no space registration profile")
	}
	// A venue's staff are members and its players are customers — that is a
	// company. The `gametable` marker in SpaceDbo.Modules is what makes it a
	// venue.
	if declared.SpaceType != coretypes.SpaceTypeCompany {
		t.Errorf("declared SpaceType = %q, want %q", declared.SpaceType, coretypes.SpaceTypeCompany)
	}
	if declared.SlugNamespace != SlugNamespace {
		t.Errorf("declared SlugNamespace = %q, want %q", declared.SlugNamespace, SlugNamespace)
	}
	if err := declared.Validate(); err != nil {
		t.Errorf("declared profile is invalid: %v", err)
	}

	if _, ok := extension.LookupSpaceProfile(ext.ID()); !ok {
		t.Error("the platform registry has no profile for gametable")
	}
}
