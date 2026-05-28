<div align="center">
  <img src="./frontend/vigilant-web/public/LogoDark.png" width="220" alt="VIGILANT Logo"/>

  <h1>VIGILANT</h1>

  <p><b>An enterprise-grade, real-time multi-tenant fraud prevention and risk orchestration platform, designed to process high-throughput transaction streams under a strict sub-100ms Hot Path latency SLA.</b></p>

  <p>
    <img src="https://img.shields.io/badge/Architecture-Event--Driven%20Microservices-6366F1?style=for-the-badge" />
    <img src="https://img.shields.io/badge/Pattern-Orchestrated%20Saga%20%2B%20Outbox%20%2B%20CQRS-8B5CF6?style=for-the-badge" />
    <img src="https://img.shields.io/badge/MLOps-Dynamic%20Stacked%20ONNX%20Routing-10B981?style=for-the-badge" />
  </p>

  <p>
    <img src="https://img.shields.io/badge/Java_21-Spring_Boot_3.x-ED8B00?style=flat-square&logo=openjdk&logoColor=white" />
    <img src="https://img.shields.io/badge/Go_1.23-Gin_gRPC-00ADD8?style=flat-square&logo=go&logoColor=white" />
    <img src="https://img.shields.io/badge/Python_3.12-FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white" />
    <img src="https://img.shields.io/badge/Next.js_15-TypeScript-000000?style=flat-square&logo=next.js&logoColor=white" />
  </p>

  <p>
    <img src="https://img.shields.io/badge/Redpanda-Kafka_Compatible-E75480?style=flat-square&logo=apachekafka&logoColor=white" />
    <img src="https://img.shields.io/badge/PostgreSQL_16-6_Isolated_DBs-4169E1?style=flat-square&logo=postgresql&logoColor=white" />
    <img src="https://img.shields.io/badge/Valkey_8-Redis_Compatible-DC382D?style=flat-square&logo=redis&logoColor=white" />
    <img src="https://img.shields.io/badge/Neo4j-Graph_DB-008CC1?style=flat-square&logo=neo4j&logoColor=white" />
  </p>

  <p>
    <img src="https://img.shields.io/badge/Kubernetes-Kind_Cluster-326CE5?style=flat-square&logo=kubernetes&logoColor=white" />
    <img src="https://img.shields.io/badge/Docker-24_Containers-2496ED?style=flat-square&logo=docker&logoColor=white" />
    <img src="https://img.shields.io/badge/OpenTelemetry-Zipkin-FF6F00?style=flat-square&logo=opentelemetry&logoColor=white" />
    <img src="https://img.shields.io/badge/Grafana-Prometheus-F46800?style=flat-square&logo=grafana&logoColor=white" />
  </p>

  <br/>

  <a href="#why-this-project-exists">Why This Project Exists</a> •
  <a href="#architecture">Architecture</a> •
  <a href="#multi-model-stacked-routing-mlops">ML & MLOps</a> •
  <a href="#distributed-system-patterns">Patterns</a> •
  <a href="#microservices-landscape">Services</a> •
  <a href="#agentic-ai-control-room">AI Agent</a> •
  <a href="#observability--sre">SRE</a> •
  <a href="#quick-start">Quick Start</a>

</div>

---

## 🎯 Why This Project Exists

Traditional fraud detection engines rely on rigid, static threshold rules that are bypassed easily by sophisticated bad actors. Conversely, pure machine learning approaches suffer from slow cold-starts for new business units and lack explainability. 

**VIGILANT** solves this by establishing a multi-layered, real-time risk orchestration system. It answers key distributed systems and ML engineering questions:
- **How do you guarantee sub-100ms real-time scoring** while executing complex features extraction, sliding window velocity aggregates, static validation rules, and heavy ML predictions?
- **How do you handle distinct business units with totally different schemas?** We abandoned a single "catch-all" model in favor of a dynamic **stacked routing model architecture** that selects specialized models per tenant.
- **How do you close the loop?** We integrate manual human investigator reviews directly into an automated offline retraining pipeline, mitigating concept drift seamlessly.
- **How do you ensure zero message loss** between PostgreSQL transactions and event brokers without complex distributed locking?

