# Phase 17 — Alert Service & Audit Service CQRS Pipeline

## 1. System Overview

The Alert Service and Audit Service are two complementary microservices within the VIGILANT fraud platform. Although both consume risk-decision events, they serve fundamentally different purposes:

| Dimension | Alert Service | Audit Service |
|---|---|---|
| **Role** | Real-time operational inbox for investigators | Historical review queue with full-text search |
| **Data Source** | Kafka topic `transactions.scored` (risk-scored events) | Debezium CDC on `outbox_events` → Kafka topic `vigilant.public.outbox_events` |
| **Persistence** | PostgreSQL (`alerts` table) | PostgreSQL (`audit_records` table) + Elasticsearch (`audit_records` index) |
| **Query Pattern** | Simple tenant-scoped status lookups | Complex filtered/paginated/full-text searches |
| **Delivery** | STOMP/WebSocket push + REST poll | REST-only paginated responses |
| **Concurrency** | Optimistic locking (`@Version`) for claim resolution | Upsert by `transaction_id` (idempotent) |

The Alert Service is an **operational real-time inbox** — it surfaces alerts as they arrive so investigators can claim and resolve cases. The Audit Service is a **historical CQRS pipeline** — it captures every decision event from the outbox, persists a durable write model (PostgreSQL), indexes a searchable read model (Elasticsearch), and publishes investigator feedback back to Kafka for ML retraining.

---

## 2. CQRS Architecture (Audit Service)

### 2.1 Debezium CDC Ingress

Debezium (deployed as a Kafka Connect connector) tails the write-ahead log (WAL) of the transaction service's PostgreSQL database. It monitors the `outbox_events` table and publishes each new row as a structured envelope to the Kafka topic `vigilant.public.outbox_events`.

```
[PostgreSQL WAL] → Debezium → Kafka topic: vigilant.public.outbox_events
```

### 2.2 Kafka Consumer & Event Parsing

The `KafkaAuditConsumer` (`service/impl/KafkaAuditConsumer.java`) listens on the outbox topic and delegates to `OutboxEventParser` to extract relevant fields:

```java
@KafkaListener(topics = "vigilant.public.outbox_events", groupId = "audit-service-group")
public void consumeOutboxEvent(String message) {
    Optional<RiskDecisionEvent> eventOpt = eventParser.parseRiskEvent(message);
    eventOpt.ifPresent(event ->
        auditService.processAuditEvent(
            event.getTransactionId(),
            event.getUserId(),
            event.getDecision(),
            event.getRiskScore(),
            event.getFullPayload()
        )
    );
}
```

The parser (`service/parser/OutboxEventParser.java`) extracts the Debezium `after` envelope, validates `aggregate_type == "RiskDecision"`, and flattens the nested payload into a `RiskDecisionEvent` POJO. It gracefully ignores non-RiskDecision event types and logs warnings for malformed messages.

### 2.3 Dual-Write: Write Model (PostgreSQL)

`AuditServiceImpl.processAuditEvent()` handles the write model persistence. Each unique `transaction_id` maps to exactly one row in the `audit_records` table (enforced by a `UNIQUE` constraint):

```java
@Transactional
public AuditRecord processAuditEvent(String transactionId, String userId,
                                      String decision, int riskScore, String fullPayload) {

    if (auditRecordRepository.existsByTransactionId(transactionId)) {
        // UPSERT PATH: update existing record
        AuditRecord existing = auditRecordRepository.findByTransactionId(transactionId)
                .orElseThrow();

        boolean changed = false;

        // Update userId only if previously unknown
        if (("UNKNOWN".equals(existing.getUserId()) || existing.getUserId() == null)
                && !"UNKNOWN".equals(userId)) {
            existing.setUserId(userId);
            changed = true;
        }

        // Update decision/riskScore if changed (e.g. REVIEW → BLOCK)
        if (!decision.equals(existing.getDecision())
                || riskScore != existing.getRiskScore()) {
            existing.setDecision(decision);
            existing.setRiskScore(riskScore);
            existing.setFullPayload(fullPayload);
            existing.setUpdatedAt(Instant.now()); // resurface at top of queue
            changed = true;
        }

        if (changed) {
            auditRecordRepository.save(existing);
        }
        searchService.indexAuditRecord(existing);
        return existing;
    }

    // INSERT PATH: create new record
    AuditRecord auditRecord = AuditRecord.builder()
            .transactionId(transactionId)
            .userId(userId)
            .decision(decision)
            .riskScore(riskScore)
            .fullPayload(fullPayload)
            .createdAt(Instant.now())
            .build();

    try {
        AuditRecord saved = auditRecordRepository.save(auditRecord);
        searchService.indexAuditRecord(saved);
        return saved;
    } catch (DataIntegrityViolationException e) {
        // Race condition guard: another thread inserted same transaction_id
        log.warn("Duplicate audit event received for transaction: {}", transactionId);
        return auditRecordRepository.findByTransactionId(transactionId).orElseThrow();
    }
}
```

