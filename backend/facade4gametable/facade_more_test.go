package facade4gametable

import (
	"bytes"
	"context"
	"errors"
	"io"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/dal-go/dalgo/dal"
	"github.com/dal-go/record"
	"github.com/sneat-co/bookius/backend/facade4bookius"
	"github.com/sneat-co/bookius/backend/models4bookius"
	"github.com/sneat-co/calendarius/backend/dbo4calendarius"
	"github.com/sneat-co/calendarius/backend/dto4calendarius"
	"github.com/sneat-co/gametable/backend/dal4gametable"
	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/gametable/backend/ports4gametable"
	"github.com/sneat-co/sneat-core-modules/spaceus/dto4spaceus"
	"github.com/sneat-co/sneat-go-core/coretypes"
	"github.com/sneat-co/sneat-go-core/facade"
	"github.com/sneat-co/sneat-go-core/sneatcoretesting"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestAdapters_RealHappeningCreator(t *testing.T) {
	ctx, _ := newFloorPlanTestSpace(t, testMember)
	adapter := NewRealHappeningCreatorAdapter()

	// Error when request is invalid (empty Title)
	invalidReq := dto4calendarius.CreateHappeningRequest{
		Happening: &dbo4calendarius.HappeningBrief{},
	}
	_, err := adapter.CreateHappening(ctx, testMember, invalidReq)
	assert.Error(t, err)

	// Success with valid request
	req := dto4calendarius.CreateHappeningRequest{
		SpaceRequest: dto4spaceus.NewSpaceRequest(testSpaceID),
		Happening: &dbo4calendarius.HappeningBrief{
			HappeningBase: dbo4calendarius.HappeningBase{
				Kind:    dbo4calendarius.HappeningKindEvent,
				Status:  dbo4calendarius.HappeningStatusActive,
				Title:   "Test Happening",
				Summary: "Test summary",
				Type:    dbo4calendarius.HappeningTypeSingle,
				Slots: map[string]*dbo4calendarius.HappeningSlot{
					"once": {
						HappeningSlotTiming: dbo4calendarius.HappeningSlotTiming{
							Repeats: dbo4calendarius.RepeatPeriodOnce,
							Timing: dbo4calendarius.Timing{
								TimeZone:     "Europe/Dublin",
								UTCOffset:    "+01:00",
								EndUTCOffset: "+01:00",
								Start:        dbo4calendarius.DateTime{Date: "2026-10-20", Time: "18:00"},
								End:          dbo4calendarius.DateTime{Date: "2026-10-20", Time: "21:00"},
							},
						},
					},
				},
			},
		},
	}
	id, err := adapter.CreateHappening(ctx, testMember, req)
	t.Logf("CreateHappening err = %v, id = %s", err, id)
	require.NoError(t, err)
	assert.NotEmpty(t, id)
}

func TestSlotGrid_WeekdayCode_Default(t *testing.T) {
	assert.Equal(t, "", getWeekdayCode(time.Weekday(99)))
}

type mockHappeningCreator struct {
	err error
}

func (m *mockHappeningCreator) CreateHappening(_ context.Context, _ string, _ dto4calendarius.CreateHappeningRequest) (string, error) {
	return "", m.err
}

type mockTableAssetWriter struct {
	err error
}

func (m *mockTableAssetWriter) WriteTableAsset(_ context.Context, _ coretypes.SpaceID, _ models4gametable.TableAssetSpec) error {
	return m.err
}

type mockGameAssetWriter struct {
	err error
}

func (m *mockGameAssetWriter) WriteGameAsset(_ context.Context, _ coretypes.SpaceID, _ models4gametable.GameAssetSpec) error {
	return m.err
}

func TestFacade_MoreBranches(t *testing.T) {
	ctx := context.Background()
	spaceID := coretypes.SpaceID("space-test")

	// Nil ports
	fNil := NewFacade(nil, nil, nil)
	assert.NoError(t, fNil.ProvisionTableAssets(ctx, "u1", spaceID, nil))
	assert.NoError(t, fNil.ProvisionGameAssets(ctx, "u1", spaceID, nil))

	// Invalid spec validation
	rig := NewInMemoryTestRig()
	f := NewFacade(rig, rig, rig)

	_, err := f.CreateGamingHappening(ctx, "u1", spaceID, models4gametable.GamingHappeningSpec{})
	assert.Error(t, err)

	err = f.ProvisionTableAssets(ctx, "u1", spaceID, []models4gametable.TableAssetSpec{{}})
	assert.Error(t, err)

	err = f.ProvisionGameAssets(ctx, "u1", spaceID, []models4gametable.GameAssetSpec{{}})
	assert.Error(t, err)

	// Writer errors
	fErrHappenings := NewFacade(&mockHappeningCreator{err: errors.New("happening fail")}, rig, rig)
	validH := models4gametable.GetTheGatheringPilotSpec().Happenings[0]
	_, err = fErrHappenings.CreateGamingHappening(ctx, "u1", spaceID, validH)
	assert.Error(t, err)

	fErrTables := NewFacade(rig, &mockTableAssetWriter{err: errors.New("table fail")}, rig)
	validT := models4gametable.GetTheGatheringPilotSpec().Tables[0]
	err = fErrTables.ProvisionTableAssets(ctx, "u1", spaceID, []models4gametable.TableAssetSpec{validT})
	assert.Error(t, err)

	fErrGames := NewFacade(rig, rig, &mockGameAssetWriter{err: errors.New("game fail")})
	validG := models4gametable.GetTheGatheringPilotSpec().Games[0]
	err = fErrGames.ProvisionGameAssets(ctx, "u1", spaceID, []models4gametable.GameAssetSpec{validG})
	assert.Error(t, err)

	// ProvisionVenuePilot branches
	pilotSpec := models4gametable.GetTheGatheringPilotSpec()

	// 1. SpaceID empty
	_, err = f.ProvisionVenuePilot(ctx, "u1", "", pilotSpec)
	assert.Error(t, err)

	// 2. Invalid pilotSpec
	_, err = f.ProvisionVenuePilot(ctx, "u1", spaceID, models4gametable.VenuePilotSpec{})
	assert.Error(t, err)

	// 3. Step 1 (table assets) fails
	_, err = fErrTables.ProvisionVenuePilot(ctx, "u1", spaceID, pilotSpec)
	assert.Error(t, err)

	// 4. Step 2 (game assets) fails
	_, err = fErrGames.ProvisionVenuePilot(ctx, "u1", spaceID, pilotSpec)
	assert.Error(t, err)

	// 5. Step 3 (happenings) fails
	_, err = fErrHappenings.ProvisionVenuePilot(ctx, "u1", spaceID, pilotSpec)
	assert.Error(t, err)
}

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

func (tx *mockTxWithGetErr) GetMulti(ctx context.Context, records []record.Record) error {
	if tx.getErr != nil {
		return tx.getErr
	}
	return tx.ReadwriteTransaction.GetMulti(ctx, records)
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

func TestFloorPlan_DBErrors(t *testing.T) {
	baseCtx, memDB := newFloorPlanTestSpace(t, testMember)
	mockDB := &mockDBWithCustomTx{
		DB:       memDB,
		txGetErr: errors.New("read error"),
	}
	ctxWithMockDB := facade.WithSneatDB(baseCtx, mockDB)
	user := userCtx(ctxWithMockDB, testMember)

	_, err := GetVenueFloorPlan(user, testSpaceID)
	assert.Error(t, err)

	_, err = SaveVenueFloorPlan(user, testSpaceID, samplePlanRequest(""))
	assert.Error(t, err)
}

type customHTTPClient struct {
	doFunc func(req *http.Request) (*http.Response, error)
}

func (c *customHTTPClient) Do(req *http.Request) (*http.Response, error) {
	return c.doFunc(req)
}

type errReader struct{}

func (errReader) Read(p []byte) (n int, err error) {
	return 0, errors.New("read error")
}

func (errReader) Close() error { return nil }

type mockTelegramBotRepo struct {
	ports4gametable.TelegramBotRepository
	saveErr  error
	getErr   error
	settings *models4gametable.TelegramBotSettings
}

func (m *mockTelegramBotRepo) SaveBotSettings(ctx context.Context, s models4gametable.TelegramBotSettings) error {
	if m.saveErr != nil {
		return m.saveErr
	}
	return nil
}

func (m *mockTelegramBotRepo) GetBotSettings(ctx context.Context, spaceID coretypes.SpaceID) (*models4gametable.TelegramBotSettings, error) {
	if m.getErr != nil {
		return nil, m.getErr
	}
	return m.settings, nil
}

func (m *mockTelegramBotRepo) GetBotByBotID(ctx context.Context, botID int64) (*models4gametable.TelegramBotSettings, error) {
	return nil, nil
}

func (m *mockTelegramBotRepo) ListActiveBots(ctx context.Context) ([]models4gametable.TelegramBotSettings, error) {
	return nil, nil
}

func TestTelegramIntegrationService_MoreBranches(t *testing.T) {
	ctx, _ := newFloorPlanTestSpace(t, testMember)
	member := userCtx(ctx, testMember)

	// Default HTTP client setup
	sDefault := NewTelegramIntegrationService(&mockTelegramBotRepo{}, nil)
	assert.NotNil(t, sDefault.httpClient)

	// Token helpers
	assert.Nil(t, redactToken(nil, "tok"))
	assert.Equal(t, "err", redactToken(errors.New("err"), "").Error())
	assert.Contains(t, redactToken(errors.New("token123 failed"), "token123").Error(), "«bot token»")
	assert.Equal(t, "••••••••", maskToken("invalid"))
	assert.Equal(t, "123:••••", maskToken("123:abc"))
	assert.Equal(t, "123:abc••••jkl", maskToken("123:abcdefghijkl"))

	// ValidateAndConnectBot: invalid token format
	_, err := sDefault.ValidateAndConnectBot(member, testSpaceID, "badtoken", "http://wh")
	assert.Error(t, err)

	// callGetMe: transport error
	clientTransportErr := &customHTTPClient{
		doFunc: func(req *http.Request) (*http.Response, error) {
			return nil, errors.New("dial failed")
		},
	}
	sTransportErr := NewTelegramIntegrationService(&mockTelegramBotRepo{}, clientTransportErr)
	_, err = sTransportErr.ValidateAndConnectBot(member, testSpaceID, testBotToken, "http://wh")
	assert.Error(t, err)

	// callGetMe: body read error
	clientReadErr := &customHTTPClient{
		doFunc: func(req *http.Request) (*http.Response, error) {
			return &http.Response{StatusCode: http.StatusOK, Body: errReader{}}, nil
		},
	}
	sReadErr := NewTelegramIntegrationService(&mockTelegramBotRepo{}, clientReadErr)
	_, err = sReadErr.ValidateAndConnectBot(member, testSpaceID, testBotToken, "http://wh")
	assert.Error(t, err)

	// callGetMe: invalid json
	clientBadJSON := &customHTTPClient{
		doFunc: func(req *http.Request) (*http.Response, error) {
			return &http.Response{StatusCode: http.StatusOK, Body: io.NopCloser(bytes.NewReader([]byte("not json")))}, nil
		},
	}
	sBadJSON := NewTelegramIntegrationService(&mockTelegramBotRepo{}, clientBadJSON)
	_, err = sBadJSON.ValidateAndConnectBot(member, testSpaceID, testBotToken, "http://wh")
	assert.Error(t, err)

	// callGetMe: ok: false
	clientNotOk := &customHTTPClient{
		doFunc: func(req *http.Request) (*http.Response, error) {
			return &http.Response{StatusCode: http.StatusOK, Body: io.NopCloser(bytes.NewReader([]byte(`{"ok": false, "description": "Unauthorized"}`)))}, nil
		},
	}
	sNotOk := NewTelegramIntegrationService(&mockTelegramBotRepo{}, clientNotOk)
	_, err = sNotOk.ValidateAndConnectBot(member, testSpaceID, testBotToken, "http://wh")
	assert.Error(t, err)

	// setMyCommands error (best-effort, does not fail connect)
	clientSetCmdErr := &customHTTPClient{
		doFunc: func(req *http.Request) (*http.Response, error) {
			if strings.Contains(req.URL.Path, "getMe") {
				return &http.Response{StatusCode: http.StatusOK, Body: io.NopCloser(bytes.NewReader(getMeOK()))}, nil
			}
			if strings.Contains(req.URL.Path, "setMyCommands") {
				return nil, errors.New("setMyCommands network error")
			}
			return &http.Response{StatusCode: http.StatusOK, Body: io.NopCloser(bytes.NewReader([]byte(`{"ok": true}`)))}, nil
		},
	}
	sSetCmdErr := NewTelegramIntegrationService(&mockTelegramBotRepo{}, clientSetCmdErr)
	res, err := sSetCmdErr.ValidateAndConnectBot(member, testSpaceID, testBotToken, "http://wh")
	assert.NoError(t, err)
	assert.NotNil(t, res)

	// setWebhook error (best-effort, does not fail connect)
	clientSetWHErr := &customHTTPClient{
		doFunc: func(req *http.Request) (*http.Response, error) {
			if strings.Contains(req.URL.Path, "getMe") {
				return &http.Response{StatusCode: http.StatusOK, Body: io.NopCloser(bytes.NewReader(getMeOK()))}, nil
			}
			if strings.Contains(req.URL.Path, "setWebhook") {
				return nil, errors.New("setWebhook network error")
			}
			return &http.Response{StatusCode: http.StatusOK, Body: io.NopCloser(bytes.NewReader([]byte(`{"ok": true}`)))}, nil
		},
	}
	sSetWHErr := NewTelegramIntegrationService(&mockTelegramBotRepo{}, clientSetWHErr)
	res, err = sSetWHErr.ValidateAndConnectBot(member, testSpaceID, testBotToken, "http://wh")
	assert.NoError(t, err)
	assert.NotNil(t, res)

	// SaveBotSettings error
	repoSaveErr := &mockTelegramBotRepo{saveErr: errors.New("save failed")}
	clientOK := &customHTTPClient{
		doFunc: func(req *http.Request) (*http.Response, error) {
			if strings.Contains(req.URL.Path, "getMe") {
				return &http.Response{StatusCode: http.StatusOK, Body: io.NopCloser(bytes.NewReader(getMeOK()))}, nil
			}
			return &http.Response{StatusCode: http.StatusOK, Body: io.NopCloser(bytes.NewReader([]byte(`{"ok": true}`)))}, nil
		},
	}
	sSaveErr := NewTelegramIntegrationService(repoSaveErr, clientOK)
	_, err = sSaveErr.ValidateAndConnectBot(member, testSpaceID, testBotToken, "http://wh")
	assert.Error(t, err)

	// GetBotStatus: when repo returns nil, nil
	repoEmpty := &mockTelegramBotRepo{}
	sEmpty := NewTelegramIntegrationService(repoEmpty, clientOK)
	status, err := sEmpty.GetBotStatus(member, testSpaceID)
	require.NoError(t, err)
	assert.False(t, status.Connected)

	// DisconnectBot: when repo returns nil, nil
	err = sEmpty.DisconnectBot(member, testSpaceID)
	require.NoError(t, err)

	// DisconnectBot: when repo returns error
	repoGetErr := &mockTelegramBotRepo{getErr: errors.New("get failed")}
	sGetErr := NewTelegramIntegrationService(repoGetErr, clientOK)
	err = sGetErr.DisconnectBot(member, testSpaceID)
	assert.Error(t, err)

	// DisconnectBot: deleteWebhook error (httpClient.Do error on deleteWebhook)
	clientDeleteWHErr := &customHTTPClient{
		doFunc: func(req *http.Request) (*http.Response, error) {
			if strings.Contains(req.URL.Path, "deleteWebhook") {
				return nil, errors.New("delete webhook error")
			}
			return &http.Response{StatusCode: http.StatusOK, Body: io.NopCloser(bytes.NewReader([]byte(`{"ok": true}`)))}, nil
		},
	}
	repoConnected := &mockTelegramBotRepo{
		settings: &models4gametable.TelegramBotSettings{
			Status:         models4gametable.BotStatusActive,
			EncryptedToken: "enc:" + testBotToken,
		},
	}
	sDeleteErr := NewTelegramIntegrationService(repoConnected, clientDeleteWHErr)
	err = sDeleteErr.DisconnectBot(member, testSpaceID)
	assert.NoError(t, err)

	// deleteWebhook success
	clientOK = &customHTTPClient{
		doFunc: func(req *http.Request) (*http.Response, error) {
			return &http.Response{StatusCode: http.StatusOK, Body: io.NopCloser(bytes.NewReader([]byte(`{"ok": true}`)))}, nil
		},
	}
	sDeleteOK := NewTelegramIntegrationService(repoConnected, clientOK)
	assert.NoError(t, sDeleteOK.deleteWebhook(ctx, testBotToken))

	// Direct calls with invalid URL character to trigger http.NewRequestWithContext error
	_, err = sDefault.callGetMe(ctx, "\x7f")
	assert.Error(t, err)

	err = sDefault.setMyCommands(ctx, "\x7f", nil)
	assert.Error(t, err)

	err = sDefault.setWebhook(ctx, "\x7f", "", "")
	assert.Error(t, err)

	err = sDefault.deleteWebhook(ctx, "\x7f")
	assert.Error(t, err)
}

type mockDBWithErrors struct {
	dal.DB
	getErr   error
	txErr    error
	queryErr error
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
	return m.DB.ExecuteQueryToRecordsReader(ctx, q)
}

func TestBookiusTables_MoreBranches(t *testing.T) {
	ctx := context.Background()
	spaceID := testVenueSpace
	spec := models4gametable.GetTheGatheringPilotSpec()

	failingProv := func(context.Context) (dal.DB, error) { return nil, errors.New("failing provider") }
	memDB := sneatcoretesting.NewMemoryDB()
	normalProv := func(context.Context) (dal.DB, error) { return memDB, nil }

	// 1. Adapter where DB provider fails
	failingDBAdapter, err := NewBookiusTableBookings(
		failingProv,
		dal4gametable.NewTableBookingTypeStoreWithProvider(failingProv),
		dal4gametable.NewCustomerPreferenceRepositoryWithProvider(failingProv),
		spec.Venue,
		spec.Tables,
		spec.Happenings,
	)
	require.NoError(t, err)

	assert.Error(t, failingDBAdapter.EnsureTableBookingTypes(ctx, spaceID))
	_, err = failingDBAdapter.CreateReservation(ctx, spaceID, gridRequest("t1", testBookableDate, "u1", "A"))
	assert.Error(t, err)
	assert.Error(t, failingDBAdapter.CancelReservation(ctx, spaceID, "b1", "u1"))
	_, err = failingDBAdapter.GetCustomerReservations(ctx, spaceID, "u1")
	assert.Error(t, err)
	_, err = failingDBAdapter.GetTableBookingsForWindow(ctx, spaceID, "t1", testBookableDate)
	assert.Error(t, err)
	_, err = failingDBAdapter.FindAvailableTables(ctx, spaceID, "u1", testBookableDate, 4, "18:00", "21:00")
	assert.Error(t, err)

	// 2. Adapter where types store provider fails
	failingTypesAdapter, err := NewBookiusTableBookings(
		normalProv,
		dal4gametable.NewTableBookingTypeStoreWithProvider(failingProv),
		dal4gametable.NewCustomerPreferenceRepositoryWithProvider(normalProv),
		spec.Venue,
		spec.Tables,
		spec.Happenings,
	)
	require.NoError(t, err)

	assert.Error(t, failingTypesAdapter.EnsureTableBookingTypes(ctx, spaceID))
	_, err = failingTypesAdapter.CreateReservation(ctx, spaceID, gridRequest("t1", testBookableDate, "u1", "A"))
	assert.Error(t, err)
	assert.Error(t, failingTypesAdapter.CancelReservation(ctx, spaceID, "b1", "u1"))
	_, err = failingTypesAdapter.GetCustomerReservations(ctx, spaceID, "u1")
	assert.Error(t, err)
	_, err = failingTypesAdapter.GetTableBookingsForWindow(ctx, spaceID, "t1", testBookableDate)
	assert.Error(t, err)
	_, err = failingTypesAdapter.GetTableAvailability(ctx, spaceID, "t1", testBookableDate)
	assert.Error(t, err)
	_, err = failingTypesAdapter.FindAvailableTables(ctx, spaceID, "u1", testBookableDate, 4, "18:00", "21:00")
	assert.Error(t, err)

	// 3. Normal adapter with invalid inputs
	adapter, db := newBookiusTablesWithDB(t)
	bookius := facade4bookius.NewFacade(db, facade4bookius.Options{})

	// Unknown table ID in CreateReservation
	_, err = adapter.CreateReservation(ctx, spaceID, gridRequest("unknown-table", testBookableDate, "u1", "A"))
	assert.Error(t, err)

	// Invalid date in CreateReservation
	_, err = adapter.CreateReservation(ctx, spaceID, gridRequest("t1", "not-a-date", "u1", "A"))
	assert.Error(t, err)

	// Ensure t1 provisioned, then test invalid date in GetTableBookingsForWindow
	require.NoError(t, adapter.EnsureTableBookingTypes(ctx, spaceID))
	_, err = adapter.GetTableBookingsForWindow(ctx, spaceID, "t1", "not-a-date")
	assert.Error(t, err)

	// Invalid date in FindAvailableTables
	_, err = adapter.FindAvailableTables(ctx, spaceID, "u1", "not-a-date", 4, "18:00", "21:00")
	assert.Error(t, err)

	// 4. Slug adoption recovery in EnsureTableBookingTypes
	dbFresh := sneatcoretesting.NewMemoryDB()
	provFresh := func(context.Context) (dal.DB, error) { return dbFresh, nil }
	bookiusFresh := facade4bookius.NewFacade(dbFresh, facade4bookius.Options{})
	// Pre-create table-t1 in spaceID, so CreateBookingType returns ErrBookingTypeSlugTaken
	btPreExisting, err := bookiusFresh.CreateBookingType(ctx, facade4bookius.CreateBookingTypeRequest{
		SpaceID:          string(spaceID),
		Slug:             "table-t1",
		Title:            "Table 1",
		TargetKind:       tableBookingTargetKind,
		DurationMinutes:  180,
		Capacity:         1,
		EnforceNoOverlap: true,
	})
	require.NoError(t, err)

	adapterAdopting, err := NewBookiusTableBookings(
		provFresh,
		dal4gametable.NewTableBookingTypeStoreWithProvider(provFresh),
		dal4gametable.NewCustomerPreferenceRepositoryWithProvider(provFresh),
		spec.Venue,
		spec.Tables,
		spec.Happenings,
	)
	require.NoError(t, err)
	// This will adopt table-t1 via ResolveBookingTypeIDBySlug
	err = adapterAdopting.EnsureTableBookingTypes(ctx, spaceID)
	require.NoError(t, err)

	// verifyAdoptableTableBookingType direct tests
	// 4a. Belongs to different space
	err = adapterAdopting.verifyAdoptableTableBookingType(ctx, bookiusFresh, "space-different", spec.Tables[0], btPreExisting.ID)
	require.Error(t, err)
	assert.ErrorIs(t, err, facade4bookius.ErrBookingTypeNotFound)

	// 4b. GetBookingType fails
	err = adapterAdopting.verifyAdoptableTableBookingType(ctx, bookiusFresh, spaceID, spec.Tables[0], "non-existent-bt")
	require.Error(t, err)

	// 5. Non-table bookings in Bookius: triggers !ours continue in GetCustomerReservations and dayBookingsByTable
	btRoom, err := bookius.CreateBookingType(ctx, facade4bookius.CreateBookingTypeRequest{
		SpaceID:         string(spaceID),
		Slug:            "room-101",
		Title:           "Room 101",
		TargetKind:      models4bookius.BookingTargetKind("room"),
		DurationMinutes: 60,
		Capacity:        10,
	})
	require.NoError(t, err)

	slot, err := venueSlot(adapter.location, testBookableDate, "18:00", "21:00")
	require.NoError(t, err)

	_, err = bookius.CreateBooking(ctx, facade4bookius.CreateBookingRequest{
		SpaceID:       string(spaceID),
		BookingTypeID: btRoom.ID,
		RequestedSlot: slot,
		UserID:        "user-room-only",
		VisitorName:   "Test Visitor",
		PartySize:     1,
	})
	require.NoError(t, err)

	// GetCustomerReservations ignores non-table bookings
	resList, err := adapter.GetCustomerReservations(ctx, spaceID, "user-room-only")
	require.NoError(t, err)
	assert.Empty(t, resList)

	// FindAvailableTables ignores non-table bookings
	availTables, err := adapter.FindAvailableTables(ctx, spaceID, "user-room-only", testBookableDate, 4, "18:00", "21:00")
	require.NoError(t, err)
	assert.NotEmpty(t, availTables)

	// 6. Dynamic provider to test late bookius(ctx) failure
	var failDB bool
	dynamicProv := func(context.Context) (dal.DB, error) {
		if failDB {
			return nil, errors.New("dynamic db fail")
		}
		return memDB, nil
	}
	dynamicAdapter, err := NewBookiusTableBookings(
		dynamicProv,
		dal4gametable.NewTableBookingTypeStoreWithProvider(normalProv),
		dal4gametable.NewCustomerPreferenceRepositoryWithProvider(normalProv),
		spec.Venue,
		spec.Tables,
		spec.Happenings,
	)
	require.NoError(t, err)
	require.NoError(t, dynamicAdapter.EnsureTableBookingTypes(ctx, spaceID))

	failDB = true
	_, err = dynamicAdapter.CreateReservation(ctx, spaceID, gridRequest("t1", testBookableDate, "u1", "A"))
	assert.Error(t, err)

	_, err = dynamicAdapter.GetTableBookingsForWindow(ctx, spaceID, "t1", testBookableDate)
	assert.Error(t, err)

	_, err = dynamicAdapter.FindAvailableTables(ctx, spaceID, "u1", testBookableDate, 4, "18:00", "21:00")
	assert.Error(t, err)

	// 7. EnsureTableBookingTypes error branches
	// 7a. bookius.CreateBookingType fails with generic error (line 168)
	mockDBTxErr := &mockDBWithErrors{DB: sneatcoretesting.NewMemoryDB(), txErr: errors.New("create bt tx fail")}
	adapterCreateBTErr, _ := NewBookiusTableBookings(
		func(context.Context) (dal.DB, error) { return mockDBTxErr, nil },
		dal4gametable.NewTableBookingTypeStore(sneatcoretesting.NewMemoryDB()),
		dal4gametable.NewCustomerPreferenceRepository(sneatcoretesting.NewMemoryDB()),
		spec.Venue,
		spec.Tables,
		spec.Happenings,
	)
	err = adapterCreateBTErr.EnsureTableBookingTypes(ctx, spaceID)
	assert.Error(t, err)

	// 7b. s.types.SaveBookingTypeID fails (line 171)
	mockDBTypesSaveErr := &mockDBWithErrors{DB: sneatcoretesting.NewMemoryDB(), txErr: errors.New("save types tx fail")}
	adapterSaveTypeErr, _ := NewBookiusTableBookings(
		normalProv,
		dal4gametable.NewTableBookingTypeStore(mockDBTypesSaveErr),
		dal4gametable.NewCustomerPreferenceRepository(memDB),
		spec.Venue,
		spec.Tables,
		spec.Happenings,
	)
	err = adapterSaveTypeErr.EnsureTableBookingTypes(ctx, spaceID)
	assert.Error(t, err)

	// 7c. bookius.ResolveBookingTypeIDBySlug fails (line 154)
	dbSlugErr := sneatcoretesting.NewMemoryDB()
	bFresh := facade4bookius.NewFacade(dbSlugErr, facade4bookius.Options{})
	_, err = bFresh.CreateBookingType(ctx, facade4bookius.CreateBookingTypeRequest{
		SpaceID:          string(spaceID),
		Slug:             "table-t1",
		Title:            "Table 1",
		TargetKind:       tableBookingTargetKind,
		DurationMinutes:  180,
		Capacity:         1,
		EnforceNoOverlap: true,
	})
	require.NoError(t, err)
	mockDBSlugGetErr := &mockDBWithErrors{DB: dbSlugErr, getErr: errors.New("slug get fail")}
	adapterSlugErr, _ := NewBookiusTableBookings(
		func(context.Context) (dal.DB, error) { return mockDBSlugGetErr, nil },
		dal4gametable.NewTableBookingTypeStore(dbSlugErr),
		dal4gametable.NewCustomerPreferenceRepository(dbSlugErr),
		spec.Venue,
		spec.Tables,
		spec.Happenings,
	)
	err = adapterSlugErr.EnsureTableBookingTypes(ctx, spaceID)
	assert.Error(t, err)

	// 8. bookingTypeID branches
	// 8a. EnsureTableBookingTypes fails inside bookingTypeID (line 252)
	_, err = adapterCreateBTErr.bookingTypeID(ctx, spaceID, "t1")
	assert.Error(t, err)

	// 8b. second s.types.GetBookingTypeID fails inside bookingTypeID (line 257)
	dbFresh8 := sneatcoretesting.NewMemoryDB()
	callCount := 0
	typesProvCounted := func(context.Context) (dal.DB, error) {
		callCount++
		if callCount >= 4 {
			return nil, errors.New("second get fail")
		}
		return dbFresh8, nil
	}
	adapterSecondGetErr, _ := NewBookiusTableBookings(
		func(context.Context) (dal.DB, error) { return dbFresh8, nil },
		dal4gametable.NewTableBookingTypeStoreWithProvider(typesProvCounted),
		dal4gametable.NewCustomerPreferenceRepository(dbFresh8),
		spec.Venue,
		[]models4gametable.TableAssetSpec{spec.Tables[0]},
		spec.Happenings,
	)
	_, err = adapterSecondGetErr.bookingTypeID(ctx, spaceID, "t1")
	assert.Error(t, err)

	// 8c. CreateReservation: bookingTypeID == "" (line 308)
	dbFresh9 := sneatcoretesting.NewMemoryDB()
	notFoundDB := &mockDBWithErrors{DB: dbFresh9, getErr: record.ErrRecordNotFound}
	adapterNotFound, _ := NewBookiusTableBookings(
		func(context.Context) (dal.DB, error) { return dbFresh9, nil },
		dal4gametable.NewTableBookingTypeStore(notFoundDB),
		dal4gametable.NewCustomerPreferenceRepository(dbFresh9),
		spec.Venue,
		spec.Tables,
		spec.Happenings,
	)
	_, err = adapterNotFound.CreateReservation(ctx, spaceID, gridRequest("t1", testBookableDate, "u1", "A"))
	assert.Error(t, err)

	// 9. Query errors in CancelReservation, GetCustomerReservations, GetTableBookingsForWindow, dayBookingsByTable
	// 9a. CancelReservation: tableIDsByBookingType fails (line 363)
	bookiusMem := facade4bookius.NewFacade(memDB, facade4bookius.Options{})
	bT1, err := bookiusMem.CreateBookingType(ctx, facade4bookius.CreateBookingTypeRequest{
		SpaceID:          string(spaceID),
		Slug:             "table-t1-cancel",
		Title:            "Table 1",
		TargetKind:       tableBookingTargetKind,
		DurationMinutes:  180,
		Capacity:         1,
		EnforceNoOverlap: true,
	})
	require.NoError(t, err)
	bHold, err := bookiusMem.CreateBooking(ctx, facade4bookius.CreateBookingRequest{
		SpaceID:       string(spaceID),
		BookingTypeID: bT1.ID,
		RequestedSlot: slot,
		UserID:        "user-cancel-test",
		VisitorName:   "Cancel User",
		PartySize:     1,
	})
	require.NoError(t, err)

	adapterListErr, _ := NewBookiusTableBookings(
		normalProv,
		dal4gametable.NewTableBookingTypeStoreWithProvider(failingProv),
		dal4gametable.NewCustomerPreferenceRepository(memDB),
		spec.Venue,
		spec.Tables,
		spec.Happenings,
	)
	err = adapterListErr.CancelReservation(ctx, spaceID, bHold.ID, "user-cancel-test")
	assert.Error(t, err)

	// 9b. GetCustomerReservations: bookius.ListBookingsByUser fails (line 382)
	mockDBQueryErr := &mockDBWithErrors{DB: memDB, queryErr: errors.New("query failed")}
	adapterQueryErr, _ := NewBookiusTableBookings(
		func(context.Context) (dal.DB, error) { return mockDBQueryErr, nil },
		dal4gametable.NewTableBookingTypeStore(memDB),
		dal4gametable.NewCustomerPreferenceRepository(memDB),
		spec.Venue,
		spec.Tables,
		spec.Happenings,
	)
	_, err = adapterQueryErr.GetCustomerReservations(ctx, spaceID, "u1")
	assert.Error(t, err)

	// 9c. GetTableBookingsForWindow: bookius.ListBookingsForSlotRange fails (line 433)
	require.NoError(t, adapterQueryErr.types.SaveBookingTypeID(ctx, spaceID, "t1", "bt-1"))
	_, err = adapterQueryErr.GetTableBookingsForWindow(ctx, spaceID, "t1", testBookableDate)
	assert.Error(t, err)

	// 9d. dayBookingsByTable: bookius.ListBookingsForSpace fails (line 624)
	_, err = adapterQueryErr.FindAvailableTables(ctx, spaceID, "u1", testBookableDate, 4, "18:00", "21:00")
	assert.Error(t, err)
}
