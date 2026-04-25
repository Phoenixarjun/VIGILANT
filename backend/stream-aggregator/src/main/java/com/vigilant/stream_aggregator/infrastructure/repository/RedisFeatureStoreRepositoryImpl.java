package com.vigilant.stream_aggregator.infrastructure.repository;

import com.vigilant.stream_aggregator.domain.repository.FeatureStoreRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.ZSetOperations;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

@Repository
@RequiredArgsConstructor
@Slf4j
public class RedisFeatureStoreRepositoryImpl implements FeatureStoreRepository {

    private final RedisTemplate<String, String> redisTemplate;

    private static final String VELOCITY_KEY_PREFIX = "velocity:";
    private static final long WINDOW_SECONDS = 3600L;

    @Override
    public void updateUserVelocity(String userId, Instant timestamp) {
        String key = VELOCITY_KEY_PREFIX + userId;
        long score = timestamp.toEpochMilli();
        String member = UUID.randomUUID().toString();

        ZSetOperations<String, String> zSetOps = redisTemplate.opsForZSet();
        zSetOps.add(key, member, score);

        long windowStart = Instant.now().minusSeconds(WINDOW_SECONDS).toEpochMilli();
        zSetOps.removeRangeByScore(key, Double.NEGATIVE_INFINITY, windowStart);

        log.trace("Updated velocity for user {} with score {}", userId, score);
    }

    @Override
    public long getUserVelocityCount(String userId, Instant windowStart) {
        String key = VELOCITY_KEY_PREFIX + userId;
        long windowStartMs = windowStart.toEpochMilli();

        Long count = redisTemplate.opsForZSet().count(key, windowStartMs, Double.MAX_VALUE);
        return count != null ? count : 0L;
    }

    @Override
    public void setVelocityExpiration(String userId, long ttlSeconds) {
        String key = VELOCITY_KEY_PREFIX + userId;
        redisTemplate.expire(key, ttlSeconds, TimeUnit.SECONDS);
    }
}