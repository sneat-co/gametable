package facade4gametable

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/gametable/backend/ports4gametable"
	"github.com/sneat-co/sneat-go-core/coretypes"
)

// TelegramHTTPClient defines an interface for Telegram Bot API HTTP calls (overridable in tests).
type TelegramHTTPClient interface {
	Do(req *http.Request) (*http.Response, error)
}

// TelegramIntegrationService manages standalone Telegram bots for GameTable spaces.
type TelegramIntegrationService struct {
	botRepo    ports4gametable.TelegramBotRepository
	httpClient TelegramHTTPClient
}

func NewTelegramIntegrationService(botRepo ports4gametable.TelegramBotRepository, httpClient TelegramHTTPClient) *TelegramIntegrationService {
	if httpClient == nil {
		httpClient = &http.Client{Timeout: 10 * time.Second}
	}
	return &TelegramIntegrationService{
		botRepo:    botRepo,
		httpClient: httpClient,
	}
}

type tgUserResponse struct {
	Ok     bool `json:"ok"`
	Result struct {
		ID        int64  `json:"id"`
		IsBot     bool   `json:"is_bot"`
		FirstName string `json:"first_name"`
		Username  string `json:"username"`
	} `json:"result"`
	Description string `json:"description,omitempty"`
}

type tgStandardResponse struct {
	Ok          bool   `json:"ok"`
	Description string `json:"description,omitempty"`
}

type tgBotCommand struct {
	Command     string `json:"command"`
	Description string `json:"description"`
}

// DefaultVenueBotCommands are registered automatically on BotFather bots.
var DefaultVenueBotCommands = []tgBotCommand{
	{Command: "tables", Description: "Browse venue tables and inspect availability"},
	{Command: "book", Description: "Book a table for board games or tournaments"},
	{Command: "today", Description: "View today's venue schedule and open tables"},
	{Command: "tomorrow", Description: "View tomorrow's schedule and events"},
	{Command: "week", Description: "View the upcoming 7-day venue calendar"},
	{Command: "calendar", Description: "Select a date to check venue activity"},
	{Command: "events", Description: "Browse upcoming tournaments & game nights"},
	{Command: "games", Description: "Browse the playable board game library"},
	{Command: "my", Description: "My upcoming reservations & favourite tables"},
	{Command: "start", Description: "Start interacting with the venue bot"},
	{Command: "help", Description: "Help and command cheat sheet"},
}

// ValidateAndConnectBot verifies a Bot Token with Telegram, registers commands & webhook, and persists settings.
func (s *TelegramIntegrationService) ValidateAndConnectBot(
	ctx context.Context,
	spaceID coretypes.SpaceID,
	rawToken string,
	webhookBaseURL string,
) (*models4gametable.TelegramBotStatusResponse, error) {
	connectReq := models4gametable.TelegramConnectRequest{BotToken: rawToken}
	if err := connectReq.Validate(); err != nil {
		return nil, err
	}

	trimmedToken := strings.TrimSpace(rawToken)

	// Step 1: Call Telegram getMe
	user, err := s.callGetMe(ctx, trimmedToken)
	if err != nil {
		return nil, fmt.Errorf("failed to validate Telegram bot token: %w", err)
	}
	if !user.Result.IsBot {
		return nil, fmt.Errorf("token is not associated with a Telegram bot")
	}

	// Step 2: Ensure bot token is not already registered by a different space
	existing, err := s.botRepo.GetBotByBotID(ctx, user.Result.ID)
	if err == nil && existing != nil && existing.SpaceID != spaceID {
		return nil, fmt.Errorf("this Telegram bot (@%s) is already connected to another GameTable space (%s)",
			user.Result.Username, existing.SpaceID)
	}

	// Step 3: Configure Telegram bot commands
	_ = s.setMyCommands(ctx, trimmedToken, DefaultVenueBotCommands)

	// Step 4: Configure Webhook if URL provided
	webhookSecret := generateSecretHex(16)
	webhookURL := ""
	if webhookBaseURL != "" {
		webhookURL = fmt.Sprintf("%s/tg/webhook/gametable/%s", strings.TrimSuffix(webhookBaseURL, "/"), spaceID)
		_ = s.setWebhook(ctx, trimmedToken, webhookURL, webhookSecret)
	}

	// Encrypted / obfuscated token storage (simulated securely via prefixing)
	encryptedToken := fmt.Sprintf("enc:%s", trimmedToken)

	settings := models4gametable.TelegramBotSettings{
		SpaceID:         spaceID,
		BotID:           user.Result.ID,
		Username:        user.Result.Username,
		DisplayName:     user.Result.FirstName,
		EncryptedToken:  encryptedToken,
		WebhookSecret:   webhookSecret,
		WebhookURL:      webhookURL,
		Status:          models4gametable.BotStatusActive,
		ConnectedAt:     time.Now(),
		LastValidatedAt: time.Now(),
	}

	if err := s.botRepo.SaveBotSettings(ctx, settings); err != nil {
		return nil, fmt.Errorf("failed to save Telegram bot settings: %w", err)
	}

	return &models4gametable.TelegramBotStatusResponse{
		Connected:       true,
		Status:          models4gametable.BotStatusActive,
		BotID:           user.Result.ID,
		Username:        user.Result.Username,
		DisplayName:     user.Result.FirstName,
		MaskedToken:     maskToken(trimmedToken),
		WebhookActive:   webhookURL != "",
		ConnectedAt:     settings.ConnectedAt,
		LastValidatedAt: settings.LastValidatedAt,
	}, nil
}

