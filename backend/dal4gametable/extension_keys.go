// Copyright 2026 Sneat Co.
package dal4gametable

import (
	"github.com/dal-go/record"
	"github.com/sneat-co/gametable/backend/const4gametable"
	"github.com/sneat-co/sneat-go-core/coretypes"
)

func gametableKey() *record.Key { return record.NewKeyWithID("ext", const4gametable.ExtensionID) }
func spaceGametableKey(spaceID coretypes.SpaceID) *record.Key {
	return record.NewKeyWithParentAndID(record.NewKeyWithID("spaces", string(spaceID)), "ext", const4gametable.ExtensionID)
}
