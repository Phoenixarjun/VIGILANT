# Phase 17: Alert Service — Real-Time Investigator Inbox

## Overview

The **Alert Service** is a Java/Spring Boot microservice that powers the **Fraud Investigator's real-time operational inbox**. It listens to the `transactions.scored` Kafka topic for risk-scored transaction events, evaluates their severity (filtering for `REVIEW` and `CHALLENGE` outcomes), persists alert records to PostgreSQL, and pushes real-time notifications via WebSocket.

### Service Properties

| Property | Value |
|----------|-------|
| Service Name | alert-service |
| Internal Port | 8083 |
| External Port | 8084 (mapped in docker-compose) |
| Framework | Spring Boot 3.3.5 (Java 21) |
| Database | PostgreSQL (`alerts_db`) |
| Kafka Topic (consume) | `transactions.scored` |
| Consumer Group | `alert-service-group` |
| WebSocket | STOMP over SockJS (`/ws-alerts`) |
| State Machine | OPEN → LOCKED → RESOLVED_SAFE \| RESOLVED_FRAUD |
| Concurrency | Optimistic locking (`@Version`) |

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         Risk Orchestrator                                │
│  (publishes scored events after ML inference + rules evaluation)         │
└──────────────────────────┬──────────────────────────────────────────────┘
                           │
                           ▼
              ┌─────────────────────────┐
              │  Kafka: transactions.scored │
              └────────────┬────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                       Alert Service (Spring Boot)                        │
│                                                                          │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │                  AlertKafkaConsumer                              │    │
│  │  @KafkaListener(topics = "transactions.scored")                  │    │
│  │  Deserializes TransactionScoredEvent from JSON                   │    │
│  │  Filters: orchestrationResult ∈ {"REVIEW", "CHALLENGE"}          │    │
│  └───────────────────────────┬─────────────────────────────────────┘    │
│                              │                                           │
│                              ▼                                           │
│  ┌──────────────────────────────────────────────────────────────────┐   │
│  │                   AlertServiceImpl.createAlert()                  │   │
│  │  Builds Alert entity (status=OPEN)                               │   │
│  │  Persists to PostgreSQL                                          │   │
│  │  Pushes DTO via WebSocket to /topic/alerts/{tenantId}            │   │
│  └──────────────┬─────────────────────────────────┬─────────────────┘   │
│                 │                                 │                      │
│                 ▼                                 ▼                      │
│  ┌────────────────────────┐     ┌─────────────────────────────────┐     │
│  │  PostgreSQL: alerts     │     │  WebSocket Broker               │     │
│  │  Table                  │     │  /topic/alerts/{tenantId}       │     │
│  └────────────────────────┘     └──────────────┬──────────────────┘     │
└────────────────────────────────────────────────┼────────────────────────┘
                                                  │
                                                  ▼
                                    ┌────────────────────────────┐
                                    │  Next.js Frontend           │
                                    │  (STOMP WebSocket Client)   │
                                    │  - Alerts Inbox Page        │
                                    │  - AlertDetailPanel         │
                                    └────────────────────────────┘
