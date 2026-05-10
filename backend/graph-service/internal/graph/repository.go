package graph

import (
	"context"
	"log/slog"

	"github.com/neo4j/neo4j-go-driver/v5/neo4j"
	"github.com/vigilant/graph-service/internal/domain"
)

type Repository struct {
	client *Client
}

func NewRepository(client *Client) *Repository {
	return &Repository{client: client}
}

const upsertQuery = `
MERGE (u:User {id: $userId})
MERGE (t:Transaction {id: $transactionId})
  ON CREATE SET t.status = $decision, t.risk_score = $riskScore, t.timestamp = $timestamp
  ON MATCH SET t.status = $decision, t.risk_score = $riskScore
MERGE (d:Device {id: COALESCE($deviceId, 'UNKNOWN_DEVICE')})
MERGE (ip:IP {address: COALESCE($ipAddress, 'UNKNOWN_IP')})

MERGE (u)-[:INITIATED]->(t)
MERGE (t)-[:ORIGINATED_FROM]->(ip)
MERGE (t)-[:PERFORMED_ON]->(d)
`

func (r *Repository) HandleEvent(ctx context.Context, event *domain.RiskDecisionEvent) error {
	slog.Info("Upserting event to Neo4j",
		"transaction_id", event.TransactionID,
		"user_id", event.UserID,
	)

	_, err := neo4j.ExecuteQuery(ctx, r.client.driver,
		upsertQuery,
		map[string]interface{}{
			"userId":        event.UserID,
			"transactionId": event.TransactionID,
			"decision":      event.Decision,
			"riskScore":     event.RiskScore,
			"timestamp":     event.Timestamp,
			"deviceId":      event.DeviceID,
			"ipAddress":     event.IPAddress,
		},
		neo4j.EagerResultTransformer)
	if err != nil {
		slog.Error("Failed to upsert event", "error", err, "transaction_id", event.TransactionID)
		return err
	}

	return nil
}
