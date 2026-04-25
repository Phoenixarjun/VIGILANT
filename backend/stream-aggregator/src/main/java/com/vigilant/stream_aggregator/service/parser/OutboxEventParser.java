package com.vigilant.stream_aggregator.service.parser;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.vigilant.stream_aggregator.domain.model.RiskDecisionEvent;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.time.Instant;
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
    private static final String FIELD_USER_ID = "user_id";
    private static final String FIELD_TIMESTAMP = "timestamp";
    private static final String DEFAULT_USER_ID = "CUST-DEFAULT";

    private final ObjectMapper objectMapper;

    public Optional<RiskDecisionEvent> parseRiskEvent(String message) {
        try {
            JsonNode root = objectMapper.readTree(message);
            JsonNode after = root.path(FIELD_AFTER);

            if (after.isMissingNode()) {
                log.warn("Missing 'after' field in Debezium envelope, skipping");
                return Optional.empty();
            }

            String aggregateType = after.path(FIELD_AGGREGATE_TYPE).asText();
            if (!AGGREGATE_TYPE_RISK_DECISION.equals(aggregateType)) {
                log.info("Ignoring non-RiskDecision event: {}", aggregateType);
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

            String userId = payload.path(FIELD_USER_ID).asText(DEFAULT_USER_ID);
            if (userId.isBlank()) {
                userId = DEFAULT_USER_ID;
            }

            Instant timestamp = parseTimestamp(payload.path(FIELD_TIMESTAMP));

            String fullPayload = objectMapper.writeValueAsString(root);

            log.info("Parsed event: decision={}, userId={}", decision, userId);

            return Optional.of(RiskDecisionEvent.builder()
                    .transactionId(transactionId)
                    .userId(userId)
                    .decision(decision)
                    .riskScore(riskScore)
                    .timestamp(timestamp)
                    .fullPayload(fullPayload)
                    .build());

        } catch (Exception e) {
            log.error("Failed to parse outbox event: {}", e.getMessage(), e);
            return Optional.empty();
        }
    }

    private Instant parseTimestamp(JsonNode timestampNode) {
        if (timestampNode.isMissingNode() || timestampNode.isNull()) {
            return Instant.now();
        }

        if (timestampNode.isNumber()) {
            return Instant.ofEpochMilli(timestampNode.asLong());
        }

        try {
            return Instant.parse(timestampNode.asText());
        } catch (Exception e) {
            log.warn("Failed to parse timestamp: {}, using current time", timestampNode.asText());
            return Instant.now();
        }
    }
}