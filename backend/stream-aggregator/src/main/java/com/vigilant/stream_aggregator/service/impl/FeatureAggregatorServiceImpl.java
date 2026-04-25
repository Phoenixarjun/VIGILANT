package com.vigilant.stream_aggregator.service.impl;

import com.vigilant.stream_aggregator.domain.model.RiskDecisionEvent;
import com.vigilant.stream_aggregator.domain.repository.FeatureStoreRepository;
import com.vigilant.stream_aggregator.service.FeatureAggregatorService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.List;

@Service
@RequiredArgsConstructor
@Slf4j
public class FeatureAggregatorServiceImpl implements FeatureAggregatorService {

    private static final long WINDOW_SECONDS = 3600L;

    private final FeatureStoreRepository featureStoreRepository;

    @Override
    public void processDecisionEvent(RiskDecisionEvent event) {
        if (event == null) {
            return;
        }

        String userId = resolveUserId(event);
        Instant timestamp = resolveTimestamp(event);

        featureStoreRepository.updateUserVelocity(userId, timestamp);
        featureStoreRepository.setVelocityExpiration(userId, WINDOW_SECONDS + 60);

        log.info("Updated velocity for user: {} at {} (decision: {})", userId, timestamp, event.getDecision());
    }

    @Override
    public void processBatch(List<RiskDecisionEvent> events) {
        if (events == null || events.isEmpty()) {
            return;
        }

        log.info("Processing batch of {} events", events.size());

        int count = 0;
        for (RiskDecisionEvent event : events) {
            if (event != null) {
                String userId = resolveUserId(event);
                Instant timestamp = resolveTimestamp(event);

                featureStoreRepository.updateUserVelocity(userId, timestamp);
                featureStoreRepository.setVelocityExpiration(userId, WINDOW_SECONDS + 60);
                count++;
            }
        }

        log.info("Updated velocity for {} events in batch", count);
    }

    private String resolveUserId(RiskDecisionEvent event) {
        String userId = event.getUserId();
        if (userId == null || userId.isBlank()) {
            return "CUST-DEFAULT";
        }
        return userId;
    }

    private Instant resolveTimestamp(RiskDecisionEvent event) {
        return event.getTimestamp() != null ? event.getTimestamp() : Instant.now();
    }
}