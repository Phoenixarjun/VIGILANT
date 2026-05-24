# Phase 19: Observability & Analytics — Distributed Tracing, Metrics & CDC Pipeline

## Overview

The Observability & Analytics layer of VIGILANT comprises three integrated subsystems:

1. **Observability Mesh** — OpenTelemetry/Zipkin distributed tracing across Go, Python, and Java services, plus Prometheus metrics exposition and Grafana dashboards with port isolation.
2. **Change Data Capture (CDC) Pipeline** — PostgreSQL logical replication → Debezium → Redpanda Kafka → ClickHouse Kafka Engine → Materialized View → `analytics_transactions` MergeTree table.
3. **Go Analytics Service** — REST API serving aggregated platform metrics and risk trends from ClickHouse.

---

## 1. Observability Mesh

### Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         Observability Mesh                               │
│                                                                          │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐               │
│  │  Go       │  │  Python  │  │  Java    │  │  Java    │               │
│  │  Services │  │  Services│  │  (Boot)  │  │  (Boot)  │               │
│  │           │  │          │  │          │  │          │               │
│  │  /metrics │  │  /metrics│  │Actuator  │  │Actuator  │               │
│  │  (prom)   │  │  (prom)  │  │/prometh. │  │/prometh. │               │
│  └─────┬─────┘  └─────┬────┘  └────┬─────┘  └────┬─────┘               │
│        │              │            │              │                     │
│        ▼              ▼            ▼              ▼                     │
│  ┌────────────────────────────────────────────────────────────────┐    │
│  │                    Prometheus (:9090)                           │    │
│  │  scrape_interval: 15s — all services, all /metrics endpoints   │    │
│  └────────────────────────────┬───────────────────────────────────┘    │
│                               │                                         │
│                               ▼                                         │
│  ┌────────────────────────────────────────────────────────────────┐    │
│  │  Grafana (:5000 ext → :3000 int)                               │    │
│  │  Port-isolated dashboards per service                          │    │
│  └────────────────────────────────────────────────────────────────┘    │
│                                                                          │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐                              │
│  │  Go Zipkin│  │Python    │  │Java Zipkin│                              │
│  │  HTTP     │  │Zipkin    │  │Spring     │                              │
│  │  Reporter │  │Exporter  │  │Sleuth     │                              │
│  └─────┬─────┘  └─────┬────┘  └────┬─────┘                              │
│        │              │            │                                     │
│        ▼              ▼            ▼                                     │
│  ┌────────────────────────────────────────────────────────────────┐    │
│  │                    Zipkin (:9411)                               │    │
│  │  Distributed trace aggregation and querying                    │    │
│  └────────────────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────────────────┘
```

### 1.1 Prometheus Metrics Exposition

Every service in the VIGILANT platform exposes a Prometheus metrics endpoint. The `infra/prometheus/prometheus.yml` configures scraping with a 15-second interval.

#### Metrics Endpoints by Service Type

| Language | Framework | Metrics Path | Example Services |
|----------|-----------|-------------|-----------------|
| **Go** | Native `promhttp` | `/metrics` | analytics-service, graph-service, ingestion-service, risk-orchestrator, rules-service, simulation-service, velocity-service |
| **Python** | `prometheus-fastapi-instrumentator` | `/metrics` | ai-service, feature-service, ml-inference-service, mlops-service |
| **Java** | Spring Boot Actuator | `/actuator/prometheus` | api-gateway, alert-service, audit-service, feedback-service, stream-aggregator, user-auth-service |

#### Prometheus Scrape Configuration

```yaml
global:
  scrape_interval: 15s

