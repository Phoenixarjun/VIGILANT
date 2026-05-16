# Phase 10: Audit Service Refactoring — Security, Containers & SOLID

## Overview

This phase implements critical architectural updates to the **Audit Service** following FAANG-tier standards:

1. **Security Boundary Enforcement**: Remove redundant security from audit-service (delegated to API Gateway)
2. **Container Optimization**: FAANG-tier multi-stage Dockerfile with layer caching
3. **SOLID Refactoring**: Extract JSON parsing into dedicated component
4. **Bug Fix**: Add missing ObjectMapper singleton bean

### Purpose

- **Security**: Audit service sits behind API Gateway — must not handle its own security
- **Performance**: Multi-stage Docker build with dependency layer caching
- **Maintainability**: Single Responsibility Principle (SRP) for Kafka consumer
- **Reliability**: Fix ObjectMapper bean missing error causing service startup failure

---

## Architecture

### Service Overview

| Property | Value |
|----------|-------|
| Service Name | audit-service |
| Port | 8103 |
| Framework | Spring Boot 4.0.5 (Java 21) |
| Database | PostgreSQL (vigilant-db-audit) |
| Event Source | Kafka (vigilant-redpanda) |
| CDC | Debezium |

### Event-Driven CDC Pipeline

```
┌─────────────────────┐    CDC    ┌──────────────────┐    Kafka    ┌─────────────────┐
│ postgres-orchestrator │ ───────► │ outbox_events  │ ──────────► │ vigilant-redpanda│
│  (Saga Manager)      │ Debezium │  (Source Table) │   Topic     │   (Broker)    │
└─────────────────────┘          └──────────────────┘            └──────┬────────┘
                                                                      │
                                                                      │ @KafkaListener
                                                                      ▼
┌─────────────────────┐    JDBC     ┌──────────────────┐    Flyway    ┌─────────────────┐
│ postgres-audit   │ ◄───────── │ AuditService   │ ◄────────── │ audit_records │
│ (Target DB)     │           │ (Java)       │            │ (Table)     │
└─────────────────┘           └──────────────────┘            └─────────────────┘
```

---

## Security Purge

### Problem

The Audit Service had its own Spring Security configuration (`SecurityConfig.java`) and `spring-boot-starter-security` dependency. This violated the security boundary pattern where the **API Gateway** is the singular security boundary.

### Solution

1. **Deleted**: `backend/audit-service/src/main/java/com/vigilant/audit_service/infrastructure/security/`
2. **Removed** from `pom.xml`:
```xml
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-security</artifactId>
</dependency>
```

### API Gateway Configuration

Updated `api-gateway/src/main/resources/application.yml`:

```yaml
- id: audit-service
  uri: ${AUDIT_SERVICE_URL:http://audit-service:8103}
  predicates:
    - Path=/api/v1/audits/**
  metadata:
    response-timeout: 5000
    connect-timeout: 2000
  filters:
    - name: RequestRateLimiter
      args:
        redis-rate-limiter.replenishRate: ${RATE_LIMIT_REPLENISH_RATE:50}
        redis-rate-limiter.burstCapacity: ${RATE_LIMIT_BURST_CAPACITY:100}
        redis-rate-limiter.requestedTokens: 1
    - AddRequestHeader=X-Gateway, VIGILANT-API-Gateway
    - AddResponseHeader=X-Gateway-Version, ${gateway.version:1.0.0}
```

**Route Path**: Changed from `/api/v1/audit/**` to `/api/v1/audits/**` (plural)

**Port**: Changed from `8084` to `8103`

---

## FAANG-Tier Containerization

### Multi-Stage Dockerfile

**File:** `backend/audit-service/Dockerfile`

