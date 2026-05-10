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

## Directory Structure

```
graph-service/
├── cmd/
│   └── main.go                 # Service entry point & DI
├── internal/
│   ├── config/
│   │   └── config.go           # Environment-based configuration
│   ├── consumer/
│   │   └── consumer.go         # Kafka listener & message parsing
│   ├── domain/
│   │   └── model.go            # Domain models & CDC parsing logic
│   └── graph/
│       ├── client.go           # Neo4j driver initialization
│       └── repository.go       # Cypher query execution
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

1. **Kafka Message**: A JSON message representing a database change is received.
2. **Enveloping**: The service checks the `after` field and ensures `aggregate_type` is `RiskDecision`.
3. **Extraction**: The `payload` JSON string is unmarshaled into a `RiskDecisionEvent`.
4. **Graph Upsert**: The `HandleEvent` function calls Neo4j with the event data.
5. **Relationship Creation**: Neo4j ensures the User, Transaction, Device, and IP nodes exist and links them.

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