scrape_configs:
  - job_name: 'prometheus'
    static_configs:
      - targets: ['localhost:9090']

  - job_name: 'api-gateway'
    metrics_path: '/actuator/prometheus'
    static_configs:
      - targets: ['api-gateway:8081']

  - job_name: 'alert-service'
    metrics_path: '/actuator/prometheus'
    static_configs:
      - targets: ['alert-service:8083']

  - job_name: 'audit-service'
    metrics_path: '/actuator/prometheus'
    static_configs:
      - targets: ['audit-service:8103']

  - job_name: 'feedback-service'
    metrics_path: '/actuator/prometheus'
    static_configs:
      - targets: ['feedback-service:8105']

  - job_name: 'stream-aggregator'
    metrics_path: '/actuator/prometheus'
    static_configs:
      - targets: ['stream-aggregator:8104']

  - job_name: 'user-auth-service'
    metrics_path: '/actuator/prometheus'
    static_configs:
      - targets: ['user-auth-service:8101']

  - job_name: 'analytics-service'
    static_configs:
      - targets: ['analytics-service:8108']

  - job_name: 'graph-service'
    static_configs:
      - targets: ['graph-service:8085']

  - job_name: 'ingestion-service'
    static_configs:
      - targets: ['ingestion-service:8087']

  - job_name: 'risk-orchestrator'
    static_configs:
      - targets: ['risk-orchestrator:8090']

  - job_name: 'rules-service'
    static_configs:
      - targets: ['rules-service:8091']

  - job_name: 'simulation-service'
    static_configs:
      - targets: ['simulation-service:8082']

  - job_name: 'velocity-service'
    static_configs:
      - targets: ['velocity-service:8092']

  - job_name: 'ai-service'
    static_configs:
      - targets: ['ai-service:8107']

  - job_name: 'feature-service'
    static_configs:
      - targets: ['feature-service:8102']

  - job_name: 'ml-inference-service'
    static_configs:
      - targets: ['ml-inference-service:8000']

  - job_name: 'mlops-service'
    static_configs:
      - targets: ['mlops-service:8106']
```

### 1.2 Grafana Port Isolation

Grafana runs in the docker-compose with an external port of **5000** mapping to internal port **3000**:

```yaml
grafana:
  image: grafana/grafana:latest
  container_name: vigilant-grafana
  ports:
    - "5000:3000"
  volumes:
    - grafana_data:/var/lib/grafana
  depends_on:
    - prometheus
```

This isolates the Grafana UI from the Next.js frontend (port 3000), allowing both to run simultaneously without port conflicts.

### 1.3 Zipkin Distributed Tracing

#### Zipkin Service

```yaml
zipkin:
  image: openzipkin/zipkin:latest
  container_name: vigilant-zipkin
  ports:
    - "9411:9411"
```

#### Tracing Instrumentation by Service

| Service | Language | Instrumentation | Configuration |
|---------|----------|----------------|---------------|
| **analytics-service** | Go | OpenTelemetry SDK | Via `go.opentelemetry.io/otel` dependencies |
| **ai-service** | Python | OpenTelemetry FastAPI + ZipkinExporter | Conditional on `ZIPKIN_URL` env var |
| **alert-service** | Java | Micrometer Tracing (via Spring Boot Actuator) | Implicit via Spring Boot 3.3.5 |

**Python (ai-service) tracing setup:**
```python
zipkin_url = os.getenv("ZIPKIN_URL")
if zipkin_url:
    from opentelemetry.exporter.zipkin.json import ZipkinExporter
    resource = Resource(attributes={"service.name": "ai-service"})
    provider = TracerProvider(resource=resource)
    zipkin_exporter = ZipkinExporter(endpoint=zipkin_url)
    provider.add_span_processor(BatchSpanProcessor(zipkin_exporter))
    trace.set_tracer_provider(provider)
    FastAPIInstrumentor.instrument_app(app)