```

---

## API Endpoints

All endpoints are served at base path `/api/v1/alerts`.

### GET /api/v1/alerts/{tenantId}/pending

List all OPEN alerts for a given tenant.

**Response `200 OK`:**
```json
[
  {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "transactionId": "txn-abc-123",
    "tenantId": "ieee",
    "riskScore": 85,
    "status": "OPEN",
    "assignedInvestigatorId": null,
    "rawContext": "{\"amount\": 12500.00, ...}",
    "createdAt": "2026-05-20T10:30:00",
    "updatedAt": "2026-05-20T10:30:00"
  }
]
```

### POST /api/v1/alerts/{alertId}/lock

Claim an OPEN alert for investigation. Requires `X-Investigator-Id` header.

**Request Headers:**
| Header | Value |
|--------|-------|
| `X-Investigator-Id` | `investigator-uuid` |

**Response `200 OK`:**
```json
{
  "id": "550e8400-...",
  "status": "LOCKED",
  "assignedInvestigatorId": "investigator-uuid",
  ...
}
```

**Error Responses:**
| Status | Condition |
|--------|-----------|
| 404 | Alert ID not found |
| 409 | Alert is not OPEN (already locked/resolved) |
| 409 | Optimistic lock failure (concurrent claim) |

### POST /api/v1/alerts/{alertId}/resolve

Resolve a LOCKED alert as fraud or safe. Requires `X-Investigator-Id` header.

**Request Headers:**
| Header | Value |
|--------|-------|
| `X-Investigator-Id` | `investigator-uuid` |

**Request Body:**
```json
{
  "investigatorId": "investigator-uuid",
  "resolution": "RESOLVED_FRAUD"
}
```

**Resolution values:** `RESOLVED_SAFE` | `RESOLVED_FRAUD`

**Response `200 OK`:**
```json
{
  "id": "550e8400-...",
  "status": "RESOLVED_FRAUD",
  "assignedInvestigatorId": "investigator-uuid",
  ...
}
```

**Error Responses:**
| Status | Condition |
|--------|-----------|
| 403 | Investigator ID does not match `assignedInvestigatorId` |
| 404 | Alert ID not found |
| 409 | Alert is not LOCKED |

### Actuator Endpoints

| Endpoint | Description |
|----------|-------------|
| `/actuator/health` | Health check |
| `/actuator/prometheus` | Prometheus metrics (scraped by Prometheus at `alert-service:8083`) |

---

## Kafka Topics

### Consumed: `transactions.scored`

The Alert Service consumes one Kafka topic:

| Property | Value |
|----------|-------|
| Topic | `transactions.scored` |
| Consumer Group | `alert-service-group` |
| Auto Offset Reset | `earliest` |
| Key Deserializer | `StringDeserializer` |
| Value Deserializer | `StringDeserializer` |
| Bootstrap Servers | `${KAFKA_BROKERS:localhost:19092}` |

### Message Format (TransactionScoredEvent)

```json
{
  "transactionId": "txn-abc-123",
  "tenantId": "ieee",
  "riskScore": 85,
  "orchestrationResult": "REVIEW",
  "rawContext": "{ \"amount\": 12500.00, \"user_id\": \"usr-456\", ... }"
}
```

### Filtering Logic

The consumer deserializes each JSON message to `TransactionScoredEvent` and evaluates `orchestrationResult`:

| Value | Action |
|-------|--------|
| `REVIEW` | Creates alert in PostgreSQL + WebSocket push |
| `CHALLENGE` | Creates alert in PostgreSQL + WebSocket push |
| `APPROVE` | Ignored (logged at DEBUG level) |
| `BLOCK` | Ignored (logged at DEBUG level) |
| Any other | Ignored (logged at DEBUG level) |

---

## Database Schema

### Table: `alerts`

Managed by Hibernate `ddl-auto: update` (no Flyway migrations).

```sql
CREATE TABLE alerts (
    id UUID PRIMARY KEY,
    version BIGINT NOT NULL DEFAULT 0,            -- @Version optimistic lock
    transaction_id VARCHAR(255) NOT NULL,
    tenant_id VARCHAR(255) NOT NULL,
    risk_score INTEGER NOT NULL,
    status VARCHAR(20) NOT NULL,                   -- OPEN | LOCKED | RESOLVED_SAFE | RESOLVED_FRAUD
    assigned_investigator_id VARCHAR(255),          -- nullable
    raw_context TEXT,                               -- nullable, JSON blob
    created_at TIMESTAMP NOT NULL,                  -- non-updatable
    updated_at TIMESTAMP NOT NULL                   -- updated on every persist/update
);
```

### Entity: `Alert`

| Field | Type | JPA Mapping |
|-------|------|-------------|
| `id` | `UUID` | `@Id`, `@GeneratedValue(strategy = GenerationType.UUID)` |
| `version` | `Long` | `@Version` (optimistic lock, starts at 0) |
| `transactionId` | `String` | `@Column(nullable = false)` |
| `tenantId` | `String` | `@Column(nullable = false)` |
| `riskScore` | `Integer` | `@Column(nullable = false)` |
| `status` | `AlertStatus` | `@Enumerated(EnumType.STRING)` |
| `assignedInvestigatorId` | `String` | nullable |
| `rawContext` | `String` | `@Column(columnDefinition = "TEXT")` |
| `createdAt` | `LocalDateTime` | `@Column(updatable = false)`, set in `@PrePersist` |
| `updatedAt` | `LocalDateTime` | Set in `@PrePersist`/`@PreUpdate` |

### Enum: `AlertStatus`

```java
public enum AlertStatus {
    OPEN,
    LOCKED,
    RESOLVED_SAFE,
    RESOLVED_FRAUD
}
```

---

## Alert Lifecycle State Machine

```
        ┌──────────┐
        │   OPEN   │  ← Initial state on creation
        └────┬─────┘
             │ POST /api/v1/alerts/{id}/lock
             │ (X-Investigator-Id header required)
             │ (optimistic lock check via @Version)
             ▼
        ┌──────────┐
        │  LOCKED  │  ← Assigned to exactly one investigator
        └────┬─────┘
             │ POST /api/v1/alerts/{id}/resolve
             │ (X-Investigator-Id must match assignedInvestigatorId)
            ╱│
           ╱ │
          ╱  │
         ▼   ▼
  ┌──────────────┐  ┌──────────────┐
  │ RESOLVED_SAFE│  │RESOLVED_FRAUD│  ← Terminal states
  └──────────────┘  └──────────────┘
