package dal4gametable

import (
	"context"

	"github.com/dal-go/dalgo/dal"
)

// DBProvider resolves the database for one request.
//
// GameTable's extension is constructed at process init, before the host has
// initialised its database, so repositories cannot capture a dal.DB at
// construction time — that limitation is what put venue bot connections in a
// process-local map in the first place. In production this is
// facade.GetSneatDB; in tests it is a constant provider over dalgo2memory.
type DBProvider func(ctx context.Context) (dal.DB, error)

// constantDBProvider adapts an already-resolved database to a DBProvider.
func constantDBProvider(db dal.DB) DBProvider {
	return func(context.Context) (dal.DB, error) { return db, nil }
}
