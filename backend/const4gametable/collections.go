// Package const4gametable holds GameTable's dalgo collection names.
//
// They are declared once, here, so the persisted layout is greppable and a
// rename can never silently orphan live records.
package const4gametable

const (
	// TelegramBotsCollection stores one TelegramBotSettings per venue Space,
	// keyed by SpaceID. These are venue bot *connections*: before they were
	// persisted they lived in a process-local map and died with every Cloud
	// Run instance.
	TelegramBotsCollection = "gametableTelegramBots"

	// CustomerPreferencesCollection stores one CustomerPreferenceRecord per
	// (SpaceID, UserID) pair — a player's favourite tables at one venue.
	CustomerPreferencesCollection = "gametableCustomerPreferences"
)
