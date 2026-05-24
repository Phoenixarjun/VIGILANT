# Phase 18: AI Service — AI Control Room & LangGraph Fraud Analysis

## Overview

The **AI Service** is a Python/FastAPI (3.12+) backend that serves as the **AI Control Room** for the VIGILANT platform. It provides three core capabilities:

1. **AI Control Room (Admin)** — Secure management of LLM provider credentials (NVIDIA, OpenRouter) with Fernet-encrypted API keys stored in PostgreSQL.
2. **LangGraph Fraud Investigator (Investigator)** — A LangGraph-powered agentic workflow that fans out to feature, audit, and graph services, applies PII masking and token optimization, and produces structured fraud verdicts.
3. **Role-Specific AI Assistants** — ML Engineer drift translator (statistical → plain-English) and Platform OPS DLQ explainer (dead-letter root cause analysis).

### Service Properties

| Property | Value |
|----------|-------|
| Service Name | ai-service |
| Port | 8107 |
| Framework | FastAPI (Python 3.12+) |
| Database | PostgreSQL (`saga_db` — shared with orchestrator) |
| LLM Providers | NVIDIA NIM, OpenRouter (configurable) |
| Encryption | Fernet symmetric key (`cryptography` library) |
| Tracing | OpenTelemetry → Zipkin (conditional) |
| Metrics | Prometheus (`/metrics` via `prometheus-fastapi-instrumentator`) |
| Langfuse | Optional LLM observability (public + secret keys) |

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                        AI Service (FastAPI :8107)                           │
│                                                                             │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                         API Layer                                    │   │
│  │                                                                       │   │
│  │  /api/v1/admin/ai-providers      (Admin — CRUD providers)             │   │
│  │  /api/v1/ai/analyze/{txn_id}     (Investigator — LangGraph verdict)   │   │
│  │  /api/v1/ai/verdict/{txn_id}     (Agent — legacy saga verdict)        │   │
│  │  /api/v1/ai/mle/explain-drift    (MLE — drift translation)            │   │
│  │  /api/v1/ai/ops/analyze-dlq      (OPS — DLQ explanation)              │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                  │                                          │
│  ┌───────────────────────────────┼──────────────────────────────────────┐  │
│  │                    Security Layer (Choke Point)                       │  │
│  │                                                                       │  │
│  │  ┌───────────────────┐  ┌────────────────────┐  ┌────────────────┐  │  │
│  │  │ Fernet Encryption │  │ PII Masking (Regex)│  │ Token Optimizer│  │  │
│  │  │ CryptoManager     │  │ sanitize_prompt()  │  │ optimize_context│  │  │
│  │  │ encrypt/decrypt   │  │ <REDACTED_CC>      │  │ 3-stage pruning│  │  │
│  │  │ API keys at rest  │  │ <REDACTED_IP>      │  │ max_tokens=4000│  │  │
│  │  └───────────────────┘  └────────────────────┘  └────────────────┘  │  │
│  └───────────────────────────────┬──────────────────────────────────────┘  │
│                                  │                                          │
│  ┌───────────────────────────────┼──────────────────────────────────────┐  │
│  │                 LangGraph Orchestrators                              │  │
│  │                                                                       │  │
│  │  ┌─────────────────────────────────────────────────────────────────┐  │  │
│  │  │  FraudOrchestrator (Phase 4 — Agent with Tool Calling)           │  │  │
│  │  │                                                                   │  │  │
│  │  │  ┌─────────┐  ┌──────────┐  ┌────────────┐  ┌─────────────┐   │  │  │
│  │  │  │  Agent   │  │  Tools   │  │  LLM Call  │  │  Synthesize  │   │  │  │
│  │  │  │  Node    │→ │  Node    │→ │  (Decrypt) │→ │  Verdict     │   │  │  │
│  │  │  └─────────┘  └──────────┘  └────────────┘  └─────────────┘   │  │  │
│  │  └─────────────────────────────────────────────────────────────────┘  │  │
│  │                                                                       │  │
│  │  ┌─────────────────────────────────────────────────────────────────┐  │  │
│  │  │  AgentOrchestrator (Legacy — Saga Fan-Out)                      │  │  │
│  │  │                                                                   │  │  │
│  │  │  gather_context → analyze_velocity + analyze_rules +             │  │  │
│  │  │                    analyze_fraud_ring → synthesize_verdict       │  │  │
│  │  └─────────────────────────────────────────────────────────────────┘  │  │
│  └───────────────────────────────┬──────────────────────────────────────┘  │
└──────────────────────────────────┼──────────────────────────────────────────┘
                                   │
         ┌─────────────────────────┼─────────────────────────────┐
         │                         │                             │
         ▼                         ▼                             ▼
  ┌──────────────┐       ┌────────────────┐          ┌──────────────────┐
  │  Feature      │       │  Audit          │          │  Graph            │
  │  Service      │       │  Service        │          │  Service          │
  │  :8102        │       │  :8103          │          │  :8085            │
  │  POST /enrich │       │  GET /audits/   │          │  GET /graph/user/ │
  └──────────────┘       └────────────────┘          └──────────────────┘
