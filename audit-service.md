# Audit Service Technical Documentation & Quality Audit

## Phase 1: Domain Models, Repositories, and Infrastructure Configuration

This phase covers the core data structures and external service integrations (PostgreSQL, Elasticsearch, Kafka).

### 1. Domain Models (`com.vigilant.audit_service.domain.model`)

#### [AuditDocument.java](file:///d:/Arjuns%20Work/VIGILANT/backend/audit-service/src/main/java/com/vigilant/audit_service/domain/model/AuditDocument.java)
- **Purpose**: Represents the search-optimized document stored in Elasticsearch.
- **Details**:
    - Indexed in `audit_records`.
    - Uses `@Id` for the Elasticsearch document ID.
    - Fields: `transactionId`, `userId`, `decision`, `riskScore`, `payload` (Map), `createdAt`.
    - `payload` is stored as a `Map<String, Object>`, which allows for dynamic JSON structure indexing in ES.
- **Observations**:
    - Uses Lombok `@Builder`, `@Getter`, `@Setter`.
    - `createIndex = false` is set on the `@Document` annotation, implying index management is handled elsewhere (likely manual or via another service).

#### [AuditRecord.java](file:///d:/Arjuns%20Work/VIGILANT/backend/audit-service/src/main/java/com/vigilant/audit_service/domain/model/AuditRecord.java)
- **Purpose**: Represents the source-of-truth entity stored in PostgreSQL.
- **Details**:
    - Persisted in `audit_records` table.
    - Uses `UUID` as the primary key.
    - Fields: `transactionId` (unique), `userId`, `decision`, `riskScore`, `fullPayload` (JSON String), `createdAt`.
    - `fullPayload` uses `@JdbcTypeCode(SqlTypes.JSON)` for native PostgreSQL JSONB support.
- **Observations**:
    - Includes indexes on `transactionId` and `createdAt` for faster lookups.
    - `@PrePersist` handles automatic ID generation (`UUID.randomUUID()`) and timestamping if not provided.

---

### 2. Repositories (`com.vigilant.audit_service.domain.repository`)

#### [AuditRecordRepository.java](file:///d:/Arjuns%20Work/VIGILANT/backend/audit-service/src/main/java/com/vigilant/audit_service/domain/repository/AuditRecordRepository.java)
- **Type**: JPA Repository.
- **Capabilities**:
    - Standard CRUD operations.
    - `findByTransactionId`: Retrieves a record by its unique transaction ID.
    - `existsByTransactionId`: Checks for existence.
    - `findAllByDecisionIn`: Batch retrieval based on a list of decisions.

#### [AuditSearchRepository.java](file:///d:/Arjuns%20Work/VIGILANT/backend/audit-service/src/main/java/com/vigilant/audit_service/domain/repository/AuditSearchRepository.java)
- **Type**: Elasticsearch Repository.
- **Capabilities**:
    - `findByTransactionId`: Keyword search by transaction ID.
    - `findByDecisionInOrderByCreatedAtDesc`: Custom search using an Elasticsearch JSON query. It returns a `Page<AuditDocument>`, allowing for paginated search results filtered by decision type.
- **Anti-Pattern Note**: This repository returns `Page<AuditDocument>`. While this is standard for Spring Data, the user has flagged that the Service layer must not leak this `Page` object.

---

### 3. Infrastructure Configuration (`com.vigilant.audit_service.infrastructure.config`)

#### [AppConfig.java](file:///d:/Arjuns%20Work/VIGILANT/backend/audit-service/src/main/java/com/vigilant/audit_service/infrastructure/config/AppConfig.java)
- **Purpose**: General Spring beans configuration.
- **Configuration**:
    - Custom `ObjectMapper` bean:
        - Registers `JavaTimeModule` (essential for `Instant` serialization).
        - Disables `WRITE_DATES_AS_TIMESTAMPS` (uses ISO-8601 instead).
        - Disables `FAIL_ON_EMPTY_BEANS`.

