package dal4gametable

import (
	"context"
	"fmt"
	"reflect"

	"github.com/dal-go/dalgo/dal"
	"github.com/dal-go/record"
	"github.com/sneat-co/gametable/backend/const4gametable"
	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/sneat-go-core/coretypes"
)

// TelegramBotRepository is the dalgo-backed store for venue Telegram bot
// settings. It replaces the process-local map that lost every venue's bot
// connection on Cloud Run instance recycle.
type TelegramBotRepository struct {
	db DBProvider
}

// NewTelegramBotRepository constructs the repository over an already-resolved
// database. Convenience for tests and callers that hold one.
func NewTelegramBotRepository(db dal.DB) *TelegramBotRepository {
	return NewTelegramBotRepositoryWithProvider(constantDBProvider(db))
}

// NewTelegramBotRepositoryWithProvider constructs the repository over a
// provider resolved per request — the production wiring.
func NewTelegramBotRepositoryWithProvider(db DBProvider) *TelegramBotRepository {
	return &TelegramBotRepository{db: db}
}

// SaveBotSettings writes a venue's bot settings, creating or replacing them.
func (r *TelegramBotRepository) SaveBotSettings(ctx context.Context, settings models4gametable.TelegramBotSettings) error {
	if err := settings.Validate(); err != nil {
		return fmt.Errorf("telegram bot settings invalid: %w", err)
	}
	entry := NewTelegramBotEntry(settings.SpaceID)
	*entry.Data = settings
	db, err := r.db(ctx)
	if err != nil {
		return err
	}
	return db.RunReadwriteTransaction(ctx, func(ctx context.Context, tx dal.ReadwriteTransaction) error {
		return tx.Set(ctx, entry.Record)
	})
}

// GetBotSettings returns a venue's bot settings, or (nil, nil) when the venue
// has never connected a bot.
func (r *TelegramBotRepository) GetBotSettings(ctx context.Context, spaceID coretypes.SpaceID) (*models4gametable.TelegramBotSettings, error) {
	db, err := r.db(ctx)
	if err != nil {
		return nil, err
	}
	entry := NewTelegramBotEntry(spaceID)
	if err := db.Get(ctx, entry.Record); err != nil {
		if record.IsNotFound(err) {
			return nil, nil
		}
		return nil, err
	}
	return entry.Data, nil
}

// GetBotByBotID resolves the venue that owns a Telegram bot id. Inbound
// webhooks are keyed by bot id, not by Space, so this is the routing lookup.
// Returns (nil, nil) when no venue has connected that bot.
func (r *TelegramBotRepository) GetBotByBotID(ctx context.Context, botID int64) (*models4gametable.TelegramBotSettings, error) {
	all, err := r.listAll(ctx)
	if err != nil {
		return nil, err
	}
	for _, s := range all {
		if s.BotID == botID {
			found := s
			return &found, nil
		}
	}
	return nil, nil
}

// ListActiveBots returns only venues whose bot connection is active — a
// disabled or pending connection must not be dialled.
func (r *TelegramBotRepository) ListActiveBots(ctx context.Context) ([]models4gametable.TelegramBotSettings, error) {
	all, err := r.listAll(ctx)
	if err != nil {
		return nil, err
	}
	var active []models4gametable.TelegramBotSettings
	for _, s := range all {
		if s.Status == models4gametable.BotStatusActive {
			active = append(active, s)
		}
	}
	return active, nil
}

// listAll reads every venue bot record. The collection holds one row per venue
// with a connected bot, so a full read is cheap and — unlike a field query —
// needs no composite index deployed ahead of it.
func (r *TelegramBotRepository) listAll(ctx context.Context) ([]models4gametable.TelegramBotSettings, error) {
	db, err := r.db(ctx)
	if err != nil {
		return nil, err
	}
	q := dal.From(dal.NewCollectionRef(const4gametable.TelegramBotsCollection, "", gametableKey())).
		NewQuery().
		SelectIntoRecord(func() record.Record {
			return record.NewRecordWithData(
				record.NewIncompleteKey(const4gametable.TelegramBotsCollection, reflect.String, gametableKey()),
				new(models4gametable.TelegramBotSettings),
			).SetError(nil)
		})
	records, err := dal.ExecuteQueryAndReadAllToRecords(ctx, q, db)
	if err != nil {
		return nil, err
	}
	out := make([]models4gametable.TelegramBotSettings, 0, len(records))
	for _, rec := range records {
		dbo, _ := rec.Data().(*models4gametable.TelegramBotSettings)
		if dbo == nil {
			continue
		}
		out = append(out, *dbo)
	}
	return out, nil
}
