// Package gametableext provides the sneat-go extension wiring and admin HTTP API
// for GameTable venue bot connections and space management.
package gametableext

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"sync"

	"github.com/sneat-co/gametable/backend/botapp"
	"github.com/sneat-co/gametable/backend/dal4gametable"
	"github.com/sneat-co/gametable/backend/facade4gametable"
	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/sneat-go-core/apicore"
	"github.com/sneat-co/sneat-go-core/coretypes"
	"github.com/sneat-co/sneat-go-core/extension"
	"github.com/sneat-co/sneat-go-core/facade"
	"github.com/strongo/logus"
)

// ExtensionID is the canonical extension ID for GameTable.
const ExtensionID = "gametable"

// SlugNamespace is the slugs namespace GameTable claims public venue URLs in,
// e.g. gametable.space/v/the-gathering.
const SlugNamespace = "gametable:space"

// SpaceRegistrationProfile declares what registering a gaming venue means.
//
// A venue registers as a `company` Space: its staff are members and its players
// are customers. What makes the Space a GameTable venue is this extension's id
// in SpaceDbo.Modules, not the Space type — which is why the venue portal
// posting type:"gametable" to create_space could only ever have been a 400.
// See sneat-specs decision 0006.
var SpaceRegistrationProfile = extension.SpaceRegistrationProfile{
	SpaceType:     coretypes.SpaceTypeCompany,
	SlugNamespace: SlugNamespace,
}

var (
	repoOnce          sync.Once
	inMemoryRepo      *dal4gametable.InMemoryRepository
	telegramService   *facade4gametable.TelegramIntegrationService
	bookingService    *facade4gametable.TableBookingService
	sharedVenueBotSvc botapp.VenueBotService
)

// GetSharedVenueBotService returns the singleton VenueBotService for bot profile handlers.
func GetSharedVenueBotService() botapp.VenueBotService {
	initSharedServices()
	return sharedVenueBotSvc
}

// GetSharedTelegramService returns the singleton TelegramIntegrationService for bot management.
func GetSharedTelegramService() *facade4gametable.TelegramIntegrationService {
	initSharedServices()
	return telegramService
}

func initSharedServices() {
	repoOnce.Do(func() {
		inMemoryRepo = dal4gametable.NewInMemoryRepository()
		spec := models4gametable.GetTheGatheringPilotSpec()

		// Venue bot connections are persisted in Firestore via dalgo. The
		// database is resolved per request (facade.GetSneatDB is not
		// initialised yet at extension-construction time), which is what makes
		// a connection outlive the Cloud Run instance that accepted it.
		telegramService = facade4gametable.NewTelegramIntegrationService(
			dal4gametable.NewTelegramBotRepositoryWithProvider(facade.GetSneatDB), nil)
		// Favourites are persisted; bookings are still in-memory pending the
		// move onto Bookius (task-8), which needs a booking lifecycle Bookius
		// does not expose yet — see spec/plans/the-gathering-pilot.md.
		bookingService = facade4gametable.NewTableBookingService(
			inMemoryRepo,
			dal4gametable.NewCustomerPreferenceRepositoryWithProvider(facade.GetSneatDB),
			spec.Tables,
			spec.Happenings,
		)
		sharedVenueBotSvc = botapp.NewFacadeVenueBotService(
			spec.Venue,
			spec.Tables,
			spec.Games,
			spec.Happenings,
			bookingService,
		)
	})
}

// Extension returns the GameTable extension configuration for sneat-go.
func Extension() extension.Config {
	initSharedServices()
	return extension.NewExtension(
		ExtensionID,
		extension.RegisterRoutes(registerRoutes),
		extension.RegisterSpaceProfile(SpaceRegistrationProfile),
		extension.RegisterKnownHosts(
			"gametable.space",
			"www.gametable.space",
			"gametable.alexander-trakhimenok.workers.dev",
		),
	)
}