#### Duplicate Transaction Upsert Strategy

The upsert follows a **layered defense**:

| Layer | Mechanism | Purpose |
|---|---|---|
| **1. Explicit existence check** | `existsByTransactionId()` before insert | Avoids unnecessary DB round-trips for duplicates |
| **2. Conditional field update** | `changed` flag guards `save()` | Prevents dirty writes when no meaningful change occurred |
| **3. Queue resurfacing** | `updatedAt = Instant.now()` | Bumped `updated_at` repositions the record at the top of the sorted queue so a decision change (e.g., `REVIEW → BLOCK`) is immediately visible |
| **4. UNIQUE constraint race guard** | `DataIntegrityViolationException` catch | Handles concurrent inserts from multiple consumer instances for the same `transaction_id` |

### 2.4 Dual-Write: Read Model (Elasticsearch)

After every PostgreSQL write, the service calls `ElasticsearchAuditSearchService.indexAuditRecord()` to synchronize the Elasticsearch read model:

```java
public void indexAuditRecord(AuditRecord record) {
    AuditDocument document = AuditDocument.builder()
            .id(record.getId().toString())
            .transactionId(record.getTransactionId())
            .userId(record.getUserId())
            .decision(record.getDecision())
            .riskScore(record.getRiskScore())
            .payload(parsePayload(record.getFullPayload()))
            .createdAt(record.getCreatedAt())
            .updatedAt(record.getUpdatedAt() != null
                    ? record.getUpdatedAt() : record.getCreatedAt())
            .resolutionStatus(record.getResolutionStatus())
            .investigatorId(record.getInvestigatorId())
            .resolvedAt(record.getResolvedAt())
            .build();

    searchRepository.save(document);
}
```

The read model transforms the raw `full_payload` (JSON string in PostgreSQL) into a structured `Map<String, Object>` (`payload` field) suitable for Elasticsearch object queries. All search queries — including the paginated review queue, filtered searches, and investigator statistics — are served exclusively from Elasticsearch.

### 2.5 Feedback Loop (Investigator → ML)

When an investigator submits feedback via `POST /api/v1/audits/{transactionId}/feedback`, the `AuditServiceImpl.submitFeedback()` method performs a three-step operation:

1. **PostgreSQL UPDATE** — sets `resolution_status`, `investigator_id`, `resolved_at`
2. **Elasticsearch re-index** — synchronizes the read model
3. **Kafka publish** — emits a `FeedbackEvent` to the `fraud.feedback` topic for downstream ML model retraining

```java
@Transactional
public void submitFeedback(String transactionId, FeedbackRequestDTO feedback) {
    AuditRecord record = auditRecordRepository.findByTransactionId(transactionId)
            .orElseThrow(() -> new RuntimeException("Transaction not found: " + transactionId));

    record.setResolutionStatus(feedback.getStatus());
    record.setInvestigatorId(feedback.getInvestigatorId());
    record.setResolvedAt(Instant.now());
    auditRecordRepository.save(record);               // Step 1: PG write

    searchService.indexAuditRecord(record);            // Step 2: ES write

    FeedbackEvent event = new FeedbackEvent(           // Step 3: Kafka publish
        transactionId,
        record.getRiskScore(),
        "CONFIRM_FRAUD".equals(feedback.getStatus()) ? "fraud" : "safe",
        feedback.getInvestigatorId(),
        Instant.now()
    );
    kafkaProducerService.publishFeedback(event);
}
```

