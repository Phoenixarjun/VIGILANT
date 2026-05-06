# VIGILANT Timeout Analysis Report

## Root Cause

**File:** `backend/risk-orchestrator/internal/orchestrator/service.go:168`
**Issue:** The `ExecuteSaga` Fan-Out step uses a hardcoded **60ms timeout** (`context.WithTimeout(ctx, 60*time.Millisecond)`), which is insufficient for any network call to complete, especially when services are running in Docker containers with Redis lookups.

This 60ms timeout cascades:
1. Feature Service HTTP call fails (Redis lookup + HTTP roundtrip > 60ms)
2. Velocity Service gRPC call fails (Lua script + Redis + gRPC overhead > 60ms)
3. The errGroup returns `context deadline exceeded`
4. Orchestrator skips ML inference (uses fallback with its own 20ms timeout at `ml_client.go:71`)
5. Rules service trips Circuit Breaker due to repeated failures
6. Default REVIEW decision with risk_score=0 is returned

## Context Trace

```
ExecuteSaga (service.go:167)
└─ fanOutCtx = 60ms timeout (line 168) ← ROOT CAUSE
   ├─ errGroup created with fanOutCtx (line 182)
   │  ├─ featureClient.EnrichFeatures(fanOutCtx, ...) (line 185)
   │  │  └─ HTTP POST to feature-service:8102 (feature_client.go:56)
   │  │     └─ http.Client has NO timeout (line 34-39)
   │  │        └─ But fanOutCtx cancels after 60ms ← FAILS HERE
   │  │
   │  └─ velocityClient.CheckVelocity(fanOutCtx, ...) (line 205)
   │     └─ gRPC call to velocity-service:50052 (velocity_client.go:113)
   │        └─ Lua script executes 5 Redis commands (lua_scripts.go:14-23)
   │           └─ ZRANGE + Lua loop for total_spend calculation
   │              └─ fanOutCtx cancels after 60ms ← FAILS HERE
   │
   └─ eg.Wait() returns context.DeadlineExceeded (line 222-224)

ML Score (line 229)
└─ mlClient.ScoreWithFallback(ctx, ...)
   └─ mlCtx = 20ms timeout (ml_client.go:71) ← SECONDARY ISSUE
      └─ HTTP POST to ml-inference:8000/v1/score
         └─ 20ms insufficient for ML inference ← ALWAYS FAILS

Rules Evaluation (line 250)
└─ evaluateRules(ctx, ...)
   └─ rulesClient.Evaluate(ctx, ...)
      └─ Circuit Breaker trips after 3 failures (rules_client.go:64)
         └─ Returns ErrCircuitOpen → REVIEW decision
```

## Timeout Configuration Audit

| Location | Configured Value | Source | Issue |
|----------|-----------------|----------------|-------|
| `service.go:168` (Fan-Out) | **60ms** | Hardcoded | ⚠️ ROOT CAUSE - Too aggressive |
| `service.go:44` (Execute) | 3000ms | Hardcoded | OK for non-saga path |
| `main.go:30` (RequestTimeout) | 1000ms | Env var `ORCHESTRATOR_REQUEST_TIMEOUT_MS` | Not used in Saga path |
| `ml_client.go:71` (ML Fallback) | **20ms** | Hardcoded | ⚠️ Too aggressive for ML |
| `feature_client.go:37` (Dial) | 500ms | Hardcoded | OK, but client has no overall timeout |
| `velocity_client.go` (gRPC) | None | - | Relies on parent context |
| `redis_client.go:28-30` | 5s/3s/3s | Hardcoded | OK for Redis operations |
| Docker `ORCHESTRATOR_REQUEST_TIMEOUT_MS` | 1000 | docker-compose.yml:292 | Not used in Fan-Out |

## Fix Plan

### 1. Fix Fan-Out Timeout (CRITICAL)

**File:** `backend/risk-orchestrator/internal/orchestrator/service.go`
**Line:** 168