func registerRoutes(handle extension.HTTPHandleFunc) {
	handle(http.MethodPost, "/v0/gametable/spaces/:spaceId/telegram_bot/connect", handleConnectTelegramBot)
	handle(http.MethodGet, "/v0/gametable/spaces/:spaceId/telegram_bot/status", handleGetTelegramBotStatus)
	handle(http.MethodPost, "/v0/gametable/spaces/:spaceId/telegram_bot/disconnect", handleDisconnectTelegramBot)
	handle(http.MethodGet, "/v0/gametable/spaces/:spaceId/summary", handleGetVenueSummary)
}

func extractSpaceIDFromPath(path string) (coretypes.SpaceID, error) {
	// Path pattern: /v0/gametable/spaces/{spaceId}/...
	parts := strings.Split(strings.Trim(path, "/"), "/")
	for i, part := range parts {
		if part == "spaces" && i+1 < len(parts) {
			spaceID := parts[i+1]
			if spaceID != "" {
				return coretypes.SpaceID(spaceID), nil
			}
		}
	}
	return "", errors.New("spaceId missing in URL path")
}

func handleConnectTelegramBot(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	spaceID, err := extractSpaceIDFromPath(r.URL.Path)
	if err != nil {
		apicore.ReturnStatus(ctx, w, r, http.StatusBadRequest, err)
		return
	}

	body, err := io.ReadAll(io.LimitReader(r.Body, 1<<16))
	if err != nil {
		apicore.ReturnStatus(ctx, w, r, http.StatusBadRequest, err)
		return
	}

	var req models4gametable.TelegramConnectRequest
	if err := json.Unmarshal(body, &req); err != nil {
		apicore.ReturnStatus(ctx, w, r, http.StatusBadRequest, fmt.Errorf("invalid json request: %w", err))
		return
	}

	if req.BotToken == "" {
		apicore.ReturnStatus(ctx, w, r, http.StatusBadRequest, errors.New("botToken is required"))
		return
	}

	webhookBaseURL := "https://sneat-go-dot-sneat-co.ew.r.appspot.com"

	resp, err := telegramService.ValidateAndConnectBot(ctx, spaceID, req.BotToken, webhookBaseURL)
	if err != nil {
		logus.Errorf(ctx, "failed to connect telegram bot for space %s: %v", spaceID, err)
		apicore.ReturnStatus(ctx, w, r, http.StatusBadRequest, err)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(resp)
}

func handleGetTelegramBotStatus(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	spaceID, err := extractSpaceIDFromPath(r.URL.Path)
	if err != nil {
		apicore.ReturnStatus(ctx, w, r, http.StatusBadRequest, err)
		return
	}

	resp, err := telegramService.GetBotStatus(ctx, spaceID)
	if err != nil {
		apicore.ReturnStatus(ctx, w, r, http.StatusInternalServerError, err)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(resp)
}

func handleDisconnectTelegramBot(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	spaceID, err := extractSpaceIDFromPath(r.URL.Path)
	if err != nil {
		apicore.ReturnStatus(ctx, w, r, http.StatusBadRequest, err)
		return
	}

	if err := telegramService.DisconnectBot(ctx, spaceID); err != nil {
		apicore.ReturnStatus(ctx, w, r, http.StatusInternalServerError, err)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]string{
		"status":  "disconnected",
		"spaceID": string(spaceID),
	})
}

func handleGetVenueSummary(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	spaceID, err := extractSpaceIDFromPath(r.URL.Path)
	if err != nil {
		apicore.ReturnStatus(ctx, w, r, http.StatusBadRequest, err)
		return
	}

	summary, err := sharedVenueBotSvc.GetVenueSummary(ctx, spaceID)
	if err != nil || summary == nil {
		apicore.ReturnStatus(ctx, w, r, http.StatusNotFound, errors.New("venue space not found"))
		return
	}

	tables, _ := sharedVenueBotSvc.ListTables(ctx, spaceID)
	games, _ := sharedVenueBotSvc.ListGames(ctx, spaceID)
	happenings, _ := sharedVenueBotSvc.ListHappenings(ctx, spaceID)

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{
		"venue":      summary,
		"tables":     tables,
		"games":      games,
		"happenings": happenings,
	})
}