---

## 🏗️ Architecture

<img width="7356" height="2314" alt="image" src="https://github.com/user-attachments/assets/42b37be4-036d-4763-a7e6-549787f57ca3" />

VIGILANT segregates transaction processing into two clean, optimized logical boundaries:
1. **The Hot Path (Synchronous, Sub-100ms SLA):** Real-time evaluations using low-latency Go services, Redis/Valkey caches, and dynamic ONNX runtime model predictions.
2. **The Cold Path (Asynchronous Hydration):** PostgreSQL Outbox events fanned out via Debezium CDC and Redpanda (Kafka) to index audit logs, compute drift, update aggregate metrics, and feed graph databases.

### System Dataflow

```mermaid
graph TD
    %% Hot Path
    Client[Client Browser / Next.js Front-End] -->|HTTP Request| GW[API Gateway :8081]
    GW -->|Validate JWT, Inject Tenant Headers| RO[Risk Orchestrator Go :8090]
    
    subgraph "Hot Path (Sub-100ms SLA)"
        RO -->|1. Enrich Features| FS[Feature Service Py :8102]
        FS <-->|Get/Set Profile State| ValkeyF[(Valkey Feature Cache)]
        
        RO -->|2. Compute Velocities gRPC| VS[Velocity Service Go :8092]
        VS <-->|Sliding Window Counters| ValkeyV[(Valkey Velocity Cache)]
        
        RO -->|3. Evaluate Gates gRPC| RS[Rules Service Go :8091]
        RS <-->|Static Thresholds| PGRules[(Postgres Rules DB)]
        
        RO -->|4. Dynamic ONNX Score| ML[ML Inference Py :8000]
        ML -->|Read Champion Pointer| ValkeyF
        ML -->|Load ONNX Binary| S3[(Mock S3 Model Store)]
    end
    
    RO -->|Return Risk Decision| GW
    GW -->|Return Response| Client
    
    %% Cold Path
    RO -->|5. Commit Decision & Outbox| PGOrch[(Postgres Orchestrator DB)]
    PGOrch -->|Tail Write-Ahead Log| DBZ[Debezium CDC Connect]
    DBZ -->|Publish Outbox Event| RP[Redpanda Event Broker]
    
    subgraph "Cold Path (Asynchronous Hydration)"
        RP -->|Consumes outbox_events| AUD[Audit Service Java :8103]
        AUD -->|Immutable Search Logs| ES[(Elasticsearch)]
        AUD -->|Long-term Archive| PGAudit[(Postgres Audit DB)]
        
        RP -->|Consumes outbox_events| SA[Stream Aggregator Java :8104]
        SA -->|Real-time Counters| ValkeyV
        
        RP -->|Consumes outbox_events| GR[Graph Service Go :8085]
        GR -->|Upsert Shared Entities| Neo4j[(Neo4j Graph Database)]

        RP -->|Consumes outbox_events| FB[Feedback Service Java :8105]
        FB -->|Manual Verdicts| MLOps[MLOps Service Py :8106]
        MLOps -->|KS-Drift Retraining| S3

        RP -->|Consumes outbox_events| AL[Alert Service Java :8083]
        AL -->|Manual Review Tickets| AI[AI Service Py :8107]
        AI -->|LangGraph Tool Calling| AUD
        AI -->|LangGraph Tool Calling| FS
        AI -->|LangGraph Tool Calling| GR

        RP -->|Consumes outbox_events| AN[Analytics Service Go :8108]
        AN -->|OLAP Ingestion| CH[(ClickHouse Database)]
    end
```

### Zero-Trust Edge Security & Edge Sanitation
VIGILANT secures downstream internal services by placing the **API Gateway** as the single security choke point:
- **Sanitization:** The gateway strips all incoming `X-User-Id`, `X-User-Role`, and `X-Tenant-Id` headers to prevent header-injection attacks.
- **Verification:** Cryptographically validates Bearer JWT signatures issued by the User-Auth-Service.
- **Propagation:** Injects trusted `X-User-Id`, `X-User-Role`, and `X-Tenant-Id` headers downstream.
- **BFF Pattern:** Routes and limits role-specific API paths to restrict operational access to Investigators, MLEs, and Platform Admins.