```

---

## Database Schema

### Table: `ai_provider_config`

Stores encrypted LLM provider credentials.

```sql
CREATE TABLE ai_provider_config (
    id SERIAL PRIMARY KEY,
    provider_name VARCHAR(100) NOT NULL UNIQUE,
    model_name VARCHAR(100) NOT NULL DEFAULT '',
    encrypted_api_key TEXT NOT NULL,
    is_active BOOLEAN DEFAULT TRUE,
    updated_at TIMESTAMPTZ DEFAULT now()
);
```

### Table: `ai_analytics`

Audit trail for AI service invocations (token usage, latency per role/action).

```sql
CREATE TABLE ai_analytics (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(100) NOT NULL,
    role VARCHAR(50) NOT NULL,
    action_type VARCHAR(100) NOT NULL,
    model_used VARCHAR(100),
    total_tokens INTEGER,
    latency_ms INTEGER,
    timestamp TIMESTAMPTZ DEFAULT now()
);
```

---

## AI Control Room (Admin API)

### API Key Encryption (Fernet)

The `CryptoManager` class in `app/core/security.py` provides symmetric encryption/decryption:

```python
from cryptography.fernet import Fernet

class CryptoManager:
    def __init__(self, key: str):
        self._fernet = Fernet(key.encode())

    def encrypt(self, value: str) -> str:
        return self._fernet.encrypt(value.encode()).decode()

    def decrypt(self, encrypted: str) -> str:
        return self._fernet.decrypt(encrypted.encode()).decode()
```

The encryption key is loaded from the `FERNET_ENCRYPTION_KEY` environment variable (value in `.env`: `5QMQN7WDh3QCSeKMRtmHWqMDL4eyrBWGTuXIw1xKCz8=`).

### Admin Endpoints

Router prefix: `/api/v1/admin` — Tags: `["Admin - AI Providers"]`

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/v1/admin/ai-providers` | `X-Role: ADMIN` | Create a new LLM provider (encrypts API key) |
| GET | `/api/v1/admin/ai-providers` | `X-Role: ADMIN` | List all providers (no key returned) |
| PATCH | `/api/v1/admin/ai-providers/{id}` | `X-Role: ADMIN` | Toggle provider active/inactive |
| DELETE | `/api/v1/admin/ai-providers/{id}` | `X-Role: ADMIN` | Delete a provider |

### Schemas

```json
// POST /api/v1/admin/ai-providers — Request
{
  "provider_name": "nvidia",
  "model_name": "nvidia/llama-3.1-nemotron-70b-instruct",
  "api_key": "nvapi-..."
}

// Response
{
  "id": 1,
  "provider_name": "nvidia",
  "model_name": "nvidia/llama-3.1-nemotron-70b-instruct",
  "is_active": true
}

// PATCH /api/v1/admin/ai-providers/1 — Request
{
  "is_active": false
}
```

---

## LangGraph Orchestrators

### FraudOrchestrator (New — Tool-Calling Agent)

Used by the Investigator `analyze` endpoint. Implements a LangGraph `StateGraph` with two nodes and a conditional edge.

#### State Definition

```python
class AgentState(TypedDict):
    messages: Annotated[list, add_messages]
    transaction_id: str
    final_verdict: dict
```

#### Graph Structure

```
  agent (entry point)
   /    \
tools   end (conditional — if tool result present, go back to agent)
   \    /
   agent
```

#### Nodes

| Node | Function | Description |
|------|----------|-------------|
| `agent_node` | Calls LLM with tool bindings | If tool results exist in messages, invokes LLM directly; otherwise binds tools and triggers tool calls |
| `tool_node` | Executes called tools | Parses tool calls, executes `fetch_transaction_audit`, `fetch_user_velocity`, `fetch_fraud_ring`, returns `ToolMessage` results |

