import json
import pytest
from unittest.mock import AsyncMock, MagicMock, patch, PropertyMock
from typing import Any, Dict

# ---------------------------------------------------------------------------
# 1. CryptoManager (app.core.security)
# ---------------------------------------------------------------------------

class TestCryptoManager:
    def test_encrypt_decrypt_cycle(self):
        from app.core.security import CryptoManager
        from app.core.config import settings
        cm = CryptoManager(settings.FERNET_ENCRYPTION_KEY)
        original = "nvapi-secret-key-12345"
        encrypted = cm.encrypt(original)
        assert encrypted != original
        assert isinstance(encrypted, str)
        assert len(encrypted) > 0
        decrypted = cm.decrypt(encrypted)
        assert decrypted == original

    def test_decrypt_invalid_string_raises(self):
        from app.core.security import CryptoManager
        from app.core.config import settings
        cm = CryptoManager(settings.FERNET_ENCRYPTION_KEY)
        with pytest.raises(Exception):
            cm.decrypt("not-a-valid-encrypted-string")

    def test_encrypt_empty_string(self):
        from app.core.security import CryptoManager
        from app.core.config import settings
        cm = CryptoManager(settings.FERNET_ENCRYPTION_KEY)
        encrypted = cm.encrypt("")
        decrypted = cm.decrypt(encrypted)
        assert decrypted == ""

    def test_encrypt_special_characters(self):
        from app.core.security import CryptoManager
        from app.core.config import settings
        cm = CryptoManager(settings.FERNET_ENCRYPTION_KEY)
        special = "!@#$%^&*()_+-=[]{}|;':\",./<>?`~\n\t\\"
        encrypted = cm.encrypt(special)
        decrypted = cm.decrypt(encrypted)
        assert decrypted == special

    def test_different_keys_produce_different_ciphertexts(self):
        from cryptography.fernet import Fernet
        from app.core.security import CryptoManager
        key1 = Fernet.generate_key().decode()
        key2 = Fernet.generate_key().decode()
        cm1 = CryptoManager(key1)
        cm2 = CryptoManager(key2)
        encrypted1 = cm1.encrypt("hello")
        encrypted2 = cm2.encrypt("hello")
        assert encrypted1 != encrypted2

    def test_multiple_encryptions_same_value_differ(self):
        from app.core.security import CryptoManager
        from app.core.config import settings
        cm = CryptoManager(settings.FERNET_ENCRYPTION_KEY)
        e1 = cm.encrypt("same-value")
        e2 = cm.encrypt("same-value")
        assert e1 != e2

    def test_cryptomanager_init_invalid_key_raises(self):
        from app.core.security import CryptoManager
        with pytest.raises(Exception):
            CryptoManager("too-short")


# ---------------------------------------------------------------------------
# 2. PII Masking (app.core.security_guards)
# ---------------------------------------------------------------------------

class TestSanitizePrompt:
    def test_redacts_ipv4(self):
        from app.core.security_guards import sanitize_prompt
        result = sanitize_prompt("Login from 192.168.1.1")
        assert "<REDACTED_IP>" in result
        assert "192.168.1.1" not in result

    def test_redacts_credit_card(self):
        from app.core.security_guards import sanitize_prompt
        result = sanitize_prompt("Card: 4111111111111111")
        assert "<REDACTED_CC>" in result
        assert "4111111111111111" not in result

    def test_redacts_credit_card_with_spaces(self):
        from app.core.security_guards import sanitize_prompt
        result = sanitize_prompt("Card: 4111 1111 1111 1111")
        assert "<REDACTED_CC>" in result
        assert "4111 1111 1111 1111" not in result

    def test_redacts_credit_card_with_dashes(self):
        from app.core.security_guards import sanitize_prompt
        result = sanitize_prompt("Card: 4111-1111-1111-1111")
        assert "<REDACTED_CC>" in result
        assert "4111-1111-1111-1111" not in result

    def test_empty_string_returns_empty(self):
        from app.core.security_guards import sanitize_prompt
        assert sanitize_prompt("") == ""

    def test_none_input_returns_empty(self):
        from app.core.security_guards import sanitize_prompt
        assert sanitize_prompt(None) == ""

    def test_no_pii_leaves_text_unchanged(self):
        from app.core.security_guards import sanitize_prompt
        text = "This is a normal transaction with no sensitive data"
        result = sanitize_prompt(text)
        assert result == text

    def test_mixed_ip_and_cc(self):
        from app.core.security_guards import sanitize_prompt
        text = "User 10.0.0.1 paid with 5500000000000004"
        result = sanitize_prompt(text)
        assert "<REDACTED_IP>" in result
        assert "<REDACTED_CC>" in result
        assert "10.0.0.1" not in result
        assert "5500000000000004" not in result

    def test_short_number_not_masked(self):
        from app.core.security_guards import sanitize_prompt
        result = sanitize_prompt("Pin: 1234")
        assert "1234" in result

    def test_ip_at_boundary_ranges(self):
        from app.core.security_guards import sanitize_prompt
        result = sanitize_prompt("Ranges: 0.0.0.0 to 255.255.255.255")
        assert "0.0.0.0" not in result
        assert "255.255.255.255" not in result
        assert "<REDACTED_IP>" in result

    def test_invalid_ip_not_masked(self):
        from app.core.security_guards import sanitize_prompt
        result = sanitize_prompt("Invalid: 999.999.999.999")
        assert "999.999.999.999" in result

    def test_non_standard_payload_with_pii(self):
        from app.core.security_guards import sanitize_prompt
        payload = '{"user_ip":"10.20.30.40","card":"4012888888881881","amount":500.00}'
        result = sanitize_prompt(payload)
        assert "<REDACTED_IP>" in result
        assert "<REDACTED_CC>" in result
        assert "10.20.30.40" not in result
        assert "4012888888881881" not in result

    def test_partial_cc_near_boundary(self):
        from app.core.security_guards import sanitize_prompt
        too_short = "123456789012"  # 12 digits — should NOT match 13-16
        assert "123456789012" in sanitize_prompt(too_short)
        just_right = "1234567890123"  # 13 digits — should match
        assert "<REDACTED_CC>" in sanitize_prompt(just_right)
        max_len = "1234567890123456"  # 16 digits — should match
        assert "<REDACTED_CC>" in sanitize_prompt(max_len)
        too_long = "12345678901234567"  # 17 digits — should NOT match
        assert "12345678901234567" in sanitize_prompt(too_long)


