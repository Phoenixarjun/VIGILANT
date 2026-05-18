package com.vigilant.audit_service.service.parser;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RiskDecisionEvent {

    private String transactionId;
    private String userId;
    private String decision;
    private int riskScore;
    private String fullPayload;
}