### 2.6 Full CQRS Data Flow

```
Transaction Service DB
   └── outbox_events table
          │
          ▼ Debezium CDC
   Kafka: vigilant.public.outbox_events
          │
          ▼
   KafkaAuditConsumer
          │
          ▼
   OutboxEventParser → RiskDecisionEvent
          │
          ▼
   AuditServiceImpl.processAuditEvent()
          │
          ├──▶ [1] PostgreSQL: audit_records (Write Model)
          │         └── upsert by transaction_id with @Transactional
          │
          └──▶ [2] Elasticsearch: audit_records index (Read Model)
                      └── indexAuditRecord() after every PG write
                              │
                              ▼
                     ElasticsearchAuditSearchService
                              │
                              ▼
                     AuditController (REST API)
                              │
                              ▼
                     Next.js Frontend

   Investigator Feedback:
   POST /api/v1/audits/{txnId}/feedback
          │
          ▼
   AuditServiceImpl.submitFeedback()
          ├──▶ [1] PostgreSQL UPDATE
          ├──▶ [2] Elasticsearch re-index
          └──▶ [3] Kafka topic: fraud.feedback → ML pipeline
```

---

## 3. Concurrency Control (Alert Service)

### 3.1 Optimistic Locking with `@Version`

The `Alert` JPA entity uses a `@Version`-annotated field to implement optimistic locking, preventing multiple investigators from claiming the same case simultaneously:

```java
@Entity
@Table(name = "alerts")
public class Alert {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Version
    private Long version;          // Optimistic lock — starts at 0, incremented on every update

    @Enumerated(EnumType.STRING)
    private AlertStatus status;    // OPEN → LOCKED → RESOLVED_SAFE | RESOLVED_FRAUD

    private String assignedInvestigatorId;
    // ...
}
```

### 3.2 Lock Flow

```
Investigator A                       Investigator B
       │                                    │
       │ POST /alerts/{id}/lock              │ POST /alerts/{id}/lock
       │ (reads version=0)                   │ (reads version=0)
       │                                    │
       ▼                                    │
  check: status == OPEN                     │
  set: status = LOCKED                      │
  set: investigatorId = "A"                │
       │                                    ▼
       │                              check: status == OPEN
       │                              set: status = LOCKED
       │                              set: investigatorId = "B"
       │                                    │
       ▼                                    ▼
  save() → version 0→1 ✅             save() → version 0 but DB has 1 ❌
       │                                    │
       │                                    ▼
       │                         ObjectOptimisticLockingFailureException
       │                                    │
       │                                    ▼
       │                         HTTP 409 Conflict
       │                    "This case was already claimed or modified
       │                     by another investigator. Please refresh."
```

### 3.3 Business Rule Enforcement

Beyond the JPA version check, the service enforces state-machine validation:

| Transition | Validation | Exception |
|---|---|---|
| `OPEN → LOCKED` | Status must be `OPEN` | `AlertConcurrencyException` (HTTP 409) |
| `LOCKED → RESOLVED_*` | Investigator must match `assignedInvestigatorId` | `UnauthorizedAlertAccessException` (HTTP 403) |
| `LOCKED → RESOLVED_*` | Status must be `LOCKED` | `AlertConcurrencyException` (HTTP 409) |

### 3.4 Global Exception Handling

`GlobalExceptionHandler` (`exception/GlobalExceptionHandler.java`) maps optimistic lock failures to user-friendly HTTP responses:

```java
@ExceptionHandler(ObjectOptimisticLockingFailureException.class)
public ResponseEntity<ErrorResponse> handleOptimisticLockingFailure(Exception ex) {
    ErrorResponse error = new ErrorResponse(
        LocalDateTime.now(),
        409,
        "CONFLICT",
        "This case was already claimed or modified by another investigator. Please refresh your view.",
        request.getDescription(false)
    );
    return new ResponseEntity<>(error, HttpStatus.CONFLICT);
}
```

---

## 4. Real-Time WebSockets (Alert Service)