```

### Business Rule Enforcement

| Transition | Validation | Error |
|------------|-----------|-------|
| `OPEN → LOCKED` | Status must be `OPEN` | `AlertConcurrencyException` (HTTP 409) |
| `LOCKED → RESOLVED_*` | Investigator must match `assignedInvestigatorId` | `UnauthorizedAlertAccessException` (HTTP 403) |
| `LOCKED → RESOLVED_*` | Status must be `LOCKED` | `AlertConcurrencyException` (HTTP 409) |

---

## Concurrency Control

### Optimistic Locking with `@Version`

The `Alert` entity uses a `@Version`-annotated `Long version` field to prevent concurrent investigators from claiming the same alert:

```
Investigator A                       Investigator B
       │                                    │
       │ POST /alerts/{id}/lock              │ POST /alerts/{id}/lock
       │ (reads version=0)                   │ (reads version=0)
       │                                    │
       ▼                                    │
  check: status == OPEN                     │
  set: status = LOCKED                      │
  set: assignedInvestigatorId = "A"        │
       │                                    ▼
       │                              check: status == OPEN
       │                              set: status = LOCKED
       │                              set: assignedInvestigatorId = "B"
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

### Exception Handling

| Exception | HTTP Status | Error Message |
|-----------|-------------|---------------|
| `AlertNotFoundException` | 404 | Alert not found with ID |
| `AlertConcurrencyException` | 409 | Business rule violation (wrong state) |
| `ObjectOptimisticLockingFailureException` | 409 | "This case was already claimed or modified by another investigator. Please refresh your view." |
| `UnauthorizedAlertAccessException` | 403 | "Investigator X is not authorized to resolve this alert." |
| `MethodArgumentNotValidException` | 400 | "Validation failed" |
| Generic `Exception` | 500 | "Internal server error" |

---

## Real-Time WebSocket

### STOMP Configuration

| Property | Value |
|----------|-------|
| WebSocket Endpoint | `/ws-alerts` |
| Broker Prefix | `/topic` |
| Application Prefix | `/app` |
| Fallback | SockJS (HTTP long-polling when WebSocket unavailable) |
| CORS | All origins allowed (`setAllowedOriginPatterns("*")`) |

### Push on Alert Creation

When `AlertServiceImpl.createAlert()` persists a new alert, it immediately broadcasts to all subscribers of the tenant-specific topic:

```java
messagingTemplate.convertAndSend("/topic/alerts/" + savedAlert.getTenantId(), responseDTO);
```

### Frontend Subscription

```typescript
const client = new StompJs.Client({
    brokerURL: 'ws://localhost:8084/ws-alerts/websocket',
});

client.onConnect = () => {
    client.subscribe('/topic/alerts/{tenantId}', (message) => {
        const alert = JSON.parse(message.body);
        // Update real-time inbox
    });
};
```

---

## Kafka Consumer Implementation

### `AlertKafkaConsumer`

```java
@Component
public class AlertKafkaConsumer {

    @KafkaListener(topics = "transactions.scored")
    public void consumeTransactionScored(String message) {
        // 1. Deserialize JSON → TransactionScoredEvent
        // 2. Check orchestrationResult ∈ {"REVIEW", "CHALLENGE"}
        // 3. Build AlertRequestDTO
        // 4. Call alertService.createAlert(requestDTO)
    }
}
```

### Deserialization Target: `TransactionScoredEvent`

```java
@JsonIgnoreProperties(ignoreUnknown = true)
public record TransactionScoredEvent(
    String transactionId,
    String tenantId,
    Integer riskScore,
    String orchestrationResult,
    String rawContext
) {}
```

---

## DTO Schema

### AlertResponseDTO (API Output)

```java
public record AlertResponseDTO(
    UUID id,
    String transactionId,
    String tenantId,
    Integer riskScore,
    AlertStatus status,
    String assignedInvestigatorId,
    String rawContext,
    LocalDateTime createdAt,
    LocalDateTime updatedAt
) {}
```

### AlertStatusUpdateDTO (Resolve Request)

```java
public record AlertStatusUpdateDTO(
    String investigatorId,
    AlertStatus resolution
) {}
```

### AlertRequestDTO (Internal Create)

```java
public record AlertRequestDTO(
    String transactionId,
    String tenantId,
    Integer riskScore,
    String rawContext
) {}
```

