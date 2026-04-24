package repository

import (
	"context"
	"database/sql"
	"encoding/json"
	"github.com/vigilant/risk-orchestrator/internal/models"
)

type OutboxRepository struct {
	db *sql.DB
}

func NewOutboxRepository(db *sql.DB) *OutboxRepository {
	return &OutboxRepository{db: db}
}

func (r *OutboxRepository) InsertOutboxEvent(ctx context.Context, aggregateType, aggregateID string, payload interface{}) error {
	payloadJSON, err := json.Marshal(payload)
	if err != nil {
		return err
	}

	_, err = r.db.ExecContext(ctx, `
		INSERT INTO outbox_events (id, aggregate_type, aggregate_id, payload, created_at)
		VALUES (gen_random_uuid(), $1, $2, $3, NOW())
	`,
		aggregateType,
		aggregateID,
		payloadJSON,
	)

	return err
}

func (r *OutboxRepository) Close() error {
	if r.db != nil {
		return r.db.Close()
	}
	return nil
}

func InitOutboxSchema(ctx context.Context, db *sql.DB) error {
	_, err := db.ExecContext(ctx, models.CreateOutboxEventsTableSQL)
	return err
}