# ---------------------------------------------------------------------------
# 3. Token Optimizer (app.core.token_optimizer)
# ---------------------------------------------------------------------------

class TestTokenOptimizer:
    def test_empty_dict_returns_empty_json(self):
        from app.core.token_optimizer import optimize_context
        assert optimize_context({}) == "{}"

    def test_none_returns_empty_json(self):
        from app.core.token_optimizer import optimize_context
        assert optimize_context(None) == "{}"

    def test_small_payload_unchanged(self):
        from app.core.token_optimizer import optimize_context
        data = {"transaction_id": "txn-123", "amount": 100.0}
        result = optimize_context(data, max_tokens=4000)
        assert json.loads(result) == data

    def test_truncates_large_lists(self):
        from app.core.token_optimizer import optimize_context
        data = {"items": list(range(100))}
        # Use small max_tokens to ensure the serialized payload exceeds char_limit
        result = optimize_context(data, max_tokens=50)
        parsed = json.loads(result)
        # Code keeps top 3 items + 1 truncation note
        assert len(parsed["items"]) == 4
        assert any("truncated" in str(i) for i in parsed["items"])

    def test_truncates_heavy_text_fields(self):
        from app.core.token_optimizer import optimize_context
        data = {"raw_payload": "x" * 500}
        # max_tokens=100 → char_limit=400 → serialized ~506 > 400 triggers pruning
        result = optimize_context(data, max_tokens=100)
        assert "[TRUNCATED FOR TOKEN OPTIMIZATION]" in result

    def test_truncates_heavy_dict_fields(self):
        from app.core.token_optimizer import optimize_context
        data = {"payload": {"nested1": "a" * 300, "nested2": "b" * 300, "transaction_id": "txn-1", "amount": 50.0}}
        # Use small max_tokens so pruning kicks in
        result = optimize_context(data, max_tokens=50)
        assert "details pruned to fit context window" in result

    def test_hard_truncation_when_still_over_limit(self):
        from app.core.token_optimizer import optimize_context
        very_large = {"big_field": "x" * 10000}
        result = optimize_context(very_large, max_tokens=10)
        assert "[TRUNCATED - CONTEXT LIMIT REACHED]" in result
        # Should be roughly char_limit (40) + truncation message
        assert len(result) <= 40 + 80

    def test_exact_fit_not_truncated(self):
        from app.core.token_optimizer import optimize_context
        data = {"msg": "hi"}
        # serialized = '{\n  "msg": "hi"\n}' = 19 chars, char_limit = 5*4 = 20
        result = optimize_context(data, max_tokens=5)
        assert json.loads(result) == data
        # max_tokens=4 gives char_limit=16 < 19 → triggers truncation
        result2 = optimize_context(data, max_tokens=4)
        assert "[TRUNCATED - CONTEXT LIMIT REACHED]" in result2

    def test_priority_keys_identified(self):
        from app.core.token_optimizer import optimize_context
        data = {"transaction_id": "txn-1", "amount": 50.0, "currency": "USD", "user_id": "u1",
                "payload": {"transaction_id": "keep", "amount": 25.0, "currency": "EUR", "user_id": "keep",
                            "other_stuff": "a" * 300}}
        result = optimize_context(data, max_tokens=4000)
        parsed = json.loads(result)
        kept = parsed.get("payload", {})
        assert kept.get("transaction_id") == "keep"
        assert kept.get("amount") == 25.0


# ---------------------------------------------------------------------------
# 4. Agent State Helpers (app.core.agent_state)
# ---------------------------------------------------------------------------

class TestAgentState:
    def _msg(self, content: str, msg_id: str):
        from langchain_core.messages import HumanMessage
        return HumanMessage(content=content, id=msg_id)

    def test_add_messages_merges_by_id(self):
        from app.core.agent_state import add_messages
        left = [self._msg("a", "1"), self._msg("b", "2")]
        right = [self._msg("b2", "2"), self._msg("c", "3")]
        result = add_messages(left, right)
        ids = [m.id for m in result]
        assert ids == ["1", "2", "3"]
        assert result[1].content == "b2"  # right wins on conflict

    def test_add_messages_appends_without_id(self):
        from app.core.agent_state import add_messages
        from langchain_core.messages import HumanMessage
        left = [self._msg("a", "1")]
        right = [HumanMessage(content="no-id")]
        result = add_messages(left, right)
        assert len(result) == 2

    def test_add_messages_handles_non_list(self):
        from app.core.agent_state import add_messages
        result = add_messages(self._msg("a", "1"), self._msg("b", "2"))
        assert len(result) == 2

    def test_saga_agent_state_creation(self):
        from app.core.agent_state import SagaAgentState
        state: SagaAgentState = {
            "transaction_id": "txn-1",
            "user_id": "usr-1",
            "role": "INVESTIGATOR",
            "audit_context": "audit",
            "velocity_context": "velocity",
            "fraud_ring_context": "fraud_ring",
            "velocity_analysis": "v_analysis",
            "rules_analysis": "r_analysis",
            "fraud_ring_analysis": "f_analysis",
            "verdict": "REVIEW",
            "risk_score": 50,
            "reasoning": ["test"],
        }
        assert state["verdict"] == "REVIEW"
        assert state["risk_score"] == 50

    def test_agent_state_creation(self):
        from app.core.agent_state import AgentState
        state: AgentState = {
            "messages": [],
            "transaction_id": "txn-1",
            "final_verdict": {},
        }
        assert state["transaction_id"] == "txn-1"


# ---------------------------------------------------------------------------
# 5. Config (app.core.config)
# ---------------------------------------------------------------------------

class TestConfig:
    def test_settings_values(self):
        from app.core.config import settings
        assert settings.PORT == 8107
        assert settings.FERNET_ENCRYPTION_KEY == "5QMQN7WDh3QCSeKMRtmHWqMDL4eyrBWGTuXIw1xKCz8="


# ---------------------------------------------------------------------------
# 6. Domain Models (app.models.domain)
# ---------------------------------------------------------------------------

