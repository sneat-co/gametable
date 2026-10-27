// Copyright 2026 Sneat Co.
package dal4gametable_test

import (
	"context"
	"testing"
	"time"

	"github.com/dal-go/dalgo/dal"
	"github.com/dal-go/record"
	"github.com/sneat-co/gametable/backend/dal4gametable"
	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/sneat-go-core/coretypes"
	"github.com/sneat-co/sneat-go-core/firestorepolicy"
	"github.com/sneat-co/sneat-go-core/sneatcoretesting"
	"github.com/stretchr/testify/require"
)

func TestGametablePersistenceUsesExtensionAndSpaceRoots(t *testing.T) {
	ctx := context.Background()
	raw := sneatcoretesting.NewMemoryDB()
	db, err := firestorepolicy.ProtectRootCollections(raw)
	require.NoError(t, err)
	bots := dal4gametable.NewTelegramBotRepository(db)
	preferences := dal4gametable.NewCustomerPreferenceRepository(db)
	tables := dal4gametable.NewTableBookingTypeStore(db)
	spaces := []coretypes.SpaceID{"venue-a", "venue-b"}
	for i, space := range spaces {
		settings := models4gametable.TelegramBotSettings{SpaceID: space, BotID: int64(100 + i), Username: "VenueBot", EncryptedToken: "encrypted-placeholder", Status: models4gametable.BotStatusActive, ConnectedAt: time.Unix(100, 0).UTC()}
		require.NoError(t, bots.SaveBotSettings(ctx, settings))
		restored, e := dal4gametable.NewTelegramBotRepository(db).GetBotSettings(ctx, space)
		require.NoError(t, e)
		require.Equal(t, settings, *restored)
		added, e := preferences.ToggleFavouriteTable(ctx, space, "same-user", string(space)+"-table")
		require.NoError(t, e)
		require.True(t, added)
		require.NoError(t, tables.SaveBookingTypeID(ctx, space, "same-table", "opaque-bookius-"+string(space)))
	}
	active, err := bots.ListActiveBots(ctx)
	require.NoError(t, err)
	require.Len(t, active, 2)
	routed, err := bots.GetBotByBotID(ctx, 101)
	require.NoError(t, err)
	require.Equal(t, spaces[1], routed.SpaceID)
	for _, space := range spaces {
		prefs, e := preferences.GetCustomerPreferences(ctx, space, "same-user")
		require.NoError(t, e)
		require.Equal(t, []string{string(space) + "-table"}, prefs.FavouriteTableIDs)
		id, e := tables.GetBookingTypeID(ctx, space, "same-table")
		require.NoError(t, e)
		require.Equal(t, "opaque-bookius-"+string(space), id)
		listed, e := tables.ListForSpace(ctx, space)
		require.NoError(t, e)
		require.Equal(t, map[string]string{"same-table": "opaque-bookius-" + string(space)}, listed)
	}
	// A corrupt row in another parent must never be read into this space's list,
	// even when its denormalized SpaceID misleadingly names the requested space.
	poison := record.NewRecordWithData(dal4gametable.NewTableBookingTypeKey(spaces[1], "poison"), &models4gametable.TableBookingTypeRef{SpaceID: spaces[0], TableID: "poison", BookingTypeID: "opaque-other"}).SetError(nil)
	require.NoError(t, db.RunReadwriteTransaction(ctx, func(ctx context.Context, tx dal.ReadwriteTransaction) error { return tx.Set(ctx, poison) }))
	listed, err := tables.ListForSpace(ctx, spaces[0])
	require.NoError(t, err)
	require.Equal(t, map[string]string{"same-table": "opaque-bookius-venue-a"}, listed)
	listedOther, err := tables.ListForSpace(ctx, spaces[1])
	require.NoError(t, err)
	require.Equal(t, map[string]string{"same-table": "opaque-bookius-venue-b"}, listedOther)
	for _, legacy := range []struct{ collection, id string }{{"gametableTelegramBots", "venue-a"}, {"gametableCustomerPreferences", "venue-a:same-user"}, {"gametableTableBookingTypes", "venue-a:same-table"}} {
		r := record.NewRecordWithData(record.NewKeyWithID(legacy.collection, legacy.id), &map[string]any{})
		require.True(t, record.IsNotFound(raw.Get(ctx, r)), "unexpected legacy write to %s", legacy.collection)
	}
}
