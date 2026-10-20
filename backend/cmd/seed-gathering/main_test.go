package main

import (
	"bytes"
	"context"
	"errors"
	"testing"

	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/sneat-go-core/coretypes"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

type mockProvisioner struct {
	err error
}

func (m *mockProvisioner) ProvisionVenuePilot(_ context.Context, _ string, spaceID coretypes.SpaceID, spec models4gametable.VenuePilotSpec) (models4gametable.VenuePilotResult, error) {
	if m.err != nil {
		return models4gametable.VenuePilotResult{}, m.err
	}
	return models4gametable.VenuePilotResult{
		SpaceID:      spaceID,
		TableCount:   len(spec.Tables),
		GameCount:    len(spec.Games),
		HappeningIDs: []string{"h1"},
	}, nil
}

func TestRun_Success(t *testing.T) {
	var stdout, stderr bytes.Buffer
	err := run(context.Background(), &stdout, &stderr, nil)
	require.NoError(t, err)
	assert.Contains(t, stdout.String(), "The Gathering")
	assert.Contains(t, stdout.String(), "Successfully provisioned")
	assert.Empty(t, stderr.String())
}

func TestRun_Error(t *testing.T) {
	var stdout, stderr bytes.Buffer
	prov := &mockProvisioner{err: errors.New("provisioning failed")}
	err := run(context.Background(), &stdout, &stderr, prov)
	require.Error(t, err)
	assert.Contains(t, stderr.String(), "Error provisioning pilot: provisioning failed")
}

func TestMain_Success(t *testing.T) {
	origExit := exitFunc
	origProv := defaultProvisioner
	defer func() {
		exitFunc = origExit
		defaultProvisioner = origProv
	}()

	exitCalled := false
	exitFunc = func(code int) {
		exitCalled = true
	}
	defaultProvisioner = nil

	main()
	assert.False(t, exitCalled)
}

func TestMain_Error(t *testing.T) {
	origExit := exitFunc
	origProv := defaultProvisioner
	defer func() {
		exitFunc = origExit
		defaultProvisioner = origProv
	}()

	exitCode := -1
	exitFunc = func(code int) {
		exitCode = code
	}
	defaultProvisioner = &mockProvisioner{err: errors.New("boom")}

	main()
	assert.Equal(t, 1, exitCode)
}
