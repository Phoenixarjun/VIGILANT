import json

def optimize_context(data: dict, max_tokens: int = 4000) -> str:
    """
    Optimizes large raw context payloads (like nested transaction data, logs, and signatures)
    before sending to LLM to prevent context window overflow and minimize token overhead.
    
    If the payload is small, returns the clean JSON string.
    If it is too large, it selectively prunes heavy fields (like raw payloads, arrays)
    and trims excessively long text values.
    """
    if not data:
        return "{}"
    
    # 1 token is roughly 4 characters in English
    char_limit = max_tokens * 4
    
    serialized = json.dumps(data, indent=2)
    if len(serialized) <= char_limit:
        return serialized
    
    # Payload is too large, let's clone and prune
    pruned = dict(data)
    
    # Priority 1: Truncate large lists/arrays inside payload
    for key, value in list(pruned.items()):
        if isinstance(value, list) and len(value) > 5:
            # Keep top 3 items and append a truncation note
            pruned[key] = value[:3] + [f"... truncated {len(value) - 3} items to optimize tokens"]
    
    # Priority 2: Redact/truncate massive text fields or sub-objects
    heavy_keys = ["raw_payload", "payload", "error_log", "stack_trace", "debug_info"]
    for hk in heavy_keys:
        if hk in pruned:
            val = pruned[hk]
            if isinstance(val, str) and len(val) > 200:
                pruned[hk] = val[:200] + "... [TRUNCATED FOR TOKEN OPTIMIZATION]"
            elif isinstance(val, dict):
                # Flatten or prune sub-keys
                sub_pruned = {}
                for k, v in val.items():
                    if k in ["transaction_id", "amount", "currency", "user_id"]:
                        sub_pruned[k] = v
                sub_pruned["_status"] = "details pruned to fit context window"
                pruned[hk] = sub_pruned
                
    # Re-evaluate size
    serialized = json.dumps(pruned, indent=2)
    if len(serialized) <= char_limit:
        return serialized
    
    # Priority 3: Hard truncation if still exceeding limit
    return serialized[:char_limit] + "\n... [TRUNCATED - CONTEXT LIMIT REACHED]"
