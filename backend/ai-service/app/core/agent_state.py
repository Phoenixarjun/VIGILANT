from typing import TypedDict, Annotated, List

try:
    from langgraph.graph.message import add_messages  # type: ignore
except ImportError:
    def add_messages(left: list, right: list) -> list:
        """
        Fallback reducer to merge lists of messages for older langgraph versions.
        Updates messages with matching IDs and appends others.
        """
        if not isinstance(left, list):
            left = [left]
        if not isinstance(right, list):
            right = [right]
        
        merged = list(left)
        for m in right:
            m_id = getattr(m, "id", None)
            if m_id:
                idx = -1
                for i, existing in enumerate(merged):
                    if getattr(existing, "id", None) == m_id:
                        idx = i
                        break
                if idx != -1:
                    merged[idx] = m
                else:
                    merged.append(m)
            else:
                merged.append(m)
        return merged

class AgentState(TypedDict):
    """
    New state definition for Phase 4 Fraud AI Agent.
    """
    messages: Annotated[list, add_messages]
    transaction_id: str
    final_verdict: dict

class SagaAgentState(TypedDict):
    """
    Legacy state definition kept for backward compatibility with AgentOrchestrator.
    """
    transaction_id: str
    user_id: str
    role: str
    
    audit_context: str
    velocity_context: str
    fraud_ring_context: str
    
    velocity_analysis: str
    rules_analysis: str
    fraud_ring_analysis: str
    
    verdict: str         # "APPROVE" | "REVIEW" | "DECLINE"
    risk_score: int      # 0 to 100
    reasoning: List[str]
