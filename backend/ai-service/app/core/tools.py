from langchain_core.tools import tool
from app.services.api_clients import ClusterAPIClient
from app.core.security_guards import sanitize_prompt
from app.core.token_optimizer import optimize_context

# Instantiate single client instance for sharing connection pools
api_client = ClusterAPIClient()

@tool
async def fetch_transaction_audit(transaction_id: str) -> str:
    """
    Retrieves the decision metadata, triggered rules, and risk score for a specific transaction.
    Uses transaction_id to query the internal Audit Service review queues.
    """
    raw_response = await api_client.get_audit(transaction_id)
    
    # 1. Optimize the context size to avoid context bloat
    optimized_str = optimize_context(raw_response, max_tokens=2000)
    
    # 2. Sanitize and mask any sensitive PII data (IPs, CCs)
    clean_str = sanitize_prompt(optimized_str)
    
    return clean_str

@tool
async def fetch_user_velocity(user_id: str) -> str:
    """
    Retrieves historical financial velocity metrics, frequencies, transaction counts,
    and historical chargeback ratios for a specific user ID.
    """
    raw_response = await api_client.get_user_features(user_id)
    
    # 1. Optimize the context size
    optimized_str = optimize_context(raw_response, max_tokens=2000)
    
    # 2. Sanitize and mask PII
    clean_str = sanitize_prompt(optimized_str)
    
    return clean_str

@tool
async def fetch_fraud_ring(user_id: str) -> str:
    """
    Retrieves the network relationship graph for a specific user ID.
    Identifies shared devices, shared IP addresses, and linked accounts to flag fraud rings.
    """
    raw_response = await api_client.get_fraud_ring(user_id)
    
    # 1. Optimize the context size
    optimized_str = optimize_context(raw_response, max_tokens=2000)
    
    # 2. Sanitize and mask PII
    clean_str = sanitize_prompt(optimized_str)
    
    return clean_str
