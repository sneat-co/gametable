package dal4gametable

import (
	"github.com/dal-go/record"
	"github.com/sneat-co/gametable/backend/const4gametable"
	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/sneat-go-core/coretypes"
)

// CustomerPreferenceEntry is one player's preferences at one venue.
type CustomerPreferenceEntry = record.DataWithID[string, *models4gametable.CustomerPreferenceRecord]

// NewCustomerPreferenceID builds the composite id {spaceID}:{userID}.
//
// Preferences are scoped per venue, so the Space is part of the identity — the
// same player at two venues is two records.
func NewCustomerPreferenceID(spaceID coretypes.SpaceID, userID string) string {
	return string(spaceID) + ":" + userID
}

// NewCustomerPreferenceKey builds the key spaces/{spaceID}/ext/gametable/customerPreferences/{spaceID}:{userID}.
func NewCustomerPreferenceKey(spaceID coretypes.SpaceID, userID string) *record.Key {
	return record.NewKeyWithParentAndID(spaceGametableKey(spaceID), const4gametable.CustomerPreferencesCollection, NewCustomerPreferenceID(spaceID, userID))
}

// NewCustomerPreferenceEntry builds an empty preferences entry.
func NewCustomerPreferenceEntry(spaceID coretypes.SpaceID, userID string) (entry CustomerPreferenceEntry) {
	id := NewCustomerPreferenceID(spaceID, userID)
	key := NewCustomerPreferenceKey(spaceID, userID)
	entry.ID = id
	entry.FullID = id
	entry.Key = key
	entry.Data = new(models4gametable.CustomerPreferenceRecord)
	entry.Record = record.NewRecordWithData(key, entry.Data)
	return
}
