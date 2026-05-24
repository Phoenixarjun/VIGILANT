import pytest
import json
from unittest.mock import MagicMock, patch, AsyncMock
from langchain_core.messages import AIMessage, ToolMessage, FunctionMessage
from app.core.orchestrator import (
    _content_to_str,
    _extract_json_objects,
    _find_verdict_json,
    FraudOrchestrator,
    AgentOrchestrator,
    run_fraud_analysis
)

# ---------------------------------------------------------------------------
# 1. Helper Function Tests
# ---------------------------------------------------------------------------

def test_content_to_str():
    assert _content_to_str("hello") == "hello"
    assert _content_to_str(["hello", "world"]) == "hello\nworld"
    assert _content_to_str([{"text": "hello"}, "raw"]) == "hello\nraw"
    assert _content_to_str({"key": "val"}) == '{"key": "val"}'
    assert _content_to_str(123) == "123"


def test_extract_json_objects():
    text = "Some text before {'key': 'val'} and some {'a': 1} after."
    # _extract_json_objects expects standard double quotes for JSON
    text_fixed = 'Some text before {"key": "val"} and some {"a": 1} after.'
    objs = _extract_json_objects(text_fixed)
    assert len(objs) == 2
    assert objs[0] == {"key": "val"}
    assert objs[1] == {"a": 1}


def test_find_verdict_json():
    text = 'text {"risk_level": "HIGH"} and {"other": 1}'
    obj = _find_verdict_json(text)
    assert obj == {"risk_level": "HIGH"}
    
    text_fallback = 'text {"key_a": 1} and {"key_large": "value_large_data"}'
    obj_fallback = _find_verdict_json(text_fallback)
    assert obj_fallback == {"key_large": "value_large_data"}
    
    assert _find_verdict_json("no json here") is None


# ---------------------------------------------------------------------------
# 2. FraudOrchestrator Tests
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
@patch("app.core.orchestrator.get_secure_llm")
async def test_fraud_orchestrator_full_flow(mock_get_llm):
    db_session = MagicMock()
    
    # Mock LLM and bind_tools
    mock_llm = MagicMock()
    mock_llm.ainvoke = AsyncMock()
    mock_bound = MagicMock()
    mock_bound.ainvoke = AsyncMock()
    mock_llm.bind_tools.return_value = mock_bound
    mock_get_llm.return_value = mock_llm
    
    # 1. First invocation (data gathering with tools) returns tool call
    first_resp = AIMessage(content="")
    first_resp.tool_calls = [{
        "name": "fetch_transaction_audit",
        "args": {"transaction_id": "T-100"},
        "id": "call_1"
    }]
    mock_bound.ainvoke.return_value = first_resp
    
    # 2. Second invocation returns final JSON verdict
    second_resp = AIMessage(content='{"risk_level": "CRITICAL", "reasoning": ["Velocity match failures", "IP spoofing flagged"], "action": "BLOCK"}')
    mock_llm.ainvoke.return_value = second_resp
    
    # Run orchestrator
    orchestrator = FraudOrchestrator(db_session, user_id="user-123", role="ADMIN")
    verdict = await orchestrator.execute("T-100")
    
    assert verdict["risk_level"] == "CRITICAL"
    assert verdict["action"] == "BLOCK"
    assert "Velocity match failures" in verdict["reasoning"]


@pytest.mark.asyncio
@patch("app.core.orchestrator.get_secure_llm")
async def test_fraud_orchestrator_fallback_recovery(mock_get_llm):
    db_session = MagicMock()
    mock_llm = AsyncMock()
    mock_get_llm.return_value = mock_llm
    
    # Returns corrupted text to trigger heuristic extraction
    content_str = "CRITICAL risk detected with BLOCK action because of high velocity."
    corrupted_resp = AIMessage(content=content_str)
    mock_llm.ainvoke.return_value = corrupted_resp
    
    orchestrator = FraudOrchestrator(db_session, user_id="user-123", role="ADMIN")
    # Bypass first step and pass strictly-typed string
    verdict = orchestrator._extract_json_verdict(content_str)
    
    assert verdict["risk_level"] == "CRITICAL"
    assert verdict["action"] == "BLOCK"