class TestDomainModels:
    def test_create_ai_provider_config(self, db_session):
        from app.models.domain import AIProviderConfig
        provider = AIProviderConfig(
            provider_name="openrouter",
            model_name="meta-llama/llama-3.3-70b-instruct",
            encrypted_api_key="encrypted-test-key",
            is_active=True,
        )
        db_session.add(provider)
        db_session.commit()
        fetched = db_session.query(AIProviderConfig).filter_by(provider_name="openrouter").first()
        assert fetched is not None
        assert fetched.model_name == "meta-llama/llama-3.3-70b-instruct"
        assert fetched.is_active is True

    def test_create_ai_analytics(self, db_session):
        from app.models.domain import AIAnalytics
        record = AIAnalytics(
            user_id="usr-1",
            role="INVESTIGATOR",
            action_type="VERDICT_GENERATION",
            model_used="gpt-4",
            total_tokens=1500,
            latency_ms=450,
        )
        db_session.add(record)
        db_session.commit()
        fetched = db_session.query(AIAnalytics).first()
        assert fetched is not None
        assert fetched.user_id == "usr-1"
        assert fetched.total_tokens == 1500


# ---------------------------------------------------------------------------
# 7. Admin Endpoints (app.api.endpoints.admin)
# ---------------------------------------------------------------------------

class TestAdminEndpoints:
    ADMIN_BASE = "/api/v1/admin/ai-providers"

    def test_missing_role_header_returns_422(self, client):
        resp = client.get(self.ADMIN_BASE)
        assert resp.status_code == 422

    def test_wrong_role_returns_403(self, client):
        resp = client.get(self.ADMIN_BASE, headers={"X-Role": "INVESTIGATOR"})
        assert resp.status_code == 403
        assert "Admin access required" in resp.json()["detail"]

    def test_create_provider_success(self, client):
        payload = {"provider_name": "nvidia", "model_name": "nvidia/llama", "api_key": "nvapi-test"}
        resp = client.post(self.ADMIN_BASE, json=payload, headers={"X-Role": "ADMIN"})
        assert resp.status_code == 201
        data = resp.json()
        assert data["provider_name"] == "nvidia"
        assert data["model_name"] == "nvidia/llama"
        assert data["is_active"] is True
        assert "api_key" not in data

    def test_create_provider_wrong_role_returns_403(self, client):
        payload = {"provider_name": "nvidia", "model_name": "nvidia/llama", "api_key": "nvapi-test"}
        resp = client.post(self.ADMIN_BASE, json=payload, headers={"X-Role": "MLE"})
        assert resp.status_code == 403

    def test_create_duplicate_provider_returns_409(self, client):
        payload = {"provider_name": "nvidia", "model_name": "nvidia/llama", "api_key": "nvapi-test"}
        resp = client.post(self.ADMIN_BASE, json=payload, headers={"X-Role": "ADMIN"})
        assert resp.status_code == 201
        resp2 = client.post(self.ADMIN_BASE, json=payload, headers={"X-Role": "ADMIN"})
        assert resp2.status_code == 409
        assert "already exists" in resp2.json()["detail"]

    def test_list_providers(self, client):
        resp = client.get(self.ADMIN_BASE, headers={"X-Role": "ADMIN"})
        assert resp.status_code == 200
        assert resp.json() == []
        client.post(self.ADMIN_BASE, json={"provider_name": "nvidia", "model_name": "m1", "api_key": "k"},
                     headers={"X-Role": "ADMIN"})
        resp2 = client.get(self.ADMIN_BASE, headers={"X-Role": "ADMIN"})
        assert len(resp2.json()) == 1

    def test_toggle_provider(self, client):
        create_resp = client.post(self.ADMIN_BASE, json={"provider_name": "nvidia", "model_name": "m1", "api_key": "k"},
                                   headers={"X-Role": "ADMIN"})
        prov_id = create_resp.json()["id"]
        toggle_resp = client.patch(f"{self.ADMIN_BASE}/{prov_id}", json={"is_active": False},
                                    headers={"X-Role": "ADMIN"})
        assert toggle_resp.status_code == 200
        assert toggle_resp.json()["is_active"] is False

    def test_toggle_nonexistent_provider_returns_404(self, client):
        resp = client.patch(f"{self.ADMIN_BASE}/999", json={"is_active": False}, headers={"X-Role": "ADMIN"})
        assert resp.status_code == 404

    def test_delete_provider(self, client):
        create_resp = client.post(self.ADMIN_BASE, json={"provider_name": "nvidia", "model_name": "m1", "api_key": "k"},
                                   headers={"X-Role": "ADMIN"})
        prov_id = create_resp.json()["id"]
        del_resp = client.delete(f"{self.ADMIN_BASE}/{prov_id}", headers={"X-Role": "ADMIN"})
        assert del_resp.status_code == 204
        get_resp = client.get(self.ADMIN_BASE, headers={"X-Role": "ADMIN"})
        assert len(get_resp.json()) == 0

    def test_delete_nonexistent_provider_returns_404(self, client):
        resp = client.delete(f"{self.ADMIN_BASE}/999", headers={"X-Role": "ADMIN"})
        assert resp.status_code == 404


# ---------------------------------------------------------------------------
# 8. LLM Factory (app.core.llm_factory)
# ---------------------------------------------------------------------------

