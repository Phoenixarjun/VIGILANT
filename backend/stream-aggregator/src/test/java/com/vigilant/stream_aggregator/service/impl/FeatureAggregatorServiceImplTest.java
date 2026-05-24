package com.vigilant.stream_aggregator.service.impl;

import com.vigilant.stream_aggregator.domain.model.RiskDecisionEvent;
import com.vigilant.stream_aggregator.domain.repository.FeatureStoreRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class FeatureAggregatorServiceImplTest {

    @Mock
    private FeatureStoreRepository featureStoreRepository;

    @InjectMocks
    private FeatureAggregatorServiceImpl featureAggregatorService;

    @Test
    void processDecisionEvent_NullEvent_DoesNothing() {
        featureAggregatorService.processDecisionEvent(null);
        verifyNoInteractions(featureStoreRepository);
    }

    @Test
    void processDecisionEvent_ValidEvent_UpdatesVelocityAndExpiration() {
        Instant timestamp = Instant.now();
        RiskDecisionEvent event = RiskDecisionEvent.builder()
                .userId("USER-1")
                .decision("CHALLENGE")
                .timestamp(timestamp)
                .build();

        featureAggregatorService.processDecisionEvent(event);

        verify(featureStoreRepository).updateUserVelocity("USER-1", timestamp);
        verify(featureStoreRepository).setVelocityExpiration("USER-1", 3660L);
    }

    @Test
    void processDecisionEvent_EmptyUserId_UsesDefault() {
        Instant timestamp = Instant.now();
        RiskDecisionEvent event = RiskDecisionEvent.builder()
                .userId("")
                .timestamp(timestamp)
                .build();

        featureAggregatorService.processDecisionEvent(event);

        verify(featureStoreRepository).updateUserVelocity("CUST-DEFAULT", timestamp);
    }

    @Test
    void processDecisionEvent_NullUserId_UsesDefault() {
        Instant timestamp = Instant.now();
        RiskDecisionEvent event = RiskDecisionEvent.builder()
                .userId(null)
                .timestamp(timestamp)
                .build();

        featureAggregatorService.processDecisionEvent(event);

        verify(featureStoreRepository).updateUserVelocity("CUST-DEFAULT", timestamp);
    }

    @Test
    void processDecisionEvent_NullTimestamp_UsesCurrentTime() {
        RiskDecisionEvent event = RiskDecisionEvent.builder()
                .userId("USER-1")
                .timestamp(null)
                .build();

        featureAggregatorService.processDecisionEvent(event);

        verify(featureStoreRepository).updateUserVelocity(eq("USER-1"), any(Instant.class));
    }

    @Test
    void processBatch_NullOrEmptyList_DoesNothing() {
        featureAggregatorService.processBatch(null);
        featureAggregatorService.processBatch(new ArrayList<>());
        verifyNoInteractions(featureStoreRepository);
    }

    @Test
    void processBatch_ValidEvents_UpdatesVelocityAndExpirations() {
        Instant timestamp = Instant.now();
        RiskDecisionEvent event1 = RiskDecisionEvent.builder()
                .userId("USER-1")
                .timestamp(timestamp)
                .build();
        RiskDecisionEvent event2 = RiskDecisionEvent.builder()
                .userId("USER-2")
                .timestamp(timestamp)
                .build();

        featureAggregatorService.processBatch(List.of(event1, event2));

        verify(featureStoreRepository).updateUserVelocity("USER-1", timestamp);
        verify(featureStoreRepository).setVelocityExpiration("USER-1", 3660L);
        verify(featureStoreRepository).updateUserVelocity("USER-2", timestamp);
        verify(featureStoreRepository).setVelocityExpiration("USER-2", 3660L);
    }
}
