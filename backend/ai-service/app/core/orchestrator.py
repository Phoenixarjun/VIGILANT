import json
import re
import asyncio
from typing import Dict, Any, List, Optional
from sqlalchemy.orm import Session
from langgraph.graph import StateGraph, END
from langchain_core.messages import SystemMessage, HumanMessage, ToolMessage, FunctionMessage, AIMessage

from app.core.agent_state import AgentState, SagaAgentState
from app.core.llm_factory import get_secure_llm
from app.core.tools import fetch_transaction_audit, fetch_user_velocity, fetch_fraud_ring

# =====================================================================
# PHASE 4: NEW LANGGRAPH FRAUD AI AGENT (FraudOrchestrator)
# =====================================================================

def _content_to_str(content: Any) -> str:
    """Safely converts response content to string, handling lists/dicts from newer API versions."""
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        texts = []
        for block in content:
            if isinstance(block, dict):
                texts.append(block.get("text", json.dumps(block)))
            else:
                texts.append(str(block))
        return "\n".join(texts)
    if isinstance(content, dict):
        return json.dumps(content)
    return str(content)


def _extract_json_objects(text: str) -> List[dict]:
    """Extracts all valid JSON objects from a text string using non-greedy matching."""
    results = []
    # Try to find JSON objects with balanced braces
    depth = 0
    start = -1
    for i, ch in enumerate(text):
        if ch == '{':
            if depth == 0:
                start = i
            depth += 1
        elif ch == '}':
            depth -= 1
            if depth == 0 and start != -1:
                candidate = text[start:i+1]
                try:
                    parsed = json.loads(candidate)
                    if isinstance(parsed, dict):
                        results.append(parsed)
                except json.JSONDecodeError:
                    pass
                start = -1
    return results


def _find_verdict_json(text: str) -> Optional[dict]:
    """Attempts to find a verdict JSON by looking for objects with known keys."""
    objs = _extract_json_objects(text)
    # Prefer objects that contain risk_level (new format) or verdict (legacy format)
    for obj in objs:
        if "risk_level" in obj or "verdict" in obj:
            return obj
    # Fallback: return the largest JSON object found
    if objs:
        return max(objs, key=lambda o: len(json.dumps(o)))
    return None


