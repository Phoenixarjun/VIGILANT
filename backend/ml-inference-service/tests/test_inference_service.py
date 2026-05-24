import os
import json
import tempfile
import pytest
from pathlib import Path
from unittest.mock import MagicMock, patch, AsyncMock
from src.core.config import Settings
from src.core.registry import ModelRegistry
from src.api.routes import router
from src.schemas.requests import InferenceRequest

# ---------------------------------------------------------------------------
# 1. Main Application & Lifespan Lifecycles
# ---------------------------------------------------------------------------

def test_health_check(client):
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"
    assert "loaded_tenants" in data


@pytest.mark.asyncio
async def test_app_lifespan():
    from src.main import lifespan
    app_mock = MagicMock()
    
    with patch("src.core.registry.registry.load_models") as mock_load:
        async with lifespan(app_mock):
            pass
        mock_load.assert_called_once()


# ---------------------------------------------------------------------------
# 2. HTTP Endpoint Routing Tests
# ---------------------------------------------------------------------------

@patch("src.api.routes.registry")
def test_score_endpoint_success(mock_reg, client):
    # Setup mock runner
    mock_runner = MagicMock()
    mock_runner.predict.return_value = (0.84, 1.2)
    mock_runner.model_path = "models/ieee/fraud_v1.onnx"
    mock_reg.get_runner.return_value = mock_runner
    
    payload = {
        "tenant_id": "ieee",
        "features": {"f1": 1.0, "f2": 2.0}
    }
    response = client.post("/v1/score", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["tenant_id"] == "ieee"
    assert data["score"] == 0.84
    assert data["is_fraud"] is True
    assert data["model_name"] == "fraud_v1.onnx"
    assert data["model_loaded"] is True


@patch("src.api.routes.registry")
def test_score_endpoint_cold_start_fallback(mock_reg, client):
    # Registry returns None indicating a cold-start tenant
    mock_reg.get_runner.return_value = None
    
    payload = {
        "tenant_id": "vigilant_ecommerce",
        "features": {"f1": 1.0}
    }
    response = client.post("/v1/score", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["tenant_id"] == "vigilant_ecommerce"
    assert data["score"] == 0.0
    assert data["is_fraud"] is False
    assert data["model_loaded"] is False


@patch("src.api.routes.registry")
def test_score_endpoint_inference_error_500(mock_reg, client):
    mock_runner = MagicMock()
    mock_runner.predict.side_effect = Exception("ONNX runtime crash")
    mock_reg.get_runner.return_value = mock_runner
    
    payload = {
        "tenant_id": "ieee",
        "features": {"f1": 1.0}
    }
    response = client.post("/v1/score", json=payload)
    assert response.status_code == 500
    assert "ONNX runtime crash" in response.json()["detail"]


# ---------------------------------------------------------------------------
# 3. ModelRegistry Dynamic Scans & Valkey Champion Routing
# ---------------------------------------------------------------------------

class DummySession:
    def __init__(self):
        inp = MagicMock()
        inp.name = "input_name"
        out = MagicMock()
        out.name = "output_name"
        self.inputs = [inp]
        self.outputs = [out]
    def get_inputs(self): return self.inputs
    def get_outputs(self): return self.outputs


@patch("onnxruntime.InferenceSession", return_value=DummySession())
@patch("src.core.registry.redis")
def test_model_registry_scanning_and_routing(mock_redis, mock_ort):
    # Mock Redis client
    mock_redis_client = MagicMock()
    mock_redis.from_url.return_value = mock_redis_client
    
    with tempfile.TemporaryDirectory() as temp_dir:
        temp_path = Path(temp_dir)
        
        # 1. Create a mock tenant directory
        tenant_dir = temp_path / "ieee"
        tenant_dir.mkdir()
        
        # 2. Create mock model files and contracts
        (tenant_dir / "fraud_v1.onnx").write_text("dummy-onnx-bytes")
        (tenant_dir / "fraud_v2.onnx").write_text("dummy-onnx-bytes")
        
        # Features contract for v1
        with open(tenant_dir / "fraud_v1_features.json", "w") as f:
            json.dump({"expected_features": ["f1", "f2"]}, f)
            
        # Features contract for v2
        with open(tenant_dir / "fraud_v2_features.json", "w") as f:
            json.dump({"expected_features": ["f1", "f2"]}, f)
            
        # Fallback features contract
        with open(tenant_dir / "ieee_features.json", "w") as f:
            json.dump({"expected_features": ["f1"]}, f)
            
        # Update settings to point to our temp model directory
        with patch("src.core.config.settings.MODEL_BASE_DIR", temp_path):
            registry = ModelRegistry()
            registry.load_models()
            
            # Verify models loaded successfully
            assert "ieee" in registry.models
            assert "fraud_v1.onnx" in registry.models["ieee"]
            assert "fraud_v2.onnx" in registry.models["ieee"]
            
            # --- Test Valkey Champion Routing ---
            # Case A: Redis returns None -> Should fall back to first model (fraud_v1.onnx or fraud_v2.onnx)
            mock_redis_client.get.return_value = None
            runner = registry.get_runner("ieee")
            assert runner is not None
            
            # Case B: Redis returns explicit champion with extension
            mock_redis_client.get.return_value = "fraud_v2.onnx"
            runner = registry.get_runner("ieee")
            assert Path(runner.model_path).name == "fraud_v2.onnx"
            
            # Case C: Redis returns explicit champion WITHOUT extension
            mock_redis_client.get.return_value = "fraud_v2"
            runner = registry.get_runner("ieee")
            assert Path(runner.model_path).name == "fraud_v2.onnx"
            
            # Case D: Redis returns model name that does not exist in registry -> Falls back
            mock_redis_client.get.return_value = "non_existent_model"
            runner = registry.get_runner("ieee")
            assert runner is not None
            
            # Case E: Redis throws exception during query -> logs and falls back to first model
            mock_redis_client.get.side_effect = Exception("Valkey socket timeout")
            runner = registry.get_runner("ieee")
            assert runner is not None


@patch("onnxruntime.InferenceSession", return_value=DummySession())
@patch("src.core.registry.redis")
def test_model_registry_scanning_validation_edge_cases(mock_redis, mock_ort):
    # Mock Redis client throwing error on connection
    mock_redis.from_url.side_effect = Exception("Redis offline")
    
    with tempfile.TemporaryDirectory() as temp_dir:
        temp_path = Path(temp_dir)
        tenant_dir = temp_path / "ieee"
        tenant_dir.mkdir()
        
        # Scenario A: Missing expected features contract
        (tenant_dir / "fraud_v1.onnx").write_text("dummy-bytes")
        
        # Scenario B: Empty expected features in contract
        (tenant_dir / "fraud_v2.onnx").write_text("dummy-bytes")
        with open(tenant_dir / "fraud_v2_features.json", "w") as f:
            json.dump({"expected_features": []}, f)
            
        # Scenario C: Invalid JSON in contract
        (tenant_dir / "fraud_v3.onnx").write_text("dummy-bytes")
        (tenant_dir / "fraud_v3_features.json").write_text("corrupted-json-content")
        
        with patch("src.core.config.settings.MODEL_BASE_DIR", temp_path):
            registry = ModelRegistry()
            registry.load_models()
            
            # None of these scenarios should load a runner successfully due to validation failures
            assert "ieee" in registry.models
            assert len(registry.models["ieee"]) == 0
            
            # Requesting runner returns None
            assert registry.get_runner("ieee") is None
            assert registry.get_runner("non_existent_tenant") is None


def test_model_registry_missing_base_dir():
    registry = ModelRegistry()
    registry.model_base_dir = Path("/non_existent_base_dir_path")
    # Scanning should log warning and return cleanly without throwing errors
    registry.load_models()


# ---------------------------------------------------------------------------
# 4. Settings Configuration Fallbacks
# ---------------------------------------------------------------------------

def test_settings_fallback_path():
    # Force settings initialization to fallback to mock directory path
    with patch("src.core.config.Path.exists", return_value=False):
        settings = Settings()
        assert "mock_s3_bucket" in str(settings.MODEL_BASE_DIR)
