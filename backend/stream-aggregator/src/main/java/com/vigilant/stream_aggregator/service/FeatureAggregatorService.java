package com.vigilant.stream_aggregator.service;

import com.vigilant.stream_aggregator.domain.model.RiskDecisionEvent;

import java.util.List;

public interface FeatureAggregatorService {

    void processDecisionEvent(RiskDecisionEvent event);

    void processBatch(List<RiskDecisionEvent> events);
}