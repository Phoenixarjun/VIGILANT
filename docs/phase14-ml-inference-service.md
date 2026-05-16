# Phase 14: ML Inference Service — Dynamic ONNX Scoring

## Overview

The **ML Inference Service** is a high-performance Python/FastAPI service that serves trained ONNX models for real-time fraud scoring. It implements a **dynamic model registry** that discovers models from disk at startup and routes inference requests by tenant ID. The service is designed as a plug-and-play inference engine — adding a new model requires zero code changes, just placing artifacts in the correct directory.

### Service Properties

| Property | Value |
|----------|-------|
| Service Name | ml-inference-service |
| Port | 8000 |
| Framework | FastAPI (Python 3.12+) |
| Inference Engine | ONNX Runtime |
| Model Registry | Dynamic filesystem scan |
| Dynamic Routing | Redis/Valkey (champion model pointer) |
| Cold-Start Handling | Graceful default score 0.0 |

---

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                  ML Inference Service                       │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  POST /v1/score                                             │
│  { tenant_id: "ieee", features: {...} }                     │
│           │                                                  │
│           ▼                                                  │
│  ┌─────────────────┐     ┌──────────────────────────────┐   │
│  │   API Router     │────►│     ModelRegistry            │   │
│  │  (routes.py)    │     │  ┌────────────────────────┐  │   │
│  └─────────────────┘     │  │ tenant_id → {           │  │   │
│                          │  │   "ieee": {             │  │   │
│                          │  │     "model.onnx": ONNX  │  │   │
│                          │  │   },                    │  │   │
│                          │  │   "cc": { ... }         │  │   │
│                          │  │ }                       │  │   │
│                          │  └────────────────────────┘  │   │
│                          │           │                    │   │
│                          │           ▼ (Redis lookup)     │   │
│                          │  ┌────────────────────────┐   │   │
│                          │  │  Redis/Valkey           │   │   │
│                          │  │  champion:tenant → model│   │   │
│                          │  └────────────────────────┘   │   │
│                          └──────────────────────────────┘   │
│                                      │                       │
│                                      ▼                       │
│  ┌──────────────────────────────────────────────┐           │
│  │           ONNXRunner (scorer.py)             │           │
│  │  - Feature alignment (strict order)          │           │
│  │  - Missing value imputation (0.0 default)    │           │
│  │  - ONNX session.run()                        │           │
│  │  - Output parsing (probability extraction)   │           │
│  └──────────────────────────────────────────────┘           │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

---

## Dynamic Model Registry

### Discovery Mechanism

On startup, the `ModelRegistry` scans `MODEL_BASE_DIR` (default: `/app/models` or `mock_s3_bucket/models/` in dev) for tenant subdirectories:

```
MODEL_BASE_DIR/
├── cc/
│   ├── vigilantCC.onnx
│   ├── vigilantCC_features.json
│   └── vigilantCC_metrics.json
└── ieee/
    ├── vigilantIEEE.onnx
    ├── vigilantIEEE_features.json
    └── vigilantIEEE_metrics.json
```

Each `.onnx` file is matched with its corresponding `_features.json` contract to instantiate an `ONNXRunner`.

### Champion Model Routing

The registry supports **dynamic champion switching** via Redis/Valkey:

1. On each inference request, the registry checks Redis key `{VALKEY_CHAMPION_KEY_PREFIX}{tenant_id}` (default: `vigilant:routing:champion:{tenant_id}`)
2. If a champion is set, it returns that specific model's runner
3. If no champion is set (or Redis is unavailable), it falls back to the first available model for the tenant
4. Champions are promoted/demoted by the **MLOps Service** (Phase 16) via Redis

This enables **zero-downtime model swapping** — promote a challenger to champion without restarting the inference service.

### Plug-and-Play Model Addition

Adding a new model for a tenant:
1. Place `<model>.onnx` and `<model>_features.json` in `models/<tenant_id>/`
2. Optionally set `vigilant:routing:champion:<tenant_id>` in Redis
3. The inference service auto-discovers the model on next startup (or via hot-reload)

No code changes, no deployment — truly plug-and-play.

---

## Cold-Start Handling

When a scoring request arrives for an **unknown tenant** (no model loaded), the service returns a neutral score instead of failing:

```json
{
  "tenant_id": "vigilant_ecommerce",
  "score": 0.0,
  "is_fraud": false,
  "latency_ms": 0.35,
  "model_latency_ms": 0.0,
  "model_loaded": false
}
```