### 4.1 STOMP/WebSocket Configuration

`WebSocketConfig` (`infrastructure/config/WebSocketConfig.java`) enables STOMP messaging over WebSocket with SockJS fallback:

```java
@Configuration
@EnableWebSocketMessageBroker
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    @Override
    public void configureMessageBroker(MessageBrokerRegistry config) {
        config.enableSimpleBroker("/topic");         // Broadcast prefix
        config.setApplicationDestinationPrefixes("/app"); // Client→server prefix
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.addEndpoint("/ws-alerts")           // WebSocket handshake endpoint
                .setAllowedOriginPatterns("*")       // CORS (development only)
                .withSockJS();                       // Fallback transports
    }
}
```

| Parameter | Value | Purpose |
|---|---|---|
| Broker prefix | `/topic` | Server pushes alerts to `/topic/alerts/{tenantId}` |
| Application prefix | `/app` | Reserved for future client-to-server STOMP messages |
| Endpoint | `/ws-alerts` | WebSocket handshake URL (e.g., `ws://host:8083/ws-alerts`) |
| Fallback | SockJS | Enables HTTP long-polling as a fallback when WebSocket is unavailable |

### 4.2 Real-Time Push on Alert Creation

After persisting a new alert, `AlertServiceImpl.createAlert()` pushes the DTO to all subscribers of the tenant-specific topic:

```java
@Override
@Transactional
public AlertResponseDTO createAlert(AlertRequestDTO request) {
    Alert alert = Alert.builder()
            .transactionId(request.transactionId())
            .tenantId(request.tenantId())
            .riskScore(request.riskScore())
            .status(AlertStatus.OPEN)
            .rawContext(request.rawContext())
            .build();

    Alert savedAlert = alertRepository.save(alert);
    AlertResponseDTO dto = toDTO(savedAlert);

    // WebSocket push — real-time notification to all frontend clients
    messagingTemplate.convertAndSend(
        "/topic/alerts/" + savedAlert.getTenantId(), dto);

    return dto;
}
```

### 4.3 Frontend Subscription Pattern

Next.js clients connect to the WebSocket endpoint and subscribe to their tenant's alert topic:

```typescript
// Example: frontend subscription to alert notifications
const client = new StompJs.Client({
    brokerURL: 'ws://alert-service:8083/ws-alerts',
});

client.onConnect = () => {
    client.subscribe('/topic/alerts/tenant-123', (message) => {
        const alert = JSON.parse(message.body);
        // Add alert to local state, show notification, etc.
    });
};
```

### 4.4 WebSocket Data Flow

```
Risk Orchestrator
    │
    │ Kafka: transactions.scored
    ▼
AlertKafkaConsumer
    │ (filters REVIEW/CHALLENGE)
    ▼
AlertService.createAlert()
    │
    ├──▶ PostgreSQL: alerts table
    │
    └──▶ SimpMessagingTemplate.convertAndSend()
              │
              ▼
         /topic/alerts/{tenantId}
              │
              ▼
         [WebSocket subscribers]
         (Next.js frontend clients)
```

---

## 5. REST API Reference

### 5.1 Alert Service

| Method | Path | Headers | Body | Description |
|---|---|---|---|---|
| `GET` | `/api/v1/alerts/{tenantId}/pending` | — | — | List OPEN alerts for a tenant |
| `POST` | `/api/v1/alerts/{alertId}/lock` | `X-Investigator-Id` | — | Claim an OPEN alert |
| `POST` | `/api/v1/alerts/{alertId}/resolve` | `X-Investigator-Id` | `AlertStatusUpdateDTO` | Resolve a LOCKED alert |

**`AlertStatusUpdateDTO`:**
```json
{
    "investigatorId": "user-123",
    "resolution": "RESOLVED_FRAUD"
}
```

**Resolution values:** `RESOLVED_SAFE` | `RESOLVED_FRAUD`

### 5.2 Audit Service