@pytest.mark.asyncio
@patch("app.core.orchestrator.get_secure_llm")
async def test_run_fraud_analysis_helper(mock_get_llm):
    db_session = MagicMock()
    
    mock_llm = MagicMock()
    mock_llm.ainvoke = AsyncMock()
    mock_bound = MagicMock()
    mock_bound.ainvoke = AsyncMock()
    mock_llm.bind_tools.return_value = mock_bound
    mock_get_llm.return_value = mock_llm
    
    # 1. First invocation (data gathering with tools) returns tool call
    first_resp = AIMessage(content="")
    first_resp.tool_calls = [{
        "name": "fetch_transaction_audit",
        "args": {"transaction_id": "T-200"},
        "id": "call_2"
    }]
    mock_bound.ainvoke.return_value = first_resp
    
    # 2. Second invocation returns final JSON verdict
    resp = AIMessage(content='{"risk_level": "LOW", "action": "ALLOW", "reasoning": ["Trusted customer profile"]}')
    mock_llm.ainvoke.return_value = resp
    
    res = await run_fraud_analysis("T-200", db_session, "user-5", "INVESTIGATOR")
    assert res["risk_level"] == "LOW"
    assert res["action"] == "ALLOW"


# ---------------------------------------------------------------------------
# 3. AgentOrchestrator (Legacy Saga Flow) Tests
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
@patch("app.core.orchestrator.get_secure_llm")
async def test_agent_orchestrator_legacy_flow(mock_get_llm):
    db_session = MagicMock()
    
    mock_llm_routing = AsyncMock()
    mock_llm_reasoning = AsyncMock()
    
    # Side effect handles both routing and reasoning LLM creations
    mock_get_llm.side_effect = lambda db, task_type, user_id, role: (
        mock_llm_routing if task_type == "routing" else mock_llm_reasoning
    )
    
    # Mock analyzer node responses
    mock_llm_routing.ainvoke.side_effect = [
        AIMessage(content="Velocity profile is stable."),
        AIMessage(content="No failed policy rules identified."),
        AIMessage(content="No fraud ring connections detected.")
    ]
    
    # Mock lead investigator synthesis node response
    mock_llm_reasoning.ainvoke.return_value = AIMessage(
        content='{"verdict": "APPROVE", "risk_score": 15, "reasoning": ["Velocity stable", "No rules violated"]}'
    )
    
    orchestrator = AgentOrchestrator(db_session, user_id="user-123", role="ADMIN")
    res = await orchestrator.execute("T-500")
    
    assert res["verdict"] == "APPROVE"
    assert res["risk_score"] == 15
    assert "Velocity stable" in res["reasoning"]
    assert "velocity" in res["analyses"]


@pytest.mark.asyncio
@patch("app.core.orchestrator.get_secure_llm")
async def test_agent_orchestrator_failsafe_recovery(mock_get_llm):
    db_session = MagicMock()
    mock_llm_routing = AsyncMock()
    mock_llm_reasoning = AsyncMock()
    
    mock_get_llm.side_effect = lambda db, task_type, user_id, role: (
        mock_llm_routing if task_type == "routing" else mock_llm_reasoning
    )
    
    mock_llm_routing.ainvoke.return_value = AIMessage(content="Stable")
    
    # Force JSON parsing failure inside lead investigator synthesis node
    mock_llm_reasoning.ainvoke.return_value = AIMessage(content="Corrupted non-JSON string response")
    
    orchestrator = AgentOrchestrator(db_session, user_id="user-123", role="ADMIN")
    res = await orchestrator.execute("T-600")
    
    assert res["verdict"] == "REVIEW"  # Safe default fallback
    assert res["risk_score"] == 65     # Safe default fallback risk score
    assert "Lead AI synthesis engine experienced parse error." in res["reasoning"]
