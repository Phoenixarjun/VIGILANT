# Phase 12: Graph Service - Technical Documentation

## Table of Contents

1. [Overview](#overview)
2. [Architecture](#architecture)
3. [Directory Structure](#directory-structure)
4. [Core Components](#core-components)
5. [Data Flow](#data-flow)
6. [Neo4j Graph Model](#neo4j-graph-model)
7. [Configuration](#configuration)
8. [Deployment](#deployment)

---

## Overview

The **Graph Service** is a high-performance Go microservice responsible for building and maintaining a real-time relationship graph in Neo4j. It consumes Change Data Capture (CDC) events from Kafka (emitted by the Risk Orchestrator) and maps them into a graph structure to enable advanced fraud detection patterns like link analysis and identity stitching.

### Purpose

- **Relationship Mapping**: Connect users, transactions, devices, and IP addresses.
- **Link Analysis**: Enable detection of multi-accounting or account takeovers via shared entities.
- **Real-time Ingestion**: Process risk decisions as they happen to keep the graph updated.
- **Identity Stitching**: Build a 360-degree view of user behavior across different sessions.

### Technology Stack

| Component | Technology |
|-----------|------------|
| Language | Go 1.23 |
| Graph Database | Neo4j (Bolt Protocol) |
| Messaging | Kafka / Redpanda |
| Kafka Library | `segmentio/kafka-go` |
| Neo4j Driver | `neo4j-go-driver/v5` |
| Logging | `log/slog` (Structured Logging) |

---

## Architecture

### System Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────────────┐
│               Graph Service (Golang)                   │
├─────────────────────────────────────────────┤
│                                              │
│  ┌──────────────────────────────────────┐      │
│  │    Kafka Consumer (kafka-go)        │      │
│  │  - Topic: vigilant.public.outbox    │      │
│  │  - Group: graph-builder-group       │      │
│  │  - Offset: LastOffset (real-time)   │      │
└──────────────────────────────────────┘      │
│                    │                            │
│                    ▼                            │
│  ┌──────────────────────────────────────┐      │
│  │    Event Parser / Domain Model      │      │
│  │  - Parse Debezium JSON              │      │
│  │  - Filter aggregate_type:           │      │
│  │    "RiskDecision"                   │      │
│  └──────────────────────────────────────┘      │
│                    │                            │
│                    ▼                            │
│  ┌──────────────────────────────────────┐      │
│  │    Neo4j Repository                 │      │
│  │  - Execute Cypher Queries           │      │
│  │  - MERGE Nodes & Relationships      │      │
│  │  - Handle Idempotency               │      │
│  └──────────────────────────────────────┘      │
│                                              │
└─────────────────────────────────────────────┘
                    │
                    ▼
        ┌───────────────────────────────────────────┐
        │          Neo4j Database             │
        │          Port: 7687 (Bolt)          │
        ├───────────────────────────────────┤
        │  Nodes: User, Transaction,          │
        │         Device, IP Address          │
        │  Edges: INITIATED, PERFORMED_ON,    │
        │         ORIGINATED_FROM             │
        └───────────────────────────────────┘
```

---

## REST API — Fraud Investigation Graph

The graph service exposes a REST API endpoint consumed by the **Fraud Investigator Dashboard** for visualizing fraud ring relationships.

### GET /api/v1/graph/user/{id}

Fetches the complete relationship subgraph for a given user from Neo4j.

**Response:** `GraphResponse`
```json
{
  "nodes": [
    { "id": "user-456", "label": "user-456", "group": "User" },
    { "id": "txn-abc-123", "label": "txn-abc-123", "group": "Transaction" },
    { "id": "device-XYZ", "label": "device-XYZ", "group": "Device" },
    { "id": "192.168.1.1", "label": "192.168.1.1", "group": "IP" }
  ],
  "links": [
    { "source": "user-456", "target": "txn-abc-123", "label": "INITIATED" },
    { "source": "txn-abc-123", "target": "192.168.1.1", "label": "ORIGINATED_FROM" },
    { "source": "txn-abc-123", "target": "device-XYZ", "label": "PERFORMED_ON" }
  ]
}
```

### Graph Query (Depth-2)

The Cypher query traverses two relationship levels:

```cypher
MATCH (u:User {id: $userId})
OPTIONAL MATCH (u)-[r1]-(n1)
OPTIONAL MATCH (n1)-[r2]-(n2)
RETURN u, r1, n1, r2, n2
```

This reveals:
- **Level 1:** Direct relationships (user → transactions, user → devices)
- **Level 2:** Shared entities (transactions sharing the same IP/device, indicating fraud rings)

### Fraud Investigator Integration

The frontend `investigator` module calls this endpoint from the **Transaction Detail** page (`/investigator/queue/[id]`):

```typescript
// frontend/src/features/investigator/api/graph.service.ts
export const fetchUserGraph = async (userId: string): Promise<GraphData> => {
  const response = await axios.get(`http://localhost:8085/api/v1/graph/user/${userId}`);
  return response.data;
};
```

The returned graph data is rendered using a D3.js force-directed graph component (`FraudRingGraph.tsx`), allowing investigators to visually explore relationships and identify fraud rings.

### CORS Configuration

CORS is configured to allow requests from the Next.js frontend:

```go
w.Header().Set("Access-Control-Allow-Origin", "http://localhost:3000")
w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
```

---

## Directory Structure

```
graph-service/
├── cmd/
│   └── main.go                 # Service entry point, DI, HTTP server, Kafka consumer
├── internal/
│   ├── config/
│   │   └── config.go           # Environment-based configuration
│   ├── consumer/
│   │   └── consumer.go         # Kafka listener, message parsing, graceful shutdown
│   ├── domain/
│   │   └── model.go            # Domain models, CDC parsing, Graph response types
│   └── graph/
│       ├── client.go           # Neo4j driver initialization & connection pool
│       └── repository.go       # Cypher query execution, event handling, user graph fetch
├── .env                        # Local environment variables
├── Dockerfile                  # Multi-stage build (Alpine)
├── go.mod                      # Go module definition
└── go.sum                      # Dependency checksums
```

---

## Core Components

### 1. Domain Model: RiskDecisionEvent

**File**: `internal/domain/model.go`

Defines the structure of the event processed by the service and the logic to extract it from a Debezium CDC envelope.

```go
type RiskDecisionEvent struct {
    TransactionID string    `json:"transaction_id"`
    UserID        string    `json:"user_id"`
    DeviceID      string    `json:"device_id"`
    IPAddress     string    `json:"ip_address"`
    Decision      string    `json:"decision"`
    RiskScore     int       `json:"risk_score"`
    Timestamp     int64     `json:"timestamp"`
    ProcessedAt   time.Time
}
```

### 2. Kafka Consumer

**File**: `internal/consumer/consumer.go`

Uses `segmentio/kafka-go` to poll messages from Redpanda. It extracts all required fields (including device and IP) and implements a graceful shutdown with manual offset committing.

### 3. Neo4j Repository

**File**: `internal/graph/repository.go`

Contains the Cypher queries used to build the graph. It uses the `MERGE` clause to ensure idempotency and correctly maps user/transaction context to physical hardware and network identifiers.

**Core Cypher Query**:
```cypher
MERGE (u:User {id: $userId})
MERGE (t:Transaction {id: $transactionId})
  ON CREATE SET t.status = $decision, t.risk_score = $riskScore, t.timestamp = $timestamp
  ON MATCH SET t.status = $decision, t.risk_score = $riskScore
MERGE (d:Device {id: COALESCE($deviceId, 'UNKNOWN_DEVICE')})
MERGE (ip:IP {address: COALESCE($ipAddress, 'UNKNOWN_IP')})

MERGE (u)-[:INITIATED]->(t)
MERGE (t)-[:ORIGINATED_FROM]->(ip)
MERGE (t)-[:PERFORMED_ON]->(d)
```


---

## Data Flow

### Ingestion Flow (Kafka → Neo4j)

1. **Kafka Message**: A JSON message representing a database change is received.
2. **Enveloping**: The service checks the `after` field and ensures `aggregate_type` is `RiskDecision`.
3. **Extraction**: The `payload` JSON string is unmarshaled into a `RiskDecisionEvent`.
4. **Graph Upsert**: The `HandleEvent` function calls Neo4j with the event data.
5. **Relationship Creation**: Neo4j ensures the User, Transaction, Device, and IP nodes exist and links them.

### Query Flow (REST API → Neo4j)

1. Investigator opens transaction detail in the frontend
2. Frontend calls `GET /api/v1/graph/user/{id}` 
3. Graph service executes depth-2 Cypher query
4. Neo4j returns nodes and relationships
5. Service transforms into `GraphResponse` (nodes + links)
6. Frontend renders force-directed graph with D3.js

---

## Graph Response Models

The service defines three data structures for the REST API response:

```go
type GraphNode struct {
    ID    string `json:"id"`
    Label string `json:"label"`
    Group string `json:"group"`
}

type GraphLink struct {
    Source string `json:"source"`
    Target string `json:"target"`
    Label  string `json:"label"`
}

type GraphResponse struct {
    Nodes []GraphNode `json:"nodes"`
    Links []GraphLink `json:"links"`
}
```

- `GraphNode` — Represents a Neo4j node (User, Transaction, Device, IP)
- `GraphLink` — Represents a Neo4j relationship (INITIATED, PERFORMED_ON, ORIGINATED_FROM)
- `GraphResponse` — Top-level response container consumed by the frontend D3.js graph

---

## Neo4j Graph Model

### Node Labels
- **User**: Identified by `id` (e.g., UUID or email).
- **Transaction**: Identified by `id` (transaction reference). Stores `status` and `risk_score`.
- **Device**: Identified by `id` (hardware ID or fingerprint).
- **IP**: Identified by `address`.

### Relationship Types
- `(User)-[:INITIATED]->(Transaction)`
- `(Transaction)-[:ORIGINATED_FROM]->(IP)`
- `(Transaction)-[:PERFORMED_ON]->(Device)`

---

## Configuration

| Environment Variable | Default Value | Description |
|----------------------|---------------|-------------|
| `NEO4J_URI` | `bolt://localhost:7687` | Neo4j connection URI |
| `NEO4J_USER` | `neo4j` | Database username |
| `NEO4J_PASSWORD` | `vigilant_graph` | Database password |
| `REDPANDA_BROKERS` | `localhost:29092` | Kafka broker list (comma separated) |
| `CONSUMER_GROUP` | `graph-builder-group` | Kafka consumer group ID |
| `TOPIC_NAME` | `vigilant.public.outbox_events` | Source Kafka topic |
| `BATCH_SIZE` | `100` | Max messages per batch (future use) |
| `POLLING_MS` | `250` | Wait time for new messages |
| `SERVER_PORT` | `8085` | REST API server port |

---

## Graceful Shutdown

The service implements clean shutdown handling for both the Kafka consumer and HTTP server:

1. **OS Signals:** Listens for `SIGINT` and `SIGTERM`
2. **Consumer Stop:** Flushes and closes the Kafka reader with a 10-second timeout
3. **HTTP Server Shutdown:** Drains active connections with the same timeout
4. **Neo4j Client:** Closes the driver connection pool

---

## Deployment

The service is containerized using a multi-stage `Dockerfile` to minimize image size.

```dockerfile
# Build stage
FROM golang:1.23-alpine AS builder
...
# Final stage
FROM alpine:latest
COPY --from=builder /app/graph-service .
ENTRYPOINT ["./graph-service"]
```

The service runs two concurrent processes:
- **Kafka Consumer** (background goroutine) — ingests CDC events into Neo4j
- **HTTP Server** (main goroutine) — serves the fraud ring graph API to investigators

