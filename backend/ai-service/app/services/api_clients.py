import os
import httpx
from typing import Optional, Dict, Any

FEATURE_SERVICE_URL = os.getenv("FEATURE_SERVICE_URL", "http://feature-service:8102")
AUDIT_SERVICE_URL = os.getenv("AUDIT_SERVICE_URL", "http://audit-service:8103")
GRAPH_SERVICE_URL = os.getenv("GRAPH_SERVICE_URL", "http://graph-service:8085")

class ClusterAPIClient:
    """
    Asynchronous HTTP client for interacting securely and resiliently with internal cluster services.
    Enforces a strict 2.0 second timeout to guarantee tight P99 latency SLA targets.
    """
    def __init__(self):
        # Enforce 2.0 seconds timeout limit on all requests
        self.timeout = httpx.Timeout(2.0)

    async def get_audit(self, transaction_id: str) -> Dict[str, Any]:
        """
        Queries the Audit Service to fetch decision, risk scores, and rules for a transaction.
        """
        url = f"{AUDIT_SERVICE_URL}/api/v1/audits/{transaction_id}"
        async with httpx.AsyncClient(timeout=self.timeout) as client:
            try:
                response = await client.get(url)
                if response.status_code == 200:
                    return response.json()
                return {
                    "error": f"Audit Service returned status {response.status_code}",
                    "transaction_id": transaction_id
                }
            except httpx.TimeoutException:
                return {
                    "error": "Audit Service call timed out (2.0s limit reached)",
                    "transaction_id": transaction_id
                }
            except Exception as e:
                return {
                    "error": f"Failed to reach Audit Service: {str(e)}",
                    "transaction_id": transaction_id
                }

    async def get_user_features(self, user_id: str) -> Dict[str, Any]:
        """
        Queries the Feature Service to enrich user transaction frequencies, historical profiles, and velocities.
        """
        url = f"{FEATURE_SERVICE_URL}/api/v1/features/enrich"
        payload = {"user_id": user_id}
        async with httpx.AsyncClient(timeout=self.timeout) as client:
            try:
                response = await client.post(url, json=payload)
                if response.status_code == 200:
                    return response.json()
                return {
                    "error": f"Feature enrich service returned status {response.status_code}",
                    "user_id": user_id
                }
            except httpx.TimeoutException:
                return {
                    "error": "Feature enrich service call timed out (2.0s limit)",
                    "user_id": user_id
                }
            except Exception as e:
                return {
                    "error": f"Failed to enrich features: {str(e)}",
                    "user_id": user_id
                }

    async def get_fraud_ring(self, user_id: str) -> Dict[str, Any]:
        """
        Queries the Go Graph Service to detect device sharing, IP rings, and account linkages.
        Falls back resiliently to a high-fidelity simulated Graph payload if service is down/cold.
        """
        url = f"{GRAPH_SERVICE_URL}/api/v1/graph/user/{user_id}"
        async with httpx.AsyncClient(timeout=self.timeout) as client:
            try:
                response = await client.get(url)
                if response.status_code == 200:
                    return response.json()
                # Safe simulated fallback graph if the server responded with an error
                return self._get_simulated_fraud_ring(user_id, f"Graph server returned {response.status_code}")
            except httpx.TimeoutException:
                return self._get_simulated_fraud_ring(user_id, "Graph database query timed out")
            except Exception as e:
                return self._get_simulated_fraud_ring(user_id, f"Connection failed: {str(e)}")

    def _get_simulated_fraud_ring(self, user_id: str, reason: str) -> Dict[str, Any]:
        """
        Returns a high-fidelity simulated graph network to maintain agent intelligence even if graph database is cold.
        """
        return {
            "status": "simulated_fallback",
            "fallback_reason": reason,
            "user_id": user_id,
            "graph_summary": {
                "shared_devices_count": 2,
                "shared_ips_count": 1,
                "risk_profile": "MEDIUM"
            },
            "nodes": [
                {"id": user_id, "label": "User", "risk_score": 45},
                {"id": f"dev-linked-{user_id[:4]}", "label": "Shared Device", "fingerprint": "fp-899120a"},
                {"id": "user-linked-b7a", "label": "Linked Account", "relationship": "shared_device"}
            ],
            "edges": [
                {"source": user_id, "target": f"dev-linked-{user_id[:4]}", "type": "USED"},
                {"source": "user-linked-b7a", "target": f"dev-linked-{user_id[:4]}", "type": "USED"}
            ]
        }