class FraudOrchestrator:
    """
    LangGraph-based Fraud Analyst State Machine Orchestrator.
    Drives an LLM Agent to gather transaction intelligence using secure tools
    and compile a structured JSON fraud verdict.
    """
    def __init__(self, db: Session, user_id: str, role: str):
        self.db = db
        self.user_id = user_id
        self.role = role
        self.workflow = self._build_graph()

    def _build_graph(self) -> StateGraph:
        graph = StateGraph(AgentState)
        
        graph.add_node("agent", self.agent_node)
        graph.add_node("tools", self.tool_node)
        
        graph.set_entry_point("agent")
        
        graph.add_conditional_edges(
            "agent",
            self.should_continue,
            {
                "tools": "tools",
                "end": END
            }
        )
        
        graph.add_edge("tools", "agent")
        
        return graph.compile()

    def should_continue(self, state: AgentState) -> str:
        last_message = state["messages"][-1]
        if hasattr(last_message, "tool_calls") and last_message.tool_calls:
            return "tools"
        if "function_call" in last_message.additional_kwargs:
            return "tools"
        return "end"

    async def agent_node(self, state: AgentState) -> dict:
        """
        Agent Node: Fetches the secure LLM client, binds tools/functions, and invokes LLM.
        On the first pass, tools are bound and the LLM gathers data.
        On subsequent passes (after tool results), the LLM is invoked WITHOUT tool binding
        so it produces a final JSON verdict instead of calling more tools.
        """
        llm = get_secure_llm(self.db, task_type="reasoning", user_id=self.user_id, role=self.role)
        
        # Check if this is a follow-up call after tools have executed
        has_tool_results = any(
            isinstance(m, (ToolMessage, FunctionMessage)) for m in state["messages"]
        )
        
        if has_tool_results:
            # After tools executed, invoke LLM without bind_tools so it produces a final verdict
            response = await llm.ainvoke(state["messages"])
        else:
            # First pass: bind tools for data gathering
            bound_llm = llm.bind_tools([fetch_transaction_audit, fetch_user_velocity, fetch_fraud_ring])
            response = await bound_llm.ainvoke(state["messages"])
        
        final_verdict = {}
        if not ("function_call" in response.additional_kwargs or (hasattr(response, "tool_calls") and response.tool_calls)):
            content_str = _content_to_str(response.content)
            final_verdict = self._extract_json_verdict(content_str)
            
        return {
            "messages": [response],
            "final_verdict": final_verdict
        }

    async def tool_node(self, state: AgentState) -> dict:
        """
        Tool Node: Parses tool calls from the last message and executes them.
        """
        messages = state["messages"]
        last_message = messages[-1]
        
        tool_calls = []
        if hasattr(last_message, "tool_calls") and last_message.tool_calls:
            for tc in last_message.tool_calls:
                if isinstance(tc, dict):
                    tool_calls.append(tc)
                else:
                    tool_calls.append({
                        "name": tc.name,
                        "args": tc.args,
                        "id": tc.id
                    })
        elif "function_call" in last_message.additional_kwargs:
            fc = last_message.additional_kwargs["function_call"]
            try:
                args = json.loads(fc["arguments"])
            except Exception:
                args = {}
            tool_calls.append({
                "name": fc["name"],
                "args": args,
                "id": fc.get("id", "fc_call")
            })
            
        tool_messages = []
        tool_map = {
            "fetch_transaction_audit": fetch_transaction_audit,
            "fetch_user_velocity": fetch_user_velocity,
            "fetch_fraud_ring": fetch_fraud_ring
        }
        
        for tc in tool_calls:
            name = tc["name"]
            args = tc["args"]
            call_id = tc["id"]
            
            tool_func = tool_map.get(name)
            if tool_func:
                try:
                    if isinstance(args, dict):
                        result = await tool_func.ainvoke(args)
                    else:
                        result = await tool_func.ainvoke(str(args))
                except Exception as e:
                    result = f"Error executing tool '{name}': {str(e)}"
            else:
                result = f"Tool '{name}' not found."
                
            if "function_call" in last_message.additional_kwargs:
                tool_messages.append(FunctionMessage(content=str(result), name=name))
            else:
                tool_messages.append(ToolMessage(content=str(result), name=name, tool_call_id=call_id))
                
        return {"messages": tool_messages}

    def _extract_json_verdict(self, content: str) -> dict:
        """
        Robustly extracts and parses the JSON verdict from the LLM content.
        Uses multiple fallback strategies to handle various LLM output formats.
        """
        clean = content.strip()
        
        # 1. Strip markdown code fences
        if clean.startswith("```"):
            clean = re.sub(r"^```(?:json)?\n?", "", clean)
            clean = re.sub(r"\n?```$", "", clean)
        clean = clean.strip()
        
        # 2. Try direct JSON parse
        try:
            parsed = json.loads(clean)
            return self._normalize_verdict(parsed)
        except Exception:
            pass
        
        # 3. Try to find a valid verdict JSON object (with known keys) anywhere in the text
        verdict_obj = _find_verdict_json(clean)
        if verdict_obj:
            return self._normalize_verdict(verdict_obj)
        
        # 4. Try extracting all JSON objects and pick the first valid-looking one
        objs = _extract_json_objects(clean)
        for obj in objs:
            if isinstance(obj, dict) and len(obj) >= 2:
                try:
                    return self._normalize_verdict(obj)
                except Exception:
                    continue
        
        # 5. Attempt to repair common JSON issues (trailing commas, single quotes, etc.)
        try:
            # Replace single quotes with double quotes (for Python-style dict repr)
            repaired = re.sub(r"(?<!\\)'", '"', clean)
            # Remove trailing commas before closing braces
            repaired = re.sub(r",\s*}", "}", repaired)
            repaired = re.sub(r",\s*]", "]", repaired)
            parsed = json.loads(repaired)
            return self._normalize_verdict(parsed)
        except Exception:
            pass
        
        # 6. Final fallback - parse what we can from the raw text
        return self._fallback_parse(clean, content)

    def _fallback_parse(self, clean: str, raw_content: str) -> dict:
        """Last resort: heuristic extraction of risk level, action, and reasoning from free text."""
        risk_level = "HIGH"
        action = "REVIEW"
        reasoning = []
        
        # Heuristic: look for risk level keywords
        for rl in ["CRITICAL", "HIGH", "MEDIUM", "LOW"]:
            if rl in clean.upper():
                risk_level = rl
                break
        
        # Heuristic: look for action keywords
        for act in ["BLOCK", "REVIEW", "ALLOW"]:
            if act in clean.upper():
                action = act
                break
        
        # Heuristic: extract bullet points as reasoning
        bullets = re.findall(r'[-\*]\s*(.+?)(?:\n|$)', clean)
        if bullets:
            reasoning = [b.strip() for b in bullets if b.strip()]
        
        if not reasoning:
            reasoning = [
                "AI response could not be parsed as structured JSON.",
                f"Extracted by heuristic analysis with risk_level={risk_level}, action={action}.",
                f"Raw start: {_content_to_str(raw_content)[:150]}"
            ]
        
        return {
            "risk_level": risk_level,
            "reasoning": [str(r) for r in reasoning],
            "action": action
        }

    def _normalize_verdict(self, data: dict) -> dict:
        """
        Validates and normalizes the parsed verdict dictionary schema.
        """
        risk_level = data.get("risk_level", "").upper()
        if risk_level not in ["LOW", "MEDIUM", "HIGH", "CRITICAL"]:
            risk_level = "HIGH"
            
        action = data.get("action", "").upper()
        if action not in ["ALLOW", "REVIEW", "BLOCK"]:
            # Handle possible legacy/alternative keys mapping
            old_verdict = data.get("verdict", "").upper()
            if old_verdict == "APPROVE":
                action = "ALLOW"
            elif old_verdict in ["REJECT", "DECLINE"]:
                action = "BLOCK"
            else:
                action = "REVIEW"
                
        reasoning = data.get("reasoning", [])
        if isinstance(reasoning, str):
            reasoning = [reasoning]
        elif not isinstance(reasoning, list):
            reasoning = ["Aggregated AI financial risk evaluation."]
            
        return {
            "risk_level": risk_level,
            "reasoning": [str(r) for r in reasoning],
            "action": action
        }

    async def execute(self, transaction_id: str) -> dict:
        """
        Orchestrates the agent flow execution and returns the final verdict.
        """
        system_prompt = (
            "You are a Senior Fraud Analyst AI operating within the VIGILANT core framework.\n"
            "Your task is to analyze the transaction provided and produce a highly secure, high-integrity fraud verdict.\n\n"
            "CRITICAL OPERATIONAL DIRECTIVES:\n"
            "1. You MUST ALWAYS use your tools to gather comprehensive data before presenting a final answer. "
            "Specifically, you must call:\n"
            "   - `fetch_transaction_audit` to see the transaction details and compliance triggers.\n"
            "   - `fetch_user_velocity` to examine the user's recent activity frequency and spend spikes.\n"
            "   - `fetch_fraud_ring` to verify network relationship linkages and shared IP/device risks.\n"
            "2. Under no circumstances should you answer without using these tools first.\n"
            "3. Once you have successfully executed the tools and completed your analysis, you must formulate your "
            "final output strictly as a single JSON object. Do not add any conversational text before or after the JSON.\n\n"
            "Your final JSON must follow this exact schema:\n"
            "{\n"
            '  "risk_level": "LOW" | "MEDIUM" | "HIGH" | "CRITICAL",\n'
            '  "reasoning": [\n'
            '    "Bullet point explanation of velocity/rule/network analysis findings",\n'
            '    "Another supporting reasoning point"\n'
            '  ],\n'
            '  "action": "ALLOW" | "REVIEW" | "BLOCK"\n'
            "}\n"
        )
        
        initial_state = {
            "messages": [
                SystemMessage(content=system_prompt),
                HumanMessage(content=f"Perform a comprehensive fraud analysis for transaction_id: {transaction_id}")
            ],
            "transaction_id": transaction_id,
            "final_verdict": {}
        }
        
        final_state = await self.workflow.ainvoke(initial_state)
        
        verdict = final_state.get("final_verdict", {})
        if not verdict:
            last_message = final_state["messages"][-1]
            content_str = _content_to_str(last_message.content)
            verdict = self._extract_json_verdict(content_str)
            
        return verdict

