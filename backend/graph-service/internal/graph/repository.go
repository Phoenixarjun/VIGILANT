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

func (r *Repository) GetUserGraph(ctx context.Context, userID string) (*domain.GraphResponse, error) {
	slog.Info("Fetching user graph from Neo4j", "user_id", userID)

	// Query depth 1 and 2 relationships
	query := `
		MATCH (u:User {id: $userId})
		OPTIONAL MATCH (u)-[r1]-(n1)
		OPTIONAL MATCH (n1)-[r2]-(n2)
		RETURN u, r1, n1, r2, n2
	`

	result, err := neo4j.ExecuteQuery(ctx, r.client.driver,
		query,
		map[string]interface{}{"userId": userID},
		neo4j.EagerResultTransformer)
	if err != nil {
		slog.Error("Failed to query Neo4j", "error", err, "user_id", userID)
		return nil, err
	}

	nodesMap := make(map[string]domain.GraphNode)
	linksMap := make(map[string]domain.GraphLink)

	addNode := func(node neo4j.Node) {
		if _, exists := nodesMap[node.ElementId]; exists {
			return
		}

		id := ""
		if val, ok := node.Props["id"]; ok {
			id = val.(string)
		} else if val, ok := node.Props["address"]; ok {
			id = val.(string)
		}

		label := "Unknown"
		if len(node.Labels) > 0 {
			label = node.Labels[0]
		}

		nodesMap[node.ElementId] = domain.GraphNode{
			ID:    id,
			Label: id, // Use ID as label for better UI display
			Group: label,
		}
	}

	addLink := func(rel neo4j.Relationship) {
		if _, exists := linksMap[rel.ElementId]; exists {
			return
		}

		sourceNode, okS := nodesMap[rel.StartElementId]
		targetNode, okT := nodesMap[rel.EndElementId]

		if okS && okT {
			linksMap[rel.ElementId] = domain.GraphLink{
				Source: sourceNode.ID,
				Target: targetNode.ID,
				Label:  rel.Type,
			}
		}
	}

	for _, record := range result.Records {
		// Collect nodes first
		if u, ok := record.Get("u"); ok && u != nil {
			addNode(u.(neo4j.Node))
		}
		if n1, ok := record.Get("n1"); ok && n1 != nil {
			addNode(n1.(neo4j.Node))
		}
		if n2, ok := record.Get("n2"); ok && n2 != nil {
			addNode(n2.(neo4j.Node))
		}

		// Collect links
		if r1, ok := record.Get("r1"); ok && r1 != nil {
			addLink(r1.(neo4j.Relationship))
		}
		if r2, ok := record.Get("r2"); ok && r2 != nil {
			addLink(r2.(neo4j.Relationship))
		}
	}

	nodes := make([]domain.GraphNode, 0, len(nodesMap))
	for _, node := range nodesMap {
		nodes = append(nodes, node)
	}

	links := make([]domain.GraphLink, 0, len(linksMap))
	for _, link := range linksMap {
		links = append(links, link)
	}

	// If no records found, at least return the user node if it exists
	if len(nodes) == 0 {
		return &domain.GraphResponse{
			Nodes: []domain.GraphNode{},
			Links: []domain.GraphLink{},
		}, nil
	}

	return &domain.GraphResponse{
		Nodes: nodes,
		Links: links,
	}, nil
}