```

---

## 2. Change Data Capture (CDC) Pipeline

### End-to-End Data Flow

```
┌────────────────────────────────────────────────────────────────────────────┐
│                         CDC Pipeline                                        │
│                                                                             │
│  PostgreSQL: audit_db                                                       │
│    └── Table: public.audit_records                                          │
│           │  (WAL-level logical replication)                                │
│           │                                                                 │
│           ▼ Debezium PostgreSQL Connector                                  │
│    ┌──────────────────────────────────────┐                                │
│    │  Connector: audit-connector           │                                │
│    │  Class: PostgresConnector             │                                │
│    │  Plugin: pgoutput                     │                                │
│    │  Slot: audit_slot                     │                                │
│    │  Topic prefix: vigilant               │                                │
│    │  DB: host=postgres-audit,             │                                │
│    │      port=5432,                       │                                │
│    │      db=audit_db,                     │                                │
│    │      user=audit_admin                 │                                │
│    │  Table: public.audit_records          │                                │
│    └──────────────────┬───────────────────┘                                │
│                       │                                                     │
│                       ▼                                                     │
│    Redpanda Kafka Topic: vigilant.public.audit_records                      │
│                       │                                                     │
│                       ▼                                                     │
│    ClickHouse Kafka Engine Table: kafka_audit_records                       │
│    ┌─────────────────────────────────────────────────────┐                 │
│    │  Engine = Kafka                                     │                 │
│    │  kafka_broker_list = 'redpanda:29092'               │                 │
│    │  kafka_topic_list = 'vigilant.public.audit_records' │                 │
│    │  kafka_group_name = 'clickhouse-audit-consumer'    │                 │
│    │  kafka_format = 'JSONEachRow'                      │                 │
│    │  kafka_num_consumers = 1                           │                 │
│    └──────────────────────┬──────────────────────────────┘                 │
│                           │                                                 │
│                           ▼                                                 │
│    ClickHouse Materialized View: mv_audit_to_analytics                     │
│    ┌─────────────────────────────────────────────────────┐                 │
│    │  SELECT                                             │                 │
│    │    after.transaction_id AS transaction_id,          │                 │
│    │    JSONExtractString(full_payload, 'user_id')      │                 │
│    │      AS user_id,                                   │                 │
│    │    JSONExtractString(full_payload, 'tenant_id')    │                 │
│    │      AS tenant_id,                                 │                 │
│    │    JSONExtractFloat(full_payload, 'amount')        │                 │
│    │      AS amount,                                    │                 │
│    │    JSONExtractString(full_payload, 'currency')     │                 │
│    │      AS currency,                                  │                 │
│    │    after.decision AS decision,                     │                 │
│    │    toUInt8(after.risk_score) AS risk_score,        │                 │
│    │    parseDateTimeBestEffort(after.created_at)       │                 │
│    │      AS timestamp                                  │                 │
│    │  FROM kafka_audit_records                          │                 │
│    └──────────────────────┬──────────────────────────────┘                 │
│                           │                                                 │
│                           ▼                                                 │
│    ClickHouse Analytics Table: analytics_transactions                      │
│    ┌─────────────────────────────────────────────────────┐                 │
│    │  ENGINE = MergeTree()                               │                 │
│    │  ORDER BY (tenant_id, timestamp)                    │                 │
│    │  Columns: transaction_id, user_id, tenant_id,       │                 │
│    │           amount, currency, decision, risk_score,    │                 │
│    │           timestamp                                  │                 │
│    └──────────────────────┬──────────────────────────────┘                 │
│                           │                                                 │
│                           ▼                                                 │
│    Go Analytics Service (:8108)                                            │
│    ┌─────────────────────────────────────────────────────┐                 │
│    │  GET /api/v1/analytics/overview                     │                 │
│    │    → count(), sum(decision='BLOCK'), sumIf(amount)  │                 │
│    │                                                     │                 │
│    │  GET /api/v1/analytics/trends                       │                 │
│    │    → toStartOfHour(timestamp), decision,            │                 │
│    │      count(), sum(amount)                           │                 │
│    └─────────────────────────────────────────────────────┘                 │
└────────────────────────────────────────────────────────────────────────────┘
```

### 2.1 CDC Connector Registration

#### `audit-connector` (Monitors `audit_records`)

Registered via `infra/scripts/setup_cdc.sh`:

```bash
curl -X POST http://localhost:8083/connectors -H "Content-Type: application/json" -d '{
  "name": "audit-connector",
  "config": {
    "connector.class": "io.debezium.connector.postgresql.PostgresConnector",
    "database.hostname": "postgres-audit",
    "database.port": "5432",
    "database.user": "audit_admin",
    "database.password": "audit_password",
    "database.dbname": "audit_db",
    "table.include.list": "public.audit_records",
    "plugin.name": "pgoutput",
    "topic.prefix": "vigilant",
    "slot.name": "audit_slot",
    "key.converter": "org.apache.kafka.connect.json.JsonConverter",
    "key.converter.schemas.enable": "false",
    "value.converter": "org.apache.kafka.connect.json.JsonConverter",
    "value.converter.schemas.enable": "false"
  }
}'
```

#### `outbox-connector` (Monitors `outbox_events`)

Registered via `infra/scripts/register_connector.sh`:

| Parameter | Value |
|-----------|-------|
| Connector Name | `outbox-connector` |
| Source DB | `postgres-orchestrator:5432` |
| DB User | `saga_admin` |
| DB Password | `saga_password` |
| DB Name | `saga_db` |
| Monitored Table | `public.outbox_events` |
| Topic Prefix | `vigilant` |
| Slot Name | `outbox_slot` |

### 2.2 Redpanda Configuration

Redpanda replaces Apache Kafka as the message broker in the docker-compose:

```yaml
redpanda:
  image: docker.redpanda.com/redpandadata/redpanda:latest
  container_name: vigilant-redpanda
  ports:
    - "9092:9092"     # Kafka API (external)
    - "8091:8081"     # Schema Registry
    - "8092:8082"     # HTTP Proxy (Pandaproxy)
  # Internal: 29092 for container-to-container communication