class TestLLMFactory:
    def test_no_active_providers_raises_404(self, db_session):
        from app.core.llm_factory import get_secure_llm
        with pytest.raises(Exception) as exc:
            get_secure_llm(db_session, task_type="reasoning", user_id="usr", role="MLE")
        assert "No active LLM providers" in str(exc.value)

    def test_reasoning_routes_to_openrouter(self, seeded_db_session):
        from app.core.llm_factory import get_secure_llm
        from app.models.domain import AIProviderConfig
        from app.core.security import CryptoManager
        from app.core.config import settings
        crypto = CryptoManager(settings.FERNET_ENCRYPTION_KEY)
        openrouter = AIProviderConfig(
            provider_name="openrouter",
            model_name="meta-llama/llama-3.3-70b-instruct",
            encrypted_api_key=crypto.encrypt("or-key"),
            is_active=True,
        )
        seeded_db_session.add(openrouter)
        seeded_db_session.commit()
        llm = get_secure_llm(seeded_db_session, task_type="reasoning", user_id="usr", role="MLE")
        assert llm.model_name == "meta-llama/llama-3.3-70b-instruct"
        assert "openrouter" in llm.openai_api_base

    def test_tool_routing_prefers_nvidia(self, seeded_db_session):
        from app.core.llm_factory import get_secure_llm
        llm = get_secure_llm(seeded_db_session, task_type="tool", user_id="usr", role="MLE")
        assert "nvidia" in llm.model_name

    def test_routing_fallback_to_first_active(self, seeded_db_session):
        from app.core.llm_factory import get_secure_llm
        llm = get_secure_llm(seeded_db_session, task_type="unknown_type", user_id="usr", role="MLE")
        assert llm is not None

    def test_decryption_failure_raises_500(self, seeded_db_session):
        from app.core.llm_factory import get_secure_llm
        from app.models.domain import AIProviderConfig
        provider = seeded_db_session.query(AIProviderConfig).first()
        provider.encrypted_api_key = "invalid-not-encrypted"
        seeded_db_session.commit()
        with pytest.raises(Exception) as exc:
            get_secure_llm(seeded_db_session, task_type="reasoning", user_id="usr", role="MLE")
        assert "Failed to securely decrypt" in str(exc.value)

    def test_langfuse_callbacks_not_added_when_keys_empty(self, seeded_db_session):
        from app.core.llm_factory import get_secure_llm
        llm = get_secure_llm(seeded_db_session, task_type="reasoning", user_id="usr", role="MLE")
        assert hasattr(llm, "callbacks")
        assert llm.callbacks == []

    def test_routing_multiple_providers_selects_correct(self, seeded_db_session):
        from app.core.llm_factory import get_secure_llm
        from app.models.domain import AIProviderConfig
        from app.core.security import CryptoManager
        from app.core.config import settings
        crypto = CryptoManager(settings.FERNET_ENCRYPTION_KEY)
        openrouter = AIProviderConfig(
            provider_name="openrouter",
            model_name="meta-llama/llama-3.3-70b-instruct",
            encrypted_api_key=crypto.encrypt("or-key"),
            is_active=True,
        )
        seeded_db_session.add(openrouter)
        extra = AIProviderConfig(
            provider_name="openai",
            model_name="gpt-4",
            encrypted_api_key=crypto.encrypt("key"),
            is_active=True,
        )
        seeded_db_session.add(extra)
        seeded_db_session.commit()
        llm = get_secure_llm(seeded_db_session, task_type="reasoning", user_id="usr", role="MLE")
        # Should prefer openrouter over openai for reasoning
        assert llm.model_name == "meta-llama/llama-3.3-70b-instruct"

    def test_task_type_routing_no_match_picks_first(self, seeded_db_session):
        from app.core.llm_factory import get_secure_llm
        llm = get_secure_llm(seeded_db_session, task_type="routing", user_id="usr", role="MLE")
        assert llm is not None

    def test_database_connection_timeout_during_provider_fetch(self, db_session):
        """Edge case: simulate DB failure during active provider query."""
        from app.core.llm_factory import get_secure_llm
        broken_session = MagicMock(spec=["query"])
        broken_session.query.side_effect = Exception("Database connection timed out")
        with pytest.raises(Exception) as exc:
            get_secure_llm(broken_session, task_type="reasoning", user_id="usr", role="MLE")
        assert "connection timed out" in str(exc.value).lower()


# ---------------------------------------------------------------------------
# 9. Investigator Endpoint (app.api.endpoints.investigator)
# ---------------------------------------------------------------------------

class TestInvestigatorEndpoint:
    def test_wrong_role_returns_403(self, client):
        resp = client.post("/api/v1/ai/analyze/txn-123", headers={"X-Role": "MLE", "X-User-Id": "usr-1"})
        assert resp.status_code == 403
        assert "INVESTIGATOR role" in resp.json()["detail"]

    def test_missing_role_header_returns_422(self, client):
        resp = client.post("/api/v1/ai/analyze/txn-123")
        assert resp.status_code == 422

    @pytest.mark.asyncio
    async def test_successful_analysis(self, client):
        with patch("app.api.endpoints.investigator.run_fraud_analysis") as mock_run:
            mock_run.return_value = {
                "risk_level": "HIGH",
                "reasoning": ["Suspicious velocity pattern detected"],
                "action": "BLOCK",
            }
            resp = client.post("/api/v1/ai/analyze/txn-123",
                               headers={"X-Role": "INVESTIGATOR", "X-User-Id": "usr-1"})
            assert resp.status_code == 200
            data = resp.json()
            assert data["risk_level"] == "HIGH"
            assert data["action"] == "BLOCK"
            assert len(data["reasoning"]) == 1

    @pytest.mark.asyncio
    async def test_timeout_returns_500(self, client):
        with patch("app.api.endpoints.investigator.run_fraud_analysis") as mock_run:
            import asyncio
            async def slow(_txn, _db, **kwargs):
                await asyncio.sleep(10)
                return {}
            mock_run.side_effect = slow
            with patch("app.api.endpoints.investigator.asyncio.wait_for") as mock_wait:
                mock_wait.side_effect = asyncio.TimeoutError()
                resp = client.post("/api/v1/ai/analyze/txn-123",
                                   headers={"X-Role": "INVESTIGATOR", "X-User-Id": "usr-1"})
                assert resp.status_code == 500
                assert "TimeoutError" in resp.json()["error"]

    @pytest.mark.asyncio
    async def test_generic_exception_returns_500(self, client):
        with patch("app.api.endpoints.investigator.run_fraud_analysis") as mock_run:
            mock_run.side_effect = ValueError("Something went wrong")
            resp = client.post("/api/v1/ai/analyze/txn-123",
                               headers={"X-Role": "INVESTIGATOR", "X-User-Id": "usr-1"})
            assert resp.status_code == 500
            assert "AnalysisError" in resp.json()["error"]


# ---------------------------------------------------------------------------
# 10. MLE Drift Endpoint (app.api.endpoints.mle)
# ---------------------------------------------------------------------------

