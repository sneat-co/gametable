package main

import (
	"context"
	"fmt"
	"os"

	"github.com/sneat-co/gametable/backend/facade4gametable"
	"github.com/sneat-co/gametable/backend/models4gametable"
)

func main() {
	fmt.Println("🎲 GameTable.space Pilot Provisioning Tool")
	fmt.Println("===========================================")

	ctx := context.Background()
	rig := facade4gametable.NewInMemoryTestRig()
	facade := facade4gametable.NewFacade(rig, rig, rig)

	pilotSpec := models4gametable.GetTheGatheringPilotSpec()

	fmt.Printf("📍 Venue: %s (%s, %s)\n", pilotSpec.Venue.Title, pilotSpec.Venue.City, pilotSpec.Venue.CountryID)
	fmt.Printf("🔗 Slug: https://gametable.space/v/%s\n", pilotSpec.Venue.Slug)
	fmt.Printf("🏢 Space ID: %s\n", pilotSpec.Venue.SpaceID)
	fmt.Printf("🪑 Physical Tables: %d\n", len(pilotSpec.Tables))
	fmt.Printf("📦 Library Games: %d\n", len(pilotSpec.Games))
	fmt.Printf("📅 Weekly & Special Happenings: %d\n", len(pilotSpec.Happenings))
	fmt.Println("-------------------------------------------")

	// The Space is registered by the platform (POST /v0/spaces/register_space,
	// driven by gametableext's registration profile); this tool only fills an
	// already-registered venue with its content. The pilot spec names the Space
	// it seeds.
	result, err := facade.ProvisionVenuePilot(ctx, pilotSpec.Venue.OperatorUserID, pilotSpec.Venue.SpaceID, pilotSpec)
	if err != nil {
		fmt.Fprintf(os.Stderr, "❌ Error provisioning pilot: %v\n", err)
		os.Exit(1)
	}

	fmt.Println("✅ Successfully provisioned via Go Facades:")
	fmt.Printf("   • Sneat Space: %s (registered via /v0/spaces/register_space)\n", result.SpaceID)
	fmt.Printf("   • Table Assets: %d (via facade4assetus)\n", result.TableCount)
	fmt.Printf("   • Game Assets: %d (via facade4assetus)\n", result.GameCount)
	fmt.Printf("   • Happenings Created: %d (via facade4calendarius.CreateHappening)\n", len(result.HappeningIDs))

	fmt.Println("\n📅 Provisioned Happenings Breakdown:")
	for i, h := range pilotSpec.Happenings {
		recurrence := "Weekly"
		if !h.IsRecurring {
			recurrence = fmt.Sprintf("Single Date (%s)", h.SingleDate)
		}
		fmt.Printf("   [%d] %s (%s, %s-%s) — Max %d players, %d tables\n",
			i+1, h.Title, recurrence, h.StartTime, h.EndTime, h.MaxSeats, len(h.AllocatedTableIDs))
	}

	fmt.Println("\n🚀 Ready for pilot launch at https://gametable.space/v/the-gathering")
}
