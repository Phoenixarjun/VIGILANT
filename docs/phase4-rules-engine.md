# Phase 4: Rules Engine - Technical Documentation

## Table of Contents
1. [Overview](#overview)
2. [Architecture](#architecture)
3. [Directory Structure](#directory-structure)
4. [Protobuf Contract](#protobuf-contract)
5. [Core Components](#core-components)
6. [Business Logic](#business-logic)
7. [Rules Configuration](#rules-configuration)
8. [Concurrency Model](#concurrency-model)
9. [gRPC Service](#grpc-service)
10. [Deployment](#deployment)
11. [Testing Considerations](#testing-considerations)

---

## Overview

The **Rules Engine** is a stateless, pure-CPU Go microservice that evaluates business rules against enriched transaction data. It receives features from the Feature Service, applies configurable risk rules, and returns a deterministic risk decision.

### Purpose

- **Rule Evaluation**: Execute configurable business rules against transaction data
- **Parallel Processing**: Evaluate multiple rule categories concurrently
- **Risk Scoring**: Calculate additive risk scores with automatic BLOCK thresholds
- **Short-Circuit**: Stop processing when definitive BLOCK rules trigger

### Technology Stack

| Component | Technology |
|-----------|-------------|
| Language | Go 1.21+ |
| Communication | gRPC (Protocol Buffers) |
| Concurrency | errgroup with context cancellation |
| Data Store | In-memory rules (compiled at startup) |
| Rules Format | JSON |

### Key Principles

1. **In-Memory Compilation**: Rules loaded once at startup, not per request
2. **Type-Safe Evaluation**: Switch statements (NOT reflection or string evaluation)
3. **Parallel Categories**: One goroutine per rule category
4. **Additive Scoring**: Cumulative risk scores with decision thresholds

---

## Architecture

### System Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                 Rules Engine (Go gRPC)                  │
├─────────────────────────────────────────────────────────────────────┤
│                                                      │
│  ┌──────────────────────────────────────────────┐      │
│  │         gRPC Server                   │      │
│  │  - Port: 50051                         │      │
│  │  - Protocol Buffers               │      │
│  │  - Service Registration            │      │
│  └──────────────────────────────────────┘      │
│                    │                                │
│                    ▼                                │
│  ┌──────────────────────────────────────────┐   │
│  │     Handlers Layer                      │   │
│  │  ┌────────────────────────────────────────┐ │  │
│  │  │  rules_handler.go                    │ │  │
│  │  │  - Evaluate() RPC method           │ │  │
│  │  └────────────────────────────────────────┘ │  │
│  └──────────────────────────────────────┘      │
│                    │                             │
│                    ▼                             │
│  ┌──────────────────────────────────────────┐   │
│  │      Engine Layer                       │   │
│  │  ┌────────────────────────────────────────┐ │  │
│  │  │  evaluator.go                       │ │  │
│  │  │  - errgroup parallel execution     │ │  │
│  │  │  - Short-circuit context         │ │  │
│  │  │  - Condition evaluation         │ │  │
│  │  └────────────────────────────────────────┘ │  │
│  └──────────────────────────────────────┘      │
│                    │                             │
│                    ▼                             │
│  ┌──────────────────────────────────────────┐   │
│  │       Domain Layer                      │   │
│  │  ┌────────────────────────────────────────┐ │  │
│  │  │  rule.go                           │ │  │
│  │  │  - Rule model                    │ │  │
│  │  │  - Condition model            │ │  │
│  │  │  - Severity scores         │ │  │
│  │  │  - Actions                 │ │  │
│  │  └────────────────────────────────────────┘ │  │
│  └──────────────────────────────────────┘      │
│                    │                             │
│                    ▼                             │
│  ┌──────────────────────────────────────────┐   │
│  │      Utils Layer                        │   │
│  │  ┌────────────────────────────────────────┐ │  │
│  │  │  loader.go                          │ │  │
│  │  │  - JSON file loading               │ │  │
│  │  │  - Category grouping              │ │  │
│  │  └────────────────────────────────────────┘ │  │
│  └──────────────────────────────────────┘      │
│                                                      │
└──────────────────────────────────────────────────────┘
```

### Data Flow

```
1. gRPC Request (EvaluateRequest)
   │
   ▼
2. RulesHandler.Evaluate()
   │
   ▼
3. Evaluator.Evaluate()
   │
   ├──▶ Create context.WithCancel()
   │
   ├──▶ Spawn errgroup with goroutines per category
   │         │
   │         ▼
   │    Each category runs in parallel:
   │    - evaluateCategory()
   │    - evaluateCondition() (per rule)
   │    - Check action (ALLOW/CHALLENGE/REVIEW/BLOCK)
   │         │
   │         ▼
   │    Results sent via channel
   │
   ▼
4. Aggregate results
   │
   ▼
5. Decision logic (thresholds)
   │
   ▼
6. gRPC Response (EvaluateResponse)
```

---

## Directory Structure

```
rules-engine/
├── cmd/api/
│   └── main.go                  # Entry point
├── rules.json                   # Business rules configuration
├── go.mod                     # Dependencies
├── go.sum                     # Checksums
├── Dockerfile                 # Container config
├── proto/
│   ├── rules.proto            # Protobuf contract
│   └── rules.pb.go           # Generated types
├── internal/
│   ├── domain/
│   │   └── rule.go         # Domain models
│   ├── engine/
│   │   └── evaluator.go    # Core evaluation logic
│   └── handlers/
│       └── rules_handler.go  # gRPC handler
└── pkg/utils/
    └── loader.go           # Rules JSON loader
```

### File Purposes

| File | Purpose |
|------|---------|
| `cmd/api/main.go` | Application entry point, gRPC server setup |
| `rules.json` | Business rules configuration |
| `proto/rules.proto` | gRPC service definition |
| `proto/rules.pb.go` | Generated Go code |
| `internal/domain/rule.go` | Rule, Condition, Severity, Action types |
| `internal/engine/evaluator.go` | Core evaluation with errgroup |
| `internal/handlers/rules_handler.go` | gRPC service implementation |
| `pkg/utils/loader.go` | JSON rules loader |

---

## Protobuf Contract

### EvaluateRequest

```protobuf
message EvaluateRequest {
  string transaction_id = 1;
  string user_id = 2;
  double amount = 3;
  string currency = 4;
  string device_id = 5;
  Features features = 10;
}

message Features {
  double total_spent_30d = 1;
  int32 transaction_count_24h = 2;
  int32 account_age_days = 3;
  double historical_chargeback_rate = 4;
  bool is_new_profile = 5;
}
```

#### Field Definitions

| Field | Type | Description |
|-------|------|------------|
| `transaction_id` | string | Unique transaction identifier |
| `user_id` | string | User identifier |
| `amount` | double | Transaction amount |
| `currency` | string | Currency code |
| `device_id` | string | Device identifier |
| `features` | Features | Enriched features from Feature Service |

### Features

| Field | Type | Description |
|-------|------|------------|
| `total_spent_30d` | double | Total spent in last 30 days |
| `transaction_count_24h` | int32 | Transactions in last 24 hours |
| `account_age_days` | int32 | Account age in days |
| `historical_chargeback_rate` | double | Historical chargeback rate (0.0-1.0) |
| `is_new_profile` | bool | New profile flag |

### EvaluateResponse

```protobuf
message EvaluateResponse {
  string transaction_id = 1;
  Decision decision = 2;
  int32 risk_score = 3;
  repeated RuleTrigger triggered_rules = 4;
}

message RuleTrigger {
  string rule_id = 1;
  string rule_name = 2;
  Severity severity = 3;
  string reason = 4;
}
```

### Decision Enum

```protobuf
enum Decision {
  ALLOW = 0;
  CHALLENGE = 1;
  REVIEW = 2;
  BLOCK = 3;
}
```

### Severity Enum

```protobuf
enum Severity {
  LOW = 0;
  MEDIUM = 1;
  HIGH = 2;
  CRITICAL = 3;
}
```

---

## Core Components

### 1. Domain Layer (internal/domain/)

#### Rule Model (rule.go)

Defines the core domain types for rules.

```go
package domain

type RulesByCategory map[string][]Rule

type Rule struct {
    ID          string    `json:"id"`
    Name        string    `json:"name"`
    Category    string    `json:"category"`
    Condition   Condition `json:"condition"`
    Severity    Severity  `json:"severity"`
    Action      Action    `json:"action"`
    Description string    `json:"description"`
}

type Condition struct {
    Field    string      `json:"field"`
    Operator string      `json:"operator"`
    Value    interface{} `json:"value"`
}
```

#### Severity Type

```go
type Severity int

const (
    SeverityLow      Severity = 0
    SeverityMedium   Severity = 1
    SeverityHigh     Severity = 2
    SeverityCritical Severity = 3
)

func (s Severity) Score() int {
    switch s {
    case SeverityLow:
        return 10
    case SeverityMedium:
        return 25
    case SeverityHigh:
        return 50
    case SeverityCritical:
        return 100
    default:
        return 0
    }
}
```

#### Action Type

```go
type Action int

const (
    ActionAllow     Action = 0
    ActionChallenge Action = 1
    ActionReview    Action = 2
    ActionBlock     Action = 3
)

func (a Action) IsBlock() bool {
    return a == ActionBlock
}
```

### 2. Engine Layer (internal/engine/)

#### Evaluator (evaluator.go)

The core evaluation logic using errgroup for parallel processing.

```go
package engine

import (
    "context"
    "fmt"
    "github.com/vigilant/rules-engine/internal/domain"
    proto "github.com/vigilant/rules-engine/proto"
    "golang.org/x/sync/errgroup"
)

type Evaluator struct {
    rules domain.RulesByCategory
}

func NewEvaluator(rules domain.RulesByCategory) *Evaluator {
    return &Evaluator{rules: rules}
}

func (e *Evaluator) Evaluate(ctx context.Context, req *proto.EvaluateRequest) (*proto.EvaluateResponse, error) {
    amount := req.Amount
    features := req.Features
    riskScore := 0
    var triggeredRules []*proto.RuleTrigger
    decision := proto.Decision(0)

    // Create cancellable context for short-circuit
    ctx, cancel := context.WithCancel(ctx)
    defer cancel()

    // Create errgroup with context
    eg, ctx := errgroup.WithContext(ctx)

    // Channel for results
    results := make(chan *categoryResult, len(e.rules))

    // Spawn one goroutine per rule category
    for category, rules := range e.rules {
        category := category
        rules := rules
        eg.Go(func() error {
            select {
            case <-ctx.Done():
                return ctx.Err()
            default:
                result := e.evaluateCategory(amount, features, category, rules)
                results <- result
                return nil
            }
        })
    }

    // Wait for all goroutines
    go func() {
        eg.Wait()
        close(results)
    }()

    // Process results
    for result := range results {
        for _, trigger := range result.triggered {
            triggeredRules = append(triggeredRules, trigger)
            riskScore += int(trigger.Severity.Score())
        }

        // Short-circuit on forced BLOCK
        if result.forcedBlock {
            cancel()  // Cancel all other goroutines
            decision = proto.Decision(3)
            return &proto.EvaluateResponse{
                TransactionId:  req.TransactionId,
                Decision:    decision,
                RiskScore:   int32(riskScore),
                TriggeredRules: triggeredRules,
            }, nil
        }
    }

    // Apply decision thresholds
    if riskScore >= 100 {
        decision = proto.Decision(3)  // BLOCK
    } else if riskScore >= 50 {
        decision = proto.Decision(2)  // REVIEW
    } else if riskScore >= 25 {
        decision = proto.Decision(1)  // CHALLENGE
    }

    return &proto.EvaluateResponse{
        TransactionId:  req.TransactionId,
        Decision:    decision,
        RiskScore:    int32(riskScore),
        TriggeredRules: triggeredRules,
    }, nil
}

type categoryResult struct {
    triggered   []*proto.RuleTrigger
    forcedBlock bool
}
```

### 3. Handlers Layer (internal/handlers/)

#### Rules Handler (rules_handler.go)

gRPC service implementation.

```go
package handlers

import (
    "context"
    "github.com/vigilant/rules-engine/internal/engine"
    "github.com/vigilant/rules-engine/proto"
)

type RulesHandler struct {
    engine *engine.Evaluator
}

func NewRulesHandler(eng *engine.Evaluator) *RulesHandler {
    return &RulesHandler{engine: eng}
}

func (h *RulesHandler) Evaluate(ctx context.Context, req *proto.EvaluateRequest) (*proto.EvaluateResponse, error) {
    return h.engine.Evaluate(ctx, req)
}
```

### 4. Utils Layer (pkg/utils/)

#### Rules Loader (loader.go)

Loads rules at startup.

```go
package utils

import (
    "encoding/json"
    "os"
    "github.com/vigilant/rules-engine/internal/domain"
)

func LoadRules(filename string) (domain.RulesByCategory, error) {
    data, err := os.ReadFile(filename)
    if err != nil {
        return nil, err
    }

    var rules []domain.Rule
    if err := json.Unmarshal(data, &rules); err != nil {
        return nil, err
    }

    // Group by category
    rulesByCategory := make(domain.RulesByCategory)
    for _, rule := range rules {
        rulesByCategory[rule.Category] = append(rulesByCategory[rule.Category], rule)
    }

    return rulesByCategory, nil
}
```

---

## Business Logic

### Risk Scoring

The Rules Engine uses **additive risk scoring**:

| Severity | Score | Trigger |
|----------|-------|----------|
| LOW | 10 | Minor risk factor |
| MEDIUM | 25 | Moderate risk factor |
| HIGH | 50 | Significant risk factor |
| CRITICAL | 100 | Immediate BLOCK |

### Decision Thresholds

| Risk Score | Decision | Action |
|-----------|----------|--------|
| 0-24 | ALLOW | Transaction approved |
| 25-49 | CHALLENGE | Require additional verification |
| 50-99 | REVIEW | Manual review |
| 100+ | BLOCK | Transaction blocked |

### Short-Circuit Evaluation

When a rule with `action: BLOCK` triggers:

1. The goroutine sets `forcedBlock = true`
2. `context.Cancel()` is called
3. All other goroutines receive `ctx.Done()` and exit immediately
4. Response returns with BLOCK decision

This prevents wasted CPU cycles on rules that won't change the outcome.

---

## Rules Configuration (rules.json)

Rules are organized by category for parallel evaluation:

```json
[
  {
    "id": "VEL-001",
    "name": "High Value Transaction",
    "category": "velocity",
    "condition": {
      "field": "amount",
      "operator": "gt",
      "value": 10000
    },
    "severity": 2,
    "action": 3,
    "description": "Transaction exceeds $10,000 - immediate BLOCK"
  },
  {
    "id": "VEL-002",
    "name": "Velocity Burst",
    "category": "velocity",
    "condition": {
      "field": "transaction_count_24h",
      "operator": "gt",
      "value": 10
    },
    "severity": 1,
    "action": 1,
    "description": "More than 10 transactions in 24 hours"
  },
  {
    "id": "ACC-001",
    "name": "New Account",
    "category": "account",
    "condition": {
      "field": "account_age_days",
      "operator": "lt",
      "value": 7
    },
    "severity": 2,
    "action": 2,
    "description": "Account less than 7 days old"
  },
  {
    "id": "RISK-001",
    "name": "High Chargeback Rate",
    "category": "risk",
    "condition": {
      "field": "historical_chargeback_rate",
      "operator": "gt",
      "value": 0.1
    },
    "severity": 3,
    "action": 3,
    "description": "Chargeback rate > 10% - CRITICAL"
  },
  {
    "id": "RISK-002",
    "name": "New Profile Spike",
    "category": "risk",
    "condition": {
      "field": "is_new_profile",
      "operator": "eq",
      "value": true
    },
    "severity": 0,
    "action": 0,
    "description": "First transaction for new profile"
  }
]
```

### Supported Operators

| Operator | Description |
|----------|-------------|
| `eq` | Equal |
| `neq` | Not equal |
| `gt` | Greater than |
| `gte` | Greater than or equal |
| `lt` | Less than |
| `lte` | Less than or equal |

### Supported Fields

| Field | Type | Description |
|-------|------|-------------|
| `amount` | float64 | Transaction amount |
| `total_spent_30d` | float64 | Total spent in 30 days |
| `transaction_count_24h` | int32 | Transactions in 24 hours |
| `account_age_days` | int32 | Account age in days |
| `historical_chargeback_rate` | float64 | Chargeback rate (0.0-1.0) |
| `is_new_profile` | bool | New profile flag |

---

## Concurrency Model

### Parallel Category Execution

```
┌─────────────────────────────────────────────────────┐
│              errgroup Execution                      │
├─────────────────────────────────────────────────────┤
│                                                      │
│  Category 1: velocity                              │
│  ┌───────────────────────────────────────────┐       │
│  │ Rule: VEL-001 (amount > 10000)         │       │
│  │ Rule: VEL-002 (count > 10)           │       │
│  │           ↓                         │       │
│  │ results <- categoryResult           │       │
│  └───────────────────────────────────────────┘       │
│                    │                                 │
│  Category 2: account                            │
│  ┌───────────────────────────────────────────┐       │
│  │ Rule: ACC-001 (age < 7)                 │       │
│  │           ↓                         │       │
│  │ results <- categoryResult           │       │
│  └───────────────────────────────────────────┘       │
│                    │                                 │
│  Category 3: risk                               │
│  ┌───────────────────────────────────────────┐       │
│  │ Rule: RISK-001 (chargeback > 0.1)      │       │
│  │ Rule: RISK-002 (is_new)               │       │
│  │           ↓                         │       │
│  │ results <- categoryResult           │       │
│  └───────────────────────────────────────────┘       │
│                    │                                 │
│                    ▼                                 │
│         ┌──────────────────────┐                │
│         │ Main Loop         │                │
│         │ - Aggregate         │                │
│         │ - Check BLOCK     │                │
│         │ - Decision logic  │                │
│         └──────────────────────┘                │
│                                                      │
└─────────────────────────────────────────────────────┘
```

### Context Cancellation Flow

```
1. forcedBlock = true detected
   │
   ▼
2. cancel() called
   │
   ▼
3. ctx.Done() receives signal
   │
   ▼
4. Other goroutines exit immediately
   │
   ▼
5. Response returns BLOCK
```

---

## gRPC Service

### Protocol Definition

```protobuf
service RulesEngine {
  rpc Evaluate(EvaluateRequest) returns (EvaluateResponse);
}
```

### Main Entry (cmd/api/main.go)

```go
package main

import (
    "fmt"
    "log"
    "net"
    "github.com/vigilant/rules-engine/internal/engine"
    "github.com/vigilant/rules-engine/internal/handlers"
    "github.com/vigilant/rules-engine/pkg/utils"
    pb "github.com/vigilant/rules-engine/proto"
    "google.golang.org/grpc"
)

func main() {
    // Load rules at startup
    rules, err := utils.LoadRules("rules.json")
    if err != nil {
        log.Fatalf("Failed to load rules: %v", err)
    }

    // Create evaluator and handler
    eval := engine.NewEvaluator(rules)
    handler := handlers.NewRulesHandler(eval)

    // Listen on port 50051
    lis, err := net.Listen("tcp", ":50051")
    if err != nil {
        log.Fatalf("Failed to listen: %v", err)
    }

    // Create gRPC server
    grpcServer := grpc.NewServer()
    pb.RegisterRulesEngineServer(grpcServer, handler)

    fmt.Println("Rules Engine listening on :50051")
    if err := grpcServer.Serve(lis); err != nil {
        log.Fatalf("Failed to serve: %v", err)
    }
}
```

---

## Deployment

### Build

```bash
go build -o rules-api ./cmd/api
```

### Run

```bash
./rules-api
# Listens on :50051
```

### Docker

```dockerfile
FROM golang:1.21-alpine AS builder

WORKDIR /app

COPY go.mod go.sum ./
RUN go mod download

COPY . .

RUN CGO_ENABLED=0 go build -o /rules-api ./cmd/api

FROM alpine:latest

RUN apk add --no-cache ca-certificates

WORKDIR /app

COPY --from=builder /rules-api .

EXPOSE 50051

CMD ["./rules-api"]
```

---

## Testing Considerations

### Test Cases

| Scenario | Input | Expected Output |
|----------|-------|-----------------|
| High Amount | amount: 15000 | BLOCK (riskScore: 50+) |
| New Account | account_age_days: 3 | REVIEW (riskScore: 50) |
| Clean Transaction | amount: 100 | ALLOW (riskScore: 0) |
| High Chargeback | chargeback_rate: 0.15 | BLOCK (riskScore: 100) |

### Example gRPC Call

```go
conn, err := grpc.Dial("localhost:50051", grpc.WithInsecure())
client := pb.NewRulesEngineClient(conn)

resp, err := client.Evaluate(ctx, &pb.EvaluateRequest{
    TransactionId: "TX-123",
    UserId: "U-456",
    Amount: 15000.00,
    Features: &pb.Features{
        TotalSpent30D: 5000.00,
        TransactionCount24H: 3,
        AccountAgeDays: 90,
        HistoricalChargebackRate: 0.01,
        IsNewProfile: false,
    },
})

fmt.Printf("Decision: %v, RiskScore: %d\n", resp.Decision, resp.RiskScore)
```

---

## Appendix: Evaluation Logic

### Condition Evaluation

```go
func (e *Evaluator) evaluateCondition(amount float64, features *proto.Features, cond domain.Condition) bool {
    var fieldValue interface{}

    switch cond.Field {
    case "amount":
        fieldValue = amount
    case "total_spent_30d":
        fieldValue = features.TotalSpent30D
    case "transaction_count_24h":
        fieldValue = features.TransactionCount24H
    case "account_age_days":
        fieldValue = features.AccountAgeDays
    case "historical_chargeback_rate":
        fieldValue = features.HistoricalChargebackRate
    case "is_new_profile":
        fieldValue = features.IsNewProfile
    default:
        return false
    }

    switch cond.Operator {
    case "eq":
        return fieldValue == cond.Value
    case "neq":
        return fieldValue != cond.Value
    case "gt":
        return toFloat(fieldValue) > toFloat(cond.Value)
    case "gte":
        return toFloat(fieldValue) >= toFloat(cond.Value)
    case "lt":
        return toFloat(fieldValue) < toFloat(cond.Value)
    case "lte":
        return toFloat(fieldValue) <= toFloat(cond.Value)
    default:
        return false
    }
}
```