```dockerfile
# ============================================================
# Stage 1: Builder - Dependency Resolution & Package
# ============================================================
FROM eclipse-temurin:21-jdk-alpine AS builder

WORKDIR /app

# Install Maven
RUN apk add --no-cache maven

# Copy pom.xml first for dependency layer caching
COPY pom.xml .

# Download dependencies offline
RUN mvn dependency:go-offline -B || true

# Copy source and build
COPY src ./src
RUN mvn package -DskipTests -B

# ============================================================
# Stage 2: Runner - Alpine JRE (Non-root)
# ============================================================
FROM eclipse-temurin:21-jre-alpine

WORKDIR /app

# Create non-root user
RUN addgroup -g 1000 appgroup && \
    adduser -u 1000 -G appgroup -D appuser

# Copy JAR from builder
COPY --from=builder /app/target/*.jar app.jar

# Set ownership
RUN chown -R appuser:appgroup /app

USER appuser

EXPOSE 8103

ENTRYPOINT ["java", "-jar", "app.jar"]
```

### Key Optimizations

| Feature | Implementation |
|---------|----------------|
| **Layer Caching** | pom.xml copied first, dependencies downloaded before source |
| **Multi-Stage** | Builder (JDK) → Runner (JRE only) |
| **Non-Root User** | `appuser` (UID 1000) |
| **Minimal Image** | eclipse-temurin:21-jre-alpine (~150MB) |

### .dockerignore

**File:** `backend/audit-service/.dockerignore`

```gitignore
#VIGILANT .dockerignore - FAANG-tier optimization

# Git
.git
.gitignore

# Maven Build Artifacts
target/
.mvn/
mvnw
mvnw.cmd

# IDE
*.iml
.idea/
.vscode/
*.class
*.log

# OS
.DS_Store
Thumbs.db

# Test & Docs
*Test.java
*.md
HELP.md
```

---

## SOLID Refactoring

### Problem

The `KafkaAuditConsumer` had tightly coupled JSON parsing logic within the `@KafkaListener` method. This violated **Single Responsibility Principle (SRP)**.

### Solution

Extracted JSON parsing into dedicated components:

1. **`OutboxEventParser.java`** — Handles Debezium CDC envelope parsing
2. **`RiskDecisionEvent.java`** — DTO for parsed events
3. **`KafkaAuditConsumer.java`** — Delegates to parser

### New File: OutboxEventParser.java

**File:** `src/main/java/com/vigilant/audit_service/service/parser/OutboxEventParser.java`

```java
package com.vigilant.audit_service.service.parser;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.util.Optional;

@Component
@RequiredArgsConstructor
@Slf4j
public class OutboxEventParser {

    private static final String AGGREGATE_TYPE_RISK_DECISION = "RiskDecision";
    private static final String FIELD_AFTER = "after";
    private static final String FIELD_AGGREGATE_TYPE = "aggregate_type";
    private static final String FIELD_AGGREGATE_ID = "aggregate_id";
    private static final String FIELD_PAYLOAD = "payload";
    private static final String FIELD_DECISION = "decision";
    private static final String FIELD_RISK_SCORE = "risk_score";

    private final ObjectMapper objectMapper;

    public Optional<RiskDecisionEvent> parseRiskEvent(String message) {
        try {
            JsonNode root = objectMapper.readTree(message);
            JsonNode after = root.path(FIELD_AFTER);

            if (after.isMissingNode()) {
                log.debug("Missing 'after' field in Debezium envelope");
                return Optional.empty();
            }

            String aggregateType = after.path(FIELD_AGGREGATE_TYPE).asText();
            if (!AGGREGATE_TYPE_RISK_DECISION.equals(aggregateType)) {
                log.debug("Ignoring non-RiskDecision event: {}", aggregateType);
                return Optional.empty();
            }

            String transactionId = after.path(FIELD_AGGREGATE_ID).asText();
            String payloadJson = after.path(FIELD_PAYLOAD).asText();

            if (transactionId.isBlank() || payloadJson.isBlank()) {
                log.warn("Missing transactionId or payload in event");
                return Optional.empty();
            }

            JsonNode payload = objectMapper.readTree(payloadJson);
            String decision = payload.path(FIELD_DECISION).asText("UNKNOWN");
            int riskScore = payload.path(FIELD_RISK_SCORE).asInt(0);

            String fullPayload = objectMapper.writeValueAsString(root);

            return Optional.of(new RiskDecisionEvent(
                    transactionId,
                    decision,
                    riskScore,
                    fullPayload
            ));

        } catch (Exception e) {
            log.error("Failed to parse outbox event: {}", e.getMessage(), e);
            return Optional.empty();
        }
    }
}
```

