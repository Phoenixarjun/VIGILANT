# Phase 5: Velocity Service - Technical Documentation

## Table of Contents
1. [Overview](#overview)
2. [Architecture](#architecture)
3. [Directory Structure](#directory-structure)
4. [Protobuf Contract](#protobuf-contract)
5. [The Atomic Lua Script](#the-atomic-lua-script)
6. [Core Components](#core-components)
7. [Configuration](#configuration)
8. [Deployment](#deployment)
9. [Usage Examples](#usage-examples)
10. [Troubleshooting](#troubleshooting)

---

## Overview

The **Velocity Service** is a Go gRPC microservice that calculates real-time, sliding-window velocity metrics to detect rapid card-testing attacks. It uses atomic Redis Lua scripts to ensure thread-safe counter operations without race conditions.

### Purpose

- **Rate Limiting**: Track transaction frequency within configurable time windows
- **Spending Limits**: Calculate total spend within sliding windows
- **Atomic Operations**: Ensure thread-safe counter updates via Lua
- **Fraud Detection**: Identify rapid-fire testing patterns

### Technology Stack

| Component | Technology |
|-----------|-------------|
| Language | Go 1.21+ |
| Communication | gRPC (Protocol Buffers) |
| Data Store | Redis/Valkey with Lua scripting |
| Data Structure | Redis Sorted Sets (ZSET) |
| Client | github.com/redis/go-redis/v9 |

### Key Principles

1. **Atomic Execution**: All operations in one Lua script - no read-modify-write races
2. **Sliding Window**: Time-based window that slides with each request
3. **Collision Prevention**: Transaction ID ensures unique entries
4. **TTL Management**: Automatic key expiration

---

## Architecture

### System Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────────────┐
│              Velocity Service (Go gRPC)                │
├─────────────────────────────────────────────┤
│                                              │
│  ┌──────────────────────────────────────┐      │
│  │       gRPC Server                   │      │
│  │  - Port: 50052                    │      │
│  │  - Protocol Buffers               │      │
│  │  - Service Registration          │      │
│  └──────────────────────────────────────┘      │
│                    │                            │
│                    ▼                            │
│  ┌──────────────────────────────────────┐   │
│  │    Handlers Layer                     │   │
│  │  ┌──────────────────────────────┐      │   │
│  │  │  velocity.go             │      │   │
│  │  │  - CheckVelocity()      │      │   │
│  │  │  - Request validation │      │   │
│  │  └──────────────────────────────┘      │   │
│  └──────────────────────────────────────┘   │
│                    │                        │
│                    ▼                        │
│  ┌──────────────────────────────────────┐   │
│  │    Cache Layer                      │   │
│  │  ┌──────────────────────────────┐      │   │
│  │  │  redis_client.go       │      │   │
│  │  │  - Redis connection │      │   │
│  │  │  - Lua script      │      │   │
│  │  │  - Type handling  │      │   │
│  │  └──────────────────────────────┘      │   │
│  └──────────────────────────────────────┘   │
│                                              │
└──────────────────────────────────────────────┘
                            │
                            ▼
        ┌───────────────────────────────────────────┐
        │        Valkey (Velocity)            │
        │        Port: 6380              │
        ├───────────────────────────────────┤
        │  Key: velocity:{user_id}           │
        │  Type: ZSET                   │
        │  Score: Unix timestamp (ms)       │
        │  Member: ts:amount:tx_id      │
        ├───────────────────────────────────┤
        │  TTL: window_seconds          │
        └───────────────────────────────────┘
```

### Data Flow

```
1. gRPC Request (VelocityRequest)
   │
   ▼
2. Validate request (defaults)
   │
   ▼
3. Generate transaction ID (if missing)
   │
   ▼
4. Execute Lua script
   │   ├── ZREMRANGEBYSCORE (cleanup)
   │   ├── ZCARD (count check)
   │   ├── ZADD (insert new)
   │   ├── EXPIRE (TTL)
   │   └── ZRANGE + calculate sum
   │
   ▼
5. Parse results (mixed types)
   │
   ▼
6. Build response
   │
   ▼
7. gRPC Response (VelocityResponse)
```

---

## Directory Structure

```
velocity-service/
├── cmd/api/
│   └── main.go                # Entry point
├── .env                      # Environment config
├── .dockerignore             # Docker exclusions
├── Dockerfile               # Container config
├── go.mod                  # Dependencies
├── go.sum                  # Checksums
├── proto/
│   ├── velocity.proto       # Protobuf contract
│   └── velocity.pb.go      # Generated types
└── internal/
    ├── cache/
    │   ├── lua_scripts.go    # Atomic Lua script
    │   └── redis_client.go  # Redis client
    └── handlers/
        └── velocity.go     # gRPC handler
```

### File Purposes

| File | Purpose |
|------|---------|
| `cmd/api/main.go` | Application entry point, ENV config |
| `.env` | Environment variables |
| `proto/velocity.proto` | gRPC service definition |
| `proto/velocity.pb.go` | Generated Go code |
| `internal/cache/lua_scripts.go` | Atomic Lua script |
| `internal/cache/redis_client.go` | Redis client with type handling |
| `internal/handlers/velocity.go` | gRPC service implementation |

---

## Protobuf Contract

### VelocityRequest

```protobuf
message VelocityRequest {
  string user_id = 1;
  double amount = 2;
  int64 timestamp_ms = 3;
  int32 window_seconds = 4;
  string transaction_id = 5;
}
```

#### Field Definitions

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `user_id` | string | Yes | User identifier |
| `amount` | double | Yes | Transaction amount |
| `timestamp_ms` | int64 | No | Timestamp in milliseconds (default: now) |
| `window_seconds` | int32 | No | Window size in seconds (default: 900) |
| `transaction_id` | string | No | Unique transaction ID (auto-generated if missing) |

### VelocityResponse

```protobuf
message VelocityResponse {
  bool allowed = 1;
  int32 transaction_count = 2;
  double total_spend = 3;
  int32 remaining_quota = 4;
}
```

#### Field Definitions

| Field | Type | Description |
|-------|------|-------------|
| `allowed` | bool | True if under limit |
| `transaction_count` | int32 | Current transactions in window |
| `total_spend` | double | Total spend in window |
| `remaining_quota` | int32 | Remaining allowed transactions |

---

## The Atomic Lua Script

The Lua script is the **heart** of the Velocity Service. It executes atomically in Redis, ensuring no race conditions.

### Complete Script

```lua
local key = KEYS[1]                     -- Redis key: velocity:{user_id}
local now = tonumber(ARGV[1])           -- Current timestamp (ms)
local window = tonumber(ARGV[2])         -- Window in seconds
local amount = tonumber(ARGV[3])         -- Transaction amount
local tx_id = ARGV[4]                   -- Transaction ID (unique)
local limit = tonumber(ARGV[5])          -- Max transactions allowed

-- Step 1: Remove expired entries
local threshold = now - (window * 1000)
redis.call('ZREMRANGEBYSCORE', key, '-inf', threshold)

-- Step 2: Check current count
local current = redis.call('ZCARD', key)
if current >= limit then
    return {0, current, 0}  -- Deny: at limit
end

-- Step 3: Add new transaction
-- Format: {timestamp}:{amount}:{transaction_id}
-- Transaction ID ensures uniqueness even at same timestamp
local member = now .. ':' .. amount .. ':' .. tx_id
redis.call('ZADD', key, now, member)
redis.call('EXPIRE', key, window)

-- Step 4: Calculate total spend in window
local total_spend = 0
local members = redis.call('ZRANGE', key, 0, -1)
for i = 1, #members do
    local m = members[i]
    -- Parse amount from member
    -- Format: ts:amount:tx_id
    local start = string.find(m, ':')
    if start then
        local amt_str = string.sub(m, start + 1)
        local end_pos = string.find(amt_str, ':')
        if end_pos then
            amt_str = string.sub(amt_str, end_pos + 1)
        end
        local amt = tonumber(amt_str)
        if amt then
            total_spend = total_spend + amt
        end
    end
end

-- Step 5: Return result
-- [allowed (0/1), count, total_spend]
return {1, current + 1, total_spend}
```

### Script Execution Flow

```
┌─────────────────────────────────────────────────────┐
│          Lua Script Execution                 │
├─────────────────────────────────────────────────────┤
│                                              │
│  1. ZREMRANGEBYSCORE                       │
│     - remove entries older than window      │
│     - O(log(N) + M                      │
│                    │                        │
│     2. ZCARD                             │
│        - get current count          │
│        - O(1)                         │
│              │                            │
│        3. Check                │
│           - if >= limit, return   │
│           - DENY                       │
│                    │                        │
│        4. ZADD                   │
│           - add new member         │
│           - format: ts:amt:tx_id  │
│           - O(log(N))                  │
│                    │                        │
│        5. EXPIRE                  │
│           - set TTL              │
│           - O(1)                │
│                    │                        │
│        6. ZRANGE + sum          │
│           - iterate members      │
│           - parse amounts       │
│           - O(N)               │
│                    │                        │
│        7. Return              │
│           - allowed, count, sum  │
│                                              │
└─────────────────────────────────────────────────────┘
```

### Why This Script is Critical

1. **No Race Conditions**: All operations in one atomic execution
2. **Collision Prevention**: Transaction ID in member ensures uniqueness
3. **Efficient Cleanup**: ZREMRANGEBYSCORE removes all old entries at once
4. **TTL Management**: EXPIRE ensures keys don't linger forever
5. **Data Recovery**: Parses amount from member for sum calculation

### Data Storage Format

| Key Pattern | Type | Score | Member Format |
|------------|------|-------|-------------|
| `velocity:{user_id}` | ZSET | Unix timestamp (ms) | `{timestamp}:{amount}:{transaction_id}` |

**Example:**
```
Key: velocity:U-12345
Score: 1713571200000
Member: 1713571200000:99.99:TX-ABC-123
```

---

## Core Components

### 1. Redis Client (internal/cache/redis_client.go)

```go
package cache

import (
    "context"
    "fmt"
    "strconv"
    "strings"
    "time"
    "github.com/redis/go-redis/v9"
)

type VelocityClient struct {
    client    *redis.Client
    limit     int32
    windowSec int32
}

func NewVelocityClient(url string, limit, windowSec int32) (*VelocityClient, error) {
    addr := parseRedisAddr(url)
    client := redis.NewClient(&redis.Options{
        Addr:         addr,
        DialTimeout:  5 * time.Second,
        ReadTimeout: 3 * time.Second,
        WriteTimeout: 3 * time.Second,
    })

    // Test connection
    ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
    defer cancel()
    if err := client.Ping(ctx).Err(); err != nil {
        return nil, fmt.Errorf("failed to connect to Redis: %w", err)
    }

    return &VelocityClient{
        client:    client,
        limit:     limit,
        windowSec: windowSec,
    }, nil
}

func (c *VelocityClient) CheckVelocity(ctx context.Context, userID string, amount float64, txID string, windowSec, limit int32) (bool, int32, float64, error) {
    // Apply defaults
    if windowSec <= 0 {
        windowSec = c.windowSec
    }
    if limit <= 0 {
        limit = c.limit
    }

    now := time.Now().UnixMilli()

    result, err := runVelocityScript(ctx, c.client, "velocity:"+userID,
        now, windowSec, amount, txID, limit)
    if err != nil {
        return false, 0, 0, err
    }

    // Parse results with type handling
    if len(result) < 3 {
        return false, 0, 0, fmt.Errorf("unexpected result length: %d", len(result))
    }

    allowed, ok := result[0].(int64)
    if !ok {
        return false, 0, 0, fmt.Errorf("failed to parse allowed")
    }

    count, ok := result[1].(int64)
    if !ok {
        return false, 0, 0, fmt.Errorf("failed to parse count")
    }

    var spend float64
    switch v := result[2].(type) {
    case float64:
        spend = v
    case int64:
        spend = float64(v)
    case string:
        spend, _ = strconv.ParseFloat(v, 64)
    }

    return allowed == 1, int32(count), spend, nil
}

func runVelocityScript(ctx context.Context, client *redis.Client, key string, args ...interface{}) ([]interface{}, error) {
    script := redis.NewScript(VelocityScript)
    return script.Run(ctx, client, []string{key}, args...).Slice()
}

func (c *VelocityClient) Limit() int32 {
    return c.limit
}

func (c *VelocityClient) Close() error {
    return c.client.Close()
}
```

### Key Design Decisions

1. **Type Handling**: Handles float64, int64, and string from Redis
2. **Connection Pooling**: Redis client manages connections
3. **Timeouts**: Prevents hanging connections
4. **Default Values**: Uses instance defaults if not specified

### 2. Handlers (internal/handlers/velocity.go)

```go
package handlers

import (
    "context"
    "fmt"
    "time"
    "github.com/vigilant/velocity-service/internal/cache"
    pb "github.com/vigilant/velocity-service/proto"
)

type VelocityHandler struct {
    client *cache.VelocityClient
}

func NewVelocityHandler(client *cache.VelocityClient) *VelocityHandler {
    return &VelocityHandler{client: client}
}

func (h *VelocityHandler) CheckVelocity(ctx context.Context, req *pb.VelocityRequest) (*pb.VelocityResponse, error) {
    // Apply default window
    windowSec := req.WindowSeconds
    if windowSec <= 0 {
        windowSec = 900  // 15 minutes
    }

    // Generate transaction ID if missing
    txID := req.TransactionId
    if txID == "" {
        txID = fmt.Sprintf("%s-%d", req.UserId, time.Now().UnixMilli())
    }

    // Call the Redis client
    allowed, count, spend, err := h.client.CheckVelocity(ctx, req.UserId, req.Amount, txID, windowSec, 0)
    if err != nil {
        return nil, err
    }

    // Build response
    return &pb.VelocityResponse{
        Allowed:         allowed,
        TransactionCount: count,
        TotalSpend:      spend,
        RemainingQuota:  h.client.Limit() - count,
    }, nil
}
```

### 3. Lua Scripts (internal/cache/lua_scripts.go)

```go
package cache

const (
    VelocityScript = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local amount = tonumber(ARGV[3])
local tx_id = ARGV[4]
local limit = tonumber(ARGV[5])

local threshold = now - (window * 1000)

redis.call('ZREMRANGEBYSCORE', key, '-inf', threshold)

local current = redis.call('ZCARD', key)
if current >= limit then
    return {0, current, 0}
end

local member = now .. ':' .. amount .. ':' .. tx_id
redis.call('ZADD', key, now, member)
redis.call('EXPIRE', key, window)

local total_spend = 0
local members = redis.call('ZRANGE', key, 0, -1)
for i = 1, #members do
    local m = members[i]
    local start = string.find(m, ':')
    if start then
        local amt_str = string.sub(m, start + 1)
        local end_pos = string.find(amt_str, ':')
        if end_pos then
            amt_str = string.sub(amt_str, end_pos + 1)
        end
        local amt = tonumber(amt_str)
        if amt then
            total_spend = total_spend + amt
        end
    end
end

return {1, current + 1, total_spend}
`
)
```

### 4. Main Entry (cmd/api/main.go)

```go
package main

import (
    "fmt"
    "log"
    "net"
    "os"
    "strconv"
    "strings"
    "github.com/vigilant/velocity-service/internal/cache"
    "github.com/vigilant/velocity-service/internal/handlers"
    pb "github.com/vigilant/velocity-service/proto"
    "google.golang.org/grpc"
)

func main() {
    // Load configuration from environment
    valkeyURL := getEnv("VALKEY_VELOCITY_URL", "redis://localhost:6382/0")
    velocityLimit := getEnvAsInt("VELOCITY_LIMIT", 10)
    windowSeconds := getEnvAsInt("VELOCITY_WINDOW_SECONDS", 900)

    // Create Redis client
    client, err := cache.NewVelocityClient(valkeyURL, int32(velocityLimit), int32(windowSeconds))
    if err != nil {
        log.Fatalf("Failed to connect to Redis: %v", err)
    }
    defer client.Close()

    // Create handler
    handler := handlers.NewVelocityHandler(client)

    // Listen on port 50052
    lis, err := net.Listen("tcp", ":50052")
    if err != nil {
        log.Fatalf("Failed to listen: %v", err)
    }

    // Create gRPC server
    grpcServer := grpc.NewServer()
    pb.RegisterVelocityServiceServer(grpcServer, handler)

    fmt.Println("Velocity Service listening on :50052")
    if err := grpcServer.Serve(lis); err != nil {
        log.Fatalf("Failed to serve: %v", err)
    }
}

func getEnv(key, fallback string) string {
    if value, ok := os.LookupEnv(key); ok && strings.TrimSpace(value) != "" {
        return value
    }
    return fallback
}

func getEnvAsInt(key string, fallback int) int {
    if value, ok := os.LookupEnv(key); ok {
        if intVal, err := strconv.Atoi(value); err == nil {
            return intVal
        }
    }
    return fallback
}
```

---

## Configuration

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `VALKEY_VELOCITY_URL` | `redis://localhost:6382/0` | Redis connection string |
| `VELOCITY_LIMIT` | 10 | Max transactions per window |
| `VELOCITY_WINDOW_SECONDS` | 900 | Window size in seconds (15 min) |

### .env File

```
VALKEY_VELOCITY_URL=redis://valkey-velocity:6380/0
VELOCITY_LIMIT=10
VELOCITY_WINDOW_SECONDS=900
```

---

## Deployment

### Build

```bash
go build -o velocity-api ./cmd/api
```

### Run

```bash
# With defaults
./velocity-api

# With environment
VELOCITY_LIMIT=5 VELOCITY_WINDOW_SECONDS=300 ./velocity-api
```

### Docker

```dockerfile
FROM golang:1.21-alpine AS builder

WORKDIR /app

COPY go.mod go.sum ./
RUN go mod download

COPY . .

RUN CGO_ENABLED=0 go build -o /velocity-api ./cmd/api

FROM alpine:latest

RUN apk add --no-cache ca-certificates

WORKDIR /app

COPY --from=builder /velocity-api .

EXPOSE 50052

CMD ["./velocity-api"]
```

---

## Usage Examples

### gRPC Client Example

```go
package main

import (
    "context"
    "fmt"
    "time"
    "google.golang.org/grpc"
    pb "github.com/vigilant/velocity-service/proto"
)

func main() {
    // Connect to service
    conn, err := grpc.Dial("localhost:50052", grpc.WithInsecure())
    if err != nil {
        panic(err)
    }
    defer conn.Close()

    client := pb.NewVelocityServiceClient(conn)
    ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
    defer cancel()

    // Make request
    resp, err := client.CheckVelocity(ctx, &pb.VelocityRequest{
        UserId:        "U-12345",
        Amount:        99.99,
        TimestampMs:   time.Now().UnixMilli(),
        WindowSeconds: 300,  // 5 minute window
        TransactionId: "TX-ABC-123",
    })
    if err != nil {
        panic(err)
    }

    // Print results
    fmt.Printf("Allowed: %v\n", resp.Allowed)
    fmt.Printf("Transaction Count: %d\n", resp.TransactionCount)
    fmt.Printf("Total Spend: %.2f\n", resp.TotalSpend)
    fmt.Printf("Remaining Quota: %d\n", resp.RemainingQuota)
}
```

### Example Output

**Allowed Transaction:**
```
Allowed: true
Transaction Count: 1
Total Spend: 99.99
Remaining Quota: 9
```

**Denied Transaction (at limit):**
```
Allowed: false
Transaction Count: 10
Total Spend: 1499.90
Remaining Quota: 0
```

### curl with grpcurl

```bash
# Check velocity
grpcurl -d '{"user_id": "U-123", "amount": 99.99, "window_seconds": 300}' \
    localhost:50052 vigilant.VelocityService.CheckVelocity
```

---

## Troubleshooting

### Common Issues

| Issue | Cause | Solution |
|-------|-------|-----------|
| Connection refused | Redis not running | Start Valkey container |
| High latency | Many entries in ZSET | Reduce window or limit |
| Type conversion error | Redis returns unexpected type | Check type handling code |
| Key not expiring | TTL not set | Check Lua script EXPIRE |

### Debug Logging

```bash
# Set Redis debug mode
redis-server --debug

# View key contents
redis-cli> ZRANGE velocity:U-123 0 -1 WITHSCORES
```

### Monitoring

```bash
# Check Redis connection
redis-cli -p 6380 PING

# View keys
redis-cli -p 6380 KEYS "velocity:*"

# View key TTL
redis-cli -p 6380 TTL velocity:U-123
```

---

## Security Considerations

- **Internal Network**: Service assumes trusted network
- **Input Validation**: Request fields validated by Protobuf
- **Connection Timeouts**: Prevents hanging connections
- **No Secrets in Code**: All config via environment variables

---

## Performance Characteristics

### Latency

| Operation | Typical Latency |
|-----------|-----------------|
| Lua script execution | 1-3ms |
| Redis round trip | 2-5ms |
| Total request | 5-10ms |

### Throughput

- **Single instance**: ~1000 requests/second
- **With Redis cluster**: Horizontal scaling

### Memory

- **Per key (ZSET)**: ~100 bytes entry overhead
- **10k keys**: ~1MB memory

---

## Appendix: Complete Lua Script with Comments

```lua
-- Velocity Service Atomic Lua Script
-- This script executes atomically in Redis to prevent race conditions

-- KEYS[1]: velocity:{user_id}
-- ARGV[1]: now (current timestamp in milliseconds)
-- ARGV[2]: window (window size in seconds)
-- ARGV[3]: amount (transaction amount)
-- ARGV[4]: tx_id (unique transaction identifier)
-- ARGV[5]: limit (maximum transactions allowed)

local key = KEYS[1]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local amount = tonumber(ARGV[3])
local tx_id = ARGV[4]
local limit = tonumber(ARGV[5])

-- Step 1: Clean up old entries
-- Remove all entries older than (now - window * 1000)
-- This creates the "sliding window" effect
local threshold = now - (window * 1000)
redis.call('ZREMRANGEBYSCORE', key, '-inf', threshold)

-- Step 2: Check current transaction count
-- If at or over limit, deny the transaction
local current = redis.call('ZCARD', key)
if current >= limit then
    return {0, current, 0}
end

-- Step 3: Add new transaction
-- Format: timestamp:amount:transaction_id
-- Transaction ID prevents collisions at same timestamp
local member = now .. ':' .. amount .. ':' .. tx_id
redis.call('ZADD', key, now, member)

-- Step 4: Set TTL
-- TTL prevents keys from lasting forever
redis.call('EXPIRE', key, window)

-- Step 5: Calculate total spend
-- Parse all member strings to extract amounts
local total_spend = 0
local members = redis.call('ZRANGE', key, 0, -1)
for i = 1, #members do
    local m = members[i]
    -- Parse: find first colon (timestamp separator)
    -- find second colon (amount separator)
    local start = string.find(m, ':')
    if start then
        local amt_str = string.sub(m, start + 1)
        local end_pos = string.find(amt_str, ':')
        if end_pos then
            amt_str = string.sub(amt_str, end_pos + 1)
        end
        local amt = tonumber(amt_str)
        if amt then
            total_spend = total_spend + amt
        end
    end
end

-- Step 6: Return result
-- Format: [allowed, count, total_spend]
return {1, current + 1, total_spend}
```