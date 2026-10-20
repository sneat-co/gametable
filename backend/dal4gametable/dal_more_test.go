package dal4gametable_test

import (
	"context"
	"errors"
	"io"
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

type mockTxWithGetErr struct {
	dal.ReadwriteTransaction
	getErr error
}

func (tx *mockTxWithGetErr) Get(ctx context.Context, record record.Record) error {
	if tx.getErr != nil {
		return tx.getErr
	}
	return tx.ReadwriteTransaction.Get(ctx, record)
}

func TestCustomerPreferenceRepository_MoreBranches(t *testing.T) {
	ctx := context.Background()
	spaceID := coretypes.SpaceID("space-test")
	userID := "usr-test"

	// 1. GetCustomerPreferences returns generic DB get error
	mockDB := &mockDBWithErrors{
		DB:     sneatcoretesting.NewMemoryDB(),
		getErr: errors.New("get failed"),
	}
	repo := dal4gametable.NewCustomerPreferenceRepository(mockDB)
	_, err := repo.GetCustomerPreferences(ctx, spaceID, userID)
	assert.Error(t, err)

	// 2. GetCustomerPreferences when record exists with FavouriteTableIDs == nil
	memDB := sneatcoretesting.NewMemoryDB()
	entry := dal4gametable.NewCustomerPreferenceEntry(spaceID, userID)
	entry.Data.UserID = userID
	entry.Data.SpaceID = spaceID
	entry.Data.FavouriteTableIDs = nil
	entry.Record.SetError(nil)
	err = memDB.RunReadwriteTransaction(ctx, func(ctx context.Context, tx dal.ReadwriteTransaction) error {
		return tx.Set(ctx, entry.Record)
	})
	require.NoError(t, err)

	repoMem := dal4gametable.NewCustomerPreferenceRepository(memDB)
	prefs, err := repoMem.GetCustomerPreferences(ctx, spaceID, userID)
	require.NoError(t, err)
	assert.NotNil(t, prefs.FavouriteTableIDs)
	assert.Empty(t, prefs.FavouriteTableIDs)

	// 3. ToggleFavouriteTable when tx.Get returns generic error
	txGetErrDB := &mockDBWithCustomTx{
		DB:       sneatcoretesting.NewMemoryDB(),
		txGetErr: errors.New("tx get failed"),
	}
	repoTxGetErr := dal4gametable.NewCustomerPreferenceRepository(txGetErrDB)
	_, err = repoTxGetErr.ToggleFavouriteTable(ctx, spaceID, userID, "t1")
	assert.Error(t, err)

	// 4. ToggleFavouriteTable when transaction fails overall
	mockDBTxErr := &mockDBWithErrors{
		DB:    sneatcoretesting.NewMemoryDB(),
		txErr: errors.New("tx commit failed"),
	}
	repoTxErr := dal4gametable.NewCustomerPreferenceRepository(mockDBTxErr)
	_, err = repoTxErr.ToggleFavouriteTable(ctx, spaceID, userID, "t1")
	assert.Error(t, err)
}

type mockDBWithCustomTx struct {
	dal.DB
	txGetErr error
}

func (m *mockDBWithCustomTx) RunReadwriteTransaction(ctx context.Context, f func(ctx context.Context, tx dal.ReadwriteTransaction) error, options ...dal.TransactionOption) error {
	return m.DB.RunReadwriteTransaction(ctx, func(ctx context.Context, tx dal.ReadwriteTransaction) error {
		wrapped := &mockTxWithGetErr{
			ReadwriteTransaction: tx,
			getErr:               m.txGetErr,
		}
		return f(ctx, wrapped)
	}, options...)
}

type mockRecordsReader struct {
	records []record.Record
	idx     int
}

func (m *mockRecordsReader) Next() (record.Record, error) {
	if m.idx >= len(m.records) {
		return nil, io.EOF
	}
	r := m.records[m.idx]
	m.idx++
	return r, nil
}

func (m *mockRecordsReader) Close() error {
	return nil
}

func (m *mockRecordsReader) Cursor() (string, error) {
	return "", nil
}

func TestTelegramBotRepository_MoreBranches(t *testing.T) {
	ctx := context.Background()
	spaceID := coretypes.SpaceID("space-test")

	// 1. GetBotSettings returns generic DB get error
	mockDB := &mockDBWithErrors{
		DB:     sneatcoretesting.NewMemoryDB(),
		getErr: errors.New("get failed"),
	}
	repo := dal4gametable.NewTelegramBotRepository(mockDB)
	_, err := repo.GetBotSettings(ctx, spaceID)
	assert.Error(t, err)

	// 2. listAll returns generic query error, testing GetBotByBotID and ListActiveBots error propagation
	mockDBQueryErr := &mockDBWithErrors{
		DB:       sneatcoretesting.NewMemoryDB(),
		queryErr: errors.New("query failed"),
	}
	repoQueryErr := dal4gametable.NewTelegramBotRepository(mockDBQueryErr)
	_, err = repoQueryErr.GetBotByBotID(ctx, 12345)
	assert.Error(t, err)
	_, err = repoQueryErr.ListActiveBots(ctx)
	assert.Error(t, err)

	// 3. listAll skips non-TelegramBotSettings records (dbo == nil)
	nilDataRec := record.NewRecordWithData(record.NewKeyWithID(const4gametable.TelegramBotsCollection, "nil-data"), nil)
	mockDBWithNilData := &mockDBWithErrors{
		DB:     sneatcoretesting.NewMemoryDB(),
		reader: &mockRecordsReader{records: []record.Record{nilDataRec}},
	}
	repoNilData := dal4gametable.NewTelegramBotRepository(mockDBWithNilData)
	bot, err := repoNilData.GetBotByBotID(ctx, 12345)
	require.NoError(t, err)
	assert.Nil(t, bot)

	// Also when ListActiveBots encounters nil dbo
	mockDBWithNilData2 := &mockDBWithErrors{
		DB:     sneatcoretesting.NewMemoryDB(),
		reader: &mockRecordsReader{records: []record.Record{nilDataRec}},
	}
	repoNilData2 := dal4gametable.NewTelegramBotRepository(mockDBWithNilData2)
	active, err := repoNilData2.ListActiveBots(ctx)
	require.NoError(t, err)
	assert.Empty(t, active)
}
