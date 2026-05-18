# Phase 16: MLOps Service — ML Engineer Command Center

## Overview

The **MLOps Service** is a Python/FastAPI Backend-For-Frontend (BFF) that powers the **ML Engineer Dashboard**. It aggregates data from multiple sources — model artifacts on disk, the feedback service PostgreSQL database, and Redis/Valkey routing state — to provide a unified view of model health, data drift, and ground truth accumulation. It also enables **champion/challenger model promotion** via Redis.

### Service Properties

| Property | Value |
|----------|-------|
| Service Name | mlops-service |
| Port | 8106 |
| Framework | FastAPI (Python 3.12+) |
| Database | PostgreSQL (reads training_dataset table) |
| Model Metadata | Filesystem scan of mock_s3_bucket/models/ |
| Dynamic Routing | Redis/Valkey (writes champion pointers) |
| CORS | http://localhost:3000 (Next.js frontend) |

---

## Architecture

```
┌──────────────────────────────────────────────────────────────────────┐
│                    MLOps Service (FastAPI BFF)                       │
│                                                                      │
│  ┌─────────────────────────────────────────────────────────────┐     │
│  │                  API Endpoints                              │     │
│  │  ┌─────────────────────────┐  ┌───────────────────────────┐ │     │
│  │  │  Metrics Router         │  │  Routing Router           │ │     │
│  │  │  GET  /feedback/stats   │  │  POST /models/promote     │ │     │
│  │  │  GET  /feedback/history │  │                           │ │     │
│  │  │  GET  /models/active    │  │                           │ │     │
│  │  │  GET  /drift/status     │  │                           │ │     │
│  │  │  GET  /drift/history    │  │                           │ │     │
│  │  │  GET  /pipeline/stats   │  │                           │ │     │
│  │  └──────────┬──────────────┘  └──────────┬────────────────┘ │     │
│  └─────────────┼────────────────────────────┼───────────────────┘     │
│                │                            │                         │
│                ▼                            ▼                         │
│  ┌─────────────────────────┐  ┌───────────────────────────┐          │
│  │  ML Metadata Service    │  │  Model Routing Service    │          │
│  │  - Scans model dirs     │  │  - Connects to Redis      │          │
│  │  - Reads metrics JSON   │  │  - Sets champion pointer  │          │
│  │  - Returns PR-AUC       │  │  - Gets current champion  │          │
│  └──────────┬──────────────┘  └──────────┬────────────────┘          │
│             │                            │                            │
└─────────────┼────────────────────────────┼────────────────────────────┘
              │                            │
              ▼                            ▼
  ┌────────────────────┐      ┌──────────────────────┐
  │  PostgreSQL         │      │  Redis/Valkey         │
  │  training_dataset   │      │  champion:tenant →    │
  │  (feedback labels)  │      │  model_name           │
  └────────────────────┘      └──────────────────────┘
              │
              ▼
  ┌────────────────────┐
  │  mock_s3_bucket/   │
  │  models/<tenant>/  │
  │  *_metrics.json    │
  └────────────────────┘
```

---

## API Endpoints

### Feedback & Ground Truth

#### GET /api/v1/mlops/feedback/stats

Returns label distribution from the training dataset.

**Response:**
```json
{
  "CONFIRM_FRAUD": 42,
  "MARK_SAFE": 156
}
```

#### GET /api/v1/mlops/feedback/history?limit=100

Returns recent ground truth entries (ordered by `created_at` DESC).

**Response:**
```json
[
  {
    "id": "uuid",
    "transaction_id": "txn-abc-123",
    "human_label": "CONFIRM_FRAUD",
    "features": {...},
    "investigator_id": "user-123",
    "created_at": "2026-05-15T10:30:00Z"
  }
]
```

### Model Discovery

#### GET /api/v1/mlops/models/active

Discovers active models by scanning the model artifacts directory and reading their metrics.

**Response:**
```json
{
  "active_models": [
    {
      "id": "ieee",
      "name": "vigilant-ieee-champion",
      "pr_auc": 0.8432,
      "deployed_at": "2026-05-14T08:00:00Z",
      "is_champion": true
    },
    {
      "id": "cc",
      "name": "vigilant-cc-champion",
      "pr_auc": 0.9671,
      "deployed_at": "2026-05-13T14:00:00Z",
      "is_champion": true
    }
  ],
  "discovery_timestamp": "2026-05-15T12:00:00Z"
}
```

Discovery logic:
1. For each tenant (`ieee`, `cc`), looks for `vigilant<Tenant>_metrics.json`
2. Reads `pr_auc` from the metrics file
3. Checks Redis for current champion status
4. Returns combined model metadata

### Drift Detection

#### GET /api/v1/mlops/drift/status

Estimates data drift by analyzing the recent label distribution in the training dataset.

**Response:**
```json
{
  "psi_score": 0.12,
  "status": "STABLE",
  "last_checked": "2026-05-15T12:00:00Z",
  "feature_store_latency_ms": 12.4
}
```

Drift estimation approach:
- Counts labels from the training dataset for the last 24 hours
- Computes fraud ratio vs. expected baseline
- PSI (Population Stability Index) proxy based on label distribution shifts
- Threshold: `PSI < 0.2` → `STABLE`, `PSI >= 0.2` → `WARNING`

#### GET /api/v1/mlops/drift/history

Returns temporal drift logs (last 5 hours with mocked variations based on real ingress counts).