#### Decision Function

`should_continue`: Returns `"tools"` if last message has `tool_calls`, else `"end"`.

#### Execution Flow

1. System prompt instructs the LLM to **always** use all three tools before producing a verdict
2. LLM generates tool calls → `agent_node` → `tool_node` executes tools → results fed back → `agent_node` synthesizes
3. Final verdict extracted via robust JSON parsing with 6-phase fallback

```python
async def execute(self, transaction_id: str) -> dict:
    # System prompt mandates tool usage before verdict
    # Final output must be valid JSON:
    # {"risk_level": "LOW"|"MEDIUM"|"HIGH"|"CRITICAL",
    #  "reasoning": [...],
    #  "action": "ALLOW"|"REVIEW"|"BLOCK"}
```

### AgentOrchestrator (Legacy — Saga Fan-Out)

Used by the `verdict` endpoint for backward compatibility. Implements a 5-node saga pattern.

#### State Definition

```python
class SagaAgentState(TypedDict):
    transaction_id: str
    user_id: str
    role: str
    audit_context: str
    velocity_context: str
    fraud_ring_context: str
    velocity_analysis: str
    rules_analysis: str
    fraud_ring_analysis: str
    verdict: str          # "APPROVE" | "REVIEW" | "DECLINE"
    risk_score: int       # 0-100
    reasoning: List[str]
```

#### Graph Structure

```
        gather_context (entry point)
       /         |          \
analyze_velocity  analyze_rules  analyze_fraud_ring
       \         |          /
        synthesize_verdict
               |
              END
```

#### Nodes

| Node | Description |
|------|-------------|
| `gather_context` | Calls audit service, parses `user_id`, then concurrently fetches velocity + fraud ring via `asyncio.gather()` |
| `analyze_velocity` | Sends velocity data to routing LLM (NVIDIA preferred) |
| `analyze_rules` | Sends audit/rules data to routing LLM |
| `analyze_fraud_ring` | Sends graph data to routing LLM |
| `synthesize_verdict` | Consolidates three analyses via reasoning LLM (OpenRouter preferred) |

---

## Fan-Out Tool Calling Architecture

### Internal Service Clients

The `ClusterAPIClient` (`app/services/api_clients.py`) provides async HTTP clients to three internal services, each with a **strict 2.0-second timeout**:

| Service | Env Variable | Default URL | Method | Endpoint |
|---------|-------------|-------------|--------|----------|
| **Audit Service** | `AUDIT_SERVICE_URL` | `http://audit-service:8103` | GET | `/api/v1/audits/{transaction_id}` |
| **Feature Service** | `FEATURE_SERVICE_URL` | `http://feature-service:8102` | POST | `/api/v1/features/enrich` |
| **Graph Service** | `GRAPH_SERVICE_URL` | `http://graph-service:8085` | GET | `/api/v1/graph/user/{user_id}` |

### LangChain Tools

Three `@tool`-decorated functions wrap the API client with security and optimization:

```python
@tool
async def fetch_transaction_audit(transaction_id: str) -> str:
    """Retrieves decision metadata, triggered rules, risk score."""
    raw = await api_client.get_audit(transaction_id)
    optimized = optimize_context(raw, max_tokens=2000)
    return sanitize_prompt(optimized)

@tool
async def fetch_user_velocity(user_id: str) -> str:
    """Retrieves velocity metrics, frequencies, chargeback ratios."""
    raw = await api_client.get_user_features(user_id)
    optimized = optimize_context(raw, max_tokens=2000)
    return sanitize_prompt(optimized)

@tool
async def fetch_fraud_ring(user_id: str) -> str:
    """Retrieves network relationship graph for a user."""
    raw = await api_client.get_fraud_ring(user_id)
    optimized = optimize_context(raw, max_tokens=2000)
    return sanitize_prompt(optimized)
```

### Graph Service Fallback

If the Graph Service is unreachable or times out, the API client returns a **simulated fraud ring** to maintain agent intelligence:

