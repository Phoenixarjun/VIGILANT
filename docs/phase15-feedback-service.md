# Phase 15: Feedback Service — Ground Truth Ingestion

## Overview

The **Feedback Service** is a Spring Boot microservice that forms the critical bridge between the **Fraud Investigator** workflow and the **ML retraining loop**. When an investigator marks a transaction as "Confirm Fraud" or "Mark Safe", the audit service publishes a feedback event to Kafka. The Feedback Service consumes these events and persists them as labeled training data for future model retraining.

### Service Properties

| Property | Value |
|----------|-------|
| Service Name | feedback-service |
| Port | (internal, consumed via API Gateway) |
| Framework | Spring Boot 4.0.5 (Java 21) |
| Database | PostgreSQL (shared with audit-service) |
| Event Source | Kafka topic: `fraud.feedback` |
| Consumer Group | `feedback-service-group` |

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                     Feedback Loop Pipeline                          │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  Fraud Investigator (Frontend)                                      │
│  ┌─────────────────────┐                                            │
│  │  Review Queue       │──► "Confirm Fraud" / "Mark Safe"           │
│  └─────────┬───────────┘                                            │
│            │ POST /api/v1/audits/{id}/feedback                      │
│            ▼                                                        │
│  ┌─────────────────────┐      ┌──────────────────────────────┐      │
│  │   Audit Service     │──────►  Kafka Topic: fraud.feedback │      │
│  │  (Phase 10)         │      │  {transactionId, status,    │      │
│  │  stores + publishes │      │   originalScore, newLabel,  │      │
│  └─────────────────────┘      │   investigatorId}           │      │
│                               └──────────┬───────────────────┘      │
│                                          │                          │
│                                          ▼                          │
│  ┌─────────────────────────────────────────────────────────────┐    │
│  │              Feedback Service                              │    │
│  │  ┌─────────────────────────┐    ┌────────────────────────┐  │    │
│  │  │ FeedbackConsumer        │───►│  FeedbackService       │  │    │
│  │  │ (Kafka @KafkaListener)  │    │  (business logic)      │  │    │
│  │  │ topic: fraud.feedback   │    │                        │  │    │
│  │  └─────────────────────────┘    │  1. Lookup full payload│  │    │
│  │                                  │     from audit_records │  │    │
│  │                                  │  2. Build Training     │  │    │
│  │                                  │     Dataset entity     │  │    │
│  │                                  │  3. Persist to DB      │  │    │
│  │                                  └──────────┬─────────────┘  │    │
│  │                                             │                 │    │
│  │                                             ▼                 │    │
│  │  ┌──────────────────────────────────────────────────────┐     │    │
│  │  │  PostgreSQL - training_dataset table                 │     │    │
│  │  │  {id, transaction_id, human_label, features(JSONB),  │     │    │
│  │  │   investigator_id, created_at}                       │     │    │
│  │  └──────────────────────────────────────────────────────┘     │    │
│  └─────────────────────────────────────────────────────────────┘    │
│                                                                     │
│                                                                     ▼
│  ┌─────────────────────────────────────────────────────────────┐
│  │  MLOps Service (Phase 16)                                   │
│  │  Reads training_dataset for:                                │
│  │  - Feedback stats & history                                 │
│  │  - Drift detection (label distribution)                     │
│  │  - Pipeline monitoring                                      │
│  └─────────────────────────────────────────────────────────────┘
└─────────────────────────────────────────────────────────────────────┘
```

---

## Data Flow

### 1. Investigator Action

A Fraud Investigator reviews a transaction in the Investigator Dashboard and submits feedback (e.g., "Confirm Fraud") via the frontend, which calls:

```
POST /api/v1/audits/{transactionId}/feedback
Body: { "status": "CONFIRM_FRAUD", "investigatorId": "user-123" }
```

### 2. Audit Service Publishes Event

The audit service:
- Updates the `audit_records` record with resolution status
- Re-indexes to Elasticsearch
- Publishes a `FeedbackEvent` to the `fraud.feedback` Kafka topic:
```json
{
  "transactionId": "txn-abc-123",
  "originalScore": 87,
  "newLabel": "fraud",
  "investigatorId": "user-123",
  "timestamp": "2026-05-15T10:30:00Z"
}
```

### 3. Feedback Service Consumes

The `FeedbackConsumer` listens on `fraud.feedback` and delegates to `FeedbackService.processFeedback()`.

### 4. Full Payload Retrieval

The service queries the audit service's PostgreSQL `audit_records` table (via JDBC) to retrieve the original `full_payload` (the complete transaction features + Debezium envelope).

### 5. Training Dataset Persistence

A `TrainingDataset` entity is created and saved:

| Column | Value |
|--------|-------|
| `transaction_id` | `txn-abc-123` |
| `human_label` | `CONFIRM_FRAUD` |
| `features` | Full original payload (JSONB) |
| `investigator_id` | `user-123` |
| `created_at` | Auto-generated |

---

## Domain Model

### FeedbackEvent (Kafka Record)

```java
public record FeedbackEvent(
    String transactionId,
    String status,
    String investigatorId,
    String timestamp
) {}
```

Consumed from the `fraud.feedback` topic, deserialized automatically by Spring Kafka.

### TrainingDataset (JPA Entity)

```java
@Entity
@Table(name = "training_dataset")
public class TrainingDataset {
    @Id @GeneratedValue(strategy = UUID)
    private UUID id;

