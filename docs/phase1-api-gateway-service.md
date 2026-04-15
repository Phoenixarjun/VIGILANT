# Phase 1: VIGILANT API Gateway Service - Implementation Documentation

## Overview

The VIGILANT API Gateway serves as the single entry point for all client requests in the VIGILANT fraud detection system. Built on Spring Cloud Gateway with a fully reactive stack, it provides routing, authentication, rate limiting, security headers, and observability for downstream microservices.

**Technology Stack:**
- Spring Boot 4.0.5
- Spring Cloud Gateway 5.0.1
- Spring WebFlux (Reactive Non-Blocking I/O)
- Spring Data Redis (Reactive)
- Java 25
- Micrometer + Prometheus for Observability

---

## Architecture Flow

### Request Lifecycle

```
1. Client Request
        │
        ▼
2. Security Headers Filter ──► Applies X-Frame-Options, HSTS, CSP, etc.
        │
        ▼
3. CORS Preflight Handler ──► Validates Origin header against allowlist
        │
        ▼
4. Request Validation Filter ──► Blocks path traversal attacks (../, //)
        │
        ▼
5. Authentication Pre-Filter ──► Validates Bearer token presence
        │                          Adds X-Authenticated-User header
        │
        ▼
6. Metrics Filter ──► Records request counts, duration, errors
        │
        ▼
7. Rate Limiter Filter ──► Redis-based token bucket (50 req/s, burst 100)
        │
        ▼
8. Route to Downstream Service ──► With 2s connect / 5s response timeout
        │
        ▼
9. Response Logging Filter ──► Logs status, duration, slow requests
        │
        ▼
10. Global Error Handler ──► Catches exceptions, returns sanitized JSON
        │
        ▼
11. Client Response
```

### Component Interaction

```
                                    ┌─────────────────────────────────────────────────────┐
                                    │                   API Gateway                       │
                                    │                   (Port 8100)                      │
                                    │                                                     │
┌──────────┐     HTTP(S)            │  ┌──────────────┐   ┌──────────────────────────┐   │
│  Client  │ ─────────────────────► │  │ Auth Filter  │   │   Security Headers       │   │
└──────────┘    (Bearer Token)      │  │ (Priority 0) │   │   X-Frame-Options        │   │
                                    │  └──────────────┘   │   HSTS, CSP, etc.        │   │
                                    │                    └──────────────────────────┘   │
                                    │                                                     │
                                    │  ┌──────────────┐   ┌──────────────────────────┐   │
                                    │  │ Rate Limiter │   │   Metrics Filter         │   │
                                    │  │ (Redis-based)│   │   (Micrometer/Prometheus)│   │
                                    │  └──────────────┘   └──────────────────────────┘   │
                                    │                                                     │
                                    │  ┌──────────────┐   ┌──────────────────────────┐   │
                                    │  │Request Logger│   │   Error Handler          │   │
                                    │  │              │   │   (Global Exception)     │   │
                                    │  └──────────────┘   └──────────────────────────┘   │
                                    └─────────────────────────────────────────────────────┘
                                                     │
                              ┌──────────────────────┼──────────────────────┐
                              │                      │                      │
                              ▼                      ▼                      ▼
                    ┌─────────────────┐   ┌─────────────────┐   ┌─────────────────┐
                    │  Auth Service   │   │  User Service   │   │  Alert Service  │
                    │   (Port 8101)   │   │   (Port 8082)   │   │   (Port 8083)   │
                    └─────────────────┘   └─────────────────┘   └─────────────────┘
```

---

## What Was Implemented

### 1. Route Management
- Declarative YAML-based route configuration (single source of truth)
- 6 downstream services routed: Auth, User, Alert, Audit, Feedback, Stream Aggregator
- StripPrefix filter for clean URL forwarding
- Gateway version headers on all requests/responses

### 2. Security
- **CORS Control:** Origin validation against allowlist patterns (no wildcard `*`)
- **Security Headers:** 7 OWASP-recommended headers applied to all responses
- **Path Traversal Protection:** Blocks `..` and `//` patterns
- **Bearer Token Validation:** Checks token presence on protected endpoints
- **Request Size Limit:** 10MB maximum request size