class TestMLEEndpoint:
    DRIFT_URL = "/api/v1/ai/mle/explain-drift"
    DRIFT_BODY = {"psi_score": 0.35, "ks_score": 0.28,
                  "drifting_features": ["amount"], "model_name": "test-model"}

    def test_wrong_role_returns_403(self, client):
        resp = client.post(self.DRIFT_URL, json=self.DRIFT_BODY,
                           headers={"X-Role": "INVESTIGATOR", "X-User-Id": "usr-1"})
        assert resp.status_code == 403

    def test_missing_header_returns_422(self, client):
        resp = client.post(self.DRIFT_URL, json=self.DRIFT_BODY)
        assert resp.status_code == 422

    @pytest.mark.asyncio
    async def test_successful_drift_explanation(self, seeded_client, mock_llm):
        with patch("app.api.endpoints.mle.get_secure_llm", return_value=mock_llm):
            resp = seeded_client.post(self.DRIFT_URL, json=self.DRIFT_BODY,
                                      headers={"X-Role": "MLE", "X-User-Id": "usr-1"})
            assert resp.status_code == 200
            data = resp.json()
            assert "explanation" in data
            assert "recommendation" in data
            assert "severity" in data

    @pytest.mark.asyncio
    async def test_admin_role_allowed(self, seeded_client, mock_llm):
        with patch("app.api.endpoints.mle.get_secure_llm", return_value=mock_llm):
            resp = seeded_client.post(self.DRIFT_URL, json=self.DRIFT_BODY,
                                      headers={"X-Role": "ADMIN", "X-User-Id": "usr-1"})
            assert resp.status_code == 200

    @pytest.mark.asyncio
    async def test_malformed_json_from_llm_uses_fallback(self, seeded_client):
        malformed_llm = AsyncMock(spec=["ainvoke"])
        malformed_llm.ainvoke = AsyncMock(return_value=MagicMock(content="Some text without JSON"))
        with patch("app.api.endpoints.mle.get_secure_llm", return_value=malformed_llm):
            resp = seeded_client.post(self.DRIFT_URL, json=self.DRIFT_BODY,
                                      headers={"X-Role": "MLE", "X-User-Id": "usr-1"})
            assert resp.status_code == 200
            data = resp.json()
            assert data["explanation"] == "Feature distribution remains stable from baseline."

    @pytest.mark.asyncio
    async def test_content_is_list(self, seeded_client):
        list_llm = AsyncMock(spec=["ainvoke"])
        list_llm.ainvoke = AsyncMock(return_value=MagicMock(content=[{"text": "not json"}, {"text": "here"}]))
        with patch("app.api.endpoints.mle.get_secure_llm", return_value=list_llm):
            resp = seeded_client.post(self.DRIFT_URL, json=self.DRIFT_BODY,
                                      headers={"X-Role": "MLE", "X-User-Id": "usr-1"})
            assert resp.status_code == 200

    @pytest.mark.asyncio
    async def test_markdown_code_block_wrapped_json(self, seeded_client):
        md_llm = AsyncMock(spec=["ainvoke"])
        md_content = '```json\n{"explanation": "Drift detected", "recommendation": "Retrain", "severity": "HIGH"}\n```'
        md_llm.ainvoke = AsyncMock(return_value=MagicMock(content=md_content))
        with patch("app.api.endpoints.mle.get_secure_llm", return_value=md_llm):
            resp = seeded_client.post(self.DRIFT_URL, json=self.DRIFT_BODY,
                                      headers={"X-Role": "MLE", "X-User-Id": "usr-1"})
            assert resp.status_code == 200
            assert resp.json()["severity"] == "HIGH"

    @pytest.mark.asyncio
    async def test_llm_exception_returns_500(self, seeded_client):
        broken_llm = AsyncMock(spec=["ainvoke"])
        broken_llm.ainvoke = AsyncMock(side_effect=RuntimeError("LLM unavailable"))
        with patch("app.api.endpoints.mle.get_secure_llm", return_value=broken_llm):
            resp = seeded_client.post(self.DRIFT_URL, json=self.DRIFT_BODY,
                                      headers={"X-Role": "MLE", "X-User-Id": "usr-1"})
            assert resp.status_code == 500

    def test_extract_verdict_json_finds_valid_object(self):
        from app.api.endpoints.mle import _extract_verdict_json
        text = 'Some text {"explanation": "test", "severity": "LOW", "recommendation": "none"} more text'
        result = _extract_verdict_json(text)
        assert result is not None
        assert result["explanation"] == "test"

    def test_extract_verdict_json_no_match_returns_none(self):
        from app.api.endpoints.mle import _extract_verdict_json
        text = 'Some text {"foo": "bar"} more text'
        result = _extract_verdict_json(text)
        assert result is None

    def test_extract_verdict_json_malformed_skipped(self):
        from app.api.endpoints.mle import _extract_verdict_json
        text = '{"explanation": "test" malformed}'
        result = _extract_verdict_json(text)
        assert result is None


# ---------------------------------------------------------------------------
# 11. OPS DLQ Endpoint (app.api.endpoints.ops)
# ---------------------------------------------------------------------------

class TestOPSEndpoint:
    DLQ_URL = "/api/v1/ai/ops/analyze-dlq"
    DLQ_BODY = {"event_id": "dlq-001", "raw_payload": "{\"amount\": 15000}", "error_reason": "TimeoutException"}

    def test_wrong_role_returns_403(self, client):
        resp = client.post(self.DLQ_URL, json=self.DLQ_BODY,
                           headers={"X-Role": "MLE", "X-User-Id": "usr-1"})
        assert resp.status_code == 403

    @pytest.mark.asyncio
    async def test_successful_dlq_analysis(self, seeded_client, mock_llm):
        with patch("app.api.endpoints.ops.get_secure_llm", return_value=mock_llm):
            resp = seeded_client.post(self.DLQ_URL, json=self.DLQ_BODY,
                                      headers={"X-Role": "OPS", "X-User-Id": "usr-1"})
            assert resp.status_code == 200
            data = resp.json()
            assert data["event_id"] == "dlq-001"
            assert "root_cause" in data

    @pytest.mark.asyncio
    async def test_admin_role_allowed(self, seeded_client, mock_llm):
        with patch("app.api.endpoints.ops.get_secure_llm", return_value=mock_llm):
            resp = seeded_client.post(self.DLQ_URL, json=self.DLQ_BODY,
                                      headers={"X-Role": "ADMIN", "X-User-Id": "usr-1"})
            assert resp.status_code == 200

    @pytest.mark.asyncio
    async def test_timeout_returns_500(self, seeded_client):
        slow_llm = AsyncMock(spec=["ainvoke"])
        slow_llm.ainvoke = AsyncMock(side_effect=__import__("asyncio").TimeoutError())
        with patch("app.api.endpoints.ops.get_secure_llm", return_value=slow_llm):
            resp = seeded_client.post(self.DLQ_URL, json=self.DLQ_BODY,
                                      headers={"X-Role": "OPS", "X-User-Id": "usr-1"})
            assert resp.status_code == 500
            assert "TimeoutError" in resp.json()["error"]

    @pytest.mark.asyncio
    async def test_generic_exception_returns_500(self, seeded_client):
        broken_llm = AsyncMock(spec=["ainvoke"])
        broken_llm.ainvoke = AsyncMock(side_effect=ValueError("DLQ analysis crashed"))
        with patch("app.api.endpoints.ops.get_secure_llm", return_value=broken_llm):
            resp = seeded_client.post(self.DLQ_URL, json=self.DLQ_BODY,
                                      headers={"X-Role": "OPS", "X-User-Id": "usr-1"})
            assert resp.status_code == 500
            assert "AnalysisError" in resp.json()["error"]

    @pytest.mark.asyncio
    async def test_content_is_dict(self, seeded_client):
        dict_llm = AsyncMock(spec=["ainvoke"])
        dict_llm.ainvoke = AsyncMock(return_value=MagicMock(content={"root_cause": "test", "recommendation": "fix",
                                                                       "severity": "LOW", "explanation": ["ok"]}))
        with patch("app.api.endpoints.ops.get_secure_llm", return_value=dict_llm):
            resp = seeded_client.post(self.DLQ_URL, json=self.DLQ_BODY,
                                      headers={"X-Role": "OPS", "X-User-Id": "usr-1"})
            assert resp.status_code == 200

    @pytest.mark.asyncio
    async def test_content_with_extra_text_before_json(self, seeded_client):
        text_llm = AsyncMock(spec=["ainvoke"])
        text_llm.ainvoke = AsyncMock(return_value=MagicMock(
            content='Here is the analysis: {"root_cause": "Broker down", "recommendation": "Restart", "severity": "HIGH", "explanation": ["Issue with broker"]}'))
        with patch("app.api.endpoints.ops.get_secure_llm", return_value=text_llm):
            resp = seeded_client.post(self.DLQ_URL, json=self.DLQ_BODY,
                                      headers={"X-Role": "OPS", "X-User-Id": "usr-1"})
            assert resp.status_code == 200
            assert resp.json()["root_cause"] == "Broker down"