---

## 🔀 Multi-Model Stacked Routing & MLOps

VIGILANT implements a production-grade MLOps model registry and delivery system.

```
                  ┌─────────────────────────────────────────┐
                  │          Incoming Transaction           │
                  │  { tenant_id: "ieee", amount: 150, ... }│
                  └────────────────────┬────────────────────┘
                                       │
                                       ▼
                     Stacked Tenant-Based Model Router
                                       │
                      ┌────────────────┼────────────────┐
                      ▼                ▼                ▼
                Tenant: "cc"     Tenant: "ieee"   Tenant: "vigilant"
                      │                │                │
                      ▼                ▼                ▼
                Credit Card       IEEE-CIS E-Comm   First-Party
                Specialist Model  Specialist Model  Future Model
                      │                │                │
                      ▼                ▼                ▼
                 [PR-AUC: 0.805]  [PR-AUC: 0.619]   (Cold-Start)
```

### The Stacked Tenant-Based Model Routing Philosophy
We abandoned the single "global monolithic model" design because combined transaction profiles from distinct business units create high feature variance, causing models to collapse. 

VIGILANT uses a **dynamic stacked routing model architecture**:
1. **Dynamic Registry:** At startup, the **ML Inference Service** performs a filesystem scan of the S3-compatible model store. It parses ONNX files alongside their `_features.json` contracts to instantiate isolated thread-safe `ONNXRunners`.
2. **Dynamic Champion Pointer:** The service checks Valkey/Redis for the key `vigilant:routing:champion:{tenant_id}`. When an ML Engineer promotes a new model, the pointer updates in Valkey, swapping models in real-time with **zero downtime**.
3. **Graceful Cold-Start:** If a request arrives for an unmodeled tenant (e.g., `vigilant_ecommerce`), the system bypasses ML scoring, returns a default `0.0` score to prevent blocking the hot path, and begins accumulating transaction logs in the Cold Path for future training.

---

### Specialist Models Performance

#### 1. Credit Card Specialist Model (`cc`)
- **Dataset:** PCA-reduced financial transactions (highly imbalanced).
- **Engineering:** Sin/Cos kinematics of transaction time, amount log1p topography, Mahalanobis spatial distances from legitimate centroids, and unsupervised Autoencoder MSE reconstruction anomalies.
- **Performance:** **0.8051 PR-AUC** (Precision-Recall Area Under Curve), delivering pristine precision on imbalanced profiles.

#### 2. IEEE-CIS E-Commerce Specialist Model (`ieee`)
- **Dataset:** Extreme class-imbalanced multi-categorical e-commerce streams (400+ features).
- **Engineering:** Bipartite graph centralities (card-to-email PageRank), Micci-Barreca K-fold target encoding, browser fingerprinting categories, and sliding time-since-last-transaction velocity metrics.
- **Performance:** **0.619 PR-AUC**. While the score reads lower than the CC model, this represents an **outstanding operational success** due to the massive scale and severe class-imbalance of the raw dataset.

---

### The MLOps Feedback Loop
VIGILANT constantly retrains and optimizes its specialists via an automated closed loop:

```
Investigator Decides (UI) ──► Feedback Service ──► Kafka: `fraud.feedback`
                                                          │
                                                          ▼
Champion/Challenger Swaps ◄── Valkey Pointer ◄── Retrain & Model Drift (KS-Test)
```
- **Feedback Ingestion:** Investigator decisions (Approve/Block/Review) are published by the **Feedback Service** to the `fraud.feedback` Kafka topic.
- **Drift Detection:** A Python-based MLOps service monitors metrics and runs statistical Kolmogorov-Smirnov (KS) tests and Population Stability Index (PSI) drift tracking.
- **Automated Retraining:** When drift triggers or performance drops, retraining runs are initiated. The generated ONNX model is stored and promoted via Valkey if it beats the champion.

---

## 🔀 Distributed System Patterns

