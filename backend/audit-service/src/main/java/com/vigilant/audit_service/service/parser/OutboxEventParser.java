package com.vigilant.audit_service.service.parser;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.util.Optional;

@Component
@RequiredArgsConstructor
@Slf4j
public class OutboxEventParser {

    private static final String AGGREGATE_TYPE_RISK_DECISION = "RiskDecision";
    private static final String FIELD_AFTER = "after";
    private static final String FIELD_AGGREGATE_TYPE = "aggregate_type";
    private static final String FIELD_AGGREGATE_ID = "aggregate_id";
    private static final String FIELD_PAYLOAD = "payload";
    private static final String FIELD_DECISION = "decision";
    private static final String FIELD_RISK_SCORE = "risk_score";

    private final ObjectMapper objectMapper;

    public Optional<RiskDecisionEvent> parseRiskEvent(String message) {
        try {
            JsonNode root = objectMapper.readTree(message);
            JsonNode after = root.path(FIELD_AFTER);

            if (after.isMissingNode()) {
                log.debug("Missing 'after' field in Debezium envelope");
                return Optional.empty();
            }

            String aggregateType = after.path(FIELD_AGGREGATE_TYPE).asText();
            if (!AGGREGATE_TYPE_RISK_DECISION.equals(aggregateType)) {
                log.debug("Ignoring non-RiskDecision event: {}", aggregateType);
                return Optional.empty();
            }

            String transactionId = after.path(FIELD_AGGREGATE_ID).asText();
            String payloadJson = after.path(FIELD_PAYLOAD).asText();

            if (transactionId.isBlank() || payloadJson.isBlank()) {
                log.warn("Missing transactionId or payload in event");
                return Optional.empty();
            }

            JsonNode payload = objectMapper.readTree(payloadJson);
            String decision = payload.path(FIELD_DECISION).asText("UNKNOWN");
            int riskScore = payload.path(FIELD_RISK_SCORE).asInt(0);
            
            // Extract userId - try common field names
            String userId = payload.path("user_id").asText("");
            if (userId.isBlank()) userId = payload.path("userId").asText("");
            if (userId.isBlank()) userId = payload.path("customer_id").asText("");
            if (userId.isBlank()) userId = payload.path("customer").asText("");
            if (userId.isBlank()) userId = payload.path("user").asText("UNKNOWN");

            String fullPayload = objectMapper.writeValueAsString(root);

            return Optional.of(RiskDecisionEvent.builder()
                    .transactionId(transactionId)
                    .userId(userId)
                    .decision(decision)
                    .riskScore(riskScore)
                    .fullPayload(fullPayload)
                    .build());

        } catch (Exception e) {
            log.error("Failed to parse outbox event: {}", e.getMessage(), e);
            return Optional.empty();
        }
    }
}