| Method | Path | Query Params | Body | Description |
|---|---|---|---|---|
| `GET` | `/api/v1/audits/queue` | `page`, `size` | — | Paginated review queue (decisions: REVIEW, BLOCK) |
| `GET` | `/api/v1/audits/stats` | — | — | Investigator dashboard stats (pending count, today's blocks) |
| `GET` | `/api/v1/audits/{transactionId}` | — | — | Single audit record by transaction ID |
| `POST` | `/api/v1/audits/{transactionId}/feedback` | — | `FeedbackRequestDTO` | Submit investigator resolution feedback |
| `POST` | `/api/v1/audits/sync` | — | — | Bulk re-sync PostgreSQL → Elasticsearch |

**`FeedbackRequestDTO`:**
```json
{
    "status": "CONFIRM_FRAUD",
    "investigatorId": "user-123"
}
```

**Status values:** `CONFIRM_FRAUD` | `MARK_SAFE`

---

## 6. Database Schema

### 6.1 Alert Service (PostgreSQL — `alerts_db`)

```sql
CREATE TABLE alerts (
    id UUID PRIMARY KEY,
    version BIGINT NOT NULL DEFAULT 0,       -- Optimistic lock
    transaction_id VARCHAR(255) NOT NULL,
    tenant_id VARCHAR(255) NOT NULL,
    risk_score INTEGER NOT NULL,
    status VARCHAR(20) NOT NULL,             -- OPEN | LOCKED | RESOLVED_SAFE | RESOLVED_FRAUD
    assigned_investigator_id VARCHAR(255),
    raw_context TEXT,
    created_at TIMESTAMP NOT NULL,
    updated_at TIMESTAMP NOT NULL
);
```

### 6.2 Audit Service (PostgreSQL — `audit_db`)

```sql
CREATE TABLE audit_records (
    id UUID PRIMARY KEY,
    transaction_id VARCHAR(100) NOT NULL UNIQUE,
    user_id VARCHAR(100),
    decision VARCHAR(20) NOT NULL,            -- REVIEW | BLOCK | APPROVE
    risk_score INTEGER NOT NULL,
    full_payload TEXT,                        -- JSON: full Debezium envelope
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,          -- Bumped on upsert for queue resurfacing
    resolution_status VARCHAR(20),            -- Investigator feedback
    investigator_id VARCHAR(100),
    resolved_at TIMESTAMPTZ
);

CREATE INDEX idx_audit_transaction_id ON audit_records(transaction_id);
CREATE INDEX idx_audit_created_at ON audit_records(created_at);
CREATE INDEX idx_audit_decision ON audit_records(decision);
CREATE INDEX idx_audit_resolution_status ON audit_records(resolution_status);
CREATE INDEX idx_audit_updated_at ON audit_records(updated_at DESC);
```

### 6.3 Audit Service (Elasticsearch — `audit_records` index)

The Elasticsearch index mirrors the PostgreSQL schema with two key differences:

- The `payload` field is stored as a structured `Map<String, Object>` (parsed from the JSON string `full_payload`)
- All search queries sort by `updatedAt DESC` so updated records resurface at the top of the queue

```json
{
    "mappings": {
        "properties": {
            "id":              { "type": "keyword" },
            "transactionId":   { "type": "keyword" },
            "userId":          { "type": "keyword" },
            "decision":        { "type": "keyword" },
            "riskScore":       { "type": "integer" },
            "payload":         { "type": "object" },
            "createdAt":       { "type": "date" },
            "updatedAt":       { "type": "date" },
            "resolutionStatus":{ "type": "keyword" },
            "investigatorId":  { "type": "keyword" },
            "resolvedAt":      { "type": "date" }
        }
    }
}
```

---

## 7. Configuration Reference

### 7.1 Alert Service (`application.yml`)

```yaml
server:
  port: ${SERVER_PORT:8083}

spring:
  datasource:
    url: ${DB_URL:jdbc:postgresql://localhost:5432/alerts_db}
    username: ${DB_USERNAME:postgres}
    password: ${DB_PASSWORD:postgres}
  jpa:
    hibernate:
      ddl-auto: update
    properties:
      hibernate:
        dialect: org.hibernate.dialect.PostgreSQLDialect
  kafka:
    bootstrap-servers: ${KAFKA_BROKERS:localhost:19092}
    consumer:
      group-id: ${KAFKA_CONSUMER_GROUP:alert-service-group}
      auto-offset-reset: earliest
      key-deserializer: org.apache.kafka.common.serialization.StringDeserializer
      value-deserializer: org.apache.kafka.common.serialization.StringDeserializer
```

### 7.2 Audit Service (`application.yml`)

```yaml
server:
  port: ${SERVER_PORT:8103}

spring:
  datasource:
    url: jdbc:postgresql://${DB_HOST:postgres-audit}:${DB_PORT:5432}/${DB_NAME:audit_db}
    username: ${DB_USER:audit_admin}
    password: ${DB_PASSWORD:audit_password}
    hikari:
      maximum-pool-size: 10
      minimum-idle: 5
  jpa:
    hibernate:
      ddl-auto: none          # Managed by Flyway
  flyway:
    enabled: true
    locations: classpath:db/migration
    baseline-on-migrate: true
  kafka:
    bootstrap-servers: ${KAFKA_BOOTSTRAP_SERVERS:redpanda:29092}
  elasticsearch:
    uris: ${ELASTICSEARCH_URIS:http://localhost:9200}
```

---

## 8. Alert Lifecycle State Machine

```
        ┌──────────┐
        │   OPEN   │
        └────┬─────┘
             │ POST /alerts/{id}/lock
             │ (optimistic lock check via @Version)
             ▼
        ┌──────────┐
        │  LOCKED  │ ◀── assigned to one investigator
        └────┬─────┘
             │ POST /alerts/{id}/resolve
            ╱│
           ╱ │
          ╱  │
         ▼   ▼
  ┌──────────────┐  ┌──────────────┐
  │ RESOLVED_SAFE│  │RESOLVED_FRAUD│
  └──────────────┘  └──────────────┘
```

---

## 9. Audit Record State Transition (Upsert Semantics)

When a transaction initially receives a `REVIEW` decision and later a `BLOCK` decision arrives via CDC, the audit record is updated in-place and its `updated_at` timestamp is bumped, causing it to surface at the top of the sorted queue:

```
Time ────────────────────────────────────────────►

Event 1: txn-123 → REVIEW (risk_score: 45, created_at: T1)
    Insert: audit_records row (transaction_id = txn-123, decision = REVIEW)

Event 2: txn-123 → BLOCK  (risk_score: 82, created_at: T2)
    Upsert: update decision = BLOCK, risk_score = 82, updated_at = T2
            → record now appears at top of queue (sorted by updated_at DESC)
```

---

## 10. Key Files

### Alert Service

| File | Purpose |
|---|---|
| `domain/model/Alert.java` | JPA entity with `@Version` optimistic lock |
| `domain/model/AlertStatus.java` | Enum: `OPEN`, `LOCKED`, `RESOLVED_SAFE`, `RESOLVED_FRAUD` |
| `domain/repository/AlertRepository.java` | Spring Data JPA repository |
| `infrastructure/config/WebSocketConfig.java` | STOMP/WebSocket broker configuration |
| `infrastructure/kafka/AlertKafkaConsumer.java` | Kafka listener for `transactions.scored` |
| `service/impl/AlertServiceImpl.java` | Core business logic with WebSocket push |
| `exception/GlobalExceptionHandler.java` | Optimistic locking and business rule exception handling |

### Audit Service

| File | Purpose |
|---|---|
| `domain/model/AuditRecord.java` | PostgreSQL JPA entity with `updated_at` |
| `domain/model/AuditDocument.java` | Elasticsearch document |
| `domain/repository/AuditRecordRepository.java` | JPA repository with `findByTransactionId` |
| `domain/repository/AuditSearchRepository.java` | Elasticsearch repository |
| `service/impl/KafkaAuditConsumer.java` | Debezium CDC consumer for `outbox_events` |
| `service/parser/OutboxEventParser.java` | Debezium envelope parser |
| `service/impl/AuditServiceImpl.java` | Dual-write orchestration with upsert logic |
| `service/impl/ElasticsearchAuditSearchService.java` | Read model search and indexing |
| `service/impl/KafkaProducerServiceImpl.java` | Feedback event publisher for ML loop |