# ---------------------------------------------------------------------------
# 12. Agent Verdict Endpoint (app.api.endpoints.agent)
# ---------------------------------------------------------------------------

class TestAgentEndpoint:
    VERDICT_URL = "/api/v1/ai/verdict/txn-123"

    def test_wrong_role_returns_403(self, client):
        resp = client.post(self.VERDICT_URL, headers={"X-Role": "MLE", "X-User-Id": "usr-1"})
        assert resp.status_code == 403

    def test_missing_role_header_returns_422(self, client):
        resp = client.post(self.VERDICT_URL)
        assert resp.status_code == 422

    @pytest.mark.asyncio
    async def test_successful_verdict(self, seeded_client, mock_llm):
        from app.core.orchestrator import AgentOrchestrator
        with patch.object(AgentOrchestrator, "execute", new_callable=AsyncMock) as mock_exec:
            mock_exec.return_value = {
                "transaction_id": "txn-123",
                "verdict": "REVIEW",
                "risk_score": 72,
                "reasoning": ["High velocity detected"],
                "analyses": {"velocity": "v", "rules": "r", "fraud_ring": "f"},
            }
            resp = seeded_client.post(self.VERDICT_URL,
                                      headers={"X-Role": "INVESTIGATOR", "X-User-Id": "usr-1"})
            assert resp.status_code == 200
            data = resp.json()
            assert data["verdict"] == "REVIEW"
            assert data["risk_score"] == 72
            assert len(data["analyses"]) == 3

    @pytest.mark.asyncio
    async def test_verdict_investigator_role_allowed(self, seeded_client, mock_llm):
        from app.core.orchestrator import AgentOrchestrator
        with patch.object(AgentOrchestrator, "execute", new_callable=AsyncMock) as mock_exec:
            mock_exec.return_value = {"transaction_id": "txn-123", "verdict": "APPROVE", "risk_score": 10,
                                       "reasoning": ["Clean"], "analyses": {"velocity": "", "rules": "", "fraud_ring": ""}}
            resp = seeded_client.post(self.VERDICT_URL,
                                      headers={"X-Role": "INVESTIGATOR", "X-User-Id": "usr-1"})
            assert resp.status_code == 200

    @pytest.mark.asyncio
    async def test_verdict_orchestrator_failure_returns_500(self, seeded_client):
        from app.core.orchestrator import AgentOrchestrator
        with patch.object(AgentOrchestrator, "execute", new_callable=AsyncMock) as mock_exec:
            mock_exec.side_effect = RuntimeError("Orchestrator crashed")
            resp = seeded_client.post(self.VERDICT_URL,
                                      headers={"X-Role": "INVESTIGATOR", "X-User-Id": "usr-1"})
            assert resp.status_code == 500

    def test_verify_investigator_role_allows_admin(self):
        from app.api.endpoints.agent import verify_investigator_role
        result = verify_investigator_role("ADMIN")
        assert result == "ADMIN"

    def test_verify_investigator_role_rejects_others(self):
        from app.api.endpoints.agent import verify_investigator_role
        from fastapi import HTTPException
        with pytest.raises(HTTPException) as exc:
            verify_investigator_role("OPS")
        assert exc.value.status_code == 403


# ---------------------------------------------------------------------------
# 13. API Clients (app.services.api_clients)
# ---------------------------------------------------------------------------

