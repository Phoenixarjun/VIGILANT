package com.vigilant.stream_aggregator.infrastructure.repository;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.ZSetOperations;

import java.time.Instant;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class RedisFeatureStoreRepositoryImplTest {

    @Mock
    private RedisTemplate<String, String> redisTemplate;

    @Mock
    private ZSetOperations<String, String> zSetOps;

    private RedisFeatureStoreRepositoryImpl repository;

    @BeforeEach
    void setUp() {
        lenient().when(redisTemplate.opsForZSet()).thenReturn(zSetOps);
        repository = new RedisFeatureStoreRepositoryImpl(redisTemplate);
    }

    @Test
    void updateUserVelocity_ExecutesZSetOperations() {
        Instant now = Instant.now();
        String userId = "USER-123";

        repository.updateUserVelocity(userId, now);

        verify(zSetOps).add(eq("velocity:USER-123"), anyString(), eq((double) now.toEpochMilli()));
        verify(zSetOps).removeRangeByScore(eq("velocity:USER-123"), eq(Double.NEGATIVE_INFINITY), anyDouble());
    }

    @Test
    void getUserVelocityCount_ReturnsCountFromZSet() {
        Instant now = Instant.now();
        String userId = "USER-123";
        when(zSetOps.count("velocity:USER-123", now.toEpochMilli(), Double.MAX_VALUE)).thenReturn(15L);

        long count = repository.getUserVelocityCount(userId, now);

        assertEquals(15L, count);
    }

    @Test
    void getUserVelocityCount_NullCount_ReturnsZero() {
        Instant now = Instant.now();
        String userId = "USER-123";
        when(zSetOps.count("velocity:USER-123", now.toEpochMilli(), Double.MAX_VALUE)).thenReturn(null);

        long count = repository.getUserVelocityCount(userId, now);

        assertEquals(0L, count);
    }

    @Test
    void setVelocityExpiration_SetsTtl() {
        String userId = "USER-123";

        repository.setVelocityExpiration(userId, 3600L);

        verify(redisTemplate).expire("velocity:USER-123", 3600L, TimeUnit.SECONDS);
    }
}
