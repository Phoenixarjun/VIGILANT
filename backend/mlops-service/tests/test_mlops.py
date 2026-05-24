import json
import uuid
import datetime
import pytest
from unittest.mock import AsyncMock, MagicMock, patch
from fastapi.testclient import TestClient
from infrastructure.database import TrainingDataset
from services.model_routing_service import ModelRoutingService
from services.ml_metadata_service import get_active_models

# ---------------------------------------------------------------------------
# 1. Main & Router Endpoint Tests
# ---------------------------------------------------------------------------

def test_health_check(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "healthy"}


def test_get_feedback_stats_success(client, mock_db_session):
    # Mock database execute result mapping to label and counts
    mock_result = MagicMock()
    mock_result.all.return_value = [("CONFIRM_FRAUD", 25), ("CONFIRM_LEGIT", 75)]
    mock_db_session.execute.return_value = mock_result
    
    response = client.get("/api/v1/mlops/feedback/stats")
    assert response.status_code == 200
    data = response.json()
    assert data["CONFIRM_FRAUD"] == 25
    assert data["CONFIRM_LEGIT"] == 75


def test_get_feedback_stats_exception_failsafe(client, mock_db_session):
    # Mock database exception to verify safety fallback
    mock_db_session.execute.side_effect = Exception("Database network timeout")
    
    response = client.get("/api/v1/mlops/feedback/stats")
    assert response.status_code == 200
    assert response.json() == {}  # Empty fallback keeps UI operational


def test_get_feedback_history_success(client, mock_db_session):
    # Mock active dataset records
    mock_record = MagicMock()
    mock_record.id = uuid.uuid4()
    mock_record.transaction_id = "T-100"
    mock_record.human_label = "CONFIRM_FRAUD"
    mock_record.features = {"amount": 250.0}
    mock_record.investigator_id = "inv-12"
    mock_record.created_at = datetime.datetime.now(datetime.timezone.utc)
    
    mock_result = MagicMock()
    mock_result.scalars.return_value.all.return_value = [mock_record]
    mock_db_session.execute.return_value = mock_result
    
    response = client.get("/api/v1/mlops/feedback/history?limit=10")
    assert response.status_code == 200
    data = response.json()
    assert len(data) == 1
    assert data[0]["transaction_id"] == "T-100"
    assert data[0]["human_label"] == "CONFIRM_FRAUD"


def test_get_feedback_history_exception_failsafe(client, mock_db_session):
    mock_db_session.execute.side_effect = Exception("Database failure")
    response = client.get("/api/v1/mlops/feedback/history")
    assert response.status_code == 200
    assert response.json() == []


@patch("services.ml_metadata_service.routing_service")
@patch("services.ml_metadata_service.Path.exists")
@patch("services.ml_metadata_service.Path.read_text")
def test_get_active_models_endpoint(mock_read, mock_exists, mock_routing, client):
    # Mock files exist with metrics JSON
    mock_exists.return_value = True
    mock_read.return_value = '{"pr_auc": 0.96}'
    mock_routing.get_current_champion.return_value = "vigilant-ieee-champion"
    
    response = client.get("/api/v1/mlops/models/active")
    assert response.status_code == 200
    data = response.json()
    assert "active_models" in data
    assert len(data["active_models"]) == 2
    assert data["active_models"][0]["id"] == "ieee"
    assert data["active_models"][0]["pr_auc"] == 0.96
    assert data["active_models"][0]["is_champion"] is True


@patch("api.routers.metrics.fetch_metrics")
def test_get_active_models_endpoint_exception(mock_fetch, client):
    mock_fetch.side_effect = Exception("Fatal parsing error")
    response = client.get("/api/v1/mlops/models/active")
    assert response.status_code == 500
    assert "Fatal parsing error" in response.json()["detail"]


def test_get_drift_status_stable(client, mock_db_session):
    mock_result = MagicMock()
    mock_result.all.return_value = [("CONFIRM_FRAUD", 2), ("CONFIRM_LEGIT", 98)]
    mock_db_session.execute.return_value = mock_result
    
    response = client.get("/api/v1/mlops/drift/status")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "STABLE"
    assert data["psi_score"] == 0.08


def test_get_drift_status_warning(client, mock_db_session):
    mock_result = MagicMock()
    mock_result.all.return_value = [("CONFIRM_FRAUD", 15), ("CONFIRM_LEGIT", 85)]
    mock_db_session.execute.return_value = mock_result
    
    response = client.get("/api/v1/mlops/drift/status")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "STABLE"  # Real logic caps status as STABLE below 0.2
    assert data["psi_score"] == 0.12 # Warning scenario PSI score


def test_get_drift_status_empty_db(client, mock_db_session):
    mock_result = MagicMock()
    mock_result.all.return_value = []
    mock_db_session.execute.return_value = mock_result
    
    response = client.get("/api/v1/mlops/drift/status")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "STABLE"
    assert data["psi_score"] == 0.0