class TestApiClients:
    def _build_httpx_mocks(self, method="get", response_data=None, status_code=200, side_effect=None):
        """Build mocks using real async functions to avoid await-on-magicmock issues."""
        mock_response = MagicMock()
        mock_response.status_code = status_code
        if response_data:
            mock_response.json = MagicMock(return_value=response_data)

        if side_effect:
            async def http_method(*a, **kw):
                raise side_effect
        else:
            async def http_method(*a, **kw):
                return mock_response

        mock_client = AsyncMock()
        mock_client.__aenter__.return_value = mock_client
        setattr(mock_client, method, http_method)
        return mock_client

    @pytest.mark.asyncio
    async def test_get_audit_success(self):
        from app.services.api_clients import ClusterAPIClient
        mock_client = self._build_httpx_mocks("get", {"transaction_id": "txn-1", "decision": "BLOCK"})
        client = ClusterAPIClient()
        with patch("httpx.AsyncClient", return_value=mock_client):
            result = await client.get_audit("txn-1")
        assert result["transaction_id"] == "txn-1"
        assert result["decision"] == "BLOCK"

    @pytest.mark.asyncio
    async def test_get_audit_non_200(self):
        from app.services.api_clients import ClusterAPIClient
        mock_client = self._build_httpx_mocks("get", status_code=500)
        client = ClusterAPIClient()
        with patch("httpx.AsyncClient", return_value=mock_client):
            result = await client.get_audit("txn-1")
        assert "error" in result

    @pytest.mark.asyncio
    async def test_get_audit_timeout(self):
        from app.services.api_clients import ClusterAPIClient
        import httpx
        mock_client = self._build_httpx_mocks("get", side_effect=httpx.TimeoutException("Timed out"))
        client = ClusterAPIClient()
        with patch("httpx.AsyncClient", return_value=mock_client):
            result = await client.get_audit("txn-1")
        assert "timed out" in result["error"].lower()

    @pytest.mark.asyncio
    async def test_get_user_features_success(self):
        from app.services.api_clients import ClusterAPIClient
        mock_client = self._build_httpx_mocks("post", {"user_id": "usr-1", "velocity": "high"})
        client = ClusterAPIClient()
        with patch("httpx.AsyncClient", return_value=mock_client):
            result = await client.get_user_features("usr-1")
        assert result["user_id"] == "usr-1"

    @pytest.mark.asyncio
    async def test_get_fraud_ring_success(self):
        from app.services.api_clients import ClusterAPIClient
        mock_client = self._build_httpx_mocks("get", {"user_id": "usr-1", "graph_summary": {}})
        client = ClusterAPIClient()
        with patch("httpx.AsyncClient", return_value=mock_client):
            result = await client.get_fraud_ring("usr-1")
        assert result["user_id"] == "usr-1"

    @pytest.mark.asyncio
    async def test_get_fraud_ring_fallback_on_error(self):
        from app.services.api_clients import ClusterAPIClient
        mock_client = self._build_httpx_mocks("get", status_code=503)
        client = ClusterAPIClient()
        with patch("httpx.AsyncClient", return_value=mock_client):
            result = await client.get_fraud_ring("usr-1")
        assert result["status"] == "simulated_fallback"

    @pytest.mark.asyncio
    async def test_get_fraud_ring_fallback_on_timeout(self):
        from app.services.api_clients import ClusterAPIClient
        import httpx
        mock_client = self._build_httpx_mocks("get", side_effect=httpx.TimeoutException("timeout"))
        client = ClusterAPIClient()
        with patch("httpx.AsyncClient", return_value=mock_client):
            result = await client.get_fraud_ring("usr-1")
        assert result["status"] == "simulated_fallback"

    @pytest.mark.asyncio
    async def test_get_fraud_ring_fallback_on_exception(self):
        from app.services.api_clients import ClusterAPIClient
        mock_client = self._build_httpx_mocks("get", side_effect=ConnectionError("No route to host"))
        client = ClusterAPIClient()
        with patch("httpx.AsyncClient", return_value=mock_client):
            result = await client.get_fraud_ring("usr-1")
        assert result["status"] == "simulated_fallback"
        assert "Connection failed" in result["fallback_reason"]

    @pytest.mark.asyncio
    async def test_get_audit_generic_exception(self):
        from app.services.api_clients import ClusterAPIClient
        mock_client = self._build_httpx_mocks("get", side_effect=RuntimeError("Random failure"))
        client = ClusterAPIClient()
        with patch("httpx.AsyncClient", return_value=mock_client):
            result = await client.get_audit("txn-1")
        assert "Failed to reach" in result["error"]

    @pytest.mark.asyncio
    async def test_get_user_features_timeout(self):
        from app.services.api_clients import ClusterAPIClient
        import httpx
        mock_client = self._build_httpx_mocks("post", side_effect=httpx.TimeoutException("timed out"))
        client = ClusterAPIClient()
        with patch("httpx.AsyncClient", return_value=mock_client):
            result = await client.get_user_features("usr-1")
        assert "timed out" in result["error"].lower()

    @pytest.mark.asyncio
    async def test_get_user_features_non_200(self):
        from app.services.api_clients import ClusterAPIClient
        mock_client = self._build_httpx_mocks("post", status_code=400)
        client = ClusterAPIClient()
        with patch("httpx.AsyncClient", return_value=mock_client):
            result = await client.get_user_features("usr-1")
        assert "error" in result


# ---------------------------------------------------------------------------
# 14. LangGraph Tools (app.core.tools)
# ---------------------------------------------------------------------------

class TestTools:
    @pytest.mark.asyncio
    async def test_fetch_transaction_audit(self):
        with patch("app.core.tools.api_client") as mock_api:
            mock_api.get_audit = AsyncMock(return_value={"transaction_id": "txn-1", "decision": "BLOCK"})
            from app.core.tools import fetch_transaction_audit
            result = await fetch_transaction_audit.ainvoke({"transaction_id": "txn-1"})
            assert "txn-1" in result
            assert "BLOCK" in result

    @pytest.mark.asyncio
    async def test_fetch_user_velocity(self):
        with patch("app.core.tools.api_client") as mock_api:
            mock_api.get_user_features = AsyncMock(return_value={"user_id": "usr-1", "velocity": "high"})
            from app.core.tools import fetch_user_velocity
            result = await fetch_user_velocity.ainvoke({"user_id": "usr-1"})
            assert "usr-1" in result

    @pytest.mark.asyncio
    async def test_fetch_fraud_ring(self):
        with patch("app.core.tools.api_client") as mock_api:
            mock_api.get_fraud_ring = AsyncMock(return_value={"user_id": "usr-1", "graph_summary": {}})
            from app.core.tools import fetch_fraud_ring
            result = await fetch_fraud_ring.ainvoke({"user_id": "usr-1"})
            assert "usr-1" in result


# ---------------------------------------------------------------------------
# 15. Orchestrator Helper Functions (app.core.orchestrator)
# ---------------------------------------------------------------------------

