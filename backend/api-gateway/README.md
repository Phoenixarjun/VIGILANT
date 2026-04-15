# VIGILANT API Gateway

High-performance, non-blocking API Gateway for the VIGILANT fraud detection system.

## Features

- **Non-blocking Architecture**: Built on Spring Cloud Gateway with WebFlux for handling 50,000+ TPS
- **Rate Limiting**: Redis-based IP address rate limiting with token bucket algorithm
- **Authentication**: JWT token validation and header propagation
- **Observability**: Comprehensive metrics, health checks, and logging
- **Security**: CORS support, security headers, and request validation
- **Resilience**: Circuit breaker pattern and fallback endpoints

## Architecture

```
┌─────────────┐
│   Client    │
└──────┬──────┘
       │
       ▼
┌──────────────────────────────────┐
│       API Gateway (8080)         │
│  ┌────────────────────────────┐ │
│  │  - Rate Limiting (Redis)    │ │
│  │  - Authentication Filter     │ │
│  │  - Request/Response Logging  │ │
│  │  - Metrics Collection         │ │
│  │  - CORS Configuration         │ │
│  └────────────────────────────┘ │
└──────┬──────────────────────────┘
       │
       ├──► Auth Service (8081)
       ├──► User Service (8082)
       ├──► Alert Service (8083)
       ├──► Audit Service (8084)
       ├──► Feedback Service (8085)
       └──► Stream Aggregator (8086)
       
       └──► Redis (6379) - Rate Limiting
```

## Prerequisites

- Java 21+
- Maven 3.8+
- Docker & Docker Compose
- Redis 7+

## Quick Start

### Local Development

```bash
# Start Redis
docker run -d --name vigilant-redis -p 6379:6379 redis:7-alpine

# Build the application
cd backend/api-gateway
./mvnw clean package -DskipTests

# Run the application
./mvnw spring-boot:run
```

### Docker Compose

```bash
cd backend/api-gateway
docker-compose up -d
```

## Configuration

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `SPRING_DATA_REDIS_HOST` | Redis host | `localhost` |
| `SPRING_DATA_REDIS_PORT` | Redis port | `6379` |
| `SPRING_DATA_REDIS_PASSWORD` | Redis password | (empty) |
| `SERVER_PORT` | Gateway port | `8080` |
| `RATE_LIMIT_REPLENISH_RATE` | Requests per second | `50` |
| `RATE_LIMIT_BURST_CAPACITY` | Max burst capacity | `100` |
| `GATEWAY_VERSION` | Gateway version | `1.0.0` |

### Rate Limiting

The gateway implements a token bucket rate limiter:

- **Replenish Rate**: 50 requests/second (configurable)
- **Burst Capacity**: 100 requests (configurable)
- **Key Resolver**: IP-based (extracts from `X-Forwarded-For`, `X-Real-IP`, or remote address)

## API Endpoints

### Gateway Health

```bash
GET /actuator/health
GET /actuator/health/gateway
GET /actuator/health/redis
```

### Service Metrics

```bash
GET /actuator/info
GET /actuator/metrics/gateway
GET /actuator/metrics
```

### Route Proxies

```bash
POST /api/v1/auth/login
GET  /api/v1/users/{id}
POST /api/v1/alerts
GET  /api/v1/audit/logs
POST /api/v1/feedback
GET  /api/v1/streams/data
```

## Error Responses

All error responses follow a standard format:

```json
{
  "status": 429,
  "error": "Too Many Requests",
  "message": "Rate limit exceeded. Try again in 5 seconds.",
  "path": "/api/v1/users/123",
  "timestamp": "2026-04-15T10:30:00Z",
  "retryAfterSeconds": 5
}
```

## Security

### Authentication

Protected endpoints require a `Bearer` token in the `Authorization` header:

```bash
curl -H "Authorization: Bearer <token>" http://localhost:8080/api/v1/users/123
```

### Open Endpoints

The following endpoints are publicly accessible:

- `/api/v1/auth/login`
- `/api/v1/auth/register`
- `/api/v1/auth/refresh`
- `/actuator/health`
- `/actuator/info`
- `/fallback/**`

### CORS

Configure allowed origins in `application.yml`:

```yaml
spring:
  cloud:
    gateway:
      globalcors:
        cors-configurations:
          '[/**]':
            allowedOrigins:
              - "http://localhost:3000"
              - "https://vigilant.example.com"
```

## Monitoring

### Prometheus Metrics

```bash
GET /actuator/prometheus
```

Available metrics:

- `gateway_requests_total` - Total requests by method and path
- `gateway_request_duration_seconds` - Request latency percentiles
- `gateway_errors_total` - Total errors by type
- `gateway_ratelimit_exceeded` - Rate limit exceeded counter

### Health Checks

```bash
# Overall health
curl http://localhost:8080/actuator/health

# Kubernetes probes
curl http://localhost:8080/actuator/health/liveness
curl http://localhost:8080/actuator/health/readiness
```

## Performance Tuning

### JVM Options

```bash
java -Xms512m -Xmx1024m \
     -XX:+UseG1GC \
     -XX:MaxGCPauseMillis=200 \
     -XX:+ParallelRefProcEnabled \
     -jar api-gateway.jar
```

### Redis Connection Pool

```yaml
spring:
  data:
    redis:
      lettuce:
        pool:
          max-active: 50
          max-idle: 10
          min-idle: 5
          max-wait: 2000ms
```

## Load Testing

```bash
# Using wrk
wrk -t12 -c400 -d30s http://localhost:8080/api/v1/users/1 \
  -H "Authorization: Bearer test-token"

# Using k6
k6 run --vus 100 --duration 30s load-test.js
```

## Development

### Building

```bash
./mvnw clean package
```

### Testing

```bash
./mvnw test
./mvnw verify
```

### Code Quality

```bash
./mvnw checkstyle:check
./mvnw spotless:apply
```

## Production Deployment

### Docker

```bash
# Build image
docker build -t vigilant/api-gateway:latest .

# Run container
docker run -d \
  --name vigilant-api-gateway \
  -p 8080:8080 \
  -e SPRING_DATA_REDIS_HOST=redis \
  -e SPRING_DATA_REDIS_PORT=6379 \
  -e SPRING_PROFILES_ACTIVE=production \
  vigilant/api-gateway:latest
```

### Kubernetes

See `infra/` directory for Kubernetes manifests.

## Troubleshooting

### Common Issues

1. **Redis Connection Failed**
   - Check Redis is running: `docker ps | grep redis`
   - Verify connection: `redis-cli ping`

2. **Rate Limit Not Working**
   - Check Redis keys: `redis-cli keys "rate_limit:*"`
   - Verify rate limiter config in `application.yml`

3. **High Latency**
   - Check JVM memory: `/actuator/metrics/jvm.memory.used`
   - Monitor Redis latency: `/actuator/health/redis`

## License

Proprietary - VIGILANT Fraud Detection System
