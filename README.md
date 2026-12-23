<div align="center">
  <img src="./frontend/vigilant-web/public/LogoDark.png" width="220" alt="VIGILANT Logo"/>

  <h1>VIGILANT</h1>

  <p><b>Event-driven fraud scoring and investigation for payment transactions.</b></p>

  <p>
    <img src="https://img.shields.io/badge/Architecture-Event--Driven%20Microservices-6366F1?style=for-the-badge" />
    <img src="https://img.shields.io/badge/Pattern-Risk%20Orchestration%20%2B%20CDC-8B5CF6?style=for-the-badge" />
    <img src="https://img.shields.io/badge/MLOps-Tenant--based%20ONNX%20Routing-10B981?style=for-the-badge" />
  </p>

  <p>
    <img src="https://img.shields.io/badge/Java_21-Spring_Boot_3.x-ED8B00?style=flat-square&logo=openjdk&logoColor=white" />
    <img src="https://img.shields.io/badge/Go-HTTP_gRPC-00ADD8?style=flat-square&logo=go&logoColor=white" />
    <img src="https://img.shields.io/badge/Python-FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white" />
    <img src="https://img.shields.io/badge/Next.js_16-TypeScript-000000?style=flat-square&logo=next.js&logoColor=white" />
  </p>

  <p>
    <img src="https://img.shields.io/badge/Redpanda-Kafka_Compatible-E75480?style=flat-square&logo=apachekafka&logoColor=white" />
    <img src="https://img.shields.io/badge/PostgreSQL_16-4_Databases-4169E1?style=flat-square&logo=postgresql&logoColor=white" />
    <img src="https://img.shields.io/badge/Valkey_8-Redis_Compatible-DC382D?style=flat-square&logo=redis&logoColor=white" />
    <img src="https://img.shields.io/badge/Neo4j-Graph_DB-008CC1?style=flat-square&logo=neo4j&logoColor=white" />
  </p>

  <p>
    <img src="https://img.shields.io/badge/Kubernetes-Kind_Cluster-326CE5?style=flat-square&logo=kubernetes&logoColor=white" />
    <img src="https://img.shields.io/badge/Docker-Compose-2496ED?style=flat-square&logo=docker&logoColor=white" />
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
  <a href="#quick-start">Quick Start</a> •
  <a href="#testing-and-benchmarks">Testing</a>

</div>

---

<a name="why-this-project-exists"></a>

## 🎯 Why This Project Exists

Payment teams need to flag suspicious transactions quickly and give investigators enough evidence to review the decision. VIGILANT explores how to do both when payment streams have different schemas and fraud patterns.

- **Score transactions.** Combine configurable rules, Valkey-backed velocity checks, and tenant-specific ONNX inference in a Go scoring worker.
- **Build investigation context.** Project scoring events into searchable audits, rolling customer features, and a Neo4j graph of shared entities.
- **Capture review outcomes.** Persist investigator feedback as training data and let ML engineers inspect model artifacts and select a champion. A LangGraph assistant can summarize investigation evidence on demand.

## 🚦 Current Maturity

VIGILANT is a development and research project with a Docker Compose stack, Kubernetes manifests, service tests, and checked-in model artifacts. The strongest measured evidence is offline model validation. Production throughput, scoring latency under load, recovery under broker or database failure, and deployment-grade access controls still need end-to-end verification.

<a name="architecture"></a>

## 🏗️ Architecture

1. **Ingest.** The gateway routes `POST /api/v1/transactions` to the Go ingestion service. The service selects a tenant, sends the payload to `transactions.raw`, and returns `202 Accepted` after Redpanda acknowledges the write.
2. **Score.** The risk orchestrator consumes the event, fetches profile features and velocity data concurrently, then evaluates the model and rules to produce `ALLOW`, `REVIEW`, or `BLOCK`.
3. **Project.** The orchestrator writes the decision payload to PostgreSQL `outbox_events`. Debezium tails the write-ahead log and publishes to `vigilant.public.outbox_events`. Audit, stream aggregation, and graph services consume that topic.

Follow the [ingestion handler](backend/ingestion-service/internal/delivery/http/handler.go), [scoring worker](backend/risk-orchestrator/cmd/api/main.go), [decision logic](backend/risk-orchestrator/internal/orchestrator/service.go), and [CDC registration](scripts/init-cdc.sh).

### System Dataflow

