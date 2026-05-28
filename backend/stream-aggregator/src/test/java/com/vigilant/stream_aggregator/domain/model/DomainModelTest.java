package com.vigilant.stream_aggregator.domain.model;

import org.junit.jupiter.api.Test;
import java.time.Instant;

import static org.junit.jupiter.api.Assertions.*;

class DomainModelTest {

    @Test
    void testRiskDecisionEvent_GettersSettersAndBuilder() {
        Instant now = Instant.now();

        RiskDecisionEvent event = RiskDecisionEvent.builder()
                .transactionId("TX-100")
                .userId("USER-1")
                .decision("ALLOW")
                .riskScore(20)
                .timestamp(now)
                .fullPayload("{}")
                .build();

        assertEquals("TX-100", event.getTransactionId());
        assertEquals("USER-1", event.getUserId());
        assertEquals("ALLOW", event.getDecision());
        assertEquals(20, event.getRiskScore());
        assertEquals(now, event.getTimestamp());
        assertEquals("{}", event.getFullPayload());

        // Setter verification
        RiskDecisionEvent newEvent = new RiskDecisionEvent();
        Instant later = Instant.now().plusSeconds(100);

        newEvent.setTransactionId("TX-200");
        newEvent.setUserId("USER-2");
        newEvent.setDecision("BLOCK");
        newEvent.setRiskScore(90);
        newEvent.setTimestamp(later);
        newEvent.setFullPayload("{\"fraud\":true}");

        assertEquals("TX-200", newEvent.getTransactionId());
        assertEquals("USER-2", newEvent.getUserId());
        assertEquals("BLOCK", newEvent.getDecision());
        assertEquals(90, newEvent.getRiskScore());
        assertEquals(later, newEvent.getTimestamp());
        assertEquals("{\"fraud\":true}", newEvent.getFullPayload());
    }
}
