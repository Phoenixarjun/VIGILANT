package com.vigilant.stream_aggregator.domain.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RiskDecisionEvent {

    private String transactionId;
    private String userId;
    private String decision;
    private int riskScore;
    private Instant timestamp;
    private String fullPayload;
}