These diagrams show the architecture design. The current implementation uses asynchronous intake, and the diagram's sub-100 ms label is a design target. The [implementation notes](#implementation-notes) describe where the runtime wiring differs.

<img width="7356" height="2314" alt="image" src="https://github.com/user-attachments/assets/42b37be4-036d-4763-a7e6-549787f57ca3" />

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

<a name="implementation-notes"></a>

### Implementation notes

- **API boundary.** The Next.js console proxies API calls to Spring Cloud Gateway. The published gateway checks for a bearer token on protected routes. JWT enforcement and tenant isolation across the complete request path need verification before external deployment. See the [gateway configuration](backend/api-gateway/src/main/resources/application.yml) and [authentication filter](backend/api-gateway/src/main/java/com/vigilant/api_gateway/filter/AuthenticationPreFilter.java).
- **Decision lookup.** The audit service exposes `GET /api/v1/audits/{id}` once the event has been indexed. A transaction status API and end-to-end correlation between the intake response and the audit record remain open. See the [audit controller](backend/audit-service/src/main/java/com/vigilant/audit_service/controller/AuditController.java) and [scoring worker](backend/risk-orchestrator/cmd/api/main.go).
- **Downstream wiring.** The alert worker listens to `transactions.scored`, while CDC publishes `vigilant.public.outbox_events`. The analytics service exposes ClickHouse queries. Outbox consumption by alerts and analytics remains open. See the [alert consumer](backend/alert-service/src/main/java/com/vigilant/alert_service/infrastructure/kafka/AlertKafkaConsumer.java) and [analytics entry point](backend/analytics-service/cmd/api/main.go).

<a name="distributed-system-patterns"></a>

## 🔀 Distributed System Patterns

| Decision | Trade-off |
| --- | --- |
| Acknowledge ingestion after a broker write | Intake can finish before scoring and indexing. Clients may see a delay before an audit record is available. |
| Use bounded calls and fallbacks for scoring dependencies | Feature and velocity failures use defaults, model failures contribute a zero ML score, and rules failures produce `REVIEW`. The worker continues with less decision context. |
| Persist the decision event before CDC publication | The worker writes the decision payload in one PostgreSQL insert and Debezium publishes it asynchronously. Consumer lag and replay behavior depend on the connector, broker, and consumers. |
| Keep a PostgreSQL dead-letter queue with replay | Operations can inspect and retry failed inputs. The worker attempts a dead-letter write before acknowledging certain failed inputs, so durable recovery and duplicate handling need failure testing. |

See the [rules circuit breaker](backend/risk-orchestrator/internal/clients/rules_client.go), [model fallback](backend/risk-orchestrator/internal/clients/ml_client.go), [outbox repository](backend/risk-orchestrator/internal/repository/outbox_repo.go), and [dead-letter operations](backend/risk-orchestrator/internal/api/ops_server.go).

<a name="microservices-landscape"></a>

## 🧩 Microservices Landscape

| Boundary | Stack | Services and storage |
| --- | --- | --- |
| Browser and API edge | Next.js 16, TypeScript, Spring Cloud Gateway | `vigilant-web` console, `api-gateway`, `user-auth-service` with PostgreSQL |
| Intake and scoring | Go HTTP/gRPC, FastAPI, ONNX Runtime | `ingestion-service`, `risk-orchestrator`, `rules-engine`, `velocity-service`, `feature-service`, `ml-inference-service`. Redpanda for intake, PostgreSQL for rules and decision events, Valkey for online features and velocity. |
| Audit and investigations | Spring Boot, Go, Python | `audit-service` with PostgreSQL and Elasticsearch, `alert-service`, `stream-aggregator` with Valkey, `graph-service` with Neo4j, `analytics-service` with ClickHouse, `ai-service` with LangGraph |
| Model lifecycle | Spring Boot, FastAPI, Python training pipelines | `feedback-service`, `mlops-service`, and offline `ml-service`. PostgreSQL for training labels, Valkey for model selection, and a mounted local model directory for ONNX artifacts. |