```json
{
  "status": "simulated_fallback",
  "user_id": "usr-456",
  "graph_summary": {
    "shared_devices_count": 2,
    "shared_ips_count": 1,
    "risk_profile": "MEDIUM"
  },
  "nodes": [
    {"id": "usr-456", "label": "User", "risk_score": 45},
    {"id": "dev-linked-abcd", "label": "Shared Device", "fingerprint": "fp-899120a"},
    {"id": "user-linked-b7a", "label": "Linked Account", "relationship": "shared_device"}
  ],
  "edges": [
    {"source": "usr-456", "target": "dev-linked-abcd", "type": "USED"},
    {"source": "user-linked-b7a", "target": "dev-linked-abcd", "type": "USED"}
  ]
}
```

---

## Security Layer

### PII Masking (Regex)

The `sanitize_prompt()` function in `app/core/security_guards.py` scrubs sensitive data before sending to the LLM:

```python
import re

IP_REGEX = re.compile(
    r'\b(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\b'
)

CC_REGEX = re.compile(
    r'\b(?:\d[ -]*?){13,16}\b'
)

def sanitize_prompt(text: str) -> str:
    sanitized = CC_REGEX.sub("<REDACTED_CC>", text)
    sanitized = IP_REGEX.sub("<REDACTED_IP>", sanitized)
    return sanitized
```

| Pattern | Regex | Replacement |
|---------|-------|-------------|
| IPv4 Addresses | Full octet-matching regex with 25[0-5] ranges | `<REDACTED_IP>` |
| Credit Card Numbers | 13-16 digit sequences with optional separators | `<REDACTED_CC>` |

### Token Context Optimization

The `optimize_context()` function in `app/core/token_optimizer.py` prevents context window overflow with a 3-stage pruning strategy:

1. **Token estimation**: 1 token ≈ 4 characters (default `max_tokens=4000`, tools use `max_tokens=2000`)
2. **Priority 1 — Truncate lists**: Arrays >5 elements are reduced to 3 items + `"... truncated N items"`
3. **Priority 2 — Truncate text fields**: Heavy keys (`raw_payload`, `payload`, `error_log`, `stack_trace`, `debug_info`) >200 chars are truncated
4. **Priority 3 — Hard truncation**: `serialized[:char_limit] + "... [TRUNCATED - CONTEXT LIMIT REACHED]"`

### API Key Security

| Layer | Location | Mechanism |
|-------|----------|-----------|
| **At rest** | `ai_provider_config.encrypted_api_key` | Fernet symmetric encryption |
| **In transit** | `llm_factory.py` | Decrypted in-memory, passed directly to `ChatOpenAI`, never logged |
| **Telemetry** | Langfuse callback | API key excluded from Langfuse traces |

### Role-Based Access

All endpoints enforce role checks via the `X-Role` HTTP header:

| Endpoint | Allowed Roles |
|----------|---------------|
| `POST /api/v1/admin/ai-providers` | `ADMIN` |
| `GET /api/v1/admin/ai-providers` | `ADMIN` |
| `PATCH /api/v1/admin/ai-providers/{id}` | `ADMIN` |
| `DELETE /api/v1/admin/ai-providers/{id}` | `ADMIN` |
| `POST /api/v1/ai/analyze/{transaction_id}` | `INVESTIGATOR` |
| `POST /api/v1/ai/verdict/{transaction_id}` | `INVESTIGATOR`, `ADMIN` |
| `POST /api/v1/ai/mle/explain-drift` | `MLE`, `ADMIN` |
| `POST /api/v1/ai/ops/analyze-dlq` | `OPS`, `ADMIN` |

---

## Role-Based Endpoints

### 1. Investigator — Risk Verdict

`POST /api/v1/ai/analyze/{transaction_id}`

Triggers the `FraudOrchestrator` LangGraph agent which fans out to audit, feature, and graph services, then synthesizes a structured verdict.

**Auth:** `X-Role: INVESTIGATOR` only

**Response:**
```json
{
  "risk_level": "HIGH",
  "reasoning": [
    "Velocity analysis: 15 transactions in 5 minutes (threshold: 10/24h)",
    "Rules triggered: VEL-001 (High Value Transaction), VEL-002 (Velocity Burst)",
    "Fraud ring: 2 linked accounts share device fingerprint fp-899120a"
  ],
  "action": "BLOCK"
}
```

### 2. ML Engineer — Drift Translation

`POST /api/v1/ai/mle/explain-drift`

Translates statistical model drift metrics (PSI, KS) into plain-English explanations with retraining recommendations.

**Auth:** `X-Role: MLE` or `ADMIN`

