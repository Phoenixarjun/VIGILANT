import json
import pytest
from unittest.mock import AsyncMock, MagicMock, patch
from redis.exceptions import RedisError
from app.domain.schemas import FeatureRequest, FeatureRecord
from app.infrastructure.cache.valkey_client import ValkeyCacheClient
from app.services.feature_service import FeatureService
from app.core.config import Settings
from app.core.exceptions import CacheConnectionError

# ---------------------------------------------------------------------------
# 1. HTTP Endpoint Tests
# ---------------------------------------------------------------------------

def test_health_check(client):
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"
    assert data["service"] == "feature-service"


def test_enrich_features_cache_miss_cold_start(client, mock_cache_client):
    # Set cache to empty
    mock_cache_client.data.clear()
    
    payload = {"user_id": "U-999"}
    response = client.post("/api/v1/features/enrich", json=payload)
    
    assert response.status_code == 200
    data = response.json()
    assert data["user_id"] == "U-999"
    assert data["is_new_profile"] is False  # Statistical default scenario is injected
    assert 10 <= data["account_age_days"] <= 1000


def test_enrich_features_cache_hit_success(client, mock_cache_client):
    # Inject valid historical features
    mock_cache_client.data["U-888"] = {
        "user_id": "U-888",
        "total_spent_30d": 745.20,
        "transaction_count_24h": 12,
        "account_age_days": 450,
        "historical_chargeback_rate": 0.01
    }
    
    payload = {"user_id": "U-888"}
    response = client.post("/api/v1/features/enrich", json=payload)
    
    assert response.status_code == 200
    data = response.json()
    assert data["user_id"] == "U-888"
    assert data["total_spent_30d"] == 745.20
    assert data["transaction_count_24h"] == 12
    assert data["account_age_days"] == 450
    assert data["historical_chargeback_rate"] == 0.01
    assert data["is_new_profile"] is False


def test_enrich_features_validation_error(client):
    # Request missing mandatory 'user_id'
    payload = {"device_id": "D-111"}
    response = client.post("/api/v1/features/enrich", json=payload)
    assert response.status_code == 422


def test_enrich_features_fatal_unhandled_error(client, mock_cache_client):
    # Force Mock Cache client to raise an exception simulating fatal unhandled backend errors
    mock_cache_client.raise_unhandled = True
    
    payload = {"user_id": "U-999"}
    response = client.post("/api/v1/features/enrich", json=payload)
    assert response.status_code == 500
    assert "Fatal unhandled database error" in response.json()["detail"]


# ---------------------------------------------------------------------------
# 2. Service-Layer Error Handling & Data Corruption
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_feature_service_data_corruption_fallback(mock_cache_client, feature_service):
    # Inject bad type that cannot be cast into a dict
    mock_cache_client.data["U-777"] = "corrupted-non-dict-string-data"
    
    req = FeatureRequest(user_id="U-777")
    record = await feature_service.enrich_profile(req)
    
    # Verify fallback to default new profile record occurs
    assert record.user_id == "U-777"
    assert record.is_new_profile is True
    assert record.total_spent_30d == 0.0


# ---------------------------------------------------------------------------
# 3. Concrete Valkey Cache Client Tests (Mocked Networking)
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_valkey_client_get_user_profile_success():
    with patch("redis.asyncio.from_url") as mock_from_url:
        mock_redis = AsyncMock()
        mock_redis.get.return_value = '{"user_id": "U-123", "total_spent_30d": 50.0}'
        mock_from_url.return_value = mock_redis
        
        client = ValkeyCacheClient("redis://localhost:6379/0")
        profile = await client.get_user_profile("U-123")
        assert profile == {"user_id": "U-123", "total_spent_30d": 50.0}
        mock_redis.get.assert_called_once_with("features:user:U-123")


@pytest.mark.asyncio
async def test_valkey_client_get_user_profile_miss():
    with patch("redis.asyncio.from_url") as mock_from_url:
        mock_redis = AsyncMock()
        mock_redis.get.return_value = None
        mock_from_url.return_value = mock_redis
        
        client = ValkeyCacheClient("redis://localhost:6379/0")
        profile = await client.get_user_profile("U-123")
        assert profile is None


@pytest.mark.asyncio
async def test_valkey_client_get_user_profile_exception():
    with patch("redis.asyncio.from_url") as mock_from_url:
        mock_redis = AsyncMock()
        mock_redis.get.side_effect = Exception("Network connection timeout")
        mock_from_url.return_value = mock_redis
        
        client = ValkeyCacheClient("redis://localhost:6379/0")
        profile = await client.get_user_profile("U-123")
        # Connection loss logs error and fails gracefully by returning None to service layer
        assert profile is None


@pytest.mark.asyncio
async def test_valkey_client_health_success():
    with patch("redis.asyncio.from_url") as mock_from_url:
        mock_redis = AsyncMock()
        mock_redis.ping.return_value = True
        mock_from_url.return_value = mock_redis
        
        client = ValkeyCacheClient("redis://localhost:6379/0")
        assert await client.is_healthy() is True


@pytest.mark.asyncio
async def test_valkey_client_health_failure():
    with patch("redis.asyncio.from_url") as mock_from_url:
        mock_redis = AsyncMock()
        mock_redis.ping.side_effect = RedisError("Valkey instance not responding")
        mock_from_url.return_value = mock_redis
        
        client = ValkeyCacheClient("redis://localhost:6379/0")
        assert await client.is_healthy() is False


# ---------------------------------------------------------------------------
# 4. Settings and Core Exceptions
# ---------------------------------------------------------------------------

def test_settings_load_explicit_values():
    settings = Settings(valkey_url="redis://localhost:6381/0")
    assert settings.valkey_url == "redis://localhost:6381/0"


def test_cache_connection_error_raises():
    with pytest.raises(CacheConnectionError) as exc_info:
        raise CacheConnectionError("Connection rejected by Valkey pool")
    assert "Connection rejected by Valkey pool" in str(exc_info.value)


def test_dependencies():
    from app.api.dependencies import get_cache_client, get_feature_service
    client = get_cache_client()
    assert client is not None
    
    service = get_feature_service()
    assert service is not None

