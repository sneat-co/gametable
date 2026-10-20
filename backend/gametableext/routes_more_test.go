package gametableext

import (
	"bytes"
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"

	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/sneat-go-core/apicore"
	"github.com/sneat-co/sneat-go-core/apicore/verify"
	"github.com/sneat-co/sneat-go-core/facade"
	"github.com/stretchr/testify/assert"
)

func TestInitSharedServices_PanicOnInvalidSpec(t *testing.T) {
	origSpec := getPilotSpec
	defer func() {
		getPilotSpec = origSpec
		repoOnce = sync.Once{}
		initSharedServices()
	}()

	getPilotSpec = func() models4gametable.VenuePilotSpec {
		spec := origSpec()
		spec.Venue.Timezone = "Invalid/Timezone"
		return spec
	}
	repoOnce = sync.Once{}
	assert.Panics(t, func() {
		initSharedServices()
	})
}

func TestHandleGetVenueFloorPlan_VerifyError(t *testing.T) {
	origVerify := apicore.VerifyRequestAndCreateUserContext
	defer func() { apicore.VerifyRequestAndCreateUserContext = origVerify }()

	apicore.VerifyRequestAndCreateUserContext = func(w http.ResponseWriter, r *http.Request, o verify.RequestOptions) (facade.ContextWithUser, error) {
		return nil, errors.New("auth failed")
	}
	req := httptest.NewRequest(http.MethodGet, floorPlanURL, nil)
	rec := httptest.NewRecorder()
	handleGetVenueFloorPlan(rec, req)
}

func TestHandlePutVenueFloorPlan_DecodeError(t *testing.T) {
	origDecode := apicore.VerifyAuthenticatedRequestAndDecodeBody
	defer func() { apicore.VerifyAuthenticatedRequestAndDecodeBody = origDecode }()

	apicore.VerifyAuthenticatedRequestAndDecodeBody = func(w http.ResponseWriter, r *http.Request, o verify.RequestOptions, dst facade.Request) (facade.ContextWithUser, error) {
		return nil, errors.New("decode failed")
	}
	req := httptest.NewRequest(http.MethodPut, floorPlanURL, nil)
	rec := httptest.NewRecorder()
	handlePutVenueFloorPlan(rec, req)
}

func TestHandlePutVenueFloorPlan_InvalidPath(t *testing.T) {
	stubVerification(t, facade.NewContextWithUserID(context.Background(), "u1"))
	req := httptest.NewRequest(http.MethodPut, "/invalid/path", bytes.NewReader([]byte("{}")))
	rec := httptest.NewRecorder()
	handlePutVenueFloorPlan(rec, req)
	assert.Equal(t, http.StatusBadRequest, rec.Code)
}

func TestHandleConnectTelegramBot_InvalidPath(t *testing.T) {
	stubVerification(t, facade.NewContextWithUserID(context.Background(), "u1"))
	req := httptest.NewRequest(http.MethodPost, "/invalid/path", bytes.NewReader([]byte(`{"botToken":"123:abc"}`)))
	rec := httptest.NewRecorder()
	handleConnectTelegramBot(rec, req)
	assert.Equal(t, http.StatusBadRequest, rec.Code)
}

func TestHandleDisconnectTelegramBot_InvalidPath(t *testing.T) {
	stubVerification(t, facade.NewContextWithUserID(context.Background(), "u1"))
	req := httptest.NewRequest(http.MethodPost, "/invalid/path", nil)
	rec := httptest.NewRecorder()
	handleDisconnectTelegramBot(rec, req)
	assert.Equal(t, http.StatusBadRequest, rec.Code)
}