**Request:**
```json
{
  "psi_score": 0.35,
  "ks_score": 0.28,
  "drifting_features": ["transaction_amount", "account_age_days", "ip_risk_score"],
  "model_name": "vigilant-ieee-champion"
}
```

**Response:**
```json
{
  "explanation": "The Population Stability Index (PSI) of 0.35 indicates a significant distribution shift in model input features, particularly 'transaction_amount' which shows a 40% increase in mean value since training.",
  "recommendation": "Initiate shadow deployment of challenger model trained on data from the last 7 days. Schedule full retraining within 48 hours.",
  "severity": "HIGH"
}
```

### 3. Platform OPS — DLQ Explainer

`POST /api/v1/ai/ops/analyze-dlq`

Analyzes dead-letter queue events to identify root causes and provide remediation recommendations.

**Auth:** `X-Role: OPS` or `ADMIN`

**Request:**
```json
{
  "event_id": "dlq-001",
  "raw_payload": "{ \"transaction_id\": \"txn-789\", \"amount\": 15000, ... }",
  "error_reason": "org.apache.kafka.common.errors.TimeoutException: Failed to update record after 30000ms"
}
```

**Response:**
```json
{
  "event_id": "dlq-001",
  "root_cause": "Kafka producer timeout due to broker unavailability during the transaction scoring window",
  "recommendation": "Increase max.block.ms to 60000 and enable idempotent producer with retries=5",
  "severity": "MEDIUM",
  "explanation": [
    "The producer timed out while attempting to commit the offset for transaction txn-789",
    "The broker was likely under load from the concurrent batch scoring pipeline"
  ]
}
```

### 4. Agent (Legacy — Backward Compat)

`POST /api/v1/ai/verdict/{transaction_id}`

**Auth:** `X-Role: INVESTIGATOR` or `ADMIN`

**Response:**
```json
{
  "transaction_id": "txn-abc-123",
  "verdict": "REVIEW",
  "risk_score": 72,
  "reasoning": ["High velocity detected", "New account flagged"],
  "analyses": {
    "velocity": "15 transactions in 5 minutes...",
    "rules": "VEL-001, VEL-002 triggered...",
    "fraud_ring": "2 linked accounts..."
  }
}
```

---

## Secure LLM Factory

The `get_secure_llm()` function in `app/core/llm_factory.py` handles dynamic provider routing and secure credential resolution:

### Provider Selection Logic

| `task_type` | Preferred Provider | Fallback Base URL |
|-------------|-------------------|-------------------|
| `routing`, `tool` | NVIDIA (checks `"nvidia"` in `provider_name`) | `https://integrate.api.nvidia.com/v1` |
| `reasoning` | OpenRouter (checks `"openrouter"` in `provider_name`) | `https://openrouter.ai/api/v1` |

### Flow

1. Query `ai_provider_config` for active providers (`is_active = true`)
2. Select provider based on `task_type` priority
3. Decrypt API key using `CryptoManager.decrypt()`
4. If Langfuse credentials configured, attach `CallbackHandler` for LLM observability
5. Instantiate `ChatOpenAI(model, api_key, base_url, temperature=0.5, callbacks)`

---

## Configuration

| Environment Variable | Default | Description |
|---------------------|---------|-------------|
| `PORT` | `8107` | HTTP server port |
| `DB_URL` | `postgresql://saga_admin:saga_password@postgres-orchestrator:5432/saga_db` | PostgreSQL connection |
| `FERNET_ENCRYPTION_KEY` | (required) | 44-char base64 Fernet key for API key encryption |
| `LANGFUSE_PUBLIC_KEY` | (optional) | Langfuse telemetry public key |
| `LANGFUSE_SECRET_KEY` | (optional) | Langfuse telemetry secret key |
| `LANGFUSE_HOST` | (optional) | Langfuse host URL |
| `ZIPKIN_URL` | (optional) | Zipkin endpoint for distributed tracing |
| `FEATURE_SERVICE_URL` | `http://feature-service:8102` | Feature service internal URL |
| `AUDIT_SERVICE_URL` | `http://audit-service:8103` | Audit service internal URL |
| `GRAPH_SERVICE_URL` | `http://graph-service:8085` | Graph service internal URL |

---

## Observability

### OpenTelemetry → Zipkin

Conditionally enabled via `ZIPKIN_URL` environment variable:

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

### Prometheus Metrics

`/metrics` endpoint exposed via `prometheus-fastapi-instrumentator`:

