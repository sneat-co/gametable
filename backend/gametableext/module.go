// Package gametableext provides the sneat-go extension wiring and admin HTTP API
// for GameTable venue bot connections and space management.
package gametableext

import (
	"errors"
	"fmt"
	"strings"
	"sync"

	"github.com/sneat-co/gametable/backend/botapp"
	"github.com/sneat-co/gametable/backend/dal4gametable"
	"github.com/sneat-co/gametable/backend/facade4gametable"
	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/sneat-go-core/coretypes"
	"github.com/sneat-co/sneat-go-core/extension"
	"github.com/sneat-co/sneat-go-core/facade"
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
	getPilotSpec      = models4gametable.GetTheGatheringPilotSpec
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
		spec := getPilotSpec()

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

// registerRoutes wires GameTable's HTTP surface. Every route on it verifies the
// request and checks the caller's membership of the venue Space it names;
// nothing here is anonymous.
//
// GET /v0/gametable/spaces/:spaceId/summary IS DELETED, not secured. It had no
// caller anywhere — not in web/, not in the Angular app, not in sneat-bots —
// and it answered with The Gathering's compiled-in pilot tables, games and
// happenings for ANY space id, because botapp.FacadeVenueBotService ignores the
// space id it is given. Securing it would have kept a route whose only possible
// honest answer for every venue but one is "somebody else's furniture"; the
// floor plan feature spec already forbids seeding from it for exactly that
// reason. The bot delivery layer still uses the VenueBotService methods behind
// it — what is gone is the way to reach them over HTTP.
func registerRoutes(handle extension.HTTPHandleFunc) {
	registerTelegramBotRoutes(handle)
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
