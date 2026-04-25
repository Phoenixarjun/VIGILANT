# Phase 11: Stream Aggregator - Technical Documentation

## Table of Contents

1. [Overview](#overview)
2. [Architecture](#architecture)
3. [Directory Structure](#directory-structure)
4. [Core Components](#core-components)
5. [Data Flow](#data-flow)
6. [Debezium Event Format](#debezium-event-format)
7. [Redis Data Model](#redis-data-model)
8. [Configuration](#configuration)
9. [Deployment](#deployment)
10. [Troubleshooting](#troubleshooting)

---

## Overview

The **Stream Aggregator** is a Java Spring Boot microservice that processes Change Data Capture (CDC) events from Kafka and aggregates real-time user velocity metrics in Redis. It acts as the bridge between the Risk Orchestrator's decision events and the feature store used by the Rules Engine.

### Purpose

- **Event Processing**: Consume CDC outbox events from Kafka (Debezium format)
- **Velocity Aggregation**: Track user transaction frequency in sliding windows
- **Feature Store Update**: Maintain real-time velocity counts in Redis
- **Batch Processing**: Handle high-throughput event streams efficiently

### Technology Stack

| Component | Technology |
|-----------|------------|
| Language | Java 21 |
| Framework | Spring Boot 4.0.5 |
| Communication | Kafka (Spring Kafka) |
| Data Store | Redis/Valkey (Spring Data Redis) |
| Data Structure | Redis Sorted Sets (ZSET) |
| Client | Lettuce (with connection pooling) |

### Key Principles

1. **CDC Pattern**: Process events from Debezium outbox table
2. **Sliding Window**: Time-based velocity windows (1 hour default)
3. **Batch Processing**: Process events in batches for efficiency
4. **Event Filtering**: Only process RiskDecision events
5. **Graceful Handling**: Default values for missing fields

---

## Architecture

### System Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────────────┐
│           Stream Aggregator (Spring Boot)              │
├─────────────────────────────────────────────┤
│                                              │
│  ┌──────────────────────────────────────┐      │
│  │    Kafka Consumer                   │      │
│  │  - Topic: vigilant.public.outbox    │      │
│  │  - Group: stream-aggregator-group  │      │
│  │  - Batch listener (500 msgs)      │      │
│  └──────────────────────────────────────┘      │
│                    │                            │
│                    ▼                            │
│  ┌──────────────────────────────────────┐      │
│  │    OutboxEventParser                │      │
│  │  - Parse Debezium envelope         │      │
│  │  - Extract RiskDecision events     │      │
│  │  - Convert to domain model       │      │
│  └──────────────────────────────────────┘      │
│                    │                            │
│                    ▼                            │
│  ┌──────────────────────────────────────┐      │
│  │    FeatureAggregatorService         │      │
│  │  - Process decision events         │      │
│  │  - Update user velocity            │      │
│  │  - Handle single + batch          │      │
│  └──────────────────────────────────────┘      │
│                    │                            │
│                    ▼                            │
│  ┌──────────────────────────────────────┐      │
│  │    FeatureStoreRepository           │      │
│  │  - Redis ZSET operations          │      │
│  │  - Velocity counting             │      │
│  │  - TTL management               │      │
│  └──────────────────────────────────────┘      │
│                                              │
└─────────────────────────────────────────────┘
                    │
                    ▼
        ┌───────────────────────────────────────────┐
        │        Valkey (Velocity)            │
        │        Port: 6379              │
        ├───────────────────────────────────┤
        │  Key: velocity:{user_id}           │
        │  Type: ZSET                   │
        │  Score: Unix timestamp (ms)       │
        │  Member: UUID              │
        ├───────────────────────────────────┤
        │  TTL: 3720 seconds (1hr + 1min)│
        └───────────────────────────────────┘
```

### Data Flow

```
1. Kafka Message (Debezium outbox event)
   │
   ▼
2. KafkaStreamConsumer.consumeBatch()
   │   - Receive batch of messages
   │   - Deserialize to String
   │
   ▼
3. OutboxEventParser.parseRiskEvent()
   │   - Parse JSON envelope
   │   - Check aggregate_type = "RiskDecision"
   │   - Extract payload fields
   │   - Map to RiskDecisionEvent
   │
   ▼
4. FeatureAggregatorService.processBatch()
   │   - Iterate events
   │   - Resolve userId (with default)
   │   - Resolve timestamp (with default)
   │
   ▼
5. RedisFeatureStoreRepository.updateUserVelocity()
   │   - ZADD with timestamp as score
   │   - Remove old entries (ZREMRANGEBYSCORE)
   │   - Set TTL (EXPIRE)
   │
   ▼
6. Done: Velocity updated for user
```

---

## Directory Structure

```
stream-aggregator/
├── src/
│   ├── main/
│   │   ├── java/com/vigilant/stream_aggregator/
│   │   │   ├── StreamAggregatorApplication.java    # Spring Boot entry point
│   │   │   ├── domain/
│   │   │   │   ├── model/
│   │   │   │   │   └── RiskDecisionEvent.java    # Domain model
│   │   │   │   └── repository/
│   │   │   │       └── FeatureStoreRepository.java  # Interface
│   │   │   ├── service/
│   │   │   │   ├── FeatureAggregatorService.java   # Interface
│   │   │   │   ├── impl/
│   │   │   │   │   ├── FeatureAggregatorServiceImpl.java  # Implementation
│   │   │   │   │   └── KafkaStreamConsumer.java     # Kafka listener
│   │   │   │   └── parser/
│   │   │   │       └── OutboxEventParser.java     # CDC event parser
│   │   │   └── infrastructure/
│   │   │       ├── config/
│   │   │       │   ├── AppConfig.java           # ObjectMapper config
│   │   │       │   ├── KafkaConsumerConfig.java  # Kafka factory
│   │   │       │   └── RedisConfig.java       # Lettuce pooling
│   │   │       └── repository/
│   │   │           └── RedisFeatureStoreRepositoryImpl.java  # Redis impl
│   │   └── resources/
│   │       └── application.yml              # App configuration
│   └── test/
│       └── java/.../StreamAggregatorApplicationTests.java
├── pom.xml                                          # Maven build
├── Dockerfile                                       # Container config
└── HELP.md                                         # Spring Boot help
```

### File Purposes

| File | Purpose |
|------|---------|
| `StreamAggregatorApplication.java` | Spring Boot entry point |
| `RiskDecisionEvent.java` | Domain model for decision events |
| `FeatureStoreRepository.java` | Repository interface |
| `FeatureAggregatorService.java` | Service interface |
| `FeatureAggregatorServiceImpl.java` | Main aggregation logic |
| `KafkaStreamConsumer.java` | Kafka batch listener |
| `OutboxEventParser.java` | Debezium event parser |
| `RedisFeatureStoreRepositoryImpl.java` | Redis ZSET implementation |
| `KafkaConsumerConfig.java` | Kafka consumer factory |
| `RedisConfig.java` | Lettuce connection pooling |
| `AppConfig.java` | ObjectMapper configuration |

---

## Core Components

### 1. Domain Model: RiskDecisionEvent

**File**: `domain/model/RiskDecisionEvent.java`

```java
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RiskDecisionEvent {

    private String transactionId;
    private String userId;
    private String decision;
    private int riskScore;
    private Instant timestamp;
    private String fullPayload;
}
```

#### Field Definitions

| Field | Type | Description |
|-------|------|-------------|
| `transactionId` | String | Unique transaction identifier from aggregate_id |
| `userId` | String | User identifier (defaults to CUST-DEFAULT) |
| `decision` | String | Risk decision (APPROVE/DENY/REVIEW) |
| `riskScore` | int | Calculated risk score (0-100) |
| `timestamp` | Instant | Event timestamp (defaults to now) |
| `fullPayload` | String | Original JSON for audit |

---

### 2. Service Interface: FeatureAggregatorService

**File**: `service/FeatureAggregatorService.java`

```java
public interface FeatureAggregatorService {

    void processDecisionEvent(RiskDecisionEvent event);

    void processBatch(List<RiskDecisionEvent> events);
}
```

---

### 3. Service Implementation: FeatureAggregatorServiceImpl

**File**: `service/impl/FeatureAggregatorServiceImpl.java`

```java
@Service
@RequiredArgsConstructor
@Slf4j
public class FeatureAggregatorServiceImpl implements FeatureAggregatorService {

    private static final long WINDOW_SECONDS = 3600L;

    private final FeatureStoreRepository featureStoreRepository;

    @Override
    public void processDecisionEvent(RiskDecisionEvent event) {
        if (event == null) {
            return;
        }

        String userId = resolveUserId(event);
        Instant timestamp = resolveTimestamp(event);

        featureStoreRepository.updateUserVelocity(userId, timestamp);
        featureStoreRepository.setVelocityExpiration(userId, WINDOW_SECONDS + 60);

        log.info("Updated velocity for user: {} at {} (decision: {})", userId, timestamp, event.getDecision());
    }

    @Override
    public void processBatch(List<RiskDecisionEvent> events) {
        if (events == null || events.isEmpty()) {
            return;
        }

        log.info("Processing batch of {} events", events.size());

        int count = 0;
        for (RiskDecisionEvent event : events) {
            if (event != null) {
                String userId = resolveUserId(event);
                Instant timestamp = resolveTimestamp(event);

                featureStoreRepository.updateUserVelocity(userId, timestamp);
                featureStoreRepository.setVelocityExpiration(userId, WINDOW_SECONDS + 60);
                count++;
            }
        }

        log.info("Updated velocity for {} events in batch", count);
    }

    private String resolveUserId(RiskDecisionEvent event) {
        String userId = event.getUserId();
        if (userId == null || userId.isBlank()) {
            return "CUST-DEFAULT";
        }
        return userId;
    }

    private Instant resolveTimestamp(RiskDecisionEvent event) {
        return event.getTimestamp() != null ? event.getTimestamp() : Instant.now();
    }
}
```

### Key Design Decisions

1. **Window Size**: 3600 seconds (1 hour) + 60s buffer = 3720s TTL
2. **Default User**: Empty/missing userId defaults to "CUST-DEFAULT"
3. **Default Timestamp**: Missing timestamp defaults to current time
4. **Graceful Null Handling**: Null events are skipped silently

---

### 4. Kafka Consumer: KafkaStreamConsumer

**File**: `service/impl/KafkaStreamConsumer.java`

```java
@Component
@RequiredArgsConstructor
@Slf4j
public class KafkaStreamConsumer {

    private final OutboxEventParser eventParser;
    private final FeatureAggregatorService aggregatorService;

    @KafkaListener(
            topics = "vigilant.public.outbox_events",
            groupId = "stream-aggregator-group",
            containerFactory = "batchKafkaListenerContainerFactory"
    )
    public void consumeBatch(List<String> messages) {
        if (messages == null || messages.isEmpty()) {
            return;
        }

        log.info("Received batch of {} messages", messages.size());

        List<RiskDecisionEvent> events = messages.stream()
                .map(message -> {
                    Optional<RiskDecisionEvent> parsed = eventParser.parseRiskEvent(message);
                    if (parsed.isEmpty()) {
                        log.info("Event could not be parsed, first 200 chars: {}", 
                            message.length() > 200 ? message.substring(0, 200) : message);
                    }
                    return parsed;
                })
                .flatMap(Optional::stream)
                .toList();

        log.info("Parsed {} events from batch", events.size());

        if (!events.isEmpty()) {
            aggregatorService.processBatch(events);
        }
    }
}
```

### Key Configuration

| Setting | Value | Description |
|---------|-------|-------------|
| Topic | `vigilant.public.outbox_events` | Debezium outbox table |
| Group ID | `stream-aggregator-group` | Consumer group name |
| Batch Size | 500 | max.poll.records |
| Ack Mode | MANUAL_IMMEDIATE | Manual acknowledgment |
| Concurrency | 12 | Consumer threads |

---

### 5. Event Parser: OutboxEventParser

**File**: `service/parser/OutboxEventParser.java`

```java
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
    private static final String FIELD_USER_ID = "user_id";
    private static final String FIELD_TIMESTAMP = "timestamp";
    private static final String DEFAULT_USER_ID = "CUST-DEFAULT";

    private final ObjectMapper objectMapper;

    public Optional<RiskDecisionEvent> parseRiskEvent(String message) {
        try {
            JsonNode root = objectMapper.readTree(message);
            JsonNode after = root.path(FIELD_AFTER);

            if (after.isMissingNode()) {
                log.warn("Missing 'after' field in Debezium envelope, skipping");
                return Optional.empty();
            }

            String aggregateType = after.path(FIELD_AGGREGATE_TYPE).asText();
            if (!AGGREGATE_TYPE_RISK_DECISION.equals(aggregateType)) {
                log.info("Ignoring non-RiskDecision event: {}", aggregateType);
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

            String userId = payload.path(FIELD_USER_ID).asText(DEFAULT_USER_ID);
            if (userId.isBlank()) {
                userId = DEFAULT_USER_ID;
            }

            Instant timestamp = parseTimestamp(payload.path(FIELD_TIMESTAMP));

            String fullPayload = objectMapper.writeValueAsString(root);

            log.info("Parsed event: decision={}, userId={}", decision, userId);

            return Optional.of(RiskDecisionEvent.builder()
                    .transactionId(transactionId)
                    .userId(userId)
                    .decision(decision)
                    .riskScore(riskScore)
                    .timestamp(timestamp)
                    .fullPayload(fullPayload)
                    .build());

        } catch (Exception e) {
            log.error("Failed to parse outbox event: {}", e.getMessage(), e);
            return Optional.empty();
        }
    }

    private Instant parseTimestamp(JsonNode timestampNode) {
        if (timestampNode.isMissingNode() || timestampNode.isNull()) {
            return Instant.now();
        }

        if (timestampNode.isNumber()) {
            return Instant.ofEpochMilli(timestampNode.asLong());
        }

        try {
            return Instant.parse(timestampNode.asText());
        } catch (Exception e) {
            log.warn("Failed to parse timestamp: {}, using current time", timestampNode.asText());
            return Instant.now();
        }
    }
}
```

### Parsing Logic

```
JSON Message
    │
    ▼
1. Parse root as JsonNode
    │
    ▼
2. Extract "after" field
    │   - Must exist, otherwise skip
    │
    ▼
3. Check "aggregate_type"
    │   - Must be "RiskDecision"
    │   - Other types are ignored
    │
    ▼
4. Extract "aggregate_id" as transactionId
    │   - Must not be blank
    │
    ▼
5. Parse "payload" JSON
    │   - Extract decision, risk_score, user_id, timestamp
    │
    ▼
6. Build RiskDecisionEvent
    │   - Apply defaults for missing fields
    │
    ▼
7. Return Optional containing event
```

---

### 6. Repository Interface: FeatureStoreRepository

**File**: `domain/repository/FeatureStoreRepository.java`

```java
public interface FeatureStoreRepository {

    void updateUserVelocity(String userId, Instant timestamp);

    long getUserVelocityCount(String userId, Instant windowStart);

    void setVelocityExpiration(String userId, long ttlSeconds);
}
```

---

### 7. Redis Implementation: RedisFeatureStoreRepositoryImpl

**File**: `infrastructure/repository/RedisFeatureStoreRepositoryImpl.java`

```java
@Repository
@RequiredArgsConstructor
@Slf4j
public class RedisFeatureStoreRepositoryImpl implements FeatureStoreRepository {

    private final RedisTemplate<String, String> redisTemplate;

    private static final String VELOCITY_KEY_PREFIX = "velocity:";
    private static final long WINDOW_SECONDS = 3600L;

    @Override
    public void updateUserVelocity(String userId, Instant timestamp) {
        String key = VELOCITY_KEY_PREFIX + userId;
        long score = timestamp.toEpochMilli();
        String member = UUID.randomUUID().toString();

        ZSetOperations<String, String> zSetOps = redisTemplate.opsForZSet();
        zSetOps.add(key, member, score);

        long windowStart = Instant.now().minusSeconds(WINDOW_SECONDS).toEpochMilli();
        zSetOps.removeRangeByScore(key, Double.NEGATIVE_INFINITY, windowStart);

        log.trace("Updated velocity for user {} with score {}", userId, score);
    }

    @Override
    public long getUserVelocityCount(String userId, Instant windowStart) {
        String key = VELOCITY_KEY_PREFIX + userId;
        long windowStartMs = windowStart.toEpochMilli();

        Long count = redisTemplate.opsForZSet().count(key, windowStartMs, Double.MAX_VALUE);
        return count != null ? count : 0L;
    }

    @Override
    public void setVelocityExpiration(String userId, long ttlSeconds) {
        String key = VELOCITY_KEY_PREFIX + userId;
        redisTemplate.expire(key, ttlSeconds, TimeUnit.SECONDS);
    }
}
```

### Redis Operations

| Operation | Command | Description |
|-----------|---------|-------------|
| Add | ZADD | Add member with timestamp as score |
| Cleanup | ZREMRANGEBYSCORE | Remove entries outside window |
| Count | ZCOUNT | Get count within score range |
| Expire | EXPIRE | Set TTL on key |

---

### 8. Kafka Consumer Configuration

**File**: `infrastructure/config/KafkaConsumerConfig.java`

```java
@Configuration
public class KafkaConsumerConfig {

    @Value("${spring.kafka.bootstrap-servers}")
    private String bootstrapServers;

    @Bean
    public ConsumerFactory<String, String> consumerFactory() {
        Map<String, Object> props = new HashMap<>();
        props.put(ConsumerConfig.BOOTSTRAP_SERVERS_CONFIG, bootstrapServers);
        props.put(ConsumerConfig.GROUP_ID_CONFIG, "stream-aggregator-group");
        props.put(ConsumerConfig.KEY_DESERIALIZER_CLASS_CONFIG, StringDeserializer.class);
        props.put(ConsumerConfig.VALUE_DESERIALIZER_CLASS_CONFIG, StringDeserializer.class);
        props.put(ConsumerConfig.AUTO_OFFSET_RESET_CONFIG, "earliest");
        props.put(ConsumerConfig.ENABLE_AUTO_COMMIT_CONFIG, false);
        props.put(ConsumerConfig.MAX_POLL_RECORDS_CONFIG, 500);
        props.put(ConsumerConfig.FETCH_MIN_BYTES_CONFIG, 1);
        props.put(ConsumerConfig.FETCH_MAX_WAIT_MS_CONFIG, 100);
        return new DefaultKafkaConsumerFactory<>(props);
    }

    @Bean
    public ConcurrentKafkaListenerContainerFactory<String, String> batchKafkaListenerContainerFactory() {
        ConcurrentKafkaListenerContainerFactory<String, String> factory =
                new ConcurrentKafkaListenerContainerFactory<>();
        factory.setConsumerFactory(consumerFactory());
        factory.setBatchListener(true);
        factory.setConcurrency(12);
        factory.getContainerProperties().setAckMode(ContainerProperties.AckMode.MANUAL_IMMEDIATE);
        return factory;
    }
}
```

### Kafka Configuration Details

| Property | Value | Description |
|----------|-------|-------------|
| BOOTSTRAP_SERVERS | ${KAFKA_BOOTSTRAP_SERVERS} | Kafka broker address |
| GROUP_ID | stream-aggregator-group | Consumer group |
| AUTO_OFFSET_RESET | earliest | Start from beginning if no offset |
| ENABLE_AUTO_COMMIT | false | Manual commit mode |
| MAX_POLL_RECORDS | 500 | Batch size |
| FETCH_MIN_BYTES | 1 | Min bytes per fetch |
| FETCH_MAX_WAIT_MS | 100 | Max wait time |
| CONCURRENCY | 12 | Parallel consumers |

---

### 9. Redis Configuration: RedisConfig

**File**: `infrastructure/config/RedisConfig.java`

```java
@Configuration
public class RedisConfig {

    @Value("${spring.data.redis.host:valkey-velocity}")
    private String host;

    @Value("${spring.data.redis.port:6379}")
    private int port;

    @Bean(destroyMethod = "shutdown")
    public ClientResources clientResources() {
        return DefaultClientResources.create();
    }

    @Bean
    public LettuceConnectionFactory redisConnectionFactory(ClientResources clientResources) {
        RedisURI redisUri = RedisURI.builder()
                .withHost(host)
                .withPort(port)
                .build();

        GenericObjectPoolConfig<StatefulConnection<?, ?>> poolConfig = new GenericObjectPoolConfig<>();
        poolConfig.setMaxTotal(128);
        poolConfig.setMaxIdle(64);
        poolConfig.setMinIdle(16);
        poolConfig.setMaxWait(Duration.ofMillis(2000));

        LettuceClientConfiguration clientConfig = LettucePoolingClientConfiguration.builder()
                .poolConfig(poolConfig)
                .commandTimeout(Duration.ofMillis(1000))
                .clientResources(clientResources)
                .clientOptions(ClientOptions.builder()
                        .autoReconnect(true)
                        .build())
                .build();

        RedisStandaloneConfiguration serverConfig = new RedisStandaloneConfiguration(host, port);

        return new LettuceConnectionFactory(serverConfig, clientConfig);
    }

    @Bean
    public RedisTemplate<String, String> redisTemplate(LettuceConnectionFactory connectionFactory) {
        RedisTemplate<String, String> template = new RedisTemplate<>();
        template.setConnectionFactory(connectionFactory);
        template.setKeySerializer(new StringRedisSerializer());
        template.setValueSerializer(new StringRedisSerializer());
        template.setHashKeySerializer(new StringRedisSerializer());
        template.setHashValueSerializer(new StringRedisSerializer());
        template.afterPropertiesSet();
        return template;
    }
}
```

### Lettuce Connection Pool

| Property | Value | Description |
|----------|-------|-------------|
| Max Total | 128 | Maximum connections |
| Max Idle | 64 | Idle connections |
| Min Idle | 16 | Minimum idle |
| Max Wait | 2000ms | Connection wait timeout |
| Command Timeout | 1000ms | Operation timeout |
| Auto Reconnect | true | Reconnect on failure |

---

## Data Flow

### Complete Event Processing Flow

```
┌─────────────────────────────────────────────────────┐
│         Kafka Message (JSON)                    │
├─────────────────────────────────────────────────────┤
│                                              │
│ {
│   "after": {
│     "aggregate_type": "RiskDecision",
│     "aggregate_id": "TX-12345",
│     "payload": "{\"decision\":\"APPROVE\",\"risk_score\":25,\"user_id\":\"U-123\"}"
│   }
│ }
│                                              │
└─────────────────────────────────────────────────────┘
                    │
                    ▼
┌─────────────────────────────────────────────────────┐
│     KafkaStreamConsumer.consumeBatch()           │
├─────────────────────────────���─���─────────────────────┤
│  - Receive List<String> from Kafka            │
│  - Max 500 messages per batch               │
│  - 12 concurrent consumer threads           │
│                                              │
└─────────────────────────────────────────────────────┘
                    │
                    ▼
┌─────────────────────────────────────────────────────┐
│       OutboxEventParser.parseRiskEvent()         │
├─────────────────────────────────────────────────────┤
│  1. Parse JSON to JsonNode                    │
│  2. Extract "after" field                   │
│  3. Check aggregate_type = "RiskDecision"   │
│  4. Extract aggregate_id → transactionId  │
│  5. Parse payload JSON                       │
│  6. Extract: decision, risk_score,          │
│              user_id, timestamp              │
│  7. Build RiskDecisionEvent                  │
│                                              │
└─────────────────────────────────────────────────────┘
                    │
                    ▼
┌─────────────────────────────────────────────────────┐
│   FeatureAggregatorServiceImpl.processBatch()  │
├─────────────────────────────────────────────────────┤
│  - Iterate all parsed events                   │
│  - Resolve userId (default: "CUST-DEFAULT") │
│  - Resolve timestamp (default: now)          │
│  - Call repository for each event            │
│                                              │
└─────────────────────────────────────────────────────┘
                    │
                    ▼
┌─────────────────────────────────────────────────────┐
│  RedisFeatureStoreRepositoryImpl.updateUserVelocity() │
├─────────────────────────────────────────────────────┤
│  1. ZADD key with timestamp as score         │
│     - Key: velocity:{userId}                 │
│     - Member: UUID (random)                  │
│     - Score: timestamp (epoch ms)            │
│                                              │
│  2. ZREMRANGEBYSCORE to cleanup old entries │
│     - Remove scores < (now - 3600s)          │
│     - Creates sliding window                │
│                                              │
│  3. EXPIRE to set TTL                        │
│     - TTL: 3720 seconds (1hr + 1min)       │
│     - Ensures key cleanup                     │
│                                              │
└─────────────────────────────────────────────────────┘
                    │
                    ▼
┌─────────────────────────────────────────────────────┐
│              Done: Velocity Updated               │
├─────────────────────────────────────────────────────┤
│  Redis now contains user velocity events     │
│  within the 1-hour sliding window             │
│                                              │
│  Rules Engine can query count with:           │
│  ZCOUNT velocity:U-123 (now-3600000) +inf   │
│                                              │
└─────────────────────────────────────────────────────┘
```

### Event Processing Sequence

```
1. Kafka → Batch of N messages
         │
         ▼
2. Parse → Filter RiskDecision events (M events, M ≤ N)
         │
         ▼
3. For each event in M:
         │
         ├── Resolve userId
         │   │
         ├── Resolve timestamp
         │   │
         ├── ZADD to Redis
         │   │
         ├── ZREMRANGEBYSCORE
         │   │
         └── EXPIRE (once after batch)
         │
         ▼
4. Complete: M velocity updates in Redis
```

---

## Debezium Event Format

### Outbox Table Structure

The stream aggregator consumes events from the Debezium outbox table:

```sql
CREATE TABLE outbox_events (
    id UUID PRIMARY KEY,
    aggregate_type VARCHAR(255) NOT NULL,
    aggregate_id VARCHAR(255) NOT NULL,
    payload TEXT NOT NULL,
    metadata JSONB,
    created_at TIMESTAMP DEFAULT NOW()
);
```

### Debezium Envelope Format

```json
{
  "before": null,
  "after": {
    "aggregate_type": "RiskDecision",
    "aggregate_id": "TX-abc123def456",
    "payload": "{\"decision\":\"APPROVE\",\"risk_score\":35,\"user_id\":\"U-98765\",\"timestamp\":1713571200000}"
  },
  "op": "c",
  "ts_ms": 1713571200123,
  "source": {
    "version": "2.4.0.Final",
    "connector": "postgresql",
    "name": "vigilant",
    "ts_ms": 1713571200000,
    "snapshot": "false",
    "db": "vigilant",
    "table": "outbox_events"
  }
}
```

### Field Descriptions

| Field | Type | Description |
|-------|------|-------------|
| `before` | object | Row state before change (null for inserts) |
| `after` | object | Row state after change |
| `after.aggregate_type` | string | Event type (e.g., "RiskDecision") |
| `after.aggregate_id` | string | Aggregate identifier (transaction ID) |
| `after.payload` | string | JSON payload with event data |
| `op` | string | Operation: c=create, u=update, d=delete |
| `ts_ms` | number | Event timestamp (milliseconds) |

### Payload Fields

The `payload` field contains event-specific data:

| Field | Type | Description |
|-------|------|-------------|
| `decision` | string | APPROVE, DENY, or REVIEW |
| `risk_score` | number | Risk score (0-100) |
| `user_id` | string | User identifier |
| `timestamp` | number | Event timestamp (epoch ms) |

### Example Events

**Approved Transaction:**
```json
{
  "after": {
    "aggregate_type": "RiskDecision",
    "aggregate_id": "TX-1001",
    "payload": "{\"decision\":\"APPROVE\",\"risk_score\":25,\"user_id\":\"U-12345\",\"timestamp\":1713571200000}"
  }
}
```

**Denied Transaction:**
```json
{
  "after": {
    "aggregate_type": "RiskDecision",
    "aggregate_id": "TX-1002",
    "payload": "{\"decision\":\"DENY\",\"risk_score\":95,\"user_id\":\"U-12345\",\"timestamp\":1713571300000}"
  }
}
```

---

## Redis Data Model

### Key Structure

| Key Pattern | Type | Score | Member | TTL |
|------------|------|-------|--------|-----|
| `velocity:{userId}` | ZSET | timestamp (ms) | UUID | ~3720s |

### Key Format

```
Key: velocity:U-12345
Type: ZSET (Sorted Set)
```

### Data Storage

```
velocity:U-12345
├── Member: a1b2c3d4-e5f6-7890-abcd-ef1234567890
│   └── Score: 1713571200000  (2024-04-20 00:00:00 UTC)
├── Member: b2c3d4e5-f6a7-8901-bcde-f12345678901
│   └── Score: 1713574800000  (2024-04-20 01:00:00 UTC)
├── Member: c3d4e5f6-a7b8-9012-cdef-123456789012
│   └── Score: 1713578400000  (2024-04-20 02:00:00 UTC)
...
```

### Sliding Window Logic

```
Current time: 1713582000000 (2024-04-20 03:00:00 UTC)
Window: 3600 seconds (1 hour)

Entries with scores >= (1713582000000 - 3600000) = 1713578400000
Are within the sliding window

Entries with scores < 1713578400000
Are outside the window and will be removed
```

### Queries

**Count events in window:**
```java
ZCOUNT velocity:U-12345 (now - 3600000) +inf
```

**Get all events in window:**
```java
ZRANGEBYSCORE velocity:U-12345 (now - 3600000) +inf
```

**Get count with exact window start:**
```java
ZCOUNT velocity:U-12345 1713578400000 +inf
```

---

## Configuration

### Application Properties

**File**: `src/main/resources/application.yml`

```yaml
spring:
  application:
    name: stream-aggregator
  kafka:
    bootstrap-servers: ${KAFKA_BOOTSTRAP_SERVERS:redpanda:29092}
  data:
    redis:
      host: ${REDIS_HOST:valkey-velocity}
      port: ${REDIS_PORT:6379}

server:
  port: ${SERVER_PORT:8104}

management:
  endpoints:
    web:
      exposure:
        include: health,info
  endpoint:
    health:
      show-details: when-authorized

logging:
  level:
    com.vigilant.stream_aggregator: DEBUG
    org.springframework.kafka: WARN
    org.springframework.data.redis: DEBUG
```

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `KAFKA_BOOTSTRAP_SERVERS` | redpanda:29092 | Kafka broker address |
| `REDIS_HOST` | valkey-velocity | Redis host |
| `REDIS_PORT` | 6379 | Redis port |
| `SERVER_PORT` | 8104 | HTTP server port |

### Maven Dependencies

**File**: `pom.xml`

```xml
<dependencies>
    <!-- Spring Boot -->
    <dependency>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-actuator</artifactId>
    </dependency>
    <dependency>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-data-redis</artifactId>
    </dependency>
    <dependency>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-kafka</artifactId>
    </dependency>
    <dependency>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-webmvc</artifactId>
    </dependency>
    
    <!-- Jackson -->
    <dependency>
        <groupId>com.fasterxml.jackson.datatype</groupId>
        <artifactId>jackson-datatype-jsr310</artifactId>
    </dependency>
    
    <!-- Connection Pool -->
    <dependency>
        <groupId>org.apache.commons</groupId>
        <artifactId>commons-pool2</artifactId>
    </dependency>
    
    <!-- Lombok -->
    <dependency>
        <groupId>org.projectlombok</groupId>
        <artifactId>lombok</artifactId>
        <optional>true</optional>
    </dependency>
</dependencies>
```

---

## Deployment

### Docker

**Dockerfile**:

```dockerfile
FROM eclipse-temurin:21-jdk-alpine AS builder

WORKDIR /app

RUN apk add --no-cache maven

COPY pom.xml .
RUN mvn dependency:go-offline -B || true

COPY src ./src
RUN mvn package -DskipTests -B

FROM eclipse-temurin:21-jre-alpine

WORKDIR /app

RUN addgroup -g 1000 appgroup && \
    adduser -u 1000 -G appgroup -D appuser

COPY --from=builder /app/target/*.jar app.jar

RUN chown -R appuser:appgroup /app

USER appuser

EXPOSE 8104

ENTRYPOINT ["java", "-jar", "app.jar"]
```

### Build and Run

```bash
# Build
cd backend/stream-aggregator
mvn clean package -DskipTests

# Run locally
java -jar target/stream-aggregator-0.0.1-SNAPSHOT.jar
```

### Docker Compose

```yaml
stream-aggregator:
  build:
    context: ../backend/stream-aggregator
    dockerfile: Dockerfile
  container_name: vigilant-stream-aggregator
  ports:
    - "8104:8104"
  environment:
    - SERVER_PORT=8104
    - SPRING_PROFILES_ACTIVE=local
    - KAFKA_BOOTSTRAP_SERVERS=vigilant-redpanda:29092
    - REDIS_HOST=vigilant-valkey-velocity
    - REDIS_PORT=6379
  depends_on:
    redpanda:
      condition: service_started
    valkey-velocity:
      condition: service_started
  healthcheck:
    test: ["CMD-SHELL", "curl -f http://localhost:8104/actuator/health || exit 1"]
    interval: 30s
    timeout: 10s
    retries: 3
```

### Health Check

```bash
curl http://localhost:8104/actuator/health

# Expected response:
{
  "status": "UP",
  "components": {
    "kafka": { "status": "UP" },
    "redis": { "status": "UP" }
  }
}
```

---

## Troubleshooting

### Common Issues

| Issue | Cause | Solution |
|-------|-------|----------|
| No events processed | Wrong Kafka topic | Verify topic name: vigilant.public.outbox_events |
| Events skipped | Wrong aggregate_type | Only RiskDecision events are processed |
| Redis connection fails | Redis not running | Check Valkey container is running |
| High latency | Slow Kafka batch | Check max.poll.records setting |
| Memory issues | Connection pool too large | Tune Lettuce pool size |
| Consumer lag | Slow processing | Increase concurrency |

### Debug Logging

**Enable debug logging:**

```yaml
logging:
  level:
    com.vigilant.stream_aggregator: DEBUG
    org.springframework.kafka: DEBUG
    org.springframework.data.redis: DEBUG
```

### Monitoring Commands

**Check Kafka consumer lag:**

```bash
# Using kafka-consumer-groups.sh
kafka-consumer-groups.sh --bootstrap-server redpanda:29092 \
    --group stream-aggregator-group --describe
```

**Check Redis keys:**

```bash
# Connect to Redis
redis-cli -h valkey-velocity -p 6379

# List velocity keys
KEYS velocity:*

# Check specific user velocity
ZRANGE velocity:U-12345 0 -1 WITHSCORES

# Check TTL
TTL velocity:U-12345
```

### Kafka Topics

```bash
# List topics
kafka-topics.sh --bootstrap-server redpanda:29092 --list

# Describe outbox events topic
kafka-topics.sh --bootstrap-server redpanda:29092 \
    --topic vigilant.public.outbox_events --describe
```

### Performance Tuning

| Setting | Default | Adjustment |
|---------|---------|-------------|
| Kafka concurrency | 12 | Increase for higher throughput |
| max.poll.records | 500 | Increase for larger batches |
| Redis pool maxTotal | 128 | Increase for more connections |
| fetch.min.bytes | 1 | Increase to reduce network calls |
| fetch.max.wait.ms | 100 | Increase to batch fetches |

---

## Security Considerations

- **Internal Network**: Service assumes trusted network
- **Input Validation**: JSON parsed with Jackon
- **Connection Timeouts**: Prevents hanging operations
- **No Secrets in Code**: All config via environment variables
- **Run as Non-Root**: Docker runs as appuser

---

## Performance Characteristics

### Latency

| Operation | Typical Latency |
|-----------|----------------|
| Kafka batch receive | 10-50ms |
| JSON parsing | 1-5ms per event |
| Redis ZADD | 1-3ms |
| ZREMRANGEBYSCORE | 1-5ms |
| Total per event | 5-15ms |

### Throughput

| Metric | Value |
|--------|-------|
| Events per batch | 500 |
| Concurrent consumers | 12 |
| Estimated throughput | ~10,000 events/second |

### Memory

| Component | Usage |
|-----------|-------|
| Lettuce pool | 128 max connections |
| Heap per instance | ~256MB |
| Redis keys per user | ~100 bytes per entry |

---

## Integration Points

### Upstream

| Service | Source | Format |
|---------|--------|--------|
| Risk Orchestrator | PostgreSQL (outbox table) | Debezium CDC |

### Downstream

| Service | Target | Query Method |
|--------|--------|-------------|
| Rules Engine | Redis | gRPC (Velocity Service) |

### Docker Compose Integration

```
┌─────────────────────────────────────────────────────┐
│             Docker Compose Stack                   │
├─────────────────────────────────────────────────────┤
│                                              │
│  redpanda (Kafka)          stream-aggregator     │
│  Port: 29092              Port: 8104          │
│  Topic: outbox_events ───► (consumes)            │
│                                              │
│  valkey-velocity          stream-aggregator     │
│  Port: 6379              (writes velocity)     │
│                                              │
│  rules-engine            valkey-velocity         │
│  Port: 50052            (reads velocity) ─────► │
│                                              │
└─────────────────────────────────────────────────────┘
```

---

## Appendix: Example RiskDecisionEvent JSON

### Complete Input to Parser

```json
{
  "before": null,
  "after": {
    "aggregate_type": "RiskDecision",
    "aggregate_id": "TX-20240420-001",
    "payload": "{\"decision\":\"APPROVE\",\"risk_score\":42,\"user_id\":\"U-54231\",\"timestamp\":1713582000000}"
  },
  "op": "c",
  "ts_ms": 1713582000123,
  "source": {
    "version": "2.4.0.Final",
    "connector": "postgresql",
    "name": "vigilant",
    "ts_ms": 1713582000000,
    "snapshot": "false",
    "db": "vigilant",
    "schema": "public",
    "table": "outbox_events",
    "lsn": 12345678,
    "xmin": null
  }
}
```

### Parsed RiskDecisionEvent

```java
RiskDecisionEvent(
    transactionId: "TX-20240420-001",
    userId: "U-54231",
    decision: "APPROVE",
    riskScore: 42,
    timestamp: 2024-04-20T03:00:00Z,
    fullPayload: "{\"before\":null,\"after\":{...},...}"
)
```

### Redis Entry After Processing

```
Key: velocity:U-54231
Members:
├── "f47ac10b-58cc-4372-a567-0e02b2c3d4e5"  Score: 1713582000000
TTL: 3720 seconds
```