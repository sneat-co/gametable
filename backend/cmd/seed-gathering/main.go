package main

import (
	"context"
	"fmt"
	"io"
	"os"

	"github.com/sneat-co/gametable/backend/facade4gametable"
	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/sneat-go-core/coretypes"
)

var (
	exitFunc           = os.Exit
	defaultProvisioner pilotProvisioner
)

type pilotProvisioner interface {
	ProvisionVenuePilot(ctx context.Context, actorUserID string, spaceID coretypes.SpaceID, pilotSpec models4gametable.VenuePilotSpec) (models4gametable.VenuePilotResult, error)
}

func main() {
	if err := run(context.Background(), os.Stdout, os.Stderr, defaultProvisioner); err != nil {
		exitFunc(1)
	}
}

func run(ctx context.Context, stdout, stderr io.Writer, prov pilotProvisioner) error {
	_, _ = fmt.Fprintln(stdout, "🎲 GameTable.space Pilot Provisioning Tool")
	_, _ = fmt.Fprintln(stdout, "===========================================")

	if prov == nil {
		rig := facade4gametable.NewInMemoryTestRig()
		prov = facade4gametable.NewFacade(rig, rig, rig)
	}

	pilotSpec := models4gametable.GetTheGatheringPilotSpec()

	_, _ = fmt.Fprintf(stdout, "📍 Venue: %s (%s, %s)\n", pilotSpec.Venue.Title, pilotSpec.Venue.City, pilotSpec.Venue.CountryID)
	_, _ = fmt.Fprintf(stdout, "🔗 Slug: https://gametable.space/v/%s\n", pilotSpec.Venue.Slug)
	_, _ = fmt.Fprintf(stdout, "🏢 Space ID: %s\n", pilotSpec.Venue.SpaceID)
	_, _ = fmt.Fprintf(stdout, "🪑 Physical Tables: %d\n", len(pilotSpec.Tables))
	_, _ = fmt.Fprintf(stdout, "📦 Library Games: %d\n", len(pilotSpec.Games))
	_, _ = fmt.Fprintf(stdout, "📅 Weekly & Special Happenings: %d\n", len(pilotSpec.Happenings))
	_, _ = fmt.Fprintln(stdout, "-------------------------------------------")

	// The Space is registered by the platform (POST /v0/spaces/register_space,
	// driven by gametableext's registration profile); this tool only fills an
	// already-registered venue with its content. The pilot spec names the Space
	// it seeds.
	result, err := prov.ProvisionVenuePilot(ctx, pilotSpec.Venue.OperatorUserID, pilotSpec.Venue.SpaceID, pilotSpec)
	if err != nil {
		_, _ = fmt.Fprintf(stderr, "❌ Error provisioning pilot: %v\n", err)
		return err
	}

	_, _ = fmt.Fprintln(stdout, "✅ Successfully provisioned via Go Facades:")
	_, _ = fmt.Fprintf(stdout, "   • Sneat Space: %s (registered via /v0/spaces/register_space)\n", result.SpaceID)
	_, _ = fmt.Fprintf(stdout, "   • Table Assets: %d (via facade4assetus)\n", result.TableCount)
	_, _ = fmt.Fprintf(stdout, "   • Game Assets: %d (via facade4assetus)\n", result.GameCount)
	_, _ = fmt.Fprintf(stdout, "   • Happenings Created: %d (via facade4calendarius.CreateHappening)\n", len(result.HappeningIDs))

	_, _ = fmt.Fprintln(stdout, "\n📅 Provisioned Happenings Breakdown:")
	for i, h := range pilotSpec.Happenings {
		recurrence := "Weekly"
		if !h.IsRecurring {
			recurrence = fmt.Sprintf("Single Date (%s)", h.SingleDate)
		}
		_, _ = fmt.Fprintf(stdout, "   [%d] %s (%s, %s-%s) — Max %d players, %d tables\n",
			i+1, h.Title, recurrence, h.StartTime, h.EndTime, h.MaxSeats, len(h.AllocatedTableIDs))
	}

	_, _ = fmt.Fprintln(stdout, "\n🚀 Ready for pilot launch at https://gametable.space/v/the-gathering")
	return nil
}