---

## Configuration

| Environment Variable | Default | Description |
|---------------------|---------|-------------|
| `SERVER_PORT` | `8083` | HTTP server port |
| `DB_URL` | `jdbc:postgresql://localhost:5432/alerts_db` | PostgreSQL JDBC URL |
| `DB_USERNAME` | `postgres` | Database user |
| `DB_PASSWORD` | `postgres` | Database password |
| `KAFKA_BROKERS` | `localhost:19092` | Kafka bootstrap servers |
| `KAFKA_CONSUMER_GROUP` | `alert-service-group` | Kafka consumer group |

### `application.yml`

```yaml
server:
  port: ${SERVER_PORT:8083}

spring:
  datasource:
    url: ${DB_URL:jdbc:postgresql://localhost:5432/alerts_db}
    username: ${DB_USERNAME:postgres}
    password: ${DB_PASSWORD:postgres}
    driver-class-name: org.postgresql.Driver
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

management:
  endpoints:
    web:
      exposure:
        include: "health,prometheus"
  metrics:
    tags:
      application: alert-service
```

---

## Directory Structure

```
backend/alert-service/
├── pom.xml                                    # Maven (Spring Boot 3.3.5, Java 21)
├── Dockerfile
└── src/main/java/com/vigilant/alert_service/
    ├── AlertServiceApplication.java           # @SpringBootApplication entry point
    ├── controller/
    │   ├── AlertController.java               # REST endpoints
    │   └── dto/
    │       ├── AlertRequestDTO.java           # Internal create DTO
    │       ├── AlertResponseDTO.java          # API response DTO
    │       ├── AlertStatusUpdateDTO.java      # Resolve request DTO
    │       └── KafkaTransactionEvent.java     # (Reserved/legacy)
    ├── domain/
    │   ├── model/
    │   │   ├── Alert.java                     # JPA entity with @Version
    │   │   └── AlertStatus.java               # State enum
    │   └── repository/
    │       └── AlertRepository.java           # JpaRepository<Alert, UUID>
    ├── exception/
    │   ├── AlertConcurrencyException.java
    │   ├── AlertNotFoundException.java
    │   ├── ErrorResponse.java
    │   ├── GlobalExceptionHandler.java        # @RestControllerAdvice
    │   └── UnauthorizedAlertAccessException.java
    ├── infrastructure/
    │   ├── config/
    │   │   ├── KafkaConfig.java               # @EnableKafka, basic config
    │   │   └── WebSocketConfig.java           # STOMP broker config
    │   └── kafka/
    │       ├── AlertKafkaConsumer.java        # @KafkaListener
    │       └── dto/
    │           └── TransactionScoredEvent.java # Kafka message schema
    └── service/
        ├── AlertService.java                  # Service interface
        └── impl/
            └── AlertServiceImpl.java          # Business logic + WebSocket push
```

---

## Frontend Integration

The Alert Service powers the **Investigator Alerts Page** at `/investigator/alerts`:

| Component | File | Purpose |
|-----------|------|---------|
| `AlertInbox` | `src/features/investigator/components/AlertInbox.tsx` | Real-time alert list (left panel) |
| `AlertDetailPanel` | `src/features/investigator/components/AlertDetailPanel.tsx` | Detail + lock/resolve actions (right panel) |
| `useAlertWebSocket` | `src/features/investigator/api/alert.service.ts` | STOMP WebSocket hook |

### Frontend API Integration

| Hook / Action | Endpoint | Purpose |
|---------------|----------|---------|
| `alertService.getPendingAlerts(tenantId)` | `GET /api/v1/alerts/{tenantId}/pending` | Fetch OPEN alerts |
| `alertService.lockAlert(alertId, investigatorId)` | `POST /api/v1/alerts/{alertId}/lock` | Claim an alert |
| `alertService.resolveAlert(alertId, investigatorId, resolution)` | `POST /api/v1/alerts/{alertId}/resolve` | Resolve an alert |

---

## Key Design Decisions

| Decision | Rationale |
|----------|-----------|
| **Optimistic locking** | Prevents concurrent claim conflicts without DB row-level locks |
| **STOMP over WebSocket** | Standardized messaging protocol with SockJS fallback |
| **Tenant-scoped topics** | Isolates alert notifications per tenant |
| **Filter on consumer side** | Offloads filtering to the consuming service, not Kafka |
| **Hibernate DDL auto-update** | Rapid iteration; no Flyway migration overhead for a simple schema |
| **Port 8084 external / 8083 internal** | Enables Prometheus scraping on internal port without exposing to external traffic |