### New File: RiskDecisionEvent.java

**File:** `src/main/java/com/vigilant/audit_service/service/parser/RiskDecisionEvent.java`

```java
package com.vigilant.audit_service.service.parser;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RiskDecisionEvent {

    private String transactionId;
    private String decision;
    private int riskScore;
    private String fullPayload;
}
```

### Refactored: KafkaAuditConsumer.java

**File:** `src/main/java/com/vigilant/audit_service/service/impl/KafkaAuditConsumer.java`

```java
package com.vigilant.audit_service.service.impl;

import com.vigilant.audit_service.service.AuditService;
import com.vigilant.audit_service.service.parser.OutboxEventParser;
import com.vigilant.audit_service.service.parser.RiskDecisionEvent;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

import java.util.Optional;

@Component
@RequiredArgsConstructor
@Slf4j
public class KafkaAuditConsumer {

    private final AuditService auditService;
    private final OutboxEventParser eventParser;

    @KafkaListener(
            topics = "vigilant.public.outbox_events",
            groupId = "audit-service-group",
            containerFactory = "kafkaListenerContainerFactory"
    )
    public void consumeOutboxEvent(String message) {
        Optional<RiskDecisionEvent> eventOpt = eventParser.parseRiskEvent(message);

        eventOpt.ifPresent(event -> {
            log.debug("Processing RiskDecision event for transaction: {}", event.getTransactionId());
            auditService.processAuditEvent(
                    event.getTransactionId(),
                    event.getDecision(),
                    event.getRiskScore(),
                    event.getFullPayload()
            );
        });
    }
}
```

### Design Benefits

| Principle | Implementation |
|-----------|---------------|
| **Single Responsibility** | `OutboxEventParser` only parses JSON, doesn't consume |
| **Dependency Inversion** | Consumer depends on `OutboxEventParser` interface, not implementation |
| **Open/Closed** | Parser can be extended for new event types without modifying consumer |

---

## ObjectMapper Bean Fix

### Problem

Service failed to start with error:
```
UnsatisfiedDependencyException: Error creating bean with name 'outboxEventParser'
No qualifying bean of type 'com.fasterxml.jackson.databind.ObjectMapper' available
```

### Solution

Created `AppConfig.java` with singleton `ObjectMapper` bean:

**File:** `src/main/java/com/vigilant/audit_service/infrastructure/config/AppConfig.java`

```java
package com.vigilant.audit_service.infrastructure.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class AppConfig {

    @Bean
    public ObjectMapper objectMapper() {
        ObjectMapper mapper = new ObjectMapper();
        
        mapper.registerModule(new JavaTimeModule());
        
        mapper.disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS);
        mapper.disable(SerializationFeature.FAIL_ON_EMPTY_BEANS);
        
        return mapper;
    }
}
```

### pom.xml Dependency

Added `jackson-datatype-jsr310` for JavaTimeModule:

```xml
<dependency>
    <groupId>com.fasterxml.jackson.datatype</groupId>
    <artifactId>jackson-datatype-jsr310</artifactId>
</dependency>
```

---

## SRE Diagnostic: CDC Pipeline Debugging

### The Incident

| Component | Status |
|-----------|--------|
| Source (outbox_events) | 4,296 rows |
| Debezium Connector | RUNNING |
| Redpanda Topic | EXISTS |
| Audit Service | **FAILED TO START** |
| Target (audit_records) | 0 rows |

### Root Causes Found

1. **Security**: Audit service tried to configure its own security (Phase 10 fix)
2. **Bean Missing**: ObjectMapper not defined (Post-refactoring bug)

---

## Docker Compose Configuration

### audit-service Block

**File:** `infra/docker.compose.yml`

```yaml
audit-service:
  build:
    context: ../backend/audit-service
    dockerfile: Dockerfile
  container_name: vigilant-audit-service
  ports:
    - "8103:8103"
  environment:
    - SERVER_PORT=8103
    - SPRING_PROFILES_ACTIVE=local
    - DB_HOST=vigilant-db-audit
    - DB_PORT=5432
    - DB_NAME=audit_db
    - DB_USER=audit_admin
    - DB_PASSWORD=audit_password
    - KAFKA_BOOTSTRAP_SERVERS=vigilant-redpanda:29092
  depends_on:
    postgres-audit:
      condition: service_healthy
    redpanda:
      condition: service_started
```