redpanda-console:
  image: docker.redpanda.com/redpandadata/console:latest
  container_name: vigilant-redpanda-console
  ports:
    - "8080:8080"     # Web UI
```

### 2.3 ClickHouse Schema

All DDL is executed by the Go Analytics Service on startup via `clickhouse.InitSchema()` in `internal/infrastructure/clickhouse/schema.go`.

#### Table 1: `analytics_transactions` (MergeTree)

```sql
CREATE TABLE IF NOT EXISTS analytics_transactions (
    transaction_id String,
    user_id String,
    tenant_id LowCardinality(String),
    amount Float64,
    currency FixedString(3),
    decision LowCardinality(String),
    risk_score UInt8,
    timestamp DateTime
) ENGINE = MergeTree()
ORDER BY (tenant_id, timestamp);
```

| Column | Type | Description |
|--------|------|-------------|
| `transaction_id` | `String` | Unique transaction identifier |
| `user_id` | `String` | Originating user |
| `tenant_id` | `LowCardinality(String)` | Tenant (ieee, cc) — optimized for GROUP BY |
| `amount` | `Float64` | Transaction amount |
| `currency` | `FixedString(3)` | ISO 4217 currency code |
| `decision` | `LowCardinality(String)` | BLOCK, ALLOW, REVIEW |
| `risk_score` | `UInt8` | 0–255 risk score |
| `timestamp` | `DateTime` | Event timestamp |

#### Table 2: `kafka_audit_records` (Kafka Engine)

```sql
CREATE TABLE IF NOT EXISTS kafka_audit_records (
    after Tuple(
        id String,
        transaction_id String,
        decision String,
        risk_score UInt16,
        full_payload String,
        created_at String
    )
) ENGINE = Kafka
SETTINGS
    kafka_broker_list = 'redpanda:29092',
    kafka_topic_list = 'vigilant.public.audit_records',
    kafka_group_name = 'clickhouse-audit-consumer',
    kafka_format = 'JSONEachRow',
    kafka_num_consumers = 1;
