package dal4gametable

import (
	"context"
	"reflect"

	"github.com/dal-go/dalgo/dal"
	"github.com/dal-go/record"
	"github.com/sneat-co/gametable/backend/const4gametable"
	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/sneat-go-core/coretypes"
)

// TableBookingTypeStore remembers which Bookius BookingType represents each
// physical table.
//
// Decision 0005 models one table as one BookingType with capacity 1, so
// Bookius can answer "is table 3 free at 19:00". GameTable holds the returned
// ids as opaque references — it never derives or parses them.
type TableBookingTypeStore struct {
	db DBProvider
}

// NewTableBookingTypeStore constructs the store over an already-resolved
// database. Convenience for tests and callers that hold one.
func NewTableBookingTypeStore(db dal.DB) *TableBookingTypeStore {
	return NewTableBookingTypeStoreWithProvider(constantDBProvider(db))
}

// NewTableBookingTypeStoreWithProvider constructs the store over a provider
// resolved per request — the production wiring.
func NewTableBookingTypeStoreWithProvider(db DBProvider) *TableBookingTypeStore {
	return &TableBookingTypeStore{db: db}
}

// TableBookingTypeEntry is one table's BookingType reference with its key.
type TableBookingTypeEntry = record.DataWithID[string, *models4gametable.TableBookingTypeRef]

// NewTableBookingTypeKey builds spaces/{spaceID}/ext/gametable/tableBookingTypes/{spaceID}:{tableID}.
func NewTableBookingTypeKey(spaceID coretypes.SpaceID, tableID string) *record.Key {
	return record.NewKeyWithParentAndID(spaceGametableKey(spaceID), const4gametable.TableBookingTypesCollection, string(spaceID)+":"+tableID)
}

func newTableBookingTypeEntry(spaceID coretypes.SpaceID, tableID string) (entry TableBookingTypeEntry) {
	id := string(spaceID) + ":" + tableID
	key := NewTableBookingTypeKey(spaceID, tableID)
	entry.ID = id
	entry.FullID = id
	entry.Key = key
	entry.Data = new(models4gametable.TableBookingTypeRef)
	entry.Record = record.NewRecordWithData(key, entry.Data)
	return
}

// GetBookingTypeID returns the Bookius BookingType id for a table, or "" when
// the table has not been provisioned.
func (s *TableBookingTypeStore) GetBookingTypeID(ctx context.Context, spaceID coretypes.SpaceID, tableID string) (string, error) {
	db, err := s.db(ctx)
	if err != nil {
		return "", err
	}
	entry := newTableBookingTypeEntry(spaceID, tableID)
	if err = db.Get(ctx, entry.Record); err != nil {
		if record.IsNotFound(err) {
			return "", nil
		}
		return "", err
	}
	return entry.Data.BookingTypeID, nil
}

// SaveBookingTypeID records the BookingType that represents a table.
func (s *TableBookingTypeStore) SaveBookingTypeID(ctx context.Context, spaceID coretypes.SpaceID, tableID, bookingTypeID string) error {
	db, err := s.db(ctx)
	if err != nil {
		return err
	}
	entry := newTableBookingTypeEntry(spaceID, tableID)
	entry.Data.SpaceID = spaceID
	entry.Data.TableID = tableID
	entry.Data.BookingTypeID = bookingTypeID
	return db.RunReadwriteTransaction(ctx, func(ctx context.Context, tx dal.ReadwriteTransaction) error {
		return tx.Set(ctx, entry.Record)
	})
}

// ListForSpace returns every provisioned table's BookingType id for a venue,
// keyed by table id. Used to map Bookius bookings back to physical tables.
func (s *TableBookingTypeStore) ListForSpace(ctx context.Context, spaceID coretypes.SpaceID) (map[string]string, error) {
	db, err := s.db(ctx)
	if err != nil {
		return nil, err
	}
	q := dal.From(dal.NewCollectionRef(const4gametable.TableBookingTypesCollection, "", spaceGametableKey(spaceID))).
		NewQuery().
		SelectIntoRecord(func() record.Record {
			return record.NewRecordWithData(
				record.NewIncompleteKey(const4gametable.TableBookingTypesCollection, reflect.String, spaceGametableKey(spaceID)),
				new(models4gametable.TableBookingTypeRef),
			).SetError(nil)
		})
	records, err := dal.ExecuteQueryAndReadAllToRecords(ctx, q, db)
	if err != nil {
		return nil, err
	}
	out := make(map[string]string, len(records))
	for _, rec := range records {
		dbo, _ := rec.Data().(*models4gametable.TableBookingTypeRef)
		if dbo == nil || dbo.SpaceID != spaceID {
			continue
		}
		out[dbo.TableID] = dbo.BookingTypeID
	}
	return out, nil
}
