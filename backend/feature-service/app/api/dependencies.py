from app.core.config import Settings
from app.infrastructure.cache.valkey_client import ValkeyCacheClient
from app.services.feature_service import FeatureService

_settings = Settings()

_cache_client = ValkeyCacheClient(redis_url=_settings.valkey_url)


def get_cache_client() -> ValkeyCacheClient:
    return _cache_client


def get_feature_service() -> FeatureService:
    """
    Dependency injector.
    Wires the concrete Valkey implementation into the FeatureService.
    """
    client = get_cache_client()
    return FeatureService(cache_client=client)