---

## Verification Commands

### 1. Check Debezium Connector Status

```bash
curl -s http://localhost:8083/connectors/outbox-connector/status
```

Expected: `"state": "RUNNING"`

### 2. Check Redpanda Topic

```bash
docker exec vigilant-redpanda rpk topic list | grep outbox
```

### 3. Check Audit Service Logs

```bash
docker logs vigilant-audit-service --tail 100 | grep -iE "error|exception|warn|fail"
```

### 4. Check Target Database

```bash
docker exec vigilant-db-audit psql -U audit_admin -d audit_db -c "SELECT COUNT(*) FROM audit_records;"
```

### 5. Rebuild and Restart

```bash
docker compose build audit-service
docker compose up -d audit-service
```

---

## Phase Completion

### Summary of Changes

| Task | Status | Files Changed |
|------|--------|--------------|
| Security Purge | ✅ Complete | Deleted `infrastructure/security/`, `pom.xml` |
| API Gateway Fix | ✅ Complete | `application.yml` (route + port) |
| Dockerfile Multi-Stage | ✅ Complete | `Dockerfile`, `.dockerignore` |
| SOLID Refactor | ✅ Complete | `OutboxEventParser`, `RiskDecisionEvent`, `KafkaAuditConsumer` |
| ObjectMapper Fix | ✅ Complete | `AppConfig.java`, `pom.xml` |

---

## Fraud Investigator REST API

The audit service exposes a REST API that powers the **Fraud Investigator Dashboard** (`/investigator/` in the frontend). These endpoints are consumed by the Next.js frontend via the API Gateway.

### Endpoints

#### GET /api/v1/audits/queue

Returns a paginated review queue of transactions needing investigator attention (decisions: `REVIEW`, `BLOCK`).

**Query Parameters:** `page` (default: 0), `size` (default: 20)

**Response:** `PaginatedResult<AuditResponseDTO>`
```json
{
  "content": [
    {
      "transactionId": "txn-abc-123",
      "userId": "user-456",
      "decision": "REVIEW",
      "riskScore": 87,
      "fullPayload": "{...}",
      "createdAt": "2026-05-15T10:00:00Z",
      "resolutionStatus": null,
      "investigatorId": null,
      "resolvedAt": null
    }
  ],
  "totalElements": 142,
  "totalPages": 8,
  "page": 0,
  "size": 20
}
```

#### GET /api/v1/audits/stats

Returns investigator dashboard statistics.

**Response:** `InvestigatorStatsDTO`
```json
{
  "pendingReviews": 142,
  "blocksToday": 37
}
```

- `pendingReviews`: Count of records with `decision == REVIEW` (requires attention)
- `blocksToday`: Count of records with `decision == BLOCK` since midnight UTC

#### GET /api/v1/audits/{id}

Returns the full audit record for a specific transaction ID.

**Response:** `AuditResponseDTO` (same shape as queue items) or `404`

#### POST /api/v1/audits/{transactionId}/feedback

Submits investigator feedback on a transaction, triggering the ML feedback loop.

**Request:**
```json
{
  "status": "CONFIRM_FRAUD",
  "investigatorId": "user-abc-123"
}
```

**Status values:** `CONFIRM_FRAUD` | `MARK_SAFE`

**Behavior:**
1. Updates `audit_records` with `resolution_status`, `investigator_id`, `resolved_at`
2. Re-indexes the updated record to Elasticsearch
3. Publishes a `FeedbackEvent` to the `fraud.feedback` Kafka topic

---

## Feedback Loop (Kafka Producer)

The audit service acts as the **bridge between investigator actions and the ML retraining pipeline** via Kafka.

### FeedbackEvent (Domain Model)

```java
public record FeedbackEvent(
    String transactionId,
    Integer originalScore,
    String newLabel,       // "fraud" | "safe"
    String investigatorId,
    Instant timestamp
) {}
```

### KafkaProducerService

