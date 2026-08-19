package facade4gametable

import (
	"context"
	"fmt"
	"sync"

	"github.com/sneat-co/calendarius/backend/dto4calendarius"
	"github.com/sneat-co/calendarius/backend/facade4calendarius"
	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/gametable/backend/ports4gametable"
	"github.com/sneat-co/sneat-core-modules/spaceus/dto4spaceus"
	"github.com/sneat-co/sneat-core-modules/spaceus/facade4spaceus"
	"github.com/sneat-co/sneat-go-core/coretypes"
	"github.com/sneat-co/sneat-go-core/facade"
)

// RealSpaceCreatorAdapter wires ports4gametable.SpaceCreator directly to facade4spaceus.CreateSpace.
type RealSpaceCreatorAdapter struct{}

func NewRealSpaceCreatorAdapter() ports4gametable.SpaceCreator {
	return &RealSpaceCreatorAdapter{}
}

func (a *RealSpaceCreatorAdapter) CreateSpace(
	ctx context.Context,
	actorUserID string,
	req dto4spaceus.CreateSpaceRequest,
) (coretypes.SpaceID, error) {
	ctxWithUser := facade.NewContextWithUser(ctx, facade.NewUserContext(actorUserID))
	params, err := facade4spaceus.CreateSpace(ctxWithUser, req)
	if err != nil {
		return "", err
	}
	return params.Space.ID, nil
}

// RealHappeningCreatorAdapter wires ports4gametable.HappeningCreator directly to facade4calendarius.CreateHappening.
type RealHappeningCreatorAdapter struct{}

func NewRealHappeningCreatorAdapter() ports4gametable.HappeningCreator {
	return &RealHappeningCreatorAdapter{}
}

func (a *RealHappeningCreatorAdapter) CreateHappening(
	ctx context.Context,
	actorUserID string,
	req dto4calendarius.CreateHappeningRequest,
) (string, error) {
	ctxWithUser := facade.NewContextWithUser(ctx, facade.NewUserContext(actorUserID))
	res, err := facade4calendarius.CreateHappening(ctxWithUser, req)
	if err != nil {
		return "", err
	}
	return res.ID, nil
}

// InMemoryTestRig provides a complete in-memory mock/fake harness for unit testing.
type InMemoryTestRig struct {
	mu           sync.Mutex
	Spaces       map[coretypes.SpaceID]dto4spaceus.CreateSpaceRequest
	Happenings   map[string]dto4calendarius.CreateHappeningRequest
	TableAssets  map[string]models4gametable.TableAssetSpec
	GameAssets   map[string]models4gametable.GameAssetSpec
	HappeningSeq int
}

func NewInMemoryTestRig() *InMemoryTestRig {
	return &InMemoryTestRig{
		Spaces:      make(map[coretypes.SpaceID]dto4spaceus.CreateSpaceRequest),
		Happenings:  make(map[string]dto4calendarius.CreateHappeningRequest),
		TableAssets: make(map[string]models4gametable.TableAssetSpec),
		GameAssets:  make(map[string]models4gametable.GameAssetSpec),
	}
}

func (r *InMemoryTestRig) CreateSpace(
	_ context.Context,
	_ string,
	req dto4spaceus.CreateSpaceRequest,
) (coretypes.SpaceID, error) {
	r.mu.Lock()
	defer r.mu.Unlock()

	spaceID := coretypes.SpaceID(fmt.Sprintf("space-%s", req.Title))
	r.Spaces[spaceID] = req
	return spaceID, nil
}

func (r *InMemoryTestRig) CreateHappening(
	_ context.Context,
	_ string,
	req dto4calendarius.CreateHappeningRequest,
) (string, error) {
	r.mu.Lock()
	defer r.mu.Unlock()

	r.HappeningSeq++
	happeningID := fmt.Sprintf("happening-%d", r.HappeningSeq)
	r.Happenings[happeningID] = req
	return happeningID, nil
}

func (r *InMemoryTestRig) WriteTableAsset(
	_ context.Context,
	_ coretypes.SpaceID,
	table models4gametable.TableAssetSpec,
) error {
	r.mu.Lock()
	defer r.mu.Unlock()

	r.TableAssets[table.ID] = table
	return nil
}

func (r *InMemoryTestRig) WriteGameAsset(
	_ context.Context,
	_ coretypes.SpaceID,
	game models4gametable.GameAssetSpec,
) error {
	r.mu.Lock()
	defer r.mu.Unlock()

	r.GameAssets[game.ID] = game
	return nil
}
