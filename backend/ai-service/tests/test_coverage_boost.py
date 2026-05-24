import sys
import importlib
import pytest
from unittest.mock import patch, MagicMock

# ---------------------------------------------------------------------------
# 1. Fallback Reducer Tests (agent_state.py)
# ---------------------------------------------------------------------------

def test_fallback_add_messages_reducer():
    # Force ImportError on langgraph import to execute the fallback add_messages reducer
    with patch.dict("sys.modules", {"langgraph.graph.message": None}):
        # Force reload/re-import of agent_state
        import app.core.agent_state as agent_state_mock
        importlib.reload(agent_state_mock)
        
        reducer = agent_state_mock.add_messages
        
        # Test merging list of messages
        msg_a = MagicMock()
        msg_a.id = "m-1"
        msg_a.content = "A"
        
        msg_b = MagicMock()
        msg_b.id = "m-1"
        msg_b.content = "B"
        
        # Scenario A: Reducer merges message with identical ID
        res = reducer([msg_a], [msg_b])
        assert len(res) == 1
        assert res[0].content == "B"
        
        # Scenario B: Reducer appends message with new ID
        msg_c = MagicMock()
        msg_c.id = "m-2"
        msg_c.content = "C"
        res_append = reducer([msg_a], [msg_c])
        assert len(res_append) == 2
        
        # Scenario C: Reducer handles messages without ID attributes
        msg_no_id_a = MagicMock(spec=[])
        msg_no_id_b = MagicMock(spec=[])
        res_no_ids = reducer([msg_no_id_a], [msg_no_id_b])
        assert len(res_no_ids) == 2

    # Clean reload to restore standard import paths
    import app.core.agent_state as agent_state_orig
    importlib.reload(agent_state_orig)


# ---------------------------------------------------------------------------
# 2. Main Startup Event Migration Coverages (main.py)
# ---------------------------------------------------------------------------

def test_main_startup_handler():
    from app.main import on_startup
    
    # Run the startup handler to test schema migration block and metadata creation
    with patch("app.main.engine") as mock_engine:
        # Mock connection sequence
        mock_conn = MagicMock()
        mock_engine.begin.return_value.__enter__.return_value = mock_conn
        
        on_startup()
        mock_conn.execute.assert_called_once()


def test_main_startup_handler_exception_safety():
    from app.main import on_startup
    
    # Verify migration blocks are fully failsafe even if the engine throws exceptions
    with patch("app.main.engine") as mock_engine:
        mock_engine.begin.side_effect = Exception("SQLite read-only database crash")
        
        # Executes successfully without propagation/crashing the startup
        on_startup()


# ---------------------------------------------------------------------------
# 3. Zipkin OpenTelemetry Exporter Coverages (main.py)
# ---------------------------------------------------------------------------

def test_zipkin_exporter_initialization():
    # Force main module reload with active ZIPKIN_URL
    with patch.dict("os.environ", {"ZIPKIN_URL": "http://localhost:9411/api/v2/spans"}):
        with patch("opentelemetry.exporter.zipkin.json.ZipkinExporter") as mock_exporter:
            with patch("opentelemetry.instrumentation.fastapi.FastAPIInstrumentor") as mock_instrumentor:
                import app.main as main_mock
                importlib.reload(main_mock)
                
                mock_exporter.assert_called_once_with(endpoint="http://localhost:9411/api/v2/spans")
                mock_instrumentor.instrument_app.assert_called_once()
                
    # Clean reload to restore baseline configuration
    import app.main as main_orig
    importlib.reload(main_orig)