```

#### Materialized View: `mv_audit_to_analytics`

```sql
CREATE MATERIALIZED VIEW IF NOT EXISTS mv_audit_to_analytics
TO analytics_transactions AS
SELECT
    after.transaction_id AS transaction_id,
    JSONExtractString(after.full_payload, 'user_id') AS user_id,
    JSONExtractString(after.full_payload, 'tenant_id') AS tenant_id,
    JSONExtractFloat(after.full_payload, 'amount') AS amount,
    JSONExtractString(after.full_payload, 'currency') AS currency,
    after.decision AS decision,
    toUInt8(after.risk_score) AS risk_score,
    parseDateTimeBestEffort(after.created_at) AS timestamp
FROM kafka_audit_records;
```

This materialized view continuously transforms the Debezium envelope format (nested `after` tuple + JSON-extracted `full_payload` fields) into the flat `analytics_transactions` schema.

### 2.4 ClickHouse Service

```yaml
clickhouse:
  image: clickhouse/clickhouse-server:latest
  container_name: vigilant-clickhouse
  ports:
    - "8123:8123"    # HTTP interface (REST API, query browser)
    - "9000:9000"    # Native TCP interface (Go driver)
  environment:
    - CLICKHOUSE_USER=default
    - CLICKHOUSE_PASSWORD=clickhouse_pass
    - CLICKHOUSE_DB=default
  volumes:
    - clickhouse_data:/var/lib/clickhouse
```

---

## 3. Go Analytics Service

### Service Properties

| Property | Value |
|----------|-------|
| Service Name | analytics-service |
| Port | 8108 |
| Framework | Go 1.24.1 (standard `net/http`) |
| Database | ClickHouse (native TCP via `clickhouse-go/v2`) |
| Metrics | Prometheus (`github.com/prometheus/client_golang`) |
| Connection Pool | MaxOpen: 20, MaxIdle: 10, MaxLifetime: 1h |

### Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    Analytics Service (Go :8108)                          │
│                                                                          │
│  ┌──────────────────────────────────────────────────────────────────┐   │
│  │                        HTTP Router                               │   │
│  │                                                                   │   │
│  │  GET /health                          → {"status":"ok"}          │   │
│  │  GET /metrics                         → promhttp.Handler()       │   │
│  │  GET /api/v1/analytics/overview       → GetPlatformOverview      │   │
│  │  GET /api/v1/analytics/trends         → GetRiskTrends            │   │
│  └──────────────────────┬───────────────────────────────────────────┘   │
│                         │                                               │
│                         ▼                                               │
│  ┌──────────────────────────────────────────────────────────────────┐   │
│  │                    AnalyticsHandler                               │   │
│  │                                                                   │   │
│  │  GetPlatformOverview()                                           │   │
│  │    → SELECT count(), sum(decision='BLOCK'), sumIf(amount, BLOCK) │   │
│  │      FROM analytics_transactions                                 │   │
│  │                                                                   │   │
│  │  GetRiskTrends()                                                 │   │
│  │    → SELECT toStartOfHour(timestamp), decision,                  │   │
│  │             count(), sum(amount)                                 │   │
│  │      FROM analytics_transactions                                 │   │
│  │      GROUP BY hour, decision                                     │   │
│  │      ORDER BY hour ASC, decision ASC                             │   │
│  └──────────────────────┬───────────────────────────────────────────┘   │
│                         │                                               │
│                         ▼                                               │
│  ┌──────────────────────────────────────────────────────────────────┐   │
│  │                   ClickHouse (Native TCP :9000)                   │   │
│  │  DB: default | User: default | Pass: clickhouse_pass              │   │
│  └──────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────┘
```

### REST API Endpoints

#### GET /api/v1/analytics/overview

Returns aggregated platform metrics across all transactions in ClickHouse.