This graceful degradation allows the system to **collect data** for new tenants without orchestrator failures. Once sufficient data is collected and a model is trained and deployed, scoring automatically switches to model-based inference.

---

## ONNXRunner — Scoring Engine

### Feature Alignment

The `ONNXRunner.align_features()` method handles the critical task of **transforming incoming feature dictionaries** into the exact ordered tensor expected by the ONNX model:

- Iterates `expected_features` (loaded from `_features.json` contract)
- Extracts each feature value from the input dict, defaulting to `0.0` for missing values
- Converts to `float32` numpy array with shape `(1, num_features)`
- Handles non-numeric values gracefully (converts to `0.0`)

### Prediction Flow

1. Features arrive as `Dict[str, Any]` from the API request
2. `align_features()` produces `np.ndarray` in strict training order
3. `onnxruntime.InferenceSession.run()` executes the model
4. Output parsing extracts the positive class probability (class 1)
5. Returns `(score, latency_ms)` tuple

### Thread Safety

Each `ONNXRunner` holds its own `InferenceSession`. Sessions are thread-safe and can handle concurrent requests without locking — making the service horizontally scalable.

---

## API Endpoints

### POST /v1/score

Score a transaction for a given tenant.

**Request:**
```json
{
  "tenant_id": "ieee",
  "features": {
    "TransactionAmt": 150.0,
    "card1": 12345,
    "P_emaildomain": "gmail.com",
    ...
  }
}
```

**Response (model loaded):**
```json
{
  "tenant_id": "ieee",
  "model_name": "vigilantIEEE.onnx",
  "score": 0.87,
  "is_fraud": true,
  "latency_ms": 12.5,
  "model_latency_ms": 1.2,
  "model_loaded": true
}
```

**Response (cold-start / no model):**
```json
{
  "tenant_id": "vigilant_ecommerce",
  "score": 0.0,
  "is_fraud": false,
  "latency_ms": 0.35,
  "model_latency_ms": 0.0,
  "model_loaded": false
}
```

### GET /health

Returns service health and list of loaded tenants.

**Response:**
```json
{
  "status": "healthy",
  "loaded_tenants": ["cc", "ieee"]
}
```

---

## Configuration

| Environment Variable | Default | Description |
|---------------------|---------|-------------|
| `MODEL_BASE_DIR` | `/app/models` | Base directory for model scanning |
| `VALKEY_URL` | *(required)* | Redis connection for champion routing (no default — must be set via env or .env) |
| `VALKEY_CHAMPION_KEY_PREFIX` | `vigilant:routing:champion:` | Redis key prefix for champion model pointers |
| `LOG_LEVEL` | `INFO` | Logging level |
| `PORT` | `8000` | HTTP server port |

Local development fallback: if `/app/models` doesn't exist, the service automatically resolves to `mock_s3_bucket/models/` relative to the project root.

---

## Directory Structure

```
backend/ml-inference-service/
├── Dockerfile
├── requirements.txt
├── src/
│   ├── main.py                    # FastAPI app, lifespan, health endpoint
│   ├── api/
│   │   └── routes.py              # POST /v1/score endpoint
│   ├── core/
│   │   ├── config.py              # Settings (pydantic-settings)
│   │   └── registry.py            # ModelRegistry (dynamic scanner + Redis routing)
│   ├── schemas/
│   │   └── requests.py            # InferenceRequest Pydantic model
│   └── services/
│       └── scorer.py              # ONNXRunner (feature alignment + inference)
└── tests/
```

---

## Existing Tenants

| Tenant ID | Model | Status |
|-----------|-------|--------|
| `cc` | `vigilantCC.onnx` | ✅ Loaded |
| `ieee` | `vigilantIEEE.onnx` | ✅ Loaded |
| `vigilant_ecommerce` | — | ⏳ Cold-start (returns 0.0) |

When the VIGILANT E-Commerce model is trained (Phase 13), its artifacts just need to be placed in `models/vigilant_ecommerce/` — no code changes required.

---

## Key Design Decisions

| Decision | Rationale |
|----------|-----------|
| **ONNX Runtime** | Hardware-agnostic, no Python/XGBoost dependency, C++ optimized |
| **Dynamic registry** | New models = new directory, zero code changes |
| **Redis champion routing** | Zero-downtime model swaps without restart |
| **Feature contract** | Enforces strict feature ordering — prevents silent misalignment |
| **Graceful cold-start** | Allows data collection for new tenants without breaking the orchestration flow |
| **Thread-safe sessions** | ONNX sessions are concurrent-safe, enabling horizontal scaling |
