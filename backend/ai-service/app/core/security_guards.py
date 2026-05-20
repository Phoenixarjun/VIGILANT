import re

# Regex for IPv4
IP_REGEX = re.compile(
    r'\b(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\b'
)

# Regex for typical credit cards (13 to 16 digits, with optional separators)
CC_REGEX = re.compile(
    r'\b(?:\d[ -]*?){13,16}\b'
)

def sanitize_prompt(text: str) -> str:
    """
    Sanitizes user and system prompts to prevent PII leakage before sending to LLM.
    Replaces credit card numbers with <REDACTED_CC> and IP addresses with <REDACTED_IP>.
    """
    if not text:
        return ""
    
    # Redact Credit Cards first
    sanitized = CC_REGEX.sub("<REDACTED_CC>", text)
    
    # Redact IP Addresses
    sanitized = IP_REGEX.sub("<REDACTED_IP>", sanitized)
    
    return sanitized
