package dal4gametable_test

import (
	"context"
	"errors"
	"testing"

	"github.com/dal-go/dalgo/dal"
	"github.com/dal-go/record"
	"github.com/sneat-co/gametable/backend/const4gametable"
	"github.com/sneat-co/gametable/backend/dal4gametable"
	"github.com/sneat-co/sneat-go-core/coretypes"
	"github.com/sneat-co/sneat-go-core/sneatcoretesting"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

type mockDBWithErrors struct {
	dal.DB
	getErr   error
	txErr    error
	queryErr error
	reader   dal.RecordsReader
}

func (m *mockDBWithErrors) Get(ctx context.Context, record record.Record) error {
	if m.getErr != nil {
		return m.getErr
	}
	return m.DB.Get(ctx, record)
}

func (m *mockDBWithErrors) RunReadwriteTransaction(ctx context.Context, f func(ctx context.Context, tx dal.ReadwriteTransaction) error, options ...dal.TransactionOption) error {
	if m.txErr != nil {
		return m.txErr
	}
	return m.DB.RunReadwriteTransaction(ctx, f, options...)
}

func (m *mockDBWithErrors) ExecuteQueryToRecordsReader(ctx context.Context, q dal.Query) (dal.RecordsReader, error) {
	if m.queryErr != nil {
		return nil, m.queryErr
	}
	if m.reader != nil {
		return m.reader, nil
	}
	return m.DB.ExecuteQueryToRecordsReader(ctx, q)
}

func TestTableBookingTypeStore(t *testing.T) {
	ctx := context.Background()
	db := sneatcoretesting.NewMemoryDB()
	store := dal4gametable.NewTableBookingTypeStore(db)
	spaceID := coretypes.SpaceID("space-gathering")

	// Key check
	key := dal4gametable.NewTableBookingTypeKey(spaceID, "t1")
	assert.Equal(t, const4gametable.TableBookingTypesCollection, key.Collection())

	// Get not found
	id, err := store.GetBookingTypeID(ctx, spaceID, "t1")
	require.NoError(t, err)
	assert.Empty(t, id)

	// Save
	err = store.SaveBookingTypeID(ctx, spaceID, "t1", "bt-123")
	require.NoError(t, err)

	// Get found
	id, err = store.GetBookingTypeID(ctx, spaceID, "t1")
	require.NoError(t, err)
	assert.Equal(t, "bt-123", id)

	// Save another for another space
	otherSpace := coretypes.SpaceID("space-other")
	err = store.SaveBookingTypeID(ctx, otherSpace, "t2", "bt-456")
	require.NoError(t, err)

	// Add dummy record that does not match TableBookingTypeRef
	dummyKey := record.NewKeyWithID(const4gametable.TableBookingTypesCollection, "dummy:key")
	dummyRec := record.NewRecordWithData(dummyKey, &struct{}{}).SetError(nil)
	err = db.RunReadwriteTransaction(ctx, func(ctx context.Context, tx dal.ReadwriteTransaction) error {
		return tx.Set(ctx, dummyRec)
	})
	require.NoError(t, err)

	// ListForSpace
	list, err := store.ListForSpace(ctx, spaceID)
	require.NoError(t, err)
	assert.Equal(t, map[string]string{"t1": "bt-123"}, list)

	listOther, err := store.ListForSpace(ctx, otherSpace)
	require.NoError(t, err)
	assert.Equal(t, map[string]string{"t2": "bt-456"}, listOther)
}

func TestTableBookingTypeStore_Errors(t *testing.T) {
	ctx := context.Background()
	spaceID := coretypes.SpaceID("space-gathering")
	failProv := func(context.Context) (dal.DB, error) { return nil, errors.New("provider err") }
	storeWithFailProv := dal4gametable.NewTableBookingTypeStoreWithProvider(failProv)

	// Provider error on Get
	_, err := storeWithFailProv.GetBookingTypeID(ctx, spaceID, "t1")
	assert.Error(t, err)

	// Provider error on Save
	err = storeWithFailProv.SaveBookingTypeID(ctx, spaceID, "t1", "bt-1")
	assert.Error(t, err)

	// Provider error on List
	_, err = storeWithFailProv.ListForSpace(ctx, spaceID)
	assert.Error(t, err)

	// Mock DB errors
	mockDB := &mockDBWithErrors{
		DB:       sneatcoretesting.NewMemoryDB(),
		getErr:   errors.New("db get error"),
		txErr:    errors.New("db tx error"),
		queryErr: errors.New("db query error"),
	}
	mockStore := dal4gametable.NewTableBookingTypeStore(mockDB)

	_, err = mockStore.GetBookingTypeID(ctx, spaceID, "t1")
	assert.Error(t, err)

	err = mockStore.SaveBookingTypeID(ctx, spaceID, "t1", "bt-1")
	assert.Error(t, err)

	_, err = mockStore.ListForSpace(ctx, spaceID)
	assert.Error(t, err)
}