#### [ElasticsearchConfig.java](file:///d:/Arjuns%20Work/VIGILANT/backend/audit-service/src/main/java/com/vigilant/audit_service/infrastructure/config/ElasticsearchConfig.java)
- **Purpose**: Connection settings for Elasticsearch.
- **Configuration**:
    - Extends `ElasticsearchConfiguration`.
    - Reads `spring.elasticsearch.uris` (defaults to `localhost:9200`).
    - Strips `http://` or `https://` prefixes from the URI for compatibility with the client builder.
    - **Compatibility Headers**: Adds `compatible-with=8` headers to the `Accept` and `Content-Type` fields. This is a common practice when using a newer Spring Data version with an older ES cluster (v7.17).

#### [KafkaConfig.java](file:///d:/Arjuns%20Work/VIGILANT/backend/audit-service/src/main/java/com/vigilant/audit_service/infrastructure/config/KafkaConfig.java)
- **Purpose**: Consumer configuration for the audit service.
- **Configuration**:
    - Group ID: `audit-service-group`.
    - Key/Value Deserializer: `StringDeserializer`.
    - `AUTO_OFFSET_RESET_CONFIG`: `earliest`.
    - `ENABLE_AUTO_COMMIT_CONFIG`: `true`.
- **Observations**: The consumer is set to auto-commit, which is simple but may need review if strict "at-least-once" processing is required without duplicates.

---

## Connectivity & Wiring Check

### 1. External Services Integration
- **PostgreSQL**: Connected via JDBC (Vigilant-db-audit). Tables and indexes are defined in `AuditRecord`.
- **Elasticsearch**: Connected via Spring Data Elasticsearch (Vigilant-elasticsearch). Headers are configured for v8 compatibility with v7.17 cluster.
- **Kafka**: Configured to consume from `audit-service-group`.

### 2. Runtime Status & Logs Analysis
- **Current Status**: **UNHEALTHY** (Reported by Docker).
- **Log Errors**: The service is throwing `search_phase_execution_exception: all shards failed` during search requests.
- **Root Cause Analysis (Preliminary)**:
    - The `AuditSearchRepository` and `ElasticsearchAuditSearchService` are performing queries on fields that may have mapping issues.
    - Specifically, `userId` is present in the `AuditDocument` model but missing from the actual Elasticsearch mapping observed via `curl`.
    - Sorting by `createdAt` in `getReviewQueue` may be failing if the index is in a yellow state or if the field mapping is inconsistent across shards.
    - The search logic in `ElasticsearchAuditSearchService` uses `decision` instead of `decision.keyword` for term queries, which can lead to failures on analyzed text fields.

---

## Phase 2: Services, Controllers, and Anti-Patterns Audit

This phase covers the business logic, API endpoints, and identifies specific architectural violations.

### 1. Controllers (`com.vigilant.audit_service.controller`)

#### [AuditController.java](file:///d:/Arjuns%20Work/VIGILANT/backend/audit-service/src/main/java/com/vigilant/audit_service/controller/AuditController.java)
- **Status**: **MULTIPLE ANTI-PATTERNS IDENTIFIED**.
- **Anti-Patterns**:
    - **Leaky Abstraction**: The `getReviewQueue` method uses `Pageable` in the parameters and returns `ResponseEntity<Page<AuditDocument>>`. This leaks Spring Data and Elasticsearch details to the API contract.
    - **Naked Entity**: The controller returns `AuditDocument` (the Elasticsearch entity) directly within the `Page`.
    - **Fat Controller**: Business logic for default decisions (`decisions != null ? decisions : List.of("REVIEW", "BLOCK")`) is handled in the controller.
    - **Incomplete DTO mapping**: `getAuditByTransactionId` returns an `AuditResponseDTO` which is currently incomplete.

---

### 2. Services (`com.vigilant.audit_service.service`)