```python
from prometheus_fastapi_instrumentator import Instrumentator
Instrumentator().instrument(app).expose(app, endpoint="/metrics")
```

### Langfuse (Optional LLM Observability)

When `LANGFUSE_PUBLIC_KEY` and `LANGFUSE_SECRET_KEY` are configured, all LLM calls are traced through Langfuse with session context (`user_id`).

---

## Directory Structure

```
backend/ai-service/
├── Dockerfile
├── pyproject.toml
├── requirements.txt
├── .env                                 # FERNET_ENCRYPTION_KEY, DB_URL, etc.
└── app/
    ├── main.py                          # FastAPI app, CORS, OpenTelemetry, Prometheus
    ├── api/
    │   ├── dependencies.py              # (empty — reserved)
    │   └── endpoints/
    │       ├── admin.py                 # AI Provider CRUD (encrypted API keys)
    │       ├── agent.py                 # Legacy verdict endpoint
    │       ├── investigator.py           # LangGraph fraud analysis
    │       ├── mle.py                   # Drift translation endpoint
    │       └── ops.py                   # DLQ analysis endpoint
    ├── core/
    │   ├── agent_state.py               # LangGraph state TypedDicts
    │   ├── config.py                    # Settings from environment
    │   ├── llm_factory.py               # Secure LLM provider resolution
    │   ├── orchestrator.py              # FraudOrchestrator + AgentOrchestrator
    │   ├── security.py                  # CryptoManager (Fernet encrypt/decrypt)
    │   ├── security_guards.py           # PII masking (IP, CC regex)
    │   ├── token_optimizer.py           # 3-stage context pruning
    │   └── tools.py                     # LangChain @tool definitions
    ├── infrastructure/
    │   └── database.py                  # SQLAlchemy engine, session, Base
    ├── models/
    │   └── domain.py                    # AIProviderConfig, AIAnalytics ORM models
    └── services/
        └── api_clients.py              # ClusterAPIClient (feature/audit/graph HTTP)
```

---

## Frontend Integration

### Pages

| Route | Component | Purpose |
|-------|-----------|---------|
| `/admin/ai-control` | `AIControlRoomPage` | Add/list/toggle/delete LLM providers |
| `/investigator/queue/[id]` | `AnalyzeAiButton` + `AiVerdictCard` | Trigger AI fraud analysis, display verdict |
| `/mle/drift` | `DriftExplanationPanel` | AI-driven drift translation |
| `/platform/dlq` | `DlqAiAnalysisButton` | AI-powered DLQ root cause analysis |

### Server Actions

| Action | Endpoint | Source File |
|--------|----------|-------------|
| `saveAiProvider()` | `POST /api/v1/admin/ai-providers` | `src/features/admin/actions/ai-config.actions.ts` |
| `toggleAiProvider()` | `PATCH /api/v1/admin/ai-providers/{id}` | same |
| `deleteAiProvider()` | `DELETE /api/v1/admin/ai-providers/{id}` | same |
| `triggerAiAnalysis()` | `POST http://localhost:8081/api/v1/ai/analyze/{txnId}` | `src/features/investigator/actions/ai-analysis.actions.ts` |
| `explainMlDrift()` | `POST http://localhost:8081/api/v1/ai/mle/explain-drift` | `src/features/ml-engineer/actions/ml-drift.actions.ts` |
| `analyzeDlqEvent()` | `POST http://localhost:8081/api/v1/ai/ops/analyze-dlq` | `src/features/platform/actions/dlq-ai.actions.ts` |

---

## Key Design Decisions

| Decision | Rationale |
|----------|-----------|
| **Fernet encryption for API keys** | Symmetric encryption with a single master key — simple, auditable, no HSM dependency |
| **LangGraph StateGraph for investigator** | Enables tool-calling agent pattern where LLM decides which services to query and in what order |
| **Legacy saga orchestrator preserved** | Backward compatibility — the `verdict` endpoint still serves existing frontend integrations |
| **2.0s timeout on internal calls** | Guarantees tight P99 latency SLA for the AI endpoint |
| **Simulated fraud ring fallback** | Maintains agent intelligence even when graph database is cold or unavailable |
| **Regex PII masking before LLM** | Prevents sensitive data from leaving the service boundary |
| **Three-stage token pruning** | Ensures context window is never exceeded regardless of payload size |
| **Provider routing by task type** | Optimizes cost/performance: NVIDIA for routing/tool tasks, OpenRouter for reasoning |
