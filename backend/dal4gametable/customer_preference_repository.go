package dal4gametable

import (
	"context"
	"time"

	"github.com/dal-go/dalgo/dal"
	"github.com/dal-go/record"
	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/sneat-go-core/coretypes"
)

// CustomerPreferenceRepository is the dalgo-backed store for a player's
// per-venue preferences (currently favourite tables). It replaces the
// process-local map that dropped them on Cloud Run instance recycle.
type CustomerPreferenceRepository struct {
	db  DBProvider
	now func() time.Time
}

// NewCustomerPreferenceRepository constructs the repository over an
// already-resolved database. Convenience for tests and callers that hold one.
func NewCustomerPreferenceRepository(db dal.DB) *CustomerPreferenceRepository {
	return NewCustomerPreferenceRepositoryWithProvider(constantDBProvider(db))
}

// NewCustomerPreferenceRepositoryWithProvider constructs the repository over a
// provider resolved per request — the production wiring.
func NewCustomerPreferenceRepositoryWithProvider(db DBProvider) *CustomerPreferenceRepository {
	return &CustomerPreferenceRepository{db: db, now: time.Now}
}

// GetCustomerPreferences returns a player's preferences at one venue. A player
// with nothing saved yet gets an empty record rather than nil, so callers can
// render a favourites list without a nil check.
func (r *CustomerPreferenceRepository) GetCustomerPreferences(
	ctx context.Context, spaceID coretypes.SpaceID, userID string,
) (*models4gametable.CustomerPreferenceRecord, error) {
	db, err := r.db(ctx)
	if err != nil {
		return nil, err
	}
	entry := NewCustomerPreferenceEntry(spaceID, userID)
	if err := db.Get(ctx, entry.Record); err != nil {
		if record.IsNotFound(err) {
			return emptyPreferences(spaceID, userID), nil
		}
		return nil, err
	}
	if entry.Data.FavouriteTableIDs == nil {
		entry.Data.FavouriteTableIDs = []string{}
	}
	return entry.Data, nil
}

// ToggleFavouriteTable adds the table to the player's favourites if absent and
// removes it if present, reporting the resulting state.
//
// The read and the write share one transaction: two taps racing from the
// player's phone and the venue's tablet must not lose one another's edit.
func (r *CustomerPreferenceRepository) ToggleFavouriteTable(
	ctx context.Context, spaceID coretypes.SpaceID, userID string, tableID string,
) (isFavourite bool, err error) {
	db, err := r.db(ctx)
	if err != nil {
		return false, err
	}
	err = db.RunReadwriteTransaction(ctx, func(ctx context.Context, tx dal.ReadwriteTransaction) error {
		entry := NewCustomerPreferenceEntry(spaceID, userID)
		exists := true
		if getErr := tx.Get(ctx, entry.Record); getErr != nil {
			if !record.IsNotFound(getErr) {
				return getErr
			}
			exists = false
			*entry.Data = *emptyPreferences(spaceID, userID)
		}

		entry.Data.UserID = userID
		entry.Data.SpaceID = spaceID
		entry.Data.FavouriteTableIDs, isFavourite = toggle(entry.Data.FavouriteTableIDs, tableID)
		entry.Data.UpdatedAt = r.now()

		if exists {
			return tx.Set(ctx, entry.Record)
		}
		return tx.Insert(ctx, entry.Record)
	})
	if err != nil {
		return false, err
	}
	return isFavourite, nil
}

// toggle removes tableID from ids if present, otherwise appends it.
func toggle(ids []string, tableID string) (result []string, added bool) {
	for i, id := range ids {
		if id == tableID {
			return append(ids[:i:i], ids[i+1:]...), false
		}
	}
	return append(ids, tableID), true
}

func emptyPreferences(spaceID coretypes.SpaceID, userID string) *models4gametable.CustomerPreferenceRecord {
	return &models4gametable.CustomerPreferenceRecord{
		UserID:            userID,
		SpaceID:           spaceID,
		FavouriteTableIDs: []string{},
	}
}
