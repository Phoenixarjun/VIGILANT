# Phase 8: Chaos & Traffic Simulator - Technical Documentation

## Table of Contents
1. [Overview](#overview)
2. [Architecture](#architecture)
3. [Directory Structure](#directory-structure)
4. [Backend Implementation](#backend-implementation)
   - [Worker Pool Pattern](#worker-pool-pattern)
   - [API Endpoints](#api-endpoints)
   - [Request/Response Models](#requestresponse-models)
5. [Frontend Implementation](#frontend-implementation)
   - [Feature Module Structure](#feature-module-structure)
   - [Components](#components)
   - [API Service](#api-service)
6. [Integration](#integration)
7. [Deployment](#deployment)
8. [Usage Examples](#usage-examples)
9. [Troubleshooting](#troubleshooting)
10. [Phase Completion](#phase-completion)

---

## Overview

The **Chaos Simulator** is a controlled chaos engineering tool for the VIGILANT Risk Operations Console. It generates synthetic transaction traffic at scale to stress-test risk scoring models and velocity rules under high load conditions.

### Purpose

- **Load Testing**: Simulate production-like traffic volumes
- **Chaos Engineering**: Test system resilience under stress
- **Risk Model Validation**: Verify decision patterns under various scenarios
- **Velocity Rule Testing**: Ensure rate limiting works correctly

### Technology Stack

| Component | Technology |
|-----------|-------------|
| Backend | Go 1.22 |
| HTTP Router | chi/v5 |
| Frontend | Next.js 15 (React 19) |
| State Management | React hooks |
| HTTP Client | Next.js API utility |
| Design System | CSS Variables (Dark Mode) |

### Key Features

1. **Two Simulation Modes**: Random traffic or targeted user attacks
2. **Bounded Concurrency**: Max 5000 concurrent workers
3. **Real-time Metrics**: Success rate, block rate, P95/P99 latency
4. **Admin-Only Access**: Role-based protection
5. **Dark Mode UI**: Consistent with VIGILANT design system

---

## Architecture

### System Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────────────┐
│           Platform Ops Dashboard (Next.js)                       │
├─────────────────────────────────────────────────────┤
│                                                      │
│  ┌──────────────────────────────────────────────┐     │
│  │         /admin/simulator page               │     │
│  │         (Admin role check)                  │     │
│  └──────────────────────────────────────────────┘     │
│                    │                                  │
│                    ▼                                  │
│  ┌──────────────────────────────────────────┐  │
│  │      SimulatorLayoutView                   │  │
│  │  ┌─────────────────────────────────┐      │  │
│  │  │   SimulationForm                 │      │  │
│  │  │   - Mode selector               │      │  │
│  │  │   - Volume slider              │      │  │
│  │  │   - Target user input         │      │  │
│  │  └─────────────────────────────────┘      │  │
│  │  ┌─────────────────────────────────┐      │  │
│  │  │   MetricsDashboard              │      │  │
│  │  │   - Success rate              │      │  │
│  │  │   - Block rate               │      │  │
│  │  │   - P95/P99 latency         │      │  │
│  │  └─────────────────────────────────┘      │  │
│  └──────────────────────────────────────────────┘  │
│                    │                                  │
└────────────────────┼────────────────────────────────┘
                     │
                     │ HTTP POST /api/v1/simulate
                     ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│              Simulation Service (Go)                           │
├─────────────────────────────────────────────────────┤
│                                                      │
│  ┌──────────────────────────────────────────────┐     │
│  │         chi Router                           │     │
│  │  POST /api/v1/simulate                     │     │
│  └──────────────────────────────────────────────┘     │
│                    │                                  │
│                    ▼                                  │
│  ┌──────────────────────────────────────────┐  │
│  │      handleSimulate handler               │  │
│  │  - Request validation                   │  │
│  │  - runSimulation orchestration          │  │
│  └──────────────────────────────────────────┘  │
│                    │                                  │
│                    ▼                                  │
│  ┌──────────────────────────────────────────┐  │
│  │      Worker Pool (max 5000)                │  │
│  │  ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐  │  │
│  │  │ W1   │ │ W2   │ │ W3   │ │ ...  │  │  │
│  │  └──────┘ └──────┘ └──────┘ └──────┘  │  │
│  │         (goroutine workers)              │  │
│  └──────────────────────────────────────────┘  │
│                    │                                  │
│                    │ HTTP POST /api/v1/transactions   │
│                    ▼                                  │
│  ┌──────────────────────────────────────────┐  │
│  │      Risk Orchestrator                     │  │
│  │      (routes to Rules Engine)             │  │
│  └──────────────────────────────────────────┘  │
│                    │                                  │
└────────────────────┼────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│              Risk Decision                          │
│  - ALLOW / CHALLENGE / REVIEW / BLOCK          │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Traffic Flow

```
1. User visits /admin/simulator
   │
   ▼
2. Auth check (ADMIN role required)
   │
   ▼
3. User selects mode (random/targeted) and volume
   │
   ▼
4. Frontend POST /api/v1/simulate
   │
   ▼
5. Backend spawns worker pool
   │
   ▼
6. Workers send transactions to Risk Orchestrator
   │
   ▼
7. Risk Orchestrator → Rules Engine → Decision
   │
   ▼
8. Workers collect results
   │
   ▼
9. Backend calculates P95/P99 latency
   │
   ▼
10. Frontend displays metrics
```

---

## Directory Structure

### Backend

```
backend/simulation-service/
├── cmd/api/
│   └── main.go                # Entry point, chi router, PORT config
├── internal/
│   └── handlers/
│       └── handlers.go        # HTTP handlers, worker pool, simulation logic
├── go.mod                   # Go module: github.com/vigilant/simulation-service
├── go.sum                   # Dependency checksums
├── Dockerfile              # Multi-stage Alpine build
└── .dockerignore          # Docker exclusions
```

### Frontend

```
frontend/vigilant-web/src/features/simulation/
├── components/
│   ├── SimulatorLayoutView.tsx  # Main layout container
│   ├── SimulationForm.tsx         # Mode/volume selection form
│   └── MetricsDashboard.tsx        # Success/block rate cards
├── api/
│   └── simulation.service.ts       # API client
├── types.ts                       # TypeScript interfaces
└── README.md                      # Feature module docs

frontend/vigilant-web/src/app/(dashboard)/admin/
├── simulator/
│   └── page.tsx                  # Protected page with auth check
└── ...
```

### File Purposes

| Backend File | Purpose |
|-------------|---------|
| `cmd/api/main.go` | Entry point, environment config (PORT=8082) |
| `internal/handlers/handlers.go` | Router, handlers, worker pool, latency calculation |

| Frontend File | Purpose |
|--------------|---------|
| `SimulatorLayoutView.tsx` | Main UI container, state management |
| `SimulationForm.tsx` | Mode selection, volume slider, target input |
| `MetricsDashboard.tsx` | Metric cards (success/block rate, latency) |
| `simulation.service.ts` | API client wrapper |
| `types.ts` | TypeScript interfaces |
| `admin/simulator/page.tsx` | Route guard (ADMIN role check) |

---

## Backend Implementation

### Main Entry Point

**File:** `backend/simulation-service/cmd/api/main.go`

```go
package main

import (
    "log"
    "net/http"
    "os"

    "github.com/vigilant/simulation-service/internal/handlers"
)

func main() {
    port := os.Getenv("PORT")
    if port == "" {
        port = "8082"
    }

    router := handlers.NewRouter()

    log.Printf("Simulation Service starting on port %s", port)
    if err := http.ListenAndServe(":"+port, router); err != nil {
        log.Fatalf("Server failed: %v", err)
    }
}
```

### Worker Pool Pattern

**File:** `backend/simulation-service/internal/handlers/handlers.go`

The simulation uses a **goroutine-based worker pool** with bounded concurrency:

```go
const (
    gatewayURL      = "http://api-gateway:8081"
    transactionsURL = gatewayURL + "/api/v1/transactions"
    maxWorkers      = 5000  // Maximum concurrent workers
)
```

**Key Design Decisions:**

1. **Bounded Concurrency**: Worker count capped at 5000 to prevent overwhelming downstream services
2. **Dynamic Scaling**: If volume < 5000, workers = volume (1:1 mapping)
3. **Buffered Channels**: Job and result channels for clean goroutine communication
4. **HTTP Client Per Worker**: Each worker has its own HTTP client with 30s timeout

### API Endpoints

#### POST `/api/v1/simulate`

**Request Headers:**
```
Content-Type: application/json
```

**Request Body:**

```typescript
interface SimulateRequest {
    mode: "random" | "targeted";
    volume: number;              // Must be > 0
    target_user_id?: string;    // Required if mode === "targeted"
}
```

**Example Requests:**

*Random Mode (1000 transactions):*
```json
{
    "mode": "random",
    "volume": 1000
}
```

*Targeted Mode (5000 transactions, single user):*
```json
{
    "mode": "targeted",
    "volume": 5000,
    "target_user_id": "user_9921_x"
}
```

**Validation Rules:**

| Field | Rule |
|-------|------|
| `volume` | Must be greater than 0 |
| `mode` | Must be "random" or "targeted" |
| `target_user_id` | Required when mode="targeted" |

**Success Response (200):**
```json
{
    "total_success": 985,
    "total_blocked": 15,
    "p95_latency": "245.123456ms",
    "p99_latency": "512.345678ms",
    "total_volume": 1000
}
```

**Error Responses:**

| Status | Condition |
|--------|-----------|
| 400 Bad Request | Invalid JSON body |
| 400 Bad Request | volume <= 0 |
| 400 Bad Request | mode="targeted" but no target_user_id |

### Request/Response Models

```go
type SimulateRequest struct {
    Mode         string `json:"mode"`
    Volume       int    `json:"volume"`
    TargetUserID string `json:"target_user_id,omitempty"`
}

type SimulateResponse struct {
    TotalSuccess int    `json:"total_success"`
    TotalBlocked int   `json:"total_blocked"`
    P95Latency   string `json:"p95_latency"`
    P99Latency   string `json:"p99_latency"`
    TotalVolume  int    `json:"total_volume"`
}

type TransactionResult struct {
    Latency time.Duration
    Status  int
    Blocked bool
}

type SimWorker struct {
    id      int
    jobs    <-chan int
    results chan<- TransactionResult
    mode    string
    userID  string
    client  *http.Client
}
```

---

## Frontend Implementation

### Feature Module Structure

The frontend uses **Feature-Sliced Design** with the simulation feature module:

```
src/features/simulation/
├── components/
│   ├── SimulatorLayoutView.tsx  # Main container
│   ├── SimulationForm.tsx       # Input form
│   └── MetricsDashboard.tsx      # Metric cards
├── api/
│   └── simulation.service.ts    # API client
└── types.ts                    # TypeScript interfaces
```

### Components

#### SimulatorLayoutView

The main container component that manages simulation state:

```typescript
export function SimulatorLayoutView() {
  const [isLoading, setIsLoading] = useState(false);
  const [results, setResults] = useState<SimulationResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (request: SimulationRequest) => {
    setIsLoading(true);
    setError(null);
    setResults(null);

    try {
      const response = await simulationService.runSimulation(request);
      setResults(response);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };
  // ...
}
```

#### SimulationForm

Mode selection and volume input with validation:

```typescript
export function SimulationForm({ onSubmit, isLoading }: SimulationFormProps) {
  const [mode, setMode] = useState<"random" | "targeted">("random");
  const [volume, setVolume] = useState<number>(1000);
  const [targetUserId, setTargetUserId] = useState<string>("");

  const isValid = mode === "random" || (mode === "targeted" && targetUserId.trim().length > 0);
  // ...
}
```

**UI Features:**
- Mode toggle (Random vs Targeted)
- Volume slider (1-10,000)
- Conditional target user input (only in targeted mode)
- Validation-aware submit button

#### MetricsDashboard

Metric cards displaying simulation results:

```typescript
export function MetricsDashboard({ results, isLoading }: MetricsDashboardProps) {
  const successRate = results
    ? ((results.total_success / results.total_volume) * 100).toFixed(1)
    : "0.0";
  const blockRate = results
    ? ((results.total_blocked / results.total_volume) * 100).toFixed(1)
    : "0.0";
  // ...
}
```

**Metrics Displayed:**
- Success Rate (% and count)
- Block Rate (% and count)
- P95 Latency (with P99 as sub-value)

### API Service

**File:** `src/features/simulation/api/simulation.service.ts`

```typescript
import { api } from "@/lib/api";
import type { SimulationRequest, SimulationResponse } from "../types";

export const simulationService = {
  runSimulation: async (data: SimulationRequest): Promise<SimulationResponse> => {
    const response = await api.post<SimulationResponse>("/api/v1/simulate", data);
    return response.data;
  },
};
```

Uses the shared API client from `@/lib/api` with automatic base URL handling.

### API Service Integration

The simulation service is integrated through the shared API client which handles:
- Base URL from environment (`NEXT_PUBLIC_API_GATEWAY_URL`)
- Request/response interceptors
- Authentication headers

---

## Integration

### Docker Compose Configuration

**File:** `infra/docker.compose.yml`

```yaml
simulation-service:
  build:
    context: ../backend/simulation-service
    dockerfile: Dockerfile
  container_name: vigilant-simulation-service
  ports:
    - "8082:8082"
  environment:
    - PORT=8082
    - API_GATEWAY_URL=http://api-gateway:8081
  depends_on:
    api-gateway:
      condition: service_started
```

### API Gateway Route

**File:** `backend/api-gateway/src/main/resources/application.yml`

```yaml
- id: simulation-service
  uri: ${SIMULATION_SERVICE_URL:http://simulation-service:8082}
  predicates:
    - Path=/api/v1/simulate/**
  metadata:
    response-timeout: 300000
    connect-timeout: 2000
  filters:
    - StripPrefix=2
    - AddRequestHeader=X-Gateway, VIGILANT-API-Gateway
    - AddResponseHeader=X-Gateway-Version, ${gateway.version:1.0.0}
```

**Note:** The response timeout is set to 300,000ms (5 minutes) to accommodate large simulation volumes.

### Sidebar Navigation

**File:** `frontend/vigilant-web/src/components/common/Sidebar.tsx`

```typescript
const adminLinks = [
  { href: "/admin/users", label: "User Management", icon: Users },
  { href: "/admin/simulator", label: "Chaos Simulator", icon: PlaySquare },
];

const allLinks = role === "ADMIN" ? [...defaultLinks, ...adminLinks] : defaultLinks;
```

---

## Deployment

### Backend Build

```bash
cd backend/simulation-service
go build -o simulation-service ./cmd/api
```

### Docker Build

```dockerfile
# Multi-stage build
FROM golang:1.22-alpine AS builder

WORKDIR /app
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -o simulation-service ./cmd/api

FROM alpine:3.19
RUN apk --no-cache add ca-certificates
WORKDIR /app
COPY --from=builder /app/simulation-service .
EXPOSE 8082
ENTRYPOINT ["./simulation-service"]
```

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | 8082 | HTTP server port |
| `API_GATEWAY_URL` | http://api-gateway:8081 | Risk Orchestrator URL |

---

## Usage Examples

### Frontend Usage

1. Navigate to `/admin/simulator`
2. Verify ADMIN role (redirect if unauthorized)
3. Select simulation mode:
   - **Random**: Generates traffic across random user IDs
   - **Targeted**: Floods a specific user ID
4. Adjust volume slider (1-10,000 transactions)
5. Click "Launch Simulation"
6. View real-time metrics

### API Direct Usage

```bash
# Random mode
curl -X POST http://localhost:8082/api/v1/simulate \
  -H "Content-Type: application/json" \
  -d '{
    "mode": "random",
    "volume": 1000
  }'

# Targeted mode
curl -X POST http://localhost:8082/api/v1/simulate \
  -H "Content-Type: application/json" \
  -d '{
    "mode": "targeted",
    "volume": 5000,
    "target_user_id": "user_9921_x"
  }'
```

### Example Response

```json
{
  "total_success": 985,
  "total_blocked": 15,
  "p95_latency": "245.123456ms",
  "p99_latency": "512.345678ms",
  "total_volume": 1000
}
```

---

## Troubleshooting

### Common Issues

| Issue | Cause | Solution |
|-------|-------|----------|
| 500 error | API Gateway DNS resolution | Check service name in docker-compose |
| Timeout | Large volume simulation | Increase gateway response-timeout |
| CORS error | Missing gateway header | Check AddRequestHeader filter |
| Slow response | Worker pool exhaustion | Reduce volume or increase maxWorkers |

### Debug Steps

1. **Check Gateway Logs:**
   ```bash
   cd infra
   docker logs vigilant-api-gateway --tail 50
   ```

2. **Verify Service Health:**
   ```bash
   curl http://localhost:8082/health
   ```

3. **Check Worker Pool:**
   - Monitor goroutine count during simulation
   - Check for goroutine leaks

### API Gateway Fix History

**Critical Bug Fixed (Phase 8):**

The API Gateway was returning 500 errors with `UnknownHostException: Failed to resolve 'auth-service'`. The root cause was a hardcoded hostname in `GatewayConfig.java`:

```java
// BEFORE (BROKEN)
.uri("http://auth-service:8101")

// AFTER (FIXED)
.uri(authServiceUrl)  // Uses environment variable
```

The fix involved:
1. Adding `@Value("${auth-service-url}")` injection
2. Using the injected value instead of hardcoded string
3. Rebuilding the gateway Docker image

---

## Phase Completion

**Phase 8 is officially complete.**

The Chaos Simulator is now fully integrated with:
- ✅ Go backend with worker pool pattern
- ✅ Bounded concurrency (max 5000 workers)
- ✅ Two simulation modes (random/targeted)
- ✅ Real-time metrics display
- ✅ Admin-only access via sidebar
- ✅ API Gateway integration
- ✅ Docker containerization
- ✅ Dark mode UI consistent with design system

### Integration Summary

| Component | Status | Notes |
|-----------|--------|-------|
| Backend Service | ✅ Complete | Go chi router, worker pool |
| Frontend Feature | ✅ Complete | Next.js, React hooks |
| API Gateway Route | ✅ Complete | StripPrefix=2 filter |
| Docker Compose | ✅ Complete | Service dependency |
| Sidebar Navigation | ✅ Complete | PlaySquare icon |
| Admin Route Guard | ✅ Complete | Role-based check |

### Performance Characteristics

| Metric | Value |
|--------|-------|
| Max Workers | 5,000 |
| HTTP Client Timeout | 30 seconds |
| Gateway Timeout | 300 seconds (5 min) |
| Typical Volume | 1,000 - 10,000 txns |

---

## Appendix: Configuration Reference

### Frontend Types

```typescript
export interface SimulationRequest {
  mode: "random" | "targeted";
  volume: number;
  target_user_id?: string;
}

export interface SimulationResponse {
  total_success: number;
  total_blocked: number;
  p95_latency: string;
  p99_latency: string;
  total_volume: number;
}
```

### Go Dependencies

```go
module github.com/vigilant/simulation-service

go 1.22.0

require (
    github.com/go-chi/chi/v5 v5.2.5
    github.com/google/uuid v1.6.0
)
```

### CSS Variables Used

| Variable | Purpose |
|----------|---------|
| `--color-brand-primary` | Header gradient start |
| `--color-brand-accent` | Primary accent color |
| `--color-brand-highlight` | Highlight accent |
| `--color-status-error` | Error/block indicators |
| `--color-status-success` | Success indicators |
| `--bg-surface` | Card backgrounds |
| `--bg-card` | Input backgrounds |
| `--text-primary` | Primary text |
| `--text-secondary` | Secondary text |
| `--border` | Border color |