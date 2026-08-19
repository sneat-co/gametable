package models4gametable

import (
	"strings"
	"time"

	"github.com/sneat-co/sneat-go-core/coretypes"
	"github.com/strongo/validation"
)

// BotStatus indicates the operational status of a venue's Telegram bot.
type BotStatus string

const (
	BotStatusActive   BotStatus = "active"
	BotStatusDisabled BotStatus = "disabled"
	BotStatusPending  BotStatus = "pending_validation"
)

// TelegramBotSettings stores configuration and credentials for a venue's standalone bot.
type TelegramBotSettings struct {
	SpaceID         coretypes.SpaceID `json:"spaceId" dalgo:",noindex"`
	BotID           int64             `json:"botId"`
	Username        string            `json:"username"`
	DisplayName     string            `json:"displayName"`
	EncryptedToken  string            `json:"encryptedToken" dalgo:",noindex"`
	WebhookSecret   string            `json:"webhookSecret,omitempty" dalgo:",noindex"`
	WebhookURL      string            `json:"webhookUrl,omitempty" dalgo:",noindex"`
	Status          BotStatus         `json:"status"`
	ConnectedAt     time.Time         `json:"connectedAt"`
	LastValidatedAt time.Time         `json:"lastValidatedAt"`
	LastError       string            `json:"lastError,omitempty"`
}

func (s *TelegramBotSettings) Validate() error {
	if strings.TrimSpace(string(s.SpaceID)) == "" {
		return validation.NewErrRequestIsMissingRequiredField("spaceId")
	}
	if s.BotID <= 0 {
		return validation.NewErrBadRequestFieldValue("botId", "must be greater than 0")
	}
	if strings.TrimSpace(s.Username) == "" {
		return validation.NewErrRequestIsMissingRequiredField("username")
	}
	return nil
}

// TelegramConnectRequest represents the input from a venue operator to connect a bot.
type TelegramConnectRequest struct {
	BotToken string `json:"botToken"`
}

func (r *TelegramConnectRequest) Validate() error {
	trimmed := strings.TrimSpace(r.BotToken)
	if trimmed == "" {
		return validation.NewErrRequestIsMissingRequiredField("botToken")
	}
	parts := strings.Split(trimmed, ":")
	if len(parts) != 2 || strings.TrimSpace(parts[0]) == "" || strings.TrimSpace(parts[1]) == "" {
		return validation.NewErrBadRequestFieldValue("botToken", "invalid Telegram bot token format (expected <bot_id>:<token>)")
	}
	return nil
}

// TelegramBotStatusResponse is returned to the operator UI (masking sensitive secrets).
type TelegramBotStatusResponse struct {
	Connected       bool      `json:"connected"`
	Status          BotStatus `json:"status"`
	BotID           int64     `json:"botId,omitempty"`
	Username        string    `json:"username,omitempty"`
	DisplayName     string    `json:"displayName,omitempty"`
	MaskedToken     string    `json:"maskedToken,omitempty"`
	WebhookActive   bool      `json:"webhookActive"`
	ConnectedAt     time.Time `json:"connectedAt,omitempty"`
	LastValidatedAt time.Time `json:"lastValidatedAt,omitempty"`
	LastError       string    `json:"lastError,omitempty"`
}
