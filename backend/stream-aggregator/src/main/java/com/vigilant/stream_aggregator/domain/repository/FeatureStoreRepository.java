package com.vigilant.stream_aggregator.domain.repository;

import java.time.Instant;

public interface FeatureStoreRepository {

    void updateUserVelocity(String userId, Instant timestamp);

    long getUserVelocityCount(String userId, Instant windowStart);

    void setVelocityExpiration(String userId, long ttlSeconds);
}