def test_get_drift_status_exception_failsafe(client, mock_db_session):
    mock_db_session.execute.side_effect = Exception("Database failure")
    response = client.get("/api/v1/mlops/drift/status")
    assert response.status_code == 200
    assert response.json()["status"] == "UNKNOWN"


def test_get_pipeline_stats_success(client, mock_db_session):
    mock_result = MagicMock()
    mock_result.scalar.return_value = 45
    mock_db_session.execute.return_value = mock_result
    
    response = client.get("/api/v1/mlops/pipeline/stats")
    assert response.status_code == 200
    data = response.json()
    assert data["last_run_status"] == "SUCCESS"
    assert data["labels_processed_today"] == 45


def test_get_pipeline_stats_exception_failsafe(client, mock_db_session):
    mock_db_session.execute.side_effect = Exception("Database crash")
    response = client.get("/api/v1/mlops/pipeline/stats")
    assert response.status_code == 200
    assert response.json()["last_run_status"] == "ERROR"
    assert response.json()["labels_processed_today"] == 0


def test_get_drift_history(client):
    response = client.get("/api/v1/mlops/drift/history")
    assert response.status_code == 200
    data = response.json()
    assert len(data) == 5
    assert data[0]["status"] == "STABLE"


# ---------------------------------------------------------------------------
# 2. Promotion Routing & ModelRoutingService Tests
# ---------------------------------------------------------------------------

@patch("api.routers.routing.routing_service")
def test_promote_model_success(mock_routing, client):
    mock_routing.promote_to_champion.return_value = True
    payload = {"tenant": "cc", "new_champion_name": "vigilant-cc-champion-v2"}
    
    response = client.post("/api/v1/mlops/models/promote", json=payload)
    assert response.status_code == 200
    assert response.json()["message"] == "Model promoted successfully"


@patch("api.routers.routing.routing_service")
def test_promote_model_failure(mock_routing, client):
    mock_routing.promote_to_champion.return_value = False
    payload = {"tenant": "cc", "new_champion_name": "vigilant-cc-champion-v2"}
    
    response = client.post("/api/v1/mlops/models/promote", json=payload)
    assert response.status_code == 500
    assert "Failed to promote model" in response.json()["detail"]


@patch("services.model_routing_service.redis")
def test_model_routing_service_promote_redis_success(mock_redis):
    mock_client = MagicMock()
    mock_redis.from_url.return_value = mock_client
    
    service = ModelRoutingService()
    success = service.promote_to_champion("ieee", "vigilant-ieee-champion")
    assert success is True
    mock_client.set.assert_called_once_with("vigilant:routing:champion:ieee", "vigilant-ieee-champion")


@patch("services.model_routing_service.redis")
def test_model_routing_service_promote_redis_failure(mock_redis):
    mock_client = MagicMock()
    mock_client.set.side_effect = Exception("Redis connection lost")
    mock_redis.from_url.return_value = mock_client
    
    service = ModelRoutingService()
    success = service.promote_to_champion("ieee", "vigilant-ieee-champion")
    assert success is False


@patch("services.model_routing_service.redis")
def test_model_routing_service_get_champion_redis_success(mock_redis):
    mock_client = MagicMock()
    mock_client.get.return_value = "vigilant-ieee-champion"
    mock_redis.from_url.return_value = mock_client
    
    service = ModelRoutingService()
    champ = service.get_current_champion("ieee")
    assert champ == "vigilant-ieee-champion"


@patch("services.model_routing_service.redis")
def test_model_routing_service_get_champion_redis_failure(mock_redis):
    mock_client = MagicMock()
    mock_client.get.side_effect = Exception("Redis error")
    mock_redis.from_url.return_value = mock_client
    
    service = ModelRoutingService()
    assert service.get_current_champion("ieee") is None


@patch("services.model_routing_service.redis")
def test_model_routing_service_no_client(mock_redis):
    mock_redis.from_url.side_effect = Exception("Redis cannot start")
    
    service = ModelRoutingService()
    assert service.client is None
    assert service.promote_to_champion("ieee", "test") is False
    assert service.get_current_champion("ieee") is None


# ---------------------------------------------------------------------------
# 3. Direct Metadata Service Tests
# ---------------------------------------------------------------------------

@patch("services.ml_metadata_service.routing_service")
@patch("services.ml_metadata_service.Path.exists")
@patch("services.ml_metadata_service.Path.read_text")
def test_get_active_models_direct_corrupted_json(mock_read, mock_exists, mock_routing):
    mock_exists.return_value = True
    mock_read.return_value = 'corrupted-non-json'
    mock_routing.get_current_champion.return_value = "vigilant-ieee-champion"
    
    res = get_active_models()
    assert res["active_models"][0]["pr_auc"] is None


@patch("services.ml_metadata_service.routing_service")
@patch("services.ml_metadata_service.Path.exists")
def test_get_active_models_direct_missing_file(mock_exists, mock_routing):
    mock_exists.return_value = False
    mock_routing.get_current_champion.return_value = "vigilant-ieee-champion"
    
    res = get_active_models()
    assert res["active_models"][0]["pr_auc"] is None
    assert res["active_models"][0]["deployed_at"] is None