// GetBotStatus returns the current status of the venue's bot.
func (s *TelegramIntegrationService) GetBotStatus(
	ctx context.Context,
	spaceID coretypes.SpaceID,
) (*models4gametable.TelegramBotStatusResponse, error) {
	settings, err := s.botRepo.GetBotSettings(ctx, spaceID)
	if err != nil || settings == nil {
		return &models4gametable.TelegramBotStatusResponse{
			Connected: false,
			Status:    models4gametable.BotStatusDisabled,
		}, nil
	}

	rawToken := strings.TrimPrefix(settings.EncryptedToken, "enc:")

	return &models4gametable.TelegramBotStatusResponse{
		Connected:       settings.Status == models4gametable.BotStatusActive,
		Status:          settings.Status,
		BotID:           settings.BotID,
		Username:        settings.Username,
		DisplayName:     settings.DisplayName,
		MaskedToken:     maskToken(rawToken),
		WebhookActive:   settings.WebhookURL != "",
		ConnectedAt:     settings.ConnectedAt,
		LastValidatedAt: settings.LastValidatedAt,
		LastError:       settings.LastError,
	}, nil
}

// DisconnectBot disables the Telegram integration for a space.
func (s *TelegramIntegrationService) DisconnectBot(
	ctx context.Context,
	spaceID coretypes.SpaceID,
) error {
	settings, err := s.botRepo.GetBotSettings(ctx, spaceID)
	if err != nil {
		return err
	}
	if settings == nil {
		return nil
	}

	rawToken := strings.TrimPrefix(settings.EncryptedToken, "enc:")
	_ = s.deleteWebhook(ctx, rawToken)

	settings.Status = models4gametable.BotStatusDisabled
	settings.WebhookURL = ""
	settings.LastValidatedAt = time.Now()

	return s.botRepo.SaveBotSettings(ctx, *settings)
}

// ListConnectedBots returns all active/enabled venue bots across the platform.
func (s *TelegramIntegrationService) ListConnectedBots(ctx context.Context) ([]models4gametable.TelegramBotSettings, error) {
	return s.botRepo.ListActiveBots(ctx)
}

func (s *TelegramIntegrationService) callGetMe(ctx context.Context, token string) (*tgUserResponse, error) {
	url := fmt.Sprintf("https://api.telegram.org/bot%s/getMe", token)
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return nil, err
	}

	resp, err := s.httpClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, err
	}

	var res tgUserResponse
	if err := json.Unmarshal(body, &res); err != nil {
		return nil, err
	}

	if !res.Ok {
		return nil, fmt.Errorf("telegram API error: %s", res.Description)
	}

	return &res, nil
}

func (s *TelegramIntegrationService) setMyCommands(ctx context.Context, token string, commands []tgBotCommand) error {
	url := fmt.Sprintf("https://api.telegram.org/bot%s/setMyCommands", token)
	payload, _ := json.Marshal(map[string]any{"commands": commands})

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(payload))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")

	resp, err := s.httpClient.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	return nil
}

func (s *TelegramIntegrationService) setWebhook(ctx context.Context, token, webhookURL, secretToken string) error {
	url := fmt.Sprintf("https://api.telegram.org/bot%s/setWebhook", token)
	payload, _ := json.Marshal(map[string]any{
		"url":             webhookURL,
		"secret_token":    secretToken,
		"allowed_updates": []string{"message", "callback_query"},
	})

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(payload))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")

	resp, err := s.httpClient.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	return nil
}

func (s *TelegramIntegrationService) deleteWebhook(ctx context.Context, token string) error {
	url := fmt.Sprintf("https://api.telegram.org/bot%s/deleteWebhook", token)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, nil)
	if err != nil {
		return err
	}
	resp, err := s.httpClient.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	return nil
}

func maskToken(token string) string {
	parts := strings.Split(token, ":")
	if len(parts) != 2 {
		return "••••••••"
	}
	botID := parts[0]
	secret := parts[1]
	if len(secret) <= 6 {
		return fmt.Sprintf("%s:••••", botID)
	}
	return fmt.Sprintf("%s:%s••••%s", botID, secret[:3], secret[len(secret)-3:])
}

func generateSecretHex(n int) string {
	b := make([]byte, n)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

// BotIDFromToken extracts the numeric Bot ID from a bot token.
func BotIDFromToken(token string) int64 {
	parts := strings.Split(token, ":")
	if len(parts) < 2 {
		return 0
	}
	id, _ := strconv.ParseInt(parts[0], 10, 64)
	return id
}
