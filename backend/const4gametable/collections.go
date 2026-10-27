// Package const4gametable holds GameTable's dalgo collection names.
//
// They are declared once, here, so the persisted layout is greppable and a
// rename can never silently orphan live records.
package const4gametable

const (
	// TelegramBotsCollection stores one TelegramBotSettings per venue Space,
	// keyed by SpaceID beneath ext/gametable. These are venue bot *connections*: before they were
	// persisted they lived in a process-local map and died with every Cloud
	// Run instance.
	TelegramBotsCollection = "telegramBots"

	// CustomerPreferencesCollection stores one CustomerPreferenceRecord per
	// (SpaceID, UserID) pair beneath spaces/{spaceID}/ext/gametable.
	CustomerPreferencesCollection = "customerPreferences"
)

// TableBookingTypesCollection maps a venue's physical tables to the Bookius
// BookingType that represents each one, keyed {spaceID}:{tableID}. Decision
// 0005 makes one table one BookingType with capacity 1.
const TableBookingTypesCollection = "tableBookingTypes"
