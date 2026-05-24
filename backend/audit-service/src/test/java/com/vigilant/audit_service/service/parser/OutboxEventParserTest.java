package com.vigilant.audit_service.service.parser;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

class OutboxEventParserTest {

    private OutboxEventParser parser;
    private ObjectMapper objectMapper;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper();
        parser = new OutboxEventParser(objectMapper);
    }

    @Test
    void parseRiskEvent_ValidEventWithUserId() {
        String msg = """
        {
          "after": {
            "aggregate_type": "RiskDecision",
            "aggregate_id": "TX-100",
            "payload": "{\\"decision\\":\\"ALLOW\\",\\"risk_score\\":15,\\"user_id\\":\\"USER-123\\"}"
          }
        }
        """;
        Optional<RiskDecisionEvent> eventOpt = parser.parseRiskEvent(msg);
        assertTrue(eventOpt.isPresent());
        RiskDecisionEvent event = eventOpt.get();
        assertEquals("TX-100", event.getTransactionId());
        assertEquals("USER-123", event.getUserId());
        assertEquals("ALLOW", event.getDecision());
        assertEquals(15, event.getRiskScore());
        assertNotNull(event.getFullPayload());
    }

    @Test
    void parseRiskEvent_ValidEventWithUserIdCamelCase() {
        String msg = """
        {
          "after": {
            "aggregate_type": "RiskDecision",
            "aggregate_id": "TX-100",
            "payload": "{\\"decision\\":\\"ALLOW\\",\\"risk_score\\":15,\\"userId\\":\\"USER-456\\"}"
          }
        }
        """;
        Optional<RiskDecisionEvent> eventOpt = parser.parseRiskEvent(msg);
        assertTrue(eventOpt.isPresent());
        assertEquals("USER-456", eventOpt.get().getUserId());
    }

    @Test
    void parseRiskEvent_ValidEventWithCustomerId() {
        String msg = """
        {
          "after": {
            "aggregate_type": "RiskDecision",
            "aggregate_id": "TX-100",
            "payload": "{\\"decision\\":\\"ALLOW\\",\\"risk_score\\":15,\\"customer_id\\":\\"CUST-111\\"}"
          }
        }
        """;
        Optional<RiskDecisionEvent> eventOpt = parser.parseRiskEvent(msg);
        assertTrue(eventOpt.isPresent());
        assertEquals("CUST-111", eventOpt.get().getUserId());
    }

    @Test
    void parseRiskEvent_ValidEventWithCustomer() {
        String msg = """
        {
          "after": {
            "aggregate_type": "RiskDecision",
            "aggregate_id": "TX-100",
            "payload": "{\\"decision\\":\\"ALLOW\\",\\"risk_score\\":15,\\"customer\\":\\"CUST-222\\"}"
          }
        }
        """;
        Optional<RiskDecisionEvent> eventOpt = parser.parseRiskEvent(msg);
        assertTrue(eventOpt.isPresent());
        assertEquals("CUST-222", eventOpt.get().getUserId());
    }

    @Test
    void parseRiskEvent_ValidEventWithUser() {
        String msg = """
        {
          "after": {
            "aggregate_type": "RiskDecision",
            "aggregate_id": "TX-100",
            "payload": "{\\"decision\\":\\"ALLOW\\",\\"risk_score\\":15,\\"user\\":\\"USER-333\\"}"
          }
        }
        """;
        Optional<RiskDecisionEvent> eventOpt = parser.parseRiskEvent(msg);
        assertTrue(eventOpt.isPresent());
        assertEquals("USER-333", eventOpt.get().getUserId());
    }

    @Test
    void parseRiskEvent_ValidEventWithNoUserIdFields() {
        String msg = """
        {
          "after": {
            "aggregate_type": "RiskDecision",
            "aggregate_id": "TX-100",
            "payload": "{\\"decision\\":\\"ALLOW\\",\\"risk_score\\":15}"
          }
        }
        """;
        Optional<RiskDecisionEvent> eventOpt = parser.parseRiskEvent(msg);
        assertTrue(eventOpt.isPresent());
        assertEquals("UNKNOWN", eventOpt.get().getUserId());
    }

    @Test
    void parseRiskEvent_MissingAfterNode() {
        String msg = """
        {
          "before": {}
        }
        """;
        Optional<RiskDecisionEvent> eventOpt = parser.parseRiskEvent(msg);
        assertTrue(eventOpt.isEmpty());
    }

    @Test
    void parseRiskEvent_NonRiskDecisionType() {
        String msg = """
        {
          "after": {
            "aggregate_type": "OtherType",
            "aggregate_id": "TX-100"
          }
        }
        """;
        Optional<RiskDecisionEvent> eventOpt = parser.parseRiskEvent(msg);
        assertTrue(eventOpt.isEmpty());
    }

    @Test
    void parseRiskEvent_BlankAggregateId() {
        String msg = """
        {
          "after": {
            "aggregate_type": "RiskDecision",
            "aggregate_id": "",
            "payload": "{\\"decision\\":\\"ALLOW\\"}"
          }
        }
        """;
        Optional<RiskDecisionEvent> eventOpt = parser.parseRiskEvent(msg);
        assertTrue(eventOpt.isEmpty());
    }

    @Test
    void parseRiskEvent_BlankPayload() {
        String msg = """
        {
          "after": {
            "aggregate_type": "RiskDecision",
            "aggregate_id": "TX-100",
            "payload": ""
          }
        }
        """;
        Optional<RiskDecisionEvent> eventOpt = parser.parseRiskEvent(msg);
        assertTrue(eventOpt.isEmpty());
    }

    @Test
    void parseRiskEvent_MalformedEnvelopeJson() {
        String msg = "{invalid-json";
        Optional<RiskDecisionEvent> eventOpt = parser.parseRiskEvent(msg);
        assertTrue(eventOpt.isEmpty());
    }

    @Test
    void parseRiskEvent_MalformedPayloadJson() {
        String msg = """
        {
          "after": {
            "aggregate_type": "RiskDecision",
            "aggregate_id": "TX-100",
            "payload": "{bad-payload"
          }
        }
        """;
        Optional<RiskDecisionEvent> eventOpt = parser.parseRiskEvent(msg);
        assertTrue(eventOpt.isEmpty());
    }

    @Test
    void parseRiskEvent_NullMessage() {
        Optional<RiskDecisionEvent> eventOpt = parser.parseRiskEvent(null);
        assertTrue(eventOpt.isEmpty());
    }
}