**Response `200 OK`:**
```json
{
  "total_transactions": 15420,
  "total_blocked_transactions": 1234,
  "total_fraud_value_shielded": 895000.50
}
```

**SQL:**
```sql
SELECT
    count() AS total_transactions,
    sum(decision = 'BLOCK') AS total_blocked_transactions,
    coalesce(sumIf(amount, decision = 'BLOCK'), 0.0) AS total_fraud_shielded
FROM analytics_transactions
```

**Error Responses:**
| Status | Condition |
|--------|-----------|
| 503 | ClickHouse connection not initialized |
| 500 | Query execution error |

#### GET /api/v1/analytics/trends

Returns time-series risk trends aggregated by hour and decision type.

**Response `200 OK`:**
```json
[
  {
    "hour": "2026-05-20T08:00:00Z",
    "decision": "ALLOW",
    "count": 342,
    "total_amount": 456000.75
  },
  {
    "hour": "2026-05-20T08:00:00Z",
    "decision": "BLOCK",
    "count": 23,
    "total_amount": 12500.00
  },
  {
    "hour": "2026-05-20T09:00:00Z",
    "decision": "ALLOW",
    "count": 298,
    "total_amount": 389000.25
  }
]
```

**SQL:**
```sql
SELECT
    toStartOfHour(timestamp) AS hour,
    decision,
    count() AS count,
    coalesce(sum(amount), 0.0) AS total_amount
FROM analytics_transactions
GROUP BY hour, decision
ORDER BY hour ASC, decision ASC
```

**Error Responses:**
| Status | Condition |
|--------|-----------|
| 503 | ClickHouse connection not initialized |
| 500 | Query execution error |

#### GET /health

**Response `200 OK`:**
```json
{
  "status": "ok"
}
```

#### GET /metrics

Prometheus metrics endpoint (via `promhttp.Handler()`) — scraped by Prometheus at `analytics-service:8108`.

### Response Structures (Go)

```go
type AnalyticsHandler struct {
    db *sql.DB
}

type PlatformOverview struct {
    TotalTransactions        int64   `json:"total_transactions"`
    TotalBlockedTransactions int64   `json:"total_blocked_transactions"`
    TotalFraudValueShielded  float64 `json:"total_fraud_value_shielded"`
}

type RiskTrend struct {
    Hour        string  `json:"hour"`
    Decision    string  `json:"decision"`
    Count       int64   `json:"count"`
    TotalAmount float64 `json:"total_amount"`
}
```

### Connection Initialization

The `main.go` entry point handles ClickHouse connection with DSN rewriting:

```go
clickhouseDSN := os.Getenv("CLICKHOUSE_URL")
if strings.HasPrefix(clickhouseDSN, "tcp://") {
    clickhouseDSN = strings.Replace(clickhouseDSN, "tcp://", "clickhouse://", 1)
}
// DSN: clickhouse://default:clickhouse_pass@clickhouse:9000/default?debug=true

db, err := sql.Open("clickhouse", clickhouseDSN)
if err == nil {
    db.SetMaxOpenConns(20)
    db.SetMaxIdleConns(10)
    db.SetConnMaxLifetime(1 * time.Hour)
    // Ping with 5s timeout
    clickhouse.InitSchema(db)
}
```

If ClickHouse is unavailable, the service starts with `db == nil` and returns 503 for analytics endpoints.

---

## 4. Infrastructure Configuration

### Docker Compose Service Map

The full platform consists of 35 services in `infra/docker-compose.yml`. Here are the services relevant to Observability & Analytics:

| Service | Image | Internal Port | External Port | Purpose |
|---------|-------|---------------|---------------|---------|
| `debezium-connect` | `debezium/connect:2.4` | 8083 | 8083 | Kafka Connect CDC worker |
| `redpanda` | `redpandadata/redpanda:latest` | 29092, 9092, 8081, 8082 | 9092, 8091, 8092 | Kafka-compatible message broker |
| `redpanda-console` | `redpandadata/console:latest` | 8080 | 8080 | Kafka topic browser UI |
| `clickhouse` | `clickhouse/clickhouse-server:latest` | 8123, 9000 | 8123, 9000 | OLAP columnar database |
| `analytics-service` | (build) | 8108 | 8108 | Go REST analytics API |
| `prometheus` | `prom/prometheus:latest` | 9090 | 9090 | Metrics time-series DB |
| `grafana` | `grafana/grafana:latest` | 3000 | 5000 | Metrics visualization |
| `zipkin` | `openzipkin/zipkin:latest` | 9411 | 9411 | Distributed trace viewer |
| `postgres-audit` | `postgres:16-alpine` | 5432 | 5434 | Source DB for CDC (audit_records) |

### Relevant Environment Variables

| Service | Variable | Default |
|---------|----------|---------|
| analytics-service | `PORT` | `8108` |
| analytics-service | `CLICKHOUSE_URL` | `clickhouse://default:clickhouse_pass@clickhouse:9000/default?debug=true` |
| ai-service | `ZIPKIN_URL` | (optional) Zipkin endpoint |
| alert-service | `SERVER_PORT` | `8083` |
| alert-service | `KAFKA_BROKERS` | `localhost:19092` |

---

## 5. Directory Structure

```
backend/analytics-service/
├── Dockerfile                                # Multi-stage Go build
├── go.mod                                    # Go 1.24.1, clickhouse-go/v2, prometheus
├── go.sum
├── cmd/
│   └── api/
│       └── main.go                           # Entry point, HTTP server, ClickHouse init
└── internal/
    ├── api/
    │   └── handlers/
    │       └── analytics.go                  # GetPlatformOverview, GetRiskTrends
    └── infrastructure/
        └── clickhouse/
            └── schema.go                     # DDL: analytics_transactions, kafka_audit_records, mv_audit_to_analytics

infra/
├── docker-compose.yml                        # 35 services total
├── prometheus/
│   └── prometheus.yml                        # 18 scrape jobs, 15s interval
└── scripts/
    ├── setup_cdc.sh                          # Registers audit-connector
    └── register_connector.sh                 # Registers outbox-connector
```

---

## 6. Frontend Integration

### Pages

| Route | Component | Data Source |
|-------|-----------|-------------|
| `/platform/telemetry` | `PlatformDashboardPage` | Redis (live metrics) + SystemHealthGrid |
| `/admin` | `AdminDashboardPage` | User service + Redis (aggregated stats) |

The analytics service endpoints are consumed by backend-to-backend integrations and potential future dashboard widgets. The current frontend telemetry page (`/platform/telemetry`) reads live system metrics from Redis rather than directly from the analytics service REST API.

---

## Key Design Decisions

| Decision | Rationale |
|----------|-----------|
| **ClickHouse over Elasticsearch for analytics** | Columnar OLAP storage optimized for large-scale aggregation queries (count, sum, group by) |
| **Materialized View for CDC transform** | Continuous transformation at insert time — no ETL job needed |
| **Kafka Engine table as CDC buffer** | Native ClickHouse Kafka consumer — no separate connector process needed for ingestion |
| **MergeTree ORDER BY (tenant_id, timestamp)** | Optimized for the primary query pattern: per-tenant time-series aggregation |
| **Go for analytics service** | Minimal overhead, fast startup, excellent ClickHouse driver support |
| **Grafana on port 5000** | Avoids conflict with Next.js dev server (port 3000) |
| **Prometheus 15s scrape interval** | Balanced between data granularity and storage cost |
| **Conditional DSN rewriting (tcp:// → clickhouse://)** | Backward compatibility with different ClickHouse client library versions |
| **Graceful degradation on ClickHouse outage** | Service returns 503 instead of crashing — dashboard remains accessible |
| **LowCardinality for tenant_id and decision** | ClickHouse optimization — these columns have few unique values, enabling efficient dictionary encoding |