### 1. Outbox Pattern + Debezium CDC (Atomic Writes)
VIGILANT guarantees that the transactional state in PostgreSQL and the message broker (Redpanda) never drift, eliminating the "dual-write" failure point.
- When the Risk Orchestrator evaluates a transaction, it inserts the transaction details and an event payload into the `outbox_events` table inside a **single PostgreSQL atomic transaction**.
- **Debezium CDC** tails the PostgreSQL Write-Ahead Log (WAL), extracts committed rows from `outbox_events`, and publishes them directly to Redpanda. 
- If Kafka is down, the DB still commits. Once Kafka recovers, Debezium streams all accumulated commits. **Zero event loss guaranteed.**

### 2. Event-Driven Sagas
The checkout and risk assessment pipeline coordinates Rules, Velocity, and Feature services concurrently using a **centralized Saga Orchestrator**. 
- Centralized orchestrations ensure explicit state tracking in the `saga_instances` table.
- A built-in timeout sweeper automatically triggers compensations or cleanups on partial timeouts.

### 3. Application-Level Idempotency & Concurrency
- **Idempotent Aspects:** Crucial Java endpoints use declarative `@Idempotent` annotations to validate incoming command UUIDs against Redis before processing.
- **Pessimistic Wallet Locking:** Lock wallet objects in PostgreSQL using `PESSIMISTIC_WRITE` to completely eliminate double-spend vectors under high concurrent loads.
- **Redis Distributed Locks:** BPO ticket allocations use Redisson-backed distributed locking to ensure only a single fraud investigator can claim an active alert ticket at a time.

---

## 🧩 Microservices Landscape

VIGILANT's polyglot ecosystem is split into 12 distinct microservices and supporting backing layers:

| Port | Service Name | Tech Stack | Database / Cache | Key Responsibility |
|------|--------------|------------|------------------|--------------------|
| **8081** | `api-gateway` | Java / Spring Cloud | — | Zero-trust entry point, sanitization, rate-limiting, and BFF routing |
| **8101** | `user-auth-service` | Java / Spring Boot 3 | PostgreSQL (`auth_db`) | Multi-tenant JWT issuance, BCrypt credential security, RBAC |
| **8103** | `audit-service` | Java / Spring Boot 3 | PostgreSQL (`audit_db`) + Elasticsearch | Consumes Outbox events, stores searchable logs, indexes triggered rules |
| **8083** | `alert-service` | Java / Spring Boot 3 | PostgreSQL (`saga_db` shared) | Generates alerts for manual review, tracks pending queue status |
| **8105** | `feedback-service` | Java / Spring Boot 3 | PostgreSQL (`feedback_db`) | Accepts investigator final verdicts, writes to MLOps feedback loops |
| **8104** | `stream-aggregator` | Java / Spring Boot 3 | Valkey / Redis | Real-time aggregate metric counters for operations dashboard widgets |
| **8090** | `risk-orchestrator` | Go 1.23 / Gin | PostgreSQL (`saga_db`) | Centralized Saga orchestrator, manages Hot Path synchronous fan-outs |
| **8102** | `feature-service` | Python 3.12 / FastAPI | Valkey / Redis | Extracts transaction characteristics, manages profile state |
| **8091** | `rules-service` | Go 1.23 / Gin | PostgreSQL (`rules_db`) | gRPC endpoint evaluating fast static check threshold rules |
| **8092** | `velocity-service` | Go 1.23 / Gin | Valkey / Redis | gRPC endpoint calculating real-time IP/Device/Card velocities |
| **8000** | `ml-inference-service`| Python 3.12 / FastAPI | Valkey + S3 store | Sub-10ms dynamic ONNX runtime scoring, dynamic routing |
| **8106** | `mlops-service` | Python 3.12 / FastAPI | PostgreSQL (`audit_db`) | Manages model drift, registers champions/challengers |
| **8107** | `ai-service` | Python 3.12 / FastAPI | PostgreSQL (`saga_db`) + Qdrant | Secure LLM provider vault, agentic LangGraph investigator assistant |
| **8108** | `analytics-service` | Go 1.23 / Gin | ClickHouse | Ingests high-volume analytical records, processes OLAP queries |

### Backing Infrastructure (24 Total Containers)