Change from:
```go
fanOutCtx, fanOutCancel := context.WithTimeout(ctx, 60*time.Millisecond)
```

Change to:
```go
fanOutCtx, fanOutCancel := context.WithTimeout(ctx, 2000*time.Millisecond)
```

Also update the `RequestTimeout` field to be used in `ExecuteSaga`, or add a new environment variable `ORCHESTRATOR_FANOUT_TIMEOUT_MS`.

### 2. Fix ML Client Timeout (CRITICAL)

**File:** `backend/risk-orchestrator/internal/clients/ml_client.go`
**Line:** 71

Change from:
```go
mlCtx, cancel := context.WithTimeout(ctx, 20*time.Millisecond)
```

Change to:
```go
mlCtx, cancel := context.WithTimeout(ctx, 500*time.Millisecond)
```

### 3. Fix API Gateway Routing

**File:** `backend/api-gateway/src/main/resources/application.yml`
**Lines:** 116-125

The gateway currently routes `/api/v1/transactions/**` to `risk-orchestrator:8080`, but the orchestrator no longer serves HTTP for transactions. It should route to the `ingestion-service`.

Change from:
```yaml
        - id: risk-orchestrator
          uri: ${RISK_ORCHESTRATOR_URL:http://risk-orchestrator:8080}
          predicates:
            - Path=/api/v1/transactions/**
```

Change to:
```yaml
        - id: ingestion-service
          uri: ${INGESTION_SERVICE_URL:http://ingestion-service:8087}
          predicates:
            - Path=/api/v1/transactions/**
          filters:
            - RewritePath=/api/v1/transactions(?<segment>/?.*), /api/v1/ingest$\{segment}
```

### 4. Add Environment Variable for Fan-Out Timeout

**File:** `backend/risk-orchestrator/cmd/api/main.go`
Add after line 31:
```go
fanOutTimeoutMs := getEnvInt("ORCHESTRATOR_FANOUT_TIMEOUT_MS", 2000)
fanOutTimeout := time.Duration(fanOutTimeoutMs) * time.Millisecond
```

Update the Orchestrator struct to include this field, and pass it to `ExecuteSaga`.

**File:** `infra/docker-compose.yml`
Add to `risk-orchestrator` environment:
```yaml
      - ORCHESTRATOR_FANOUT_TIMEOUT_MS=2000
```

### 5. Optimize Velocity Lua Script (Performance)

**File:** `backend/velocity-service/internal/cache/lua_scripts.go`
**Lines:** 26-41

The `ZRANGE key 0 -1` returns ALL members and then iterates in Lua to calculate total spend. This is O(n) and slow.

Optimization: Maintain a separate Redis key for total spend (e.g., `velocity:spend:{userID}`) and update it atomically with `ZADD`.

### 6. Verify Feature Service

The feature service at `backend/feature-service/app/services/feature_service.py:23` makes a synchronous Redis call. Ensure:
- Valkey is healthy (it is according to `docker ps`)
- The cache client has appropriate timeouts
- The service can handle missing UserID gracefully for CC profile data

## Summary of Changes Required

| Priority | File | Change |
|----------|------|--------|
| P0 | `service.go:168` | Change 60ms → 2000ms |
| P0 | `ml_client.go:71` | Change 20ms → 500ms |
| P0 | `application.yml:116-125` | Route to ingestion-service |
| P1 | `main.go` + `service.go` | Add FANOUT_TIMEOUT env var |
| P2 | `lua_scripts.go:26-41` | Optimize total spend calculation |
| P2 | `docker-compose.yml` | Add FANOUT_TIMEOUT env |

## Verification Steps

After applying fixes:
1. Rebuild and restart: `docker compose -f infra/docker-compose.yml up -d --build risk-orchestrator api-gateway`
2. Check orchestrator logs: `docker logs vigilant-risk-orchestrator --tail 20`
3. Run simulation and verify ML inference is actually called
4. Check that Feature and Velocity services complete within the new timeout
5. Verify Circuit Breaker doesn't trip (check rules-client logs)