### 3. Rate Limiting
- Redis-based token bucket algorithm
- Per-IP rate limiting with 50 req/s replenish rate
- 100 request burst capacity
- Graceful fallback when Redis unavailable

### 4. Observability
- Micrometer metrics for Prometheus export
- Request duration histograms (p50, p95, p99)
- Slow request detection (>1000ms)
- Error categorization by type
- Custom health endpoints for gateway and Redis

### 5. Resilience
- Explicit connect timeout (2s) and response timeout (5s)
- Graceful shutdown with 30s drain period
- Service-specific fallback responses
- Comprehensive error handling with sanitized responses

---

## Code Quality Assessment

### Non-Blocking / Reactive Compliance ✅ PASS

| Check | Status | Details |
|-------|--------|---------|
| No `.block()` calls | ✅ | Zero blocking operations found |
| No `Thread.sleep()` | ✅ | Fully async throughout |
| No blocking `RestTemplate` | ✅ | Uses Spring Cloud Gateway routing |
| Reactive Redis operations | ✅ | `ReactiveStringRedisTemplate` used |
| All methods return `Mono`/`Flux` | ✅ | Proper reactive types throughout |

### Modern Java 21 Best Practices ✅ PASS

| Practice | Status | Implementation |
|----------|--------|----------------|
| Records for immutable DTOs | ✅ | `ErrorResponse` converted to Java 21 record |
| Records for response types | ✅ | `RateLimitResponse`, `RateLimitStatus` as records |
| Immutable collections | ✅ | `List.of()` for constant lists |
| Pattern matching | ✅ | `instanceof` with pattern variables |

### Lombok Usage ✅ APPROPRIATE

| Annotation | Usage | Assessment |
|------------|-------|------------|
| `@RequiredArgsConstructor` | Dependency injection | ✅ Correct - for framework-managed beans |
| `@Slf4j` | Logger injection | ✅ Correct - standard usage |
| `@Data` | Mutable objects | ✅ Not used - avoided mutability issues |

---

## Design Principles Compliance

### SOLID Principles

| Principle | Status | Implementation |
|-----------|--------|----------------|
| **S**ingle Responsibility | ✅ | Each class has one job (Auth filter = auth only, Metrics = metrics only) |
| **O**pen/Closed | ✅ | Open for extension via filters, closed for modification |
| **L**iskov Substitution | ✅ | All filters implement `GlobalFilter` interface correctly |
| **I**nterface Segregation | ✅ | `RateLimitService` interface has focused, minimal methods |
| **D**ependency Inversion | ✅ | Depends on abstractions (`RateLimitService` interface) |

### DRY (Don't Repeat Yourself) ✅

- Route definitions: Single source of truth in `application.yml`
- CORS configuration: Centralized in `GatewayConfig`
- Error responses: Factory methods in `ErrorResponse` record
- Security headers: Single `WebFilter` applies to all responses

### YAGNI (You Aren't Gonna Need It) ✅

- No circuit breakers implemented (not requested)
- No JWT signature validation in gateway (Auth Service owns this)
- No additional key resolvers (single `ipKeyResolver` prevents conflicts)

### Composition Over Inheritance ✅

- All filters implement `GlobalFilter` interface
- No class hierarchy for filters
- Composable filter chain via Spring Cloud Gateway

---

## Architectural Patterns

### 1. Filter Chain Pattern
Filters execute in defined order (HIGHEST_PRECEDENCE → LOWEST_PRECEDENCE):
1. AuthenticationPreFilter (Priority 0)
2. MetricsFilter (Priority 1)
3. Gateway internal filters (routing, rate limiting)
4. RequestLoggingFilter (runs last)

### 2. Strategy Pattern
- `KeyResolver` strategy for rate limiting (IP-based)
- Swappable implementations via Spring beans

### 3. Template Method Pattern
- `GlobalFilter` interface defines filter contract
- Each filter implements the template

### 4. Factory Method Pattern
- `ErrorResponse` static factory methods create specific response types
- Consistent error response creation

---

## Security Architecture

### Defense in Depth

| Layer | Protection | Implementation |
|-------|------------|----------------|
| Network | CORS validation | Origin header checked against patterns |
| Application | Auth filter | Bearer token presence check |
| Framework | Security headers | 7 OWASP headers applied |
| Infrastructure | Rate limiting | Redis-based per-IP limits |
| Transport | Timeout enforcement | 2s connect, 5s response |

### Security Headers Applied

| Header | Value | Threat Mitigated |
|--------|-------|------------------|
| `X-Content-Type-Options` | `nosniff` | MIME sniffing |
| `X-Frame-Options` | `DENY` | Clickjacking |
| `X-XSS-Protection` | `1; mode=block` | XSS (legacy) |
| `Strict-Transport-Security` | `max-age=31536000` | Protocol downgrade |
| `Content-Security-Policy` | `default-src 'self'` | XSS, injection |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | Information leakage |

### CORS Security

| Before Fix | After Fix |
|------------|-----------|
| `Access-Control-Allow-Origin: *` | Origin validated against pattern list |
| `Access-Control-Allow-Headers: *` | Explicit header list only |
| Any origin allowed | Only `localhost:*` and `*.vigilant.example.com` |

---

## Resilience Patterns

### Timeout Strategy
- **Connect Timeout:** 2000ms - fails fast if service unreachable
- **Response Timeout:** 5000ms - prevents hanging requests
- **Redis Timeout:** 2000ms default

### Rate Limiting Behavior

| Scenario | Behavior |
|----------|----------|
| Normal request | Pass through, decrement token |
| Burst of requests | Uses burst capacity (up to 100) |
| Rate exceeded | Return 429 with `Retry-After` header |
| Redis unavailable | Fail open (allow request) |

### Error Response Strategy
- All exceptions caught by `GlobalErrorWebExceptionHandler`
- Stack traces never exposed to clients
- Generic messages for 5xx errors
- Specific messages for 4xx errors
- Structured JSON response format

---

## Configuration Management

### Externalized Configuration
All settings externalized via `application.yml`:

| Category | Settings |
|----------|----------|
| Timeouts | Connect: 2s, Response: 5s |
| Rate Limits | 50 req/s, burst 100 |
| Redis | Host, port, pool settings |
| CORS | Origin patterns, methods, headers |
| Server | Port 8100, graceful shutdown |

### Environment Variables
```
SERVER_PORT                  → Gateway listen port
SPRING_DATA_REDIS_HOST      → Redis host
RATE_LIMIT_REPLENISH_RATE   → Requests per second
GATEWAY_VERSION             → Version header
AUTH_SERVICE_URL            → Auth service endpoint
```

---

## Testing Considerations

### Areas Verified

1. **Compilation:** `mvn clean compile` passes
2. **Reactive Integrity:** No blocking calls in codebase
3. **CORS Security:** Wildcard bypass eliminated
4. **Timeout Configuration:** All routes have explicit timeouts
5. **Immutability:** DTOs converted to records

### Quality Gates Met

| Gate | Status |
|------|--------|
| Compiles without errors | ✅ |
| No blocking operations | ✅ |
| Immutable DTOs | ✅ |
| Explicit timeouts | ✅ |
| No hardcoded values | ✅ |
| Proper exception handling | ✅ |

---

## Version History

| Version | Date | Changes |
|---------|------|---------|
| 1.0.0 | 2026-04-15 | Initial implementation with routing, auth, rate limiting |
| 1.0.1 | 2026-04-16 | Security audit fixes: CORS wildcard removed, timeouts added, ErrorResponse converted to immutable record |

---

## Phase 1 Deliverables Summary

| Component | Files | Status |
|-----------|-------|--------|
| Routing Configuration | `application.yml` | ✅ Complete |
| CORS Configuration | `GatewayConfig.java` | ✅ Complete |
| Security Headers | `SecurityHeadersConfig.java` | ✅ Complete |
| Authentication Filter | `AuthenticationPreFilter.java` | ✅ Complete |
| Rate Limiting | `RateLimitService*.java` | ✅ Complete |
| Metrics Collection | `MetricsFilter.java` | ✅ Complete |
| Request Logging | `RequestLoggingFilter.java` | ✅ Complete |
| Error Handling | `GlobalErrorWebExceptionHandler.java`, `ErrorResponse.java` | ✅ Complete |
| Health Checks | `HealthController.java` | ✅ Complete |
| Fallback Responses | `FallbackController.java` | ✅ Complete |

---

*Document generated: 2026-04-16*
*Author: Principal Architect*
*Status: Phase 1 Complete*