| Service / Container | Tech Layer | Exposed Port(s) | Role in System |
|---------------------|------------|-----------------|----------------|
| **Redpanda** | Kafka Engine | `9092` / `29092` | High-throughput distributed event log backbone |
| **Debezium Connect**| Kafka Connect | `8083` (internal) | Tail PostgreSQL WAL logs, stream to Redpanda |
| **Elasticsearch** | Search Engine | `9200` | Immutable, high-velocity indexed transaction search |
| **Neo4j** | Graph Database | `7474` (UI) / `7687` | Tracks complex user-device-IP relations to expose fraud rings |
| **ClickHouse** | OLAP Database | `8123` | High-performance reporting and analytics querying |
| **Qdrant** | Vector Database| `6333` | Dense vector embedding storage for the AI RAG engine |
| **Valkey** | Memory Store | `6379` | High-speed cache for features, velocities, and rules |
| **Zipkin** | Trace Collector| `9411` | End-to-end distributed tracing visualizer |
| **Prometheus** | Metrics Engine | `9090` | Scraping service health, JVM, and application metrics |
| **Grafana** | Visualization | `5000` | Dashboards showing live platform health and JVM states |

---

## 🤖 Agentic AI Control Room

The `ai-service` serves as VIGILANT's **AI Control Room**, offering specialized cognitive capabilities across roles:

```
                  ┌─────────────────────────────────┐
                  │    LangGraph Fraud Investigator │
                  └────────────────┬────────────────┘
                                   │
                 ┌─────────────────┼─────────────────┐
                 ▼                 ▼                 ▼
          Audit Tool         Feature Tool       Graph Tool
         (Audit Service)   (Feature Service)  (Graph Service)
                 │                 │                 │
                 └─────────────────┼─────────────────┘
                                   │
                                   ▼
                         [PII Masking & Scrubber]
                                   │
                                   ▼
                         [Three-Stage Optimizer]
                                   │
                                   ▼
                       Synthesized Agent Verdict
```

### 1. LangGraph Agentic Investigator Assistant
When an investigator opens a manual review ticket, they click **"Analyze with AI"**:
- A LangGraph-powered agent is spawned. The agent uses dynamic tool-calling to fetch context from the **Audit Service** (triggered rules and scores), **Feature Service** (velocities), and **Graph Service** (Neo4j network maps).
- ** PI Masking Guard:** All inputs are passed through standard Regex scrubbers to redact raw Credit Card numbers (`<REDACTED_CC>`) and IP addresses (`<REDACTED_IP>`) before hitting any LLM endpoint.
- **Context Optimizer:** Text fields are pruned using a 3-stage priority trimmer to ensure prompts never exceed the context limits.
- **Structured Synthesis:** The agent produces a structured verdict detailing exactly why the transaction was blocked or reviewed, saving investigators significant investigation time.

### 2. Role-Specific AI Tools
- **ML Drift Explainer:** Translates complex statistical drift metrics (PSI, KS scores) into plain-English retraining recommendations for ML engineers.
- **Ops DLQ Explainer:** Parses raw Kafka DLQ stack traces and payloads, outputting root-cause diagnoses and exact configuration fixes.
- **Secure Credentials Vault:** Encryption at rest using **Fernet symmetric cryptography** to securely lock LLM provider API keys (NVIDIA, OpenRouter) in PostgreSQL.

---

## 📊 Observability & SRE Performance

VIGILANT is instrumented for maximum operational visibility.

### 1. Distributed Tracing (Zipkin)
Every service imports the OpenTelemetry SDK. The API Gateway injects W3C trace context headers into incoming requests. As transactions fan out through the Go Orchestrator, gRPC services, and FastAPI inference, the trace spans propagate seamlessly, mapping out the entire execution path inside the **Zipkin UI**.

### 2. High-Fidelity Metrics (Prometheus & Grafana)
- All Java services are equipped with **Spring Boot Actuator Micrometer**, exposing detailed garbage collection (GC), heap usage, memory pools, and active Hikari connection pool metrics.
- Go and Python services expose native metrics endpoints.
- Grafana templates are fully patched and configured to connect to Prometheus, rendering live JVM, memory, and database connection profiles in real time.

---

## 🚀 Quick Start

