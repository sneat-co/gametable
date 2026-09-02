package gametableext

import (
	"net/http"
	"testing"

	"github.com/sneat-co/sneat-go-core/coretypes"
	"github.com/sneat-co/sneat-go-core/extension"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestGametableExtension_Initialization(t *testing.T) {
	ext := Extension()
	assert.Equal(t, coretypes.ExtID(ExtensionID), ext.ID())
	assert.NotNil(t, GetSharedVenueBotService())
	assert.NotNil(t, GetSharedTelegramService())
}

// GET /summary is DELETED, and this is the test that says so on purpose.
//
// What used to stand here asserted that an unauthenticated GET returned 200
// with "The Gathering" in the body — for the space id
// `space-gathering-limerick`, but equally for any other, because
// botapp.FacadeVenueBotService ignores the space id it is given and answers
// from the compiled-in pilot spec. The route had no caller anywhere in this
// repository, in the Angular app or in sneat-bots, and the floor plan feature
// spec already forbids seeding from it. Securing it would have preserved a
// route whose only honest answer for every venue but one is "somebody else's
// furniture", so it is gone instead.
//
// The venue bot walkthrough that also stood here (status -> connect ->
// disconnect, all unauthenticated, all 200) is replaced by
// telegram_bot_routes_test.go, which asserts authentication and membership on
// each of the three.
func TestRegisterRoutes_HasNoVenueSummaryRoute(t *testing.T) {
	var registered []string
	registerRoutes(func(method, path string, handler http.HandlerFunc) {
		require.NotNil(t, handler)
		registered = append(registered, method+" "+path)
	})

	assert.ElementsMatch(t, []string{
		"POST /v0/gametable/spaces/:spaceId/telegram_bot/connect",
		"GET /v0/gametable/spaces/:spaceId/telegram_bot/status",
		"POST /v0/gametable/spaces/:spaceId/telegram_bot/disconnect",
		"GET /v0/gametable/spaces/:spaceId/floor_plan",
		"PUT /v0/gametable/spaces/:spaceId/floor_plan",
	}, registered)

	for _, route := range registered {
		assert.NotContains(t, route, "summary")
	}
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
