package facade4gametable

import (
	"bytes"
	"context"
	"io"
	"net/http"
	"strings"
	"testing"

	"github.com/sneat-co/gametable/backend/dal4gametable"
	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/sneat-go-core/coretypes"
	"github.com/sneat-co/sneat-go-core/sneatcoretesting"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

type mockHTTPClient struct {
	getMeBody []byte
}

func (m *mockHTTPClient) Do(req *http.Request) (*http.Response, error) {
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

func TestTelegramIntegrationService_ConnectAndStatus(t *testing.T) {
	ctx := context.Background()
	botRepo := dal4gametable.NewTelegramBotRepository(sneatcoretesting.NewMemoryDB())
	spaceID := coretypes.SpaceID("space-gathering-limerick")

	token := "123456789:ABCdefGHIjklMNOpqrSTUvwxYZ"

	mockClient := &mockHTTPClient{
		getMeBody: []byte(`{
			"ok": true,
			"result": {
				"id": 123456789,
				"is_bot": true,
				"first_name": "The Gathering Limerick Bot",
				"username": "GatheringLimerickBot"
			}
		}`),
	}

	service := NewTelegramIntegrationService(botRepo, mockClient)

	// Step 1: Connect bot
	res, err := service.ValidateAndConnectBot(ctx, spaceID, token, "https://sneat.app")
	require.NoError(t, err)
	assert.True(t, res.Connected)
	assert.Equal(t, int64(123456789), res.BotID)
	assert.Equal(t, "GatheringLimerickBot", res.Username)
	assert.Equal(t, "The Gathering Limerick Bot", res.DisplayName)
	assert.Contains(t, res.MaskedToken, "123456789:ABC••••xYZ")
	assert.True(t, res.WebhookActive)

	// Step 2: Query status
	status, err := service.GetBotStatus(ctx, spaceID)
	require.NoError(t, err)
	assert.True(t, status.Connected)
	assert.Equal(t, models4gametable.BotStatusActive, status.Status)
	assert.Equal(t, "GatheringLimerickBot", status.Username)

	// Step 3: Prevent duplicate reuse by another space
	otherSpaceID := coretypes.SpaceID("space-dice-meeple")
	_, err = service.ValidateAndConnectBot(ctx, otherSpaceID, token, "https://sneat.app")
	assert.Error(t, err)
	assert.Contains(t, err.Error(), "already connected to another GameTable space")

	// Step 4: Disconnect bot
	err = service.DisconnectBot(ctx, spaceID)
	require.NoError(t, err)

	statusAfter, err := service.GetBotStatus(ctx, spaceID)
	require.NoError(t, err)
	assert.False(t, statusAfter.Connected)
	assert.Equal(t, models4gametable.BotStatusDisabled, statusAfter.Status)
}
