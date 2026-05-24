package com.vigilant.stream_aggregator.service.parser;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.vigilant.stream_aggregator.domain.model.RiskDecisionEvent;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

class OutboxEventParserTest {

    private OutboxEventParser parser;
    private ObjectMapper objectMapper;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper().registerModule(new JavaTimeModule());
        parser = new OutboxEventParser(objectMapper);
    }

    @Test
    void parseRiskEvent_Success_WithStringTimestamp() {
        String message = """
        {
            "after": {
                "aggregate_type": "RiskDecision",
                "aggregate_id": "TX-100",
                "payload": "{\\"decision\\":\\"ALLOW\\",\\"risk_score\\":15,\\"user_id\\":\\"USER-777\\",\\"timestamp\\":\\"2026-05-21T18:00:00Z\\"}"
            }
        }
        """;

        Optional<RiskDecisionEvent> eventOpt = parser.parseRiskEvent(message);

        assertTrue(eventOpt.isPresent());
        RiskDecisionEvent event = eventOpt.get();
        assertEquals("TX-100", event.getTransactionId());
        assertEquals("USER-777", event.getUserId());
        assertEquals("ALLOW", event.getDecision());
        assertEquals(15, event.getRiskScore());
        assertEquals("2026-05-21T18:00:00Z", event.getTimestamp().toString());
        assertNotNull(event.getFullPayload());
    }

    @Test
    void parseRiskEvent_Success_WithNumberTimestamp() {
        String message = """
        {
            "after": {
                "aggregate_type": "RiskDecision",
                "aggregate_id": "TX-100",
                "payload": "{\\"decision\\":\\"CHALLENGE\\",\\"risk_score\\":75,\\"user_id\\":\\"USER-777\\",\\"timestamp\\":1779383629381}"
            }
        }
        """;

        Optional<RiskDecisionEvent> eventOpt = parser.parseRiskEvent(message);

        assertTrue(eventOpt.isPresent());
        RiskDecisionEvent event = eventOpt.get();
        assertEquals("CHALLENGE", event.getDecision());
        assertEquals(75, event.getRiskScore());
        assertEquals(1779383629381L, event.getTimestamp().toEpochMilli());
    }

    @Test
    void parseRiskEvent_Success_WithMissingAndInvalidTimestamp() {
        // Missing timestamp
        String msgMissingTs = """
        {
            "after": {
                "aggregate_type": "RiskDecision",
                "aggregate_id": "TX-100",
                "payload": "{\\"decision\\":\\"ALLOW\\"}"
            }
        }
        """;

        Optional<RiskDecisionEvent> eventOpt1 = parser.parseRiskEvent(msgMissingTs);
        assertTrue(eventOpt1.isPresent());
        assertNotNull(eventOpt1.get().getTimestamp());

        // Invalid string timestamp
        String msgInvalidTs = """
        {
            "after": {
                "aggregate_type": "RiskDecision",
                "aggregate_id": "TX-100",
                "payload": "{\\"decision\\":\\"ALLOW\\",\\"timestamp\\":\\"invalid-date\\"}"
            }
        }
        """;

        Optional<RiskDecisionEvent> eventOpt2 = parser.parseRiskEvent(msgInvalidTs);
        assertTrue(eventOpt2.isPresent());
        assertNotNull(eventOpt2.get().getTimestamp());
    }

    @Test
    void parseRiskEvent_MissingAfter_ReturnsEmpty() {
        String message = "{}";
        Optional<RiskDecisionEvent> eventOpt = parser.parseRiskEvent(message);
        assertTrue(eventOpt.isEmpty());
    }

    @Test
    void parseRiskEvent_WrongAggregateType_ReturnsEmpty() {
        String message = """
        {
            "after": {
                "aggregate_type": "AuditRecord"
            }
        }
        """;
        Optional<RiskDecisionEvent> eventOpt = parser.parseRiskEvent(message);
        assertTrue(eventOpt.isEmpty());
    }

    @Test
    void parseRiskEvent_MissingIdOrPayload_ReturnsEmpty() {
        String message = """
        {
            "after": {
                "aggregate_type": "RiskDecision",
                "aggregate_id": "",
                "payload": ""
            }
        }
        """;
        Optional<RiskDecisionEvent> eventOpt = parser.parseRiskEvent(message);
        assertTrue(eventOpt.isEmpty());
    }

    @Test
    void parseRiskEvent_InvalidJson_ReturnsEmpty() {
        String message = "malformed-json";
        Optional<RiskDecisionEvent> eventOpt = parser.parseRiskEvent(message);
        assertTrue(eventOpt.isEmpty());
    }

    @Test
    void parseRiskEvent_EmptyUserId_UsesDefault() {
        String message = """
        {
            "after": {
                "aggregate_type": "RiskDecision",
                "aggregate_id": "TX-100",
                "payload": "{\\"decision\\":\\"ALLOW\\",\\"user_id\\":\\"\\"}"
            }
        }
        """;
        Optional<RiskDecisionEvent> eventOpt = parser.parseRiskEvent(message);
        assertTrue(eventOpt.isPresent());
        assertEquals("CUST-DEFAULT", eventOpt.get().getUserId());
    }
}