See [Docker Compose](infra/docker-compose.yml) for service dependencies and ports, [Kubernetes manifests](k8s/) for cluster resources, and the [architecture catalog](architecture/) for component relationships. The [phase documentation](https://github.com/Phoenixarjun/VIGILANT/tree/dev/docs) is available on `dev`.

<a name="multi-model-stacked-routing-mlops"></a>

## 🔀 Multi-Model Stacked Routing & MLOps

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

The inference service loads ONNX models and their input feature contracts at startup. At scoring time, it reads a Valkey champion pointer to select among loaded models for a tenant. A tenant without a model receives a zero ML score, leaving the rules pipeline in play. This lets each specialist use its own features and artifacts, at the cost of separate training and validation workflows. See the [model registry](backend/ml-inference-service/src/core/registry.py) and [scoring endpoint](backend/ml-inference-service/src/api/routes.py).

### Offline model results

| Specialist | Feature engineering | Validation PR-AUC |
| --- | --- | ---: |
| Credit card (`cc`) | Transaction time and amount transforms, distance features, and autoencoder reconstruction error | [0.8051](mock_s3_bucket/models/cc/vigilantCC_metrics.json) |
| IEEE-CIS e-commerce (`ieee`) | Graph features, target encoding, and transaction velocity features | [0.6190](mock_s3_bucket/models/ieee/vigilantIEEE_metrics.json) |

The training pipelines report average precision on held-out validation data from two separate datasets. The IEEE-CIS pipeline uses a chronological 80/20 split, fits graph features on the training partition, and applies K-fold target encoding. See the [credit-card pipeline](backend/ml-service/src/specialist_cc/train_pipeline.py) and [IEEE-CIS pipeline](backend/ml-service/src/specialist_ieee/train_pipeline.py).

### Investigator feedback and model promotion

The diagram shows the intended feedback loop. Today, the audit service publishes investigator feedback to `fraud.feedback`, the feedback worker joins it to the audit payload and stores labeled examples, and the MLOps API can update a tenant's champion pointer. Drift endpoints use indicative values. Automated drift-triggered retraining and validated promotion remain open.

```
Investigator Decides (UI) ──► Feedback Service ──► Kafka: `fraud.feedback`
                                                          │
                                                          ▼
Champion/Challenger Swaps ◄── Valkey Pointer ◄── Retrain & Model Drift (KS-Test)
```

See the [feedback consumer](backend/feedback-service/src/main/java/com/vigilant/feedback_service/infrastructure/kafka/FeedbackConsumer.java), [MLOps metrics](backend/mlops-service/api/routers/metrics.py), and [promotion endpoint](backend/mlops-service/api/routers/routing.py).

<a name="agentic-ai-control-room"></a>

## 🤖 Agentic AI Control Room

The console's **Analyze with AI** action calls a LangGraph workflow that gathers audit, velocity, and graph context and synthesizes a structured analysis for the investigator. Additional endpoints explain drift indicators and dead-letter entries. The scoring worker runs independently of these LLM workflows.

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

The AI service includes prompt scrubbing for card-number and IP patterns and encrypted storage for provider keys. Analysis needs an active provider configured by an administrator. See the [investigator endpoint](backend/ai-service/app/api/endpoints/investigator.py), [LangGraph orchestration](backend/ai-service/app/core/orchestrator.py), and [prompt scrubbing](backend/ai-service/app/core/security_guards.py).

<a name="observability--sre"></a>

## 📊 Observability & SRE

- **Metrics.** Prometheus scrapes Spring Boot Actuator and application metrics endpoints. Grafana is available for inspecting the local metrics. See the [scrape configuration](infra/prometheus/prometheus.yml).
- **Traces.** Compose configures Zipkin export for instrumented Java services and a Zipkin endpoint for the Go orchestrator. Trace continuity across broker and CDC boundaries needs a live run. See [Compose](infra/docker-compose.yml) and the [orchestrator tracer](backend/risk-orchestrator/internal/telemetry/tracer.go).

<a name="quick-start"></a>

## 🚀 Quick Start

Use a local development machine with Docker Compose v2, Bash, and curl. The web console also needs pnpm and a compatible [Node.js version for Next.js](https://nextjs.org/docs/app/getting-started/installation#system-requirements). The Compose stack publishes development ports on the host.

1. **Start the development stack.** The Compose file expects an AI environment file even when the AI service is omitted. Create the file only if absent, then bring up the core services and observability tools.

   ```bash
   git clone https://github.com/Phoenixarjun/VIGILANT.git
   cd VIGILANT
   test -f backend/ai-service/.env || touch backend/ai-service/.env
   docker compose -f infra/docker-compose.yml config --quiet
   docker compose -f infra/docker-compose.yml up -d --build \
     api-gateway ingestion-service audit-service stream-aggregator graph-service \
     alert-service feedback-service mlops-service analytics-service simulation-service \
     debezium-connect redpanda-console prometheus grafana zipkin
   docker compose -f infra/docker-compose.yml ps
   ```

2. **Connect the decision stream.** On a fresh local stack, wait for the broker, PostgreSQL, and orchestrator, then register CDC using Connect's host port `8183`. The connector and its task should report `RUNNING`.

   ```bash
   DEBEZIUM_URL=http://localhost:8183 bash scripts/init-cdc.sh
   curl --fail --silent --show-error \
     http://localhost:8183/connectors/vigilant-outbox-connector/status
   curl --fail --silent --show-error http://localhost:8081/actuator/health
   ```

3. **Run the console** in a second terminal from the repository root.

   ```bash
   cd frontend/vigilant-web
   pnpm install --frozen-lockfile
   NEXT_PUBLIC_API_GATEWAY_URL=http://localhost:8081 pnpm dev
   ```

Open the [console](http://localhost:3000), [Redpanda Console](http://localhost:8080), [Grafana](http://localhost:5000), [Zipkin](http://localhost:9411), or [Prometheus](http://localhost:9090). For the optional AI workflow, configure `DB_URL` and `FERNET_ENCRYPTION_KEY` in the local AI environment file, start `ai-service` with Compose, and configure an active provider from the admin console. See the [database configuration](backend/ai-service/app/infrastructure/database.py) and [provider administration endpoint](backend/ai-service/app/api/endpoints/admin.py).

### Smoke-check intake

Use the directly exposed ingestion service on the local development stack. Expect `202 Accepted` and a generated `transaction_id`. Use the broker console or service logs to check scoring and downstream delivery separately.

```bash
curl --include --fail-with-body http://localhost:8087/api/v1/ingest \
  --header 'Content-Type: application/json' \
  --data '{"user_id":"demo-user","amount":42,"currency":"USD","device_id":"demo-device","ip_address":"192.0.2.10"}'
```

<a name="testing-and-benchmarks"></a>

## 🧪 Testing and Benchmarks

Run suites from their service directories. The examples cover request validation and broker-write failures in Go, Kafka event parsing and audit behavior in Java, and feature alignment and score extraction in Python.

| Suite | Example command |
| --- | --- |
| [Ingestion](backend/ingestion-service/internal/delivery/http/handler_test.go) and [risk orchestration](backend/risk-orchestrator/internal/orchestrator/service_test.go) | `go test ./...` in each Go module, using its `go.mod` toolchain |
| [Audit processing](backend/audit-service/src/test/java/com/vigilant/audit_service/service/impl/KafkaAuditConsumerTest.java) | `bash mvnw test` from `backend/audit-service` with JDK 21 |
| [ONNX scoring](backend/ml-inference-service/tests/test_scorer.py) | With a Python 3.11 virtual environment active, run `python -m pip install -r requirements.txt` and `python -m pytest` from `backend/ml-inference-service` |

The [k6 suite](tests/performance/) defines these **HTTP test thresholds**. The scripts measure request duration and failure rate at the HTTP boundary, including ingestion acknowledgement. The scripts do not wait for scoring or audit indexing.

| Scenario | Peak virtual users | Configured p95 | Configured failure rate |
| --- | ---: | ---: | ---: |
| [Load](tests/performance/load_test.js) | 50 | < 200 ms | < 1% |
| [Stress](tests/performance/stress_test.js) | 1,000 | < 1,500 ms | < 5% |

The stress script needs valid gateway authentication for a meaningful run. To support an end-to-end latency or throughput claim, publish a run with the commit, environment, workload, intake rate, consumer lag, and time from acceptance to a queryable decision.

---

## 🤝 Author

**Naresh B A**

Principal Backend & AI Systems Engineer

[Portfolio](https://nareshba.dev/)

[![LinkedIn](https://img.shields.io/badge/LinkedIn-Naresh_B_A-0A66C2?style=flat-square&logo=linkedin&logoColor=white)](https://www.linkedin.com/in/naresh-b-a-1b5331243)
[![GitHub](https://img.shields.io/badge/GitHub-Phoenixarjun-181717?style=flat-square&logo=github&logoColor=white)](https://github.com/Phoenixarjun)

VIGILANT is released under the [MIT License](LICENSE).
