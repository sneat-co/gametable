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
	telegramService   *facade4gametable.TelegramIntegrationService
	tableBookings     *facade4gametable.BookiusTableBookings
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
		spec := models4gametable.GetTheGatheringPilotSpec()

		// Nothing here may capture a dal.DB: this runs at extension
		// construction, before the host has initialised its database, so
		// facade.GetSneatDB is passed as a provider and resolved per request.
		// That is what makes a venue's state outlive the Cloud Run instance
		// that accepted it.
		telegramService = facade4gametable.NewTelegramIntegrationService(
			dal4gametable.NewTelegramBotRepositoryWithProvider(facade.GetSneatDB), nil)
		// Table holds live in Bookius, the capacity authority (decision 0005,
		// task-8): a double booking is refused inside a Bookius transaction,
		// not by a GameTable-local map. Favourites are GameTable's own data and
		// stay in its preference store.
		var err error
		if tableBookings, err = facade4gametable.NewBookiusTableBookings(
			facade.GetSneatDB,
			dal4gametable.NewTableBookingTypeStoreWithProvider(facade.GetSneatDB),
			dal4gametable.NewCustomerPreferenceRepositoryWithProvider(facade.GetSneatDB),
			spec.Venue,
			spec.Tables,
			spec.Happenings,
		); err != nil {
			// The venue spec is compiled in, so this is a programming error,
			// not bad user input — and the two things it catches (a slot grid
			// that overlaps itself, a missing timezone) both silently corrupt
			// bookings rather than announcing themselves. Refusing to start is
			// the only honest response: a host that booted anyway would hand
			// out double bookings that nothing downstream could detect.
			//
			// PANIC IS ONLY SAFE WHILE THE VENUE SPEC IS COMPILED IN. The moment
			// venue grids become data — an operator editing their hours, a venue
			// registered at runtime — one bad row must not take down the whole
			// sneat-go host and every other product in it. That version has to
			// construct the adapter PER VENUE and fail soft: refuse bookings for
			// that venue, log loudly, serve everyone else.
			panic(fmt.Sprintf("gametable: cannot build the table booking adapter: %v", err))
		}
		sharedVenueBotSvc = botapp.NewFacadeVenueBotService(
			spec.Venue,
			spec.Tables,
			spec.Games,
			spec.Happenings,
			tableBookings,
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
	// Floor plan routes live in floor_plan_routes.go — unlike the four above,
	// they verify the request (authentication + CORS) before doing anything.
	registerFloorPlanRoutes(handle)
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
