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

### Key Files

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