### Prerequisites
Ensure your local host meets the minimum resource allocations:
```bash
docker --version         # 24.0+
docker-compose --version # 2.20+
java --version           # 21+
go version               # 1.23+
python --version         # 3.12+
```

### Run the Stack Locally
1. **Clone the Repository:**
   ```bash
   git clone https://github.com/Phoenixarjun/VIGILANT.git
   cd VIGILANT
   ```

2. **Boot Infrastructure:**
   ```bash
   docker-compose -f infra/docker-compose.yml up -d postgres-auth postgres-orchestrator postgres-audit postgres-rules valkey-orchestrator valkey-velocity valkey-features valkey-rules redpanda redpanda-console neo4j elasticsearch qdrant clickhouse
   ```

3. **Boot Platform Microservices:**
   ```bash
   docker-compose -f infra/docker-compose.yml up -d api-gateway user-auth-service audit-service ingestion-service feature-service ml-inference-service rules-service velocity-service risk-orchestrator graph-service stream-aggregator feedback-service mlops-service alert-service ai-service analytics-service
   ```

4. **Boot Telemetry Systems:**
   ```bash
   docker-compose -f infra/docker-compose.yml up -d prometheus grafana zipkin
   ```

5. **Verify Stack Health:**
   ```bash
   docker-compose -f infra/docker-compose.yml ps
   ```

### Operational Access Links
Once the containers pass their healthy states, access VIGILANT's portals:
- **Investigator UI Console:** `http://localhost:3000`
- **Redpanda (Kafka) Dashboard:** `http://localhost:8080`
- **Grafana Live Metrics:** `http://localhost:5000` *(Default: admin@vigilant.com / Hello@123)*
- **Zipkin Tracing Dashboard:** `http://localhost:9411`
- **Prometheus Scraper Port:** `http://localhost:9090`

---

## 📁 Repository Structure

```text
VIGILANT/
├── backend/                  # Polyglot Microservices Codebase
│   ├── api-gateway/          # Java BFF Routing & Security Border
│   ├── user-auth-service/    # Java Auth, Profiles, and Identity management
│   ├── audit-service/        # Java Elasticsearch event indexer
│   ├── alert-service/        # Java Review queue ticket generator
│   ├── feedback-service/     # Java Manual review decision processor
│   ├── stream-aggregator/    # Java Valkey metric counter updates
│   ├── risk-orchestrator/    # Go Hot Path distributed Saga runner
│   ├── rules-engine/         # Go gRPC fast static validation gate
│   ├── velocity-service/     # Go gRPC profile sliding-window compute
│   ├── graph-service/        # Go Neo4j network mapping agent
│   ├── analytics-service/    # Go ClickHouse OLAP ingestion agent
│   ├── feature-service/      # Python real-time feature extraction
│   ├── ml-inference-service/ # Python dynamic ONNX model scorer
│   ├── mlops-service/        # Python model drift and retraining monitor
│   └── ai-service/           # Python LangGraph agentic investigator
├── frontend/
│   └── vigilant-web/         # Next.js 15 Investigator & Ops UI Storefront
├── infra/                    # Docker Compose & Backing configurations
│   ├── docker-compose.yml
│   └── prometheus/
├── k8s/                      # Kubernetes manifests for Kind cluster migration
├── mock_s3_bucket/           # Local S3 ONNX Champion model registry
│   └── models/
│       ├── cc/               # Credit card specialist model storage
│       └── ieee/             # IEEE-CIS specialist model storage
├── scripts/                  # Integration testing and verification utilities
└── docs/                     # Phase-by-phase detailed blueprints
```

---

## 🤝 Author

**Naresh B A** — Principal Backend & AI Systems Engineer

[![LinkedIn](https://img.shields.io/badge/LinkedIn-Naresh_B_A-0A66C2?style=flat-square&logo=linkedin&logoColor=white)](https://www.linkedin.com/in/naresh-b-a-1b5331243)
[![GitHub](https://img.shields.io/badge/GitHub-Phoenixarjun-181717?style=flat-square&logo=github&logoColor=white)](https://github.com/Phoenixarjun)

---

<div align="center">
  <sub>VIGILANT Platform: Scaled to prevent fraud. Designed to recover from failure.</sub>
</div>