class TestOrchestratorHelpers:
    def test_content_to_str_with_string(self):
        from app.core.orchestrator import _content_to_str
        assert _content_to_str("hello") == "hello"

    def test_content_to_str_with_list(self):
        from app.core.orchestrator import _content_to_str
        result = _content_to_str([{"text": "hello"}, {"text": "world"}])
        assert "hello" in result

    def test_content_to_str_with_dict(self):
        from app.core.orchestrator import _content_to_str
        result = _content_to_str({"key": "value"})
        assert "key" in result
        assert "value" in result

    def test_content_to_str_with_non_dict_list_item(self):
        from app.core.orchestrator import _content_to_str
        result = _content_to_str(["simple", "strings"])
        assert "simple" in result

    def test_extract_json_objects_finds_valid_objects(self):
        from app.core.orchestrator import _extract_json_objects
        text = 'prefix {"a": 1} middle {"b": 2} suffix'
        objs = _extract_json_objects(text)
        assert len(objs) == 2
        assert objs[0] == {"a": 1}

    def test_extract_json_objects_skips_malformed(self):
        from app.core.orchestrator import _extract_json_objects
        text = '{"a": 1} {"b": broken} {"c": 3}'
        objs = _extract_json_objects(text)
        # {"b": broken} fails to parse, {"a":1} and {"c":3} succeed → 2 objects
        assert len(objs) == 2
        assert objs[0] == {"a": 1}
        assert objs[1] == {"c": 3}

    def test_find_verdict_json_prefers_risk_level(self):
        from app.core.orchestrator import _find_verdict_json
        text = '{"foo": "bar"} {"risk_level": "HIGH", "action": "BLOCK"}'
        result = _find_verdict_json(text)
        assert result["risk_level"] == "HIGH"

    def test_find_verdict_json_falls_back_to_largest(self):
        from app.core.orchestrator import _find_verdict_json
        text = '{"a": 1} {"b": 2, "c": 3, "d": 4}'
        result = _find_verdict_json(text)
        assert len(result) == 3

    def test_normalize_verdict_valid(self):
        from app.core.orchestrator import FraudOrchestrator
        orch = FraudOrchestrator.__new__(FraudOrchestrator)
        normalized = orch._normalize_verdict({
            "risk_level": "LOW", "reasoning": ["All clear"], "action": "ALLOW"
        })
        assert normalized["risk_level"] == "LOW"
        assert normalized["action"] == "ALLOW"

    def test_normalize_verdict_legacy_approve(self):
        from app.core.orchestrator import FraudOrchestrator
        orch = FraudOrchestrator.__new__(FraudOrchestrator)
        normalized = orch._normalize_verdict({
            "verdict": "APPROVE", "reasoning": ["ok"]
        })
        assert normalized["action"] == "ALLOW"

    def test_normalize_verdict_legacy_reject(self):
        from app.core.orchestrator import FraudOrchestrator
        orch = FraudOrchestrator.__new__(FraudOrchestrator)
        normalized = orch._normalize_verdict({
            "verdict": "DECLINE", "reasoning": ["fraud"]
        })
        assert normalized["action"] == "BLOCK"

    def test_normalize_verdict_reasoning_string(self):
        from app.core.orchestrator import FraudOrchestrator
        orch = FraudOrchestrator.__new__(FraudOrchestrator)
        normalized = orch._normalize_verdict({
            "risk_level": "HIGH", "reasoning": "Single string", "action": "REVIEW"
        })
        assert isinstance(normalized["reasoning"], list)
        assert normalized["reasoning"][0] == "Single string"

    def test_normalize_verdict_missing_reasoning_returns_empty_list(self):
        from app.core.orchestrator import FraudOrchestrator
        orch = FraudOrchestrator.__new__(FraudOrchestrator)
        normalized = orch._normalize_verdict({
            "risk_level": "MEDIUM", "action": "BLOCK"
        })
        # When reasoning key is absent, data.get("reasoning", []) returns []
        assert isinstance(normalized["reasoning"], list)
        assert normalized["reasoning"] == []

    def test_normalize_verdict_invalid_risk_level_defaults_high(self):
        from app.core.orchestrator import FraudOrchestrator
        orch = FraudOrchestrator.__new__(FraudOrchestrator)
        normalized = orch._normalize_verdict({
            "risk_level": "UNKNOWN", "action": "ALLOW", "reasoning": ["test"]
        })
        assert normalized["risk_level"] == "HIGH"

    def test_fallback_parse_extracts_keywords(self):
        from app.core.orchestrator import FraudOrchestrator
        orch = FraudOrchestrator.__new__(FraudOrchestrator)
        result = orch._fallback_parse("CRITICAL pattern found\n- bullet one\n- bullet two\nExecute BLOCK", "raw")
        assert result["risk_level"] == "CRITICAL"
        assert result["action"] == "BLOCK"
        assert "bullet one" in result["reasoning"]

    def test_fallback_parse_no_bullets_uses_defaults(self):
        from app.core.orchestrator import FraudOrchestrator
        orch = FraudOrchestrator.__new__(FraudOrchestrator)
        result = orch._fallback_parse("No clear structure here", "raw beginning text")
        assert result["risk_level"] == "HIGH"
        assert result["action"] == "REVIEW"
        assert "heuristic" in result["reasoning"][1]

    def test_extract_json_verdict_markdown_fences(self):
        from app.core.orchestrator import FraudOrchestrator
        orch = FraudOrchestrator.__new__(FraudOrchestrator)
        result = orch._extract_json_verdict(
            '```json\n{"risk_level": "LOW", "reasoning": ["ok"], "action": "ALLOW"}\n```'
        )
        assert result["risk_level"] == "LOW"
        assert result["action"] == "ALLOW"

    def test_extract_json_verdict_repaired_single_quotes(self):
        from app.core.orchestrator import FraudOrchestrator
        orch = FraudOrchestrator.__new__(FraudOrchestrator)
        result = orch._extract_json_verdict(
            "{'risk_level': 'MEDIUM', 'reasoning': ['test'], 'action': 'REVIEW'}"
        )
        assert result["risk_level"] == "MEDIUM"

    def test_extract_json_verdict_fallback_on_total_garbage(self):
        from app.core.orchestrator import FraudOrchestrator
        orch = FraudOrchestrator.__new__(FraudOrchestrator)
        result = orch._extract_json_verdict("This is completely unparseable garbage with no structure")
        assert result["risk_level"] == "HIGH"
        assert result["action"] == "REVIEW"


# ---------------------------------------------------------------------------
# 16. Health Endpoint (app.main)
# ---------------------------------------------------------------------------

class TestHealthEndpoint:
    def test_health_returns_healthy(self, client):
        resp = client.get("/health")
        assert resp.status_code == 200
        assert resp.json() == {"status": "healthy"}

    def test_metrics_endpoint_available(self, client):
        resp = client.get("/metrics")
        assert resp.status_code == 200


# ---------------------------------------------------------------------------
# 17. Database Infrastructure (app.infrastructure.database)
# ---------------------------------------------------------------------------

class TestDatabase:
    def test_get_db_yields_session_and_closes(self, db_session):
        from app.infrastructure.database import get_db
        gen = get_db()
        session = next(gen)
        assert session is not None
        with pytest.raises(StopIteration):
            next(gen)

    def test_base_metadata_tables_created(self, db_session):
        from app.infrastructure.database import Base
        assert "ai_provider_config" in Base.metadata.tables
        assert "ai_analytics" in Base.metadata.tables

    def test_engine_created(self):
        from app.infrastructure.database import engine
        assert engine is not None