The `KafkaProducerServiceImpl` publishes feedback events to the `fraud.feedback` topic using `KafkaTemplate<String, Object>`:

- **Key:** `transactionId` (ensures ordering per transaction)
- **Value:** `FeedbackEvent` serialized as JSON via Spring Kafka's `JsonSerializer`
- **Async publish:** Returns `CompletableFuture` for non-blocking delivery
- **Callbacks:** Logs success (with offset) or failure on completion

### KafkaProducerConfig

```yaml
Producer:
  key.serializer: StringSerializer
  value.serializer: JsonSerializer
  ADD_TYPE_INFO_HEADERS: false  # Prevents Jackson Instant/LocalDate serialization issues
```

### Feedback Pipeline Flow

```
Investigator UI ──► Audit Service ──► Kafka (fraud.feedback) ──► Feedback Service ──► training_dataset table
     │                     │
     │                     └── Updates audit_records (resolution)
     │
     └── Also consumed by MLOps Service for drift monitoring
```

The downstream **Feedback Service** (Phase 15) consumes `fraud.feedback` events and persists them as labeled `TrainingDataset` records for future model retraining.

---

## Dual-Write: PostgreSQL + Elasticsearch (CQRS)

The audit service implements a **CQRS (Command Query Responsibility Segregation)** pattern:

### Write Model (PostgreSQL)

| Table | `audit_records` | |
|-------|-----------------|---|
| `id` | UUID | Primary key |
| `transaction_id` | VARCHAR(100) | Unique, indexed |
| `user_id` | VARCHAR(100) | Extracted from payload |
| `decision` | VARCHAR(20) | ALLOW / REVIEW / BLOCK |
| `risk_score` | INTEGER | ML risk score (0-100) |
| `full_payload` | JSONB/TEXT | Complete Debezium envelope |
| `created_at` | TIMESTAMP | Immutable |
| `resolution_status` | VARCHAR(20) | Set by investigator: CONFIRM_FRAUD / MARK_SAFE |
| `investigator_id` | VARCHAR(100) | Who resolved it |
| `resolved_at` | TIMESTAMP | When resolved |

### Read Model (Elasticsearch)

The `AuditDocument` is indexed into the `audit_records` Elasticsearch index with:

- **Keyword fields** for exact matching: `transactionId`, `userId`, `decision`, `resolutionStatus`, `investigatorId`
- **Object field** for flexible payload querying: `payload` (parsed JSON)
- **Date field** for time-range queries: `createdAt`, `resolvedAt`
- **Integer field** for range queries: `riskScore`

### Dual-Write Flow

1. `AuditServiceImpl.processAuditEvent()` persists to PostgreSQL
2. `ElasticsearchAuditSearchService.indexAuditRecord()` indexes to Elasticsearch
3. On feedback submission, both stores are updated atomically (transactional DB write + ES re-index)
4. Manual sync available via `POST /api/v1/audits/sync` (re-indexes all REVIEW/BLOCK records)

### Search Capabilities

The `ElasticsearchAuditSearchService` supports advanced search via the native Elasticsearch query builder:

- **Wildcard search** on `transactionId` (case-insensitive)
- **Term match** on `userId`
- **Terms match** on `decision.keyword` (`decision` is analyzed, `.keyword` is exact)
- **Range queries** on `riskScore` and `createdAt`
- **Sort** by `createdAt DESC`

---

## User ID Extraction

The `OutboxEventParser` has been enhanced to extract `userId` from the risk decision payload. It tries multiple common field names:

```java
String userId = payload.path("user_id").asText("");
if (userId.isBlank()) userId = payload.path("userId").asText("");
if (userId.isBlank()) userId = payload.path("customer_id").asText("");
if (userId.isBlank()) userId = payload.path("customer").asText("");
if (userId.isBlank()) userId = payload.path("user").asText("UNKNOWN");
```

This extracted `userId` is:
- Stored in the `audit_records.user_id` column
- Indexed in Elasticsearch for investigator search
- Used by the `syncElasticsearch()` method to recover missing userIds from existing records
- Consumed by the Graph Service for Neo4j node creation

---

## Fraud Investigator Integration

The audit service is the primary backend for the **Fraud Investigator** role in the frontend:

### Frontend Pages

| Route | Page | Data Source |
|-------|------|-------------|
| `/investigator` | Command Center | `GET /api/v1/audits/stats` |
| `/investigator/queue` | Review Queue | `GET /api/v1/audits/queue` |
| `/investigator/queue/[id]` | Transaction Detail | `GET /api/v1/audits/{id}` + Graph Service |

### Frontend Feature Module

The `features/investigator/` module includes:

| Service | Endpoint | Purpose |
|---------|----------|---------|
| `stats.service.ts` | `GET /api/v1/audits/stats` | Pending reviews & blocks today |
| `queue.service.ts` | `GET /api/v1/audits/queue` | Paginated review list |
| `queue.service.ts` | `GET /api/v1/audits/{id}` | Transaction detail |
| `graph.service.ts` | `GET /api/v1/graph/user/{id}` | Neo4j fraud ring graph (via Graph Service) |

### Role-Based Access

Pages under `/investigator/` are protected:
- Allowed roles: `INVESTIGATOR`, `ADMIN`
- Unauthorized users are redirected to the home page

---

## Updated Directory Structure

```
backend/audit-service/
├── pom.xml                              # Removed security, added JSR310
├── Dockerfile                          # Multi-stage build
├── .dockerignore                      # Build exclusions
├── src/main/java/com/vigilant/audit_service/
│   ├── AuditServiceApplication.java
│   ├── controller/
│   │   ├── AuditController.java        # REST API for investigator
│   │   └── dto/
│   │       ├── AuditResponseDTO.java   # Response DTO
│   │       ├── FeedbackRequestDTO.java # Feedback request
│   │       ├── InvestigatorStatsDTO.java # Stats DTO
│   │       └── PaginatedResult.java    # Generic paginated response
│   ├── domain/
│   │   ├── model/
│   │   │   ├── AuditRecord.java        # JPA entity (PostgreSQL)
│   │   │   ├── AuditDocument.java      # Elasticsearch document
│   │   │   └── FeedbackEvent.java      # Kafka event model
│   │   └── repository/
│   │       ├── AuditRecordRepository.java  # JPA repository
│   │       └── AuditSearchRepository.java  # ES repository
│   ├── infrastructure/
│   │   └── config/
│   │       ├── AppConfig.java          # ObjectMapper singleton
│   │       ├── ElasticsearchConfig.java # ES client config
│   │       ├── KafkaConfig.java        # Kafka consumer config
│   │       └── KafkaProducerConfig.java # Kafka producer config
│   └── service/
│       ├── AuditService.java           # Business logic interface
│       ├── AuditSearchService.java     # Search interface + criteria
│       ├── KafkaProducerService.java   # Kafka producer interface
│       ├── impl/
│       │   ├── AuditServiceImpl.java   # Core business logic + feedback
│       │   ├── ElasticsearchAuditSearchService.java # ES search/query
│       │   ├── KafkaAuditConsumer.java # Debezium event consumer
│       │   └── KafkaProducerServiceImpl.java # Feedback publisher
│       └── parser/
│           ├── OutboxEventParser.java  # CDC envelope parser (+ userId extraction)
│           └── RiskDecisionEvent.java  # Parsed event DTO
└── src/main/resources/
    └── application.yml
```

backend/audit-service/
├── pom.xml                              # Removed security, added JSR310
├── Dockerfile                          # Multi-stage build
├── .dockerignore                      # Build exclusions
├── src/main/java/.../
│   ├── infrastructure/
│   │   └── config/
│   │       ├── AppConfig.java         # ObjectMapper singleton (NEW)
│   │       └── KafkaConfig.java       # Existing
│   ├── service/
│   │   ├── impl/
│   │   │   ├── KafkaAuditConsumer.java # Refactored
│   │   │   └── AuditServiceImpl.java # Business logic
│   │   └── parser/
│   │       ├── OutboxEventParser.java # NEW (SOLID)
│   │       └── RiskDecisionEvent.java  # NEW (DTO)
└── src/main/resources/
    └── application.yml
```

---

**Phase 10 Refactored. Security boundaries restored, containers optimized, and SOLID principles enforced.**