### Pipeline Monitoring

#### GET /api/v1/mlops/pipeline/stats

Returns retraining pipeline metadata and real ingress statistics.

**Response:**
```json
{
  "next_run": "2026-05-15T02:00:00Z",
  "last_run_status": "SUCCESS",
  "dag_id": "fraud_retraining_v1",
  "labels_processed_today": 47
}
```

### Model Promotion

#### POST /api/v1/mlops/models/promote

Promotes a challenger model to champion by updating the Redis routing pointer.

**Request:**
```json
{
  "tenant": "ieee",
  "new_champion_name": "vigilantIEEE-v2.onnx"
}
```

**Response:**
```json
{
  "message": "Model promoted successfully",
  "tenant": "ieee",
  "champion": "vigilantIEEE-v2.onnx"
}
```

This operation:
1. Writes `vigilant:routing:champion:ieee` → `vigilantIEEE-v2.onnx` to Redis
2. The ML Inference Service picks up the new champion on the next inference request
3. **Zero-downtime** — no service restart required

---

## ML Engineer Dashboard (Frontend)

The MLOps Service powers the **ML Engineer Command Center** at `/mle/` in the frontend:

### Pages

| Route | Page | Description |
|-------|------|-------------|
| `/mle` | MLOps Command Center | Overview: drift index, active models, ground truth ingress |
| `/mle/models` | Model Metrics Hub | Detailed model comparison, routing registry |
| `/mle/drift` | Drift Monitor | Historical drift trends, feature distribution analysis |
| `/mle/pipeline` | Ingestion Pipeline | Pipeline DAG status, retraining schedule |

### API Integration

The frontend ML Engineer feature module (`features/ml-engineer/`) calls:

| Hook | Endpoint | Purpose |
|------|----------|---------|
| `useFeedbackStats()` | `GET /api/v1/mlops/feedback/stats` | Ground truth label counts |
| `useActiveModels()` | `GET /api/v1/mlops/models/active` | Model PR-AUC and champion status |
| `useDriftStatus()` | `GET /api/v1/mlops/drift/status` | Current drift PSI and stability |
| `useFeedbackHistory()` | `GET /api/v1/mlops/feedback/history` | Ground truth ingress stream |
| `promoteModel()` | `POST /api/v1/mlops/models/promote` | Promote challenger to champion |

### Role-Based Access

The ML Engineer pages are protected by role guard:
- Allowed roles: `MLE`, `ADMIN`
- Unauthorized users are redirected to the home page

---

## Model Routing Service

The `ModelRoutingService` manages the Redis-backed champion routing:

```python
# Set champion for a tenant
redis.set("vigilant:routing:champion:ieee", "vigilantIEEE-v2.onnx")

# Get current champion for a tenant
redis.get("vigilant:routing:champion:ieee")  # → "vigilantIEEE-v2.onnx"
```

This simple key-value pattern enables:
- **A/B testing** by changing the Redis pointer
- **Instant rollback** by setting the key back to the previous model
- **Canary deployments** by routing only specific tenants to new models

---

## ML Metadata Service

The `MLMetadataService` handles filesystem-based model discovery:

1. Scans `MODELS_DIR/<tenant>/` for metrics files
2. Falls back from `vigilant<Tenant>_metrics.json` to `vigilant<Tenant>.json`
3. Reads PR-AUC from the JSON
4. Gets file modification timestamp as deployment time
5. Checks Redis for champion status via `ModelRoutingService`

### Model Directory Scan Paths

| Tenant | Metrics File | Model File |
|--------|-------------|------------|
| IEEE | `models/ieee/vigilantIEEE_metrics.json` | `models/ieee/vigilantIEEE.onnx` |
| CC | `models/cc/vigilantCC_metrics.json` | `models/cc/vigilantCC.onnx` |

---

## Configuration

| Environment Variable | Default | Description |
|---------------------|---------|-------------|
| `MODELS_DIR` | `mock_s3_bucket/models/` | Base directory for model artifacts |
| `VALKEY_URL` | `redis://vigilant-valkey-features:6379/0` | Redis connection for champion routing |
| `DATABASE_URL` | *(required)* | PostgreSQL connection for training_dataset |

---

## Directory Structure

```
backend/mlops-service/
├── Dockerfile
├── requirements.txt
├── app/
│   ├── main.py                          # FastAPI app, CORS, health check
│   ├── api/
│   │   ├── schemas.py                   # Pydantic response models
│   │   └── routers/
│   │       ├── metrics.py               # GET endpoints (feedback, models, drift, pipeline)
│   │       └── routing.py               # POST /models/promote
│   ├── services/
│   │   ├── ml_metadata_service.py        # Model filesystem discovery
│   │   └── model_routing_service.py      # Redis champion management
│   └── infrastructure/
│       └── database.py                  # SQLAlchemy async (training_dataset model)
```

---

## Key Design Decisions

| Decision | Rationale |
|----------|-----------|
| **BFF pattern** | Separates frontend concerns from backend; aggregates multiple data sources |
| **Filesystem model discovery** | Zero-config — new models auto-appear in dashboard |
| **Redis-backed routing** | Enables zero-downtime champion promotion |
| **Async SQLAlchemy** | Non-blocking DB queries for responsive dashboard |
| **Graceful error handling** | Returns empty/fallback data instead of 500s — keeps UI alive |
| **CORS for localhost:3000** | Next.js dev server on port 3000 needs explicit allow-origin |