#### [AuditSearchService.java](file:///d:/Arjuns%20Work/VIGILANT/backend/audit-service/src/main/java/com/vigilant/audit_service/service/AuditSearchService.java)
- **Anti-Pattern**: **Leaky Abstraction**. The interface signatures include `org.springframework.data.domain.Page` and `Pageable`. This forces the implementation to be coupled with Spring Data.

#### [AuditServiceImpl.java](file:///d:/Arjuns%20Work/VIGILANT/backend/audit-service/src/main/java/com/vigilant/audit_service/service/impl/AuditServiceImpl.java)
- **Capability**: Handles dual-write to PostgreSQL and Elasticsearch.
- **Dual-Write Verification**: Correctly implements the "No Rollback on ES Failure" rule. The call to `searchService.indexAuditRecord` is handled by an implementation that catches and logs exceptions, preventing the PostgreSQL transaction from rolling back if Elasticsearch is unavailable.
- **Logic**: Successfully handles de-duplication of audit events and provides a manual sync method.

#### [ElasticsearchAuditSearchService.java](file:///d:/Arjuns%20Work/VIGILANT/backend/audit-service/src/main/java/com/vigilant/audit_service/service/impl/ElasticsearchAuditSearchService.java)
- **Logic**: Uses `NativeQueryBuilder` for complex Elasticsearch queries.
- **Bug Identified**: Querying on `decision` instead of `decision.keyword` for term/terms queries might be causing shard failures if the mapping is not what the query expects.

---

### 3. Messaging & Parsing (`com.vigilant.audit_service.service.impl`, `com.vigilant.audit_service.service.parser`)

#### [KafkaAuditConsumer.java](file:///d:/Arjuns%20Work/VIGILANT/backend/audit-service/src/main/java/com/vigilant/audit_service/service/impl/KafkaAuditConsumer.java)
- **Role**: Listens to `vigilant.public.outbox_events` and triggers the audit process.
- **Wiring**: Correctly uses the `KafkaListenerContainerFactory` and delegates to `AuditService`.

#### [OutboxEventParser.java](file:///d:/Arjuns%20Work/VIGILANT/backend/audit-service/src/main/java/com/vigilant/audit_service/service/parser/OutboxEventParser.java)
- **Role**: Parses Debezium JSON envelopes.
- **Details**: Extracts `transactionId`, `userId` (via multiple fallback field names), `decision`, and `riskScore`. It saves the entire Debezium envelope as `fullPayload`.

---

### 4. Data Transfer Objects (`com.vigilant.audit_service.controller.dto`)

#### [AuditResponseDTO.java](file:///d:/Arjuns%20Work/VIGILANT/backend/audit-service/src/main/java/com/vigilant/audit_service/controller/dto/AuditResponseDTO.java)
- **Status**: **INCOMPLETE**.
- **Issue**: Missing `userId` and `fullPayload` fields as required by the technical task.

---

## Final Audit Summary & Action Plan

### Identified Violations:
1. **Leaky Abstraction**: `AuditSearchService` interface and `AuditController` methods use Spring Data `Page`/`Pageable`.
2. **Naked Entity**: `AuditController` returns `AuditDocument` directly.
3. **Fat Controller**: Decision defaulting logic is in the controller.
4. **Missing Data**: `AuditResponseDTO` lacks critical audit fields.
5. **Contract Inconsistency**: `GET /api/v1/audits/queue` does not yet return the specific `PaginatedResult` format requested for AG Grid.

### Proposed Fixes:
1. **Create `PaginatedResult<T>` Java Record**: To replace `Page<T>` in service interfaces.
2. **Refactor Service Interfaces**: Use primitives for pagination (page, size) instead of `Pageable`.
3. **Enhance `AuditResponseDTO`**: Include all required audit fields.
4. **Clean Controllers**: Move all criteria logic to the Service layer and return DTOs exclusively.
5. **Fix ES Queries**: Use `.keyword` fields for term queries to resolve shard failures.

---

## Status: Technical Audit Complete.
Waiting for user approval to proceed with refactoring.
