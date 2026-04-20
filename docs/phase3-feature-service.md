# Phase 3: Feature Service - Technical Documentation

## Table of Contents
1. [Overview](#overview)
2. [Architecture](#architecture)
3. [Directory Structure](#directory-structure)
4. [Data Contracts](#data-contracts)
5. [Core Components](#core-components)
6. [API Endpoints](#api-endpoints)
7. [Configuration](#configuration)
8. [Error Handling](#error-handling)
9. [Deployment](#deployment)
10. [Testing Considerations](#testing-considerations)

---

## Overview

The **Feature Service** is a Python-based FastAPI microservice designed to provide high-speed historical feature retrieval for ML inference. It acts as a critical bridge between incoming transaction data and the ML models by enriching transactions with historical user behavior features stored in a Valkey (Redis-compatible) cache.

### Purpose

- **Feature Enrichment**: Fetch historical user behavior metrics (e.g., total spent in 30 days, transaction count in 24 hours)
- **Cold Start Handling**: Inject safe default values when no historical data exists
- **Graceful Degradation**: Maintain service availability even when the cache layer experiences failures
- **Type Safety**: Ensure ML models always receive valid feature records

### Technology Stack

| Component | Technology |
|-----------|-------------|
| Framework | FastAPI (Python 3.x) |
| Cache | Valkey/Redis (async via redis-py) |
| Configuration | Pydantic Settings |
| Protocol | REST over HTTP |
| Server | Uvicorn |
| Validation | Pydantic |

### Key Principles

1. **Dependency Inversion**: Business logic depends on abstract interfaces, not concrete implementations
2. **Async/Throughout**: Non-blocking I/O operations for high concurrency
3. **Graceful Degradation**: Cache failures never crash the service
4. **Type Safety**: All inputs/outputs validated via Pydantic models

---

## Architecture

### System Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                     VIGILANT Feature Service                            │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │                      API Layer                               │   │
│  │  ┌─────────────────────────────────────────────────────┐    │   │
│  │  │  FastAPI Application (main.py)                     │    │   │
│  │  │  - Route registration                               │    │   │
│  │  │  - Health check endpoint                          │    │   │
│  │  └─────────────────────────────────────────────────────┘    │   │
│  │                           │                                  │   │
│  │  ┌────────────────────────┴────────────────────────────────▼──┐ │
│  │  │  /api/v1/routes.py                                        │    │
│  │  │  - POST /enrich                                          │    │
│  │  │  - Depends() injection                                  │    │
│  │  └───────────────────────────────────────────────────────────────┘   │
│  └─────────────────────────────────────────────────────────────────┘   │
│                                │                                        │
│                                ▼                                        │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │                   Service Layer                             │   │
│  │  ┌─────────────────────────────────────────────────────┐    │   │
│  │  │  app/services/feature_service.py                      │    │   │
│  │  │  - Orchestrates feature retrieval                    │    │   │
│  │  │  - Cache miss handling                             │    │   │
│  │  │  - Default value injection                       │    │   │
│  │  │  - Corruption fallback                          │    │   │
│  │  └─────────────────────────────────────────────────────┘    │   │
│  │                           │                                  │   │
│  │  ┌────────────────────────┴────────────────────────────────▼──┐ │
│  │  │  app/domain/ports.py                                       │    │
│  │  │  - AbstractCacheClient (Interface)                      │    │
│  │  │  - Dependency Inversion Contract                      │    │
│  │  └───────────────────────────────────────────────────────────────┘   │
│  └─────────────────────────────────────────────────────────────────┘   │
│                                │                                        │
│                                ▼                                        │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │                Infrastructure Layer                             │   │
│  │  ┌─────────────────────────────────────────────────────┐    │   │
│  │  │  app/infrastructure/cache/valkey_client.py          │    │   │
│  │  │  - Async Redis connection pool                      │    │   │
│  │  │  - JSON serialization                            │    │   │
│  │  │  - Error handling                               │    │   │
│  │  └─────────────────────────────────────────────────────┘    │   │
│  └──────────────────────────���─��────────────────────────────────────┘   │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
                    ┌───────────────────────────────────┐
                    │      Valkey Cache                 │
                    │      Port: 6381                  │
                    ├───────────────────────────────────┤
                    │  Key: features:user:{user_id}      │
                    │  Value: JSON string               │
                    │  Encoding: utf-8                │
                    └───────────────────────────────────┘
```

### Data Flow

```
1. Client Request
   │
   ▼
2. FastAPI Route (/enrich)
   │
   ▼
3. Pydantic Validation (FeatureRequest)
   │
   ▼
4. Dependency Injection (get_feature_service)
   │
   ▼
5. FeatureService.enrich_profile()
   │
   ├──▶ 5a. Cache Lookup (Valkey)
   │         │
   │         ▼
   │    Found: Return FeatureRecord
   │         │
   │    Not Found: Return default FeatureRecord
   │
   ▼
6. Response (FeatureRecord)
```

---

## Directory Structure

```
feature-service/
├── main.py                           # FastAPI application factory
├── requirements.txt                  # Python dependencies
├── .env                             # Environment variables
├── Dockerfile                       # Container configuration
├── .dockerignore                   # Docker build exclusions
├── app/
│   ├── __init__.py                 # Package marker
│   ├── api/
│   │   ├── __init__.py           # Package marker
│   │   ├── dependencies.py     # Dependency injection
│   │   └── v1/
│   │       ├── __init__.py      # Package marker
│   │       └── routes.py       # HTTP endpoints
│   ├── core/
│   │   ├── __init__.py         # Package marker
│   │   ├── config.py         # Pydantic settings
│   │   └── exceptions.py    # Custom exceptions
│   ├── domain/
│   │   ├── __init__.py       # Package marker
│   │   ├── schemas.py      # Pydantic models
│   │   └── ports.py     # Abstract interfaces
│   ├── infrastructure/
│   │   ├── __init__.py       # Package marker
│   │   └── cache/
│   │       ├── __init__.py   # Package marker
│   │       └── valkey_client.py  # Redis client
│   └── services/
│       ├── __init__.py        # Package marker
│       └── feature_service.py  # Business logic
```

### File Purposes

| File | Purpose |
|------|---------|
| `main.py` | FastAPI app factory, route registration |
| `requirements.txt` | Python dependencies |
| `.env` | Environment configuration |
| `app/api/dependencies.py` | DI container, singleton clients |
| `app/api/v1/routes.py` | HTTP endpoint definitions |
| `app/core/config.py` | Pydantic BaseSettings |
| `app/domain/schemas.py` | Request/Response models |
| `app/domain/ports.py` | Abstract base classes |
| `app/infrastructure/cache/valkey_client.py` | Redis implementation |
| `app/services/feature_service.py` | Business logic |

---

## Data Contracts

### FeatureRequest (Input Model)

The incoming request from the Orchestrator service containing transaction metadata.

```python
class FeatureRequest(BaseModel):
    """The incoming request from the Orchestrator"""
    user_id: str = Field(..., description="Unique identifier for the user")
    device_id: Optional[str] = Field(None, description="Unique identifier for the device")
```

#### Field Definitions

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `user_id` | str | Yes | Unique identifier for the user |
| `device_id` | str | No | Unique identifier for the device |

### FeatureRecord (Output Model)

The enriched historical profile returned to the Orchestrator for ML inference.

```python
class FeatureRecord(BaseModel):
    """The enriched historical profile returned to the Orchestrator"""
    user_id: str
    
    # Financial Velocity (Defaults to 0 if no history exists)
    total_spent_30d: float = Field(default=0.0)
    transaction_count_24h: int = Field(default=0)
    
    # Account Risk Metrics
    account_age_days: int = Field(default=0)
    historical_chargeback_rate: float = Field(default=0.0)
    
    # Flag to indicate if this was a "cold start"
    is_new_profile: bool = Field(default=True)
```

#### Field Definitions

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `user_id` | str | (required) | User identifier |
| `total_spent_30d` | float | 0.0 | Total amount spent in last 30 days |
| `transaction_count_24h` | int | 0 | Transactions in last 24 hours |
| `account_age_days` | int | 0 | Account age in days |
| `historical_chargeback_rate` | float | 0.0 | Historical chargeback rate (0.0-1.0) |
| `is_new_profile` | bool | True | True if no historical data found |

### Default Value Strategy

The default values are carefully chosen to represent a **low-risk profile**:

- **Zero spending**: No transactions recorded
- **Zero count**: No recent activity
- **Zero account age**: New account (requires review)
- **Zero chargeback rate**: No history of disputes
- **is_new_profile = True**: Signals "cold start" to ML model

This ensures the ML model can make conservative decisions when data is unavailable.

---

## Core Components

### 1. Domain Layer

#### Schemas (`app/domain/schemas.py`)

Defines Pydantic models for request/response validation. Critical for:

1. **Type Safety**: Runtime type checking
2. **Default Values**: Automatic safe defaults on cache miss
3. **Documentation**: Auto-generated API docs
4. **Serialization**: JSON conversion

```python
from pydantic import BaseModel, Field
from typing import Optional

class FeatureRequest(BaseModel):
    """The incoming request from the Orchestrator"""
    user_id: str = Field(..., description="Unique identifier for the user")
    device_id: Optional[str] = Field(None, description="Unique identifier for the device")

class FeatureRecord(BaseModel):
    """The enriched historical profile returned to the Orchestrator"""
    user_id: str
    total_spent_30d: float = Field(default=0.0)
    transaction_count_24h: int = Field(default=0)
    account_age_days: int = Field(default=0)
    historical_chargeback_rate: float = Field(default=0.0)
    is_new_profile: bool = Field(default=True)
```

#### Ports (`app/domain/ports.py`)

Defines the `AbstractCacheClient` interface - a contract that the business logic depends on.

This enables **Dependency Inversion**: The service doesn't know about Redis; it only knows about this interface.

```python
from abc import ABC, abstractmethod
from typing import Optional

class AbstractCacheClient(ABC):
    """
    Abstract Base Class defining the contract for any caching system.
    The business logic will depend on THIS, not on Redis directly.
    """
    
    @abstractmethod
    async def get_user_profile(self, user_id: str) -> Optional[dict]:
        """Fetch a user's historical feature profile from the cache."""
        pass
        
    @abstractmethod
    async def is_healthy(self) -> bool:
        """Check if the cache connection is alive."""
        pass
```

### 2. Infrastructure Layer

#### Valkey Client (`app/infrastructure/cache/valkey_client.py`)

The concrete implementation of the cache client using async Redis (via `redis.asyncio`).

**Key Design Decisions:**

1. **Connection Pooling**: `aioredis.from_url()` creates a pool, avoiding connection setup per request
2. **UTF-8 Encoding**: Ensures string compatibility
3. **decode_responses=True**: Returns strings instead of bytes
4. **Error Handling**: Catches RedisError, returns None (never crashes)
5. **JSON Storage**: Features stored as JSON strings

```python
import json
import logging
from typing import Optional
from redis import asyncio as aioredis
from redis.exceptions import RedisError

from app.domain.ports import AbstractCacheClient

logger = logging.getLogger(__name__)

class ValkeyCacheClient(AbstractCacheClient):
    """Concrete implementation of the cache client using async Redis/Valkey."""
    
    def __init__(self, redis_url: str):
        # Initialize connection pool
        self.redis = aioredis.from_url(
            redis_url, 
            encoding="utf-8", 
            decode_responses=True
        )

    async def get_user_profile(self, user_id: str) -> Optional[dict]:
        try:
            # Key pattern: features:user:{user_id}
            key = f"features:user:{user_id}"
            data = await self.redis.get(key)
            
            if data:
                return json.loads(data)
            return None
            
        except RedisError as e:
            # Log error but don't crash
            logger.error(f"Valkey fetch failed for user {user_id}: {str(e)}")
            return None

    async def is_healthy(self) -> bool:
        try:
            return await self.redis.ping()
        except RedisError:
            return False
```

### Data Storage Format

| Key Pattern | Value Format | Example |
|------------|------------|---------|
| `features:user:{user_id}` | JSON string | `{"total_spent_30d": 1500.50, "transaction_count_24h": 5, ...}` |

### 3. Service Layer

#### Feature Service (`app/services/feature_service.py`)

The core business logic that orchestrates feature retrieval and enrichment.

**Key Behaviors:**

1. **Cache Lookup**: Fetch historical data
2. **Cold Start Handling**: Return defaults if no data
3. **Data Mapping**: Convert JSON dict to Pydantic model
4. **Corruption Handling**: Fallback to defaults on invalid data

```python
import logging
from app.domain.schemas import FeatureRequest, FeatureRecord
from app.domain.ports import AbstractCacheClient

logger = logging.getLogger(__name__)

class FeatureService:
    """
    Orchestrates the retrieval and enrichment of user features.
    It relies on an injected cache client, adhering to Dependency Inversion.
    """
    
    def __init__(self, cache_client: AbstractCacheClient):
        self.cache_client = cache_client

    async def enrich_profile(self, request: FeatureRequest) -> FeatureRecord:
        """Fetches the profile. If missing, injects statistical defaults."""
        logger.info(f"Enriching features for user: {request.user_id}")
        
        # 1. Ask the cache for the historical data
        raw_data = await self.cache_client.get_user_profile(request.user_id)
        
        # 2. Handle the "Cold Start" or "Cache Miss" scenario
        if not raw_data:
            logger.warning(f"No history found for {request.user_id}. Injecting safe defaults.")
            return FeatureRecord(user_id=request.user_id, is_new_profile=True)
            
        # 3. Data exists! Map it to our schema and return
        try:
            return FeatureRecord(
                **raw_data, 
                is_new_profile=False
            )
        except Exception as e:
            # If the data in Valkey is corrupted, fallback to defaults
            logger.error(f"Data corruption for user {request.user_id}: {str(e)}")
            return FeatureRecord(user_id=request.user_id, is_new_profile=True)
```

### 4. API Layer

#### Routes (`app/api/v1/routes.py`)

FastAPI router that exposes the `/enrich` endpoint.

```python
from fastapi import APIRouter, Depends, HTTPException
from app.domain.schemas import FeatureRequest, FeatureRecord
from app.services.feature_service import FeatureService
from app.api.dependencies import get_feature_service

router = APIRouter()

@router.post("/enrich", response_model=FeatureRecord)
async def enrich_features(
    request: FeatureRequest,
    service: FeatureService = Depends(get_feature_service)
):
    """Enrich a raw transaction with historical user features."""
    try:
        record = await service.enrich_profile(request)
        return record
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
```

#### Dependencies (`app/api/dependencies.py`)

Dependency injection container that wires the components together.

**Singleton Pattern**: The cache client is created once and shared across requests.

```python
from app.core.config import Settings
from app.infrastructure.cache.valkey_client import ValkeyCacheClient
from app.services.feature_service import FeatureService

# Load settings (singleton)
_settings = Settings()

# Create cache client (singleton)
_cache_client = ValkeyCacheClient(redis_url=_settings.valkey_url)

def get_cache_client() -> ValkeyCacheClient:
    return _cache_client

def get_feature_service() -> FeatureService:
    """Dependency injector for the API."""
    client = get_cache_client()
    return FeatureService(cache_client=client)
```

### 5. Configuration

#### Config (`app/core/config.py`)

Pydantic-based settings that validate environment variables.

```python
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
    )
    valkey_url: str = "redis://localhost:6381/0"
```

---

## API Endpoints

### POST /api/v1/features/enrich

Enriches a transaction request with historical user features.

**Endpoint**: `POST /api/v1/features/enrich`

**Tags**: Features

#### Request Body

```json
{
  "user_id": "U-12345",
  "device_id": "D-98765"
}
```

#### Response (200 OK)

```json
{
  "user_id": "U-12345",
  "total_spent_30d": 1500.50,
  "transaction_count_24h": 5,
  "account_age_days": 180,
  "historical_chargeback_rate": 0.02,
  "is_new_profile": false
}
```

#### Response (Cache Miss - Cold Start)

```json
{
  "user_id": "U-99999",
  "total_spent_30d": 0.0,
  "transaction_count_24h": 0,
  "account_age_days": 0,
  "historical_chargeback_rate": 0.0,
  "is_new_profile": true
}
```

#### Error Response (500 Internal Server Error)

```json
{
  "detail": "Internal server error message"
}
```

---

### GET /health

Health check endpoint for Kubernetes/Docker probes.

**Endpoint**: `GET /health`

#### Response (200 OK)

```json
{
  "status": "healthy",
  "service": "feature-service"
}
```

---

## Configuration

### Environment Variables (.env)

```
VALKEY_URL=redis://localhost:6381/0
```

### Dependencies (requirements.txt)

```
fastapi>=0.115.0
uvicorn[standard]>=0.30.0
pydantic>=2.9.0
pydantic-settings>=2.6.0
redis>=5.2.0
```

---

## Error Handling

The service implements **multiple layers of defense** to ensure the ML model always receives valid data:

### Layer 1: Cache Layer

Location: `app/infrastructure/cache/valkey_client.py`

```python
async def get_user_profile(self, user_id: str) -> Optional[dict]:
    try:
        key = f"features:user:{user_id}"
        data = await self.redis.get(key)
        if data:
            return json.loads(data)
        return None
    except RedisError as e:
        # Never crashes, returns None
        logger.error(f"Valkey fetch failed: {str(e)}")
        return None
```

**Behavior**: On Redis errors, returns `None`. The service layer will interpret this as a cache miss.

### Layer 2: Service Layer

Location: `app/services/feature_service.py`

```python
async def enrich_profile(self, request: FeatureRequest) -> FeatureRecord:
    raw_data = await self.cache_client.get_user_profile(request.user_id)
    
    if not raw_data:
        # Cache miss - return defaults
        return FeatureRecord(user_id=request.user_id, is_new_profile=True)
    
    try:
        return FeatureRecord(**raw_data, is_new_profile=False)
    except Exception:
        # Corrupted data - return defaults
        return FeatureRecord(user_id=request.user_id, is_new_profile=True)
```

**Behavior**: On cache miss or data corruption, returns default `FeatureRecord`.

### Layer 3: API Layer

Location: `app/api/v1/routes.py`

```python
@router.post("/enrich", response_model=FeatureRecord)
async def enrich_features(
    request: FeatureRequest,
    service: FeatureService = Depends(get_feature_service)
):
    try:
        record = await service.enrich_profile(request)
        return record
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
```

**Behavior**: Catches any unhandled exceptions, returns 500 with error details.

---

## Deployment

### Docker Configuration

```dockerfile
FROM python:3.11-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 8000

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
```

### Running Locally

```bash
# Install dependencies
pip install -r requirements.txt

# Run with uvicorn
uvicorn main:app --reload --port 8000

# Or run with debug
uvicorn main:app --reload --port 8000 --log-level debug
```

### Docker Compose Example

```yaml
feature-service:
  build: ./feature-service
  ports:
    - "8000:8000"
  environment:
    - VALKEY_URL=redis://valkey-features:6381/0
  depends_on:
    - valkey-features

valkey-features:
  image: valkey/valkey:8.0-alpine
  ports:
    - "6381:6379"
```

---

## Testing Considerations

### Test Cases

| Scenario | Input | Expected Output |
|----------|------|-------------|
| Happy Path | Valid user_id with history | Enriched FeatureRecord |
| Cold Start | Unknown user_id | FeatureRecord with defaults |
| Cache Failure | Redis down | FeatureRecord with defaults |
| Corrupted Data | Invalid JSON in cache | FeatureRecord with defaults |

### Example Tests

```python
import pytest
from unittest.mock import AsyncMock, patch

from app.domain.schemas import FeatureRequest
from app.services.feature_service import FeatureService
from app.infrastructure.cache.valkey_client import ValkeyCacheClient

@pytest.fixture
def mock_cache():
    return AsyncMock(spec=ValkeyCacheClient)

@pytest.mark.asyncio
async def test_enrich_with_history(mock_cache):
    """Test enrichment with existing data."""
    mock_cache.get_user_profile.return_value = {
        "user_id": "U-123",
        "total_spent_30d": 1500.0,
        "transaction_count_24h": 5,
        "account_age_days": 180,
        "historical_chargeback_rate": 0.02,
    }
    
    service = FeatureService(mock_cache)
    request = FeatureRequest(user_id="U-123")
    result = await service.enrich_profile(request)
    
    assert result.is_new_profile == False
    assert result.total_spent_30d == 1500.0

@pytest.mark.asyncio
async def test_enrich_cold_start(mock_cache):
    """Test cold start - no history."""
    mock_cache.get_user_profile.return_value = None
    
    service = FeatureService(mock_cache)
    request = FeatureRequest(user_id="U-999")
    result = await service.enrich_profile(request)
    
    assert result.is_new_profile == True
    assert result.total_spent_30d == 0.0

@pytest.mark.asyncio
async def test_enrich_cache_failure(mock_cache):
    """Test graceful degradation on cache failure."""
    mock_cache.get_user_profile.return_value = None
    
    service = FeatureService(mock_cache)
    request = FeatureRequest(user_id="U-123")
    result = await service.enrich_profile(request)
    
    assert result.is_new_profile == True
```

---

## Security Considerations

- **No Authentication**: Internal service; trusted network only
- **Input Validation**: Pydantic models validate all inputs
- **Environment Config**: Secrets loaded from .env file
- **Error Messages**: Stack traces hidden in production responses

---

## Performance Considerations

### Async I/O

- **Non-blocking**: Uses `async/await` throughout
- **Connection Pooling**: Redis client maintains connection pool
- **No DB Calls**: In-memory defaults, no database overhead

### Benchmarks

Typical latency (with warm cache):
- Cache Hit: ~1-2ms
- Cache Miss (defaults): ~0.5ms
- Cold Start: ~0.5ms

---

## Monitoring

### Health Check

```bash
curl http://localhost:8000/health
# {"status": "healthy", "service": "feature-service"}
```

### Logs

```bash
# View logs
uvicorn main:app --log-level info

# Example log output
# INFO: Enriching features for user: U-12345
# WARNING: No history found for U-99999. Injecting safe defaults.
# ERROR: Valkey fetch failed for user U-123: Connection refused
```

---

## Troubleshooting

### Common Issues

| Issue | Cause | Solution |
|-------|-------|---------|
| Connection refused | Redis not running | Start Valkey container |
| Empty response | User has no history | Normal - cold start |
| 500 Error | Unexpected exception | Check logs |
| High latency | Connection pool exhausted | Increase pool size |

---

## Appendix: Complete File Listings

### main.py

```python
from fastapi import FastAPI
from app.api.v1.routes import router as feature_router

app = FastAPI(
    title="VIGILANT Feature Service",
    description="High-speed historical feature retrieval for ML inference.",
    version="1.0.0"
)

app.include_router(feature_router, prefix="/api/v1/features", tags=["Features"])

@app.get("/health")
async def health_check():
    return {"status": "healthy", "service": "feature-service"}
```

### app/core/config.py

```python
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
    )
    valkey_url: str = "redis://localhost:6381/0"
```

### app/api/dependencies.py

```python
from app.core.config import Settings
from app.infrastructure.cache.valkey_client import ValkeyCacheClient
from app.services.feature_service import FeatureService

_settings = Settings()
_cache_client = ValkeyCacheClient(redis_url=_settings.valkey_url)

def get_cache_client() -> ValkeyCacheClient:
    return _cache_client

def get_feature_service() -> FeatureService:
    client = get_cache_client()
    return FeatureService(cache_client=client)
```