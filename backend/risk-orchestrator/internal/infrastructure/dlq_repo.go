package infrastructure

import (
	"context"
	"database/sql"
	"fmt"
	"time"

	"github.com/google/uuid"
)

type DLQEvent struct {
	ID          string    `json:"id"`
	RawPayload  string    `json:"raw_payload"`
	ErrorReason string    `json:"error_reason"`
	CreatedAt   time.Time `json:"created_at"`
	Status      string    `json:"status"`
}

type DLQRepository struct {
	db *sql.DB
}

func NewDLQRepository(db *sql.DB) *DLQRepository {
	return &DLQRepository{db: db}
}

func InitDLQSchema(ctx context.Context, db *sql.DB) error {
	query := `
	CREATE TABLE IF NOT EXISTS dlq_events (
		id UUID PRIMARY KEY,
		raw_payload TEXT NOT NULL,
		error_reason TEXT NOT NULL,
		created_at TIMESTAMP WITH TIME ZONE NOT NULL,
		status VARCHAR(50) NOT NULL
	);
	CREATE INDEX IF NOT EXISTS idx_dlq_events_status ON dlq_events(status);
	`
	_, err := db.ExecContext(ctx, query)
	if err != nil {
		return fmt.Errorf("failed to create dlq_events table: %w", err)
	}
	return nil
}

func (r *DLQRepository) InsertDLQEvent(ctx context.Context, rawPayload []byte, errorReason string) error {
	query := `
		INSERT INTO dlq_events (id, raw_payload, error_reason, created_at, status)
		VALUES ($1, $2, $3, $4, $5)
	`
	id := uuid.New().String()
	_, err := r.db.ExecContext(ctx, query, id, string(rawPayload), errorReason, time.Now().UTC(), "PENDING")
	if err != nil {
		return fmt.Errorf("failed to insert dlq event: %w", err)
	}
	return nil
}

func (r *DLQRepository) GetPendingDLQEvents(ctx context.Context) ([]DLQEvent, error) {
	query := `
		SELECT id, raw_payload, error_reason, created_at, status 
		FROM dlq_events 
		WHERE status = 'PENDING'
		ORDER BY created_at DESC
	`
	rows, err := r.db.QueryContext(ctx, query)
	if err != nil {
		return nil, fmt.Errorf("failed to query pending dlq events: %w", err)
	}
	defer rows.Close()

	var events []DLQEvent
	for rows.Next() {
		var e DLQEvent
		if err := rows.Scan(&e.ID, &e.RawPayload, &e.ErrorReason, &e.CreatedAt, &e.Status); err != nil {
			return nil, fmt.Errorf("failed to scan dlq event: %w", err)
		}
		events = append(events, e)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	return events, nil
}

func (r *DLQRepository) GetDLQEventByID(ctx context.Context, id string) (*DLQEvent, error) {
	query := `
		SELECT id, raw_payload, error_reason, created_at, status 
		FROM dlq_events 
		WHERE id = $1
	`
	var e DLQEvent
	err := r.db.QueryRowContext(ctx, query, id).Scan(&e.ID, &e.RawPayload, &e.ErrorReason, &e.CreatedAt, &e.Status)
	if err != nil {
		if err == sql.ErrNoRows {
			return nil, nil
		}
		return nil, fmt.Errorf("failed to get dlq event by id: %w", err)
	}
	return &e, nil
}

func (r *DLQRepository) MarkDLQEventReplayed(ctx context.Context, id string) error {
	query := `
		UPDATE dlq_events 
		SET status = 'REPLAYED' 
		WHERE id = $1
	`
	_, err := r.db.ExecContext(ctx, query, id)
	if err != nil {
		return fmt.Errorf("failed to mark dlq event as replayed: %w", err)
	}
	return nil
}