    @Column(name = "transaction_id", nullable = false)
    private String transactionId;

    @Column(name = "human_label", nullable = false)
    private String humanLabel;  // CONFIRM_FRAUD | MARK_SAFE

    @Column(columnDefinition = "JSONB")
    private String features;    // Full original payload

    @Column(name = "investigator_id")
    private String investigatorId;

    @Column(name = "created_at", updatable = false)
    private Instant createdAt;
}
```

---

## Audit Repository Bridge

The service accesses the audit database directly via JDBC (not through the audit service API) to retrieve the full transaction payload:

```java
public interface AuditRepository {
    Optional<String> findFullPayloadByTransactionId(String transactionId);
}
```

Implementation uses `JdbcTemplate` to query `audit_records`:

```sql
SELECT full_payload FROM audit_records WHERE transaction_id = ?
```

This direct database access pattern avoids synchronous HTTP calls between services and ensures the feedback pipeline operates reliably even if the audit service is temporarily unavailable.

---

## Error Handling

| Scenario | Behavior |
|----------|----------|
| **Audit record not found** | Logs warning, skips — payload may arrive eventually via sync |
| **Kafka deserialization error** | Logs error, consumer continues to next message |
| **Database constraint violation** | Logs error, message skipped (duplicate feedback) |
| **JDBC connection failure** | Exception propagates, Kafka message will be retried |

---

## ML Engineer Integration

The data persisted by the Feedback Service is consumed by the **MLOps Service** (Phase 16), which exposes endpoints for the **ML Engineer Dashboard**:

- `GET /api/v1/mlops/feedback/stats` — Label distribution counts
- `GET /api/v1/mlops/feedback/history` — Recent ground truth entries
- `GET /api/v1/mlops/pipeline/stats` — Pipeline processing metrics

The ML Engineer monitors the ground truth ingress stream in the MLOps Command Center, tracking how many labeled samples are accumulating for future retraining cycles.

---

## Fraud Investigator Integration

The Fraud Investigator drives the feedback loop:

1. **Review Queue** (`/investigator/queue`) — Lists REVIEW and BLOCK transactions from the audit service
2. **Transaction Detail** (`/investigator/queue/[id]`) — Shows full context with SHAP explanations and Neo4j fraud ring graph
3. **Feedback Submission** — Investigator clicks "Confirm Fraud" or "Mark Safe", which triggers the entire feedback pipeline

The investigator's decisions flow through: **Frontend → Audit Service → Kafka → Feedback Service → training_dataset table → MLOps monitoring → (future) model retraining**.

---

## Directory Structure

```
backend/feedback-service/
├── Dockerfile
├── pom.xml
├── src/
│   ├── main/java/com/vigilant/feedback_service/
│   │   ├── FeedbackServiceApplication.java
│   │   ├── application/service/
│   │   │   └── FeedbackService.java          # Business logic
│   │   ├── domain/
│   │   │   ├── model/
│   │   │   │   ├── FeedbackEvent.java         # Kafka record
│   │   │   │   └── TrainingDataset.java       # JPA entity
│   │   │   └── repository/
│   │   │       └── TrainingDatasetRepository.java
│   │   └── infrastructure/
│   │       ├── kafka/
│   │       │   └── FeedbackConsumer.java       # Kafka listener
│   │       └── persistence/
│   │           ├── AuditRepository.java         # Interface
│   │           └── JdbcAuditRepository.java     # JDBC implementation
│   └── test/
└── target/
```

---

## Key Design Decisions

| Decision | Rationale |
|----------|-----------|
| **Direct JDBC to audit DB** | Avoids synchronous HTTP coupling; audit DB is readable replica |
| **JSONB features storage** | Preserves original feature vector for future retraining; schema-flexible |
| **Kafka async pipeline** | Decouples investigator UI from storage; handles burst feedback gracefully |
| **Separate training_dataset table** | Clear ownership boundary; not part of immutable audit ledger |
| **Investigator ID tracking** | Enables audit trail for who labeled what; useful for reviewer calibration |