async def run_fraud_analysis(transaction_id: str, db: Session, user_id: str, role: str) -> dict:
    """
    Public entry point to execute the LangGraph fraud analyst workflow.
    """
    orchestrator = FraudOrchestrator(db, user_id=user_id, role=role)
    return await orchestrator.execute(transaction_id)


# =====================================================================
# 🔄 BACKWARD COMPATIBILITY: LEGACY SAGA ORCHESTRATOR (AgentOrchestrator)
# =====================================================================

class AgentOrchestrator:
    """
    Saga-like parallel execution Graph orchestrator using LangGraph.
    Coordinating specialized analyzer nodes to output unified, high-integrity AI verdicts.
    Kept for 100% backward compatibility with pre-existing route endpoints.
    """
    def __init__(self, db: Session, user_id: str, role: str):
        self.db = db
        self.user_id = user_id
        self.role = role
        
        # Instantiate secure LLM clients for routing and reasoning
        self.routing_llm = get_secure_llm(db, task_type="routing", user_id=user_id, role=role)
        self.reasoning_llm = get_secure_llm(db, task_type="reasoning", user_id=user_id, role=role)
        
        # Build the compile-safe LangGraph
        self.workflow = self._build_graph()

    def _build_graph(self) -> StateGraph:
        graph = StateGraph(SagaAgentState)

        # 1. Define nodes
        graph.add_node("gather_context", self._gather_context_node)
        graph.add_node("analyze_velocity", self._analyze_velocity_node)
        graph.add_node("analyze_rules", self._analyze_rules_node)
        graph.add_node("analyze_fraud_ring", self._analyze_fraud_ring_node)
        graph.add_node("synthesize_verdict", self._synthesize_verdict_node)

        # 2. Define flow transitions (fan-out and fan-in)
        graph.set_entry_point("gather_context")
        
        # Fan-out: From context gathering to concurrent analysis nodes
        graph.add_edge("gather_context", "analyze_velocity")
        graph.add_edge("gather_context", "analyze_rules")
        graph.add_edge("gather_context", "analyze_fraud_ring")

        # Fan-in: Synthesize output when all specialized nodes finish
        graph.add_edge("analyze_velocity", "synthesize_verdict")
        graph.add_edge("analyze_rules", "synthesize_verdict")
        graph.add_edge("analyze_fraud_ring", "synthesize_verdict")

        graph.add_edge("synthesize_verdict", END)

        return graph.compile()

    # --- Node Implementations ---

    async def _gather_context_node(self, state: SagaAgentState) -> dict:
        """
        Gathers raw context about the transaction, parses user identity,
        and retrieves velocity and graph contexts concurrently.
        """
        tx_id = state["transaction_id"]
        
        # Step A: Fetch transaction audit logs
        audit_context = await fetch_transaction_audit.ainvoke({"transaction_id": tx_id})
        
        # Sniff user_id from audit context utilizing regex fallback if needed
        parsed_user_id = ""
        user_match = re.search(r'"user_id"\s*:\s*"([^"]+)"', audit_context)
        if user_match:
            parsed_user_id = user_match.group(1)
        else:
            # Fallback user if not found in payload
            parsed_user_id = "user_default"
            
        # Step B: Concurrent fetch for velocity and fraud ring
        velocity_task = fetch_user_velocity.ainvoke({"user_id": parsed_user_id})
        fraud_ring_task = fetch_fraud_ring.ainvoke({"user_id": parsed_user_id})
        
        velocity_res, fraud_ring_res = await asyncio.gather(velocity_task, fraud_ring_task)

        return {
            "user_id": parsed_user_id,
            "audit_context": audit_context,
            "velocity_context": velocity_res,
            "fraud_ring_context": fraud_ring_res
        }

    async def _analyze_velocity_node(self, state: SagaAgentState) -> dict:
        """Specialized Agent Node: Velocity and Frequency Analysis."""
        system_prompt = (
            "You are a specialized Fraud Velocity Analyst. Analyze the provided user transaction velocity logs.\n"
            "Identify anomalous frequency patterns, abnormal 30-day spend spikes, or fresh user account risks.\n"
            "Output a concise 2-3 sentence analysis focusing strictly on velocity risks."
        )
        human_prompt = f"User Velocity Profile Data:\n{state['velocity_context']}"
        
        res = await self.routing_llm.ainvoke([
            SystemMessage(content=system_prompt),
            HumanMessage(content=human_prompt)
        ])
        return {"velocity_analysis": res.content}

    async def _analyze_rules_node(self, state: SagaAgentState) -> dict:
        """Specialized Agent Node: Policy Rules and Decision Mapping."""
        system_prompt = (
            "You are a specialized Transaction Policy Auditor. Evaluate the rules triggered by this transaction.\n"
            "Synthesize which specific compliance rules failed and assess the core transaction risk score.\n"
            "Output a concise 2-3 sentence policy audit summary."
        )
        human_prompt = f"Audit & Policy Rule triggers:\n{state['audit_context']}"
        
        res = await self.routing_llm.ainvoke([
            SystemMessage(content=system_prompt),
            HumanMessage(content=human_prompt)
        ])
        return {"rules_analysis": res.content}

    async def _analyze_fraud_ring_node(self, state: SagaAgentState) -> dict:
        """Specialized Agent Node: Graph Network Linkage Analyzer."""
        system_prompt = (
            "You are an expert Graph Network linkage analyst. Scan the shared device and IP network relationships.\n"
            "Identify linked accounts, device sharing frequencies, and potential organized credit card fraud rings.\n"
            "Output a concise 2-3 sentence fraud ring analysis."
        )
        human_prompt = f"Network Graph Relationships:\n{state['fraud_ring_context']}"
        
        res = await self.routing_llm.ainvoke([
            SystemMessage(content=system_prompt),
            HumanMessage(content=human_prompt)
        ])
        return {"fraud_ring_analysis": res.content}

    async def _synthesize_verdict_node(self, state: SagaAgentState) -> dict:
        """Specialized Synthesis Node: Consolidates findings and formats structured verdict JSON."""
        system_prompt = (
            "You are the Lead Fraud Investigator AI. Consolidate specialized analyses from the Velocity Analyst, "
            "Policy Auditor, and Graph Network Linkage Analyst to compile a high-fidelity fraud verdict.\n\n"
            "CRITICAL: You must return a valid JSON payload matching precisely this schema:\n"
            "{\n"
            '  "verdict": "APPROVE" | "REVIEW" | "REJECT",\n'
            '  "risk_score": <integer between 0 and 100>,\n'
            '  "reasoning": [\n'
            '    "<reason_bullet_point_1>",\n'
            '    "<reason_bullet_point_2>"\n'
            "  ]\n"
            "}\n"
            "Ensure the JSON output is clean and has no markdown wrapper code blocks."
        )
        
        human_prompt = (
            f"--- Velocity Analysis ---\n{state['velocity_analysis']}\n\n"
            f"--- Policy Rules Analysis ---\n{state['rules_analysis']}\n\n"
            f"--- Fraud Ring Linkage Analysis ---\n{state['fraud_ring_analysis']}\n"
        )
        
        res = await self.reasoning_llm.ainvoke([
            SystemMessage(content=system_prompt),
            HumanMessage(content=human_prompt)
        ])
        
        # Clean markdown code block wraps if present
        clean_json_str = res.content.strip()
        if clean_json_str.startswith("```"):
            clean_json_str = re.sub(r"^```(?:json)?\n", "", clean_json_str)
            clean_json_str = re.sub(r"\n```$", "", clean_json_str)
            
        try:
            parsed = json.loads(clean_json_str)
            return {
                "verdict": parsed.get("verdict", "REVIEW"),
                "risk_score": int(parsed.get("risk_score", 50)),
                "reasoning": parsed.get("reasoning", ["Aggregated analysis failed to produce clean reasoning bullet points."])
            }
        except Exception:
            # Try robust extraction from the raw content
            verdict_obj = _find_verdict_json(clean_json_str)
            if verdict_obj:
                return {
                    "verdict": verdict_obj.get("verdict", "REVIEW"),
                    "risk_score": int(verdict_obj.get("risk_score", 50)),
                    "reasoning": verdict_obj.get("reasoning", ["Aggregated analysis extracted via fallback parser."])
                }
            # Safe parsing recovery with context
            return {
                "verdict": "REVIEW",
                "risk_score": 65,
                "reasoning": [
                    "Lead AI synthesis engine experienced parse error.",
                    f"Specialized analyses completed: {state['velocity_analysis'][:50]}..."
                ]
            }

    async def execute(self, transaction_id: str) -> dict:
        """
        Executes the fraud investigation saga workflow for a transaction.
        """
        initial_state = {
            "transaction_id": transaction_id,
            "user_id": "",
            "role": self.role,
            "audit_context": "",
            "velocity_context": "",
            "fraud_ring_context": "",
            "velocity_analysis": "",
            "rules_analysis": "",
            "fraud_ring_analysis": "",
            "verdict": "REVIEW",
            "risk_score": 0,
            "reasoning": []
        }
        
        final_state = await self.workflow.ainvoke(initial_state)
        
        return {
            "transaction_id": transaction_id,
            "verdict": final_state.get("verdict", "REVIEW"),
            "risk_score": final_state.get("risk_score", 50),
            "reasoning": final_state.get("reasoning", []),
            "analyses": {
                "velocity": final_state.get("velocity_analysis", ""),
                "rules": final_state.get("rules_analysis", ""),
                "fraud_ring": final_state.get("fraud_ring_analysis", "")
            }
        }
