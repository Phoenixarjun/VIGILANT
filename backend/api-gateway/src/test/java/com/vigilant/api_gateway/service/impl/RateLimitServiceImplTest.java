package com.vigilant.api_gateway.service.impl;

import com.vigilant.api_gateway.service.RateLimitService.RateLimitResponse;
import com.vigilant.api_gateway.service.RateLimitService.RateLimitStatus;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.redis.core.ReactiveStringRedisTemplate;
import org.springframework.data.redis.core.script.RedisScript;
import org.springframework.test.util.ReflectionTestUtils;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import reactor.test.StepVerifier;

import java.util.Collections;
import java.util.List;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class RateLimitServiceImplTest {

    @Mock
    private ReactiveStringRedisTemplate redisTemplate;

    @Mock
    private RedisScript<List> rateLimiterScript;

    private RateLimitServiceImpl rateLimitService;

    @BeforeEach
    void setUp() {
        rateLimitService = new RateLimitServiceImpl(redisTemplate, rateLimiterScript);
        ReflectionTestUtils.setField(rateLimitService, "replenishRate", 50);
        ReflectionTestUtils.setField(rateLimitService, "burstCapacity", 100);
    }

    @Test
    void isAllowed_Allowed_ReturnsAllowedResponse() {
        List<String> result = List.of("1", "49", "0");
        when(redisTemplate.execute(eq(rateLimiterScript), anyList(), anyList()))
                .thenReturn(Flux.just(result));

        StepVerifier.create(rateLimitService.isAllowed("client-1"))
                .expectNextMatches(RateLimitResponse::allowed)
                .verifyComplete();
    }

    @Test
    void isAllowed_Denied_ReturnsDeniedResponse() {
        List<String> result = List.of("0", "0", "60");
        when(redisTemplate.execute(eq(rateLimiterScript), anyList(), anyList()))
                .thenReturn(Flux.just(result));

        StepVerifier.create(rateLimitService.isAllowed("client-1"))
                .expectNextMatches(r -> !r.allowed() && r.retryAfter() == 60)
                .verifyComplete();
    }

    @Test
    void isAllowed_EmptyResult_ReturnsAllowedWithDefault() {
        when(redisTemplate.execute(eq(rateLimiterScript), anyList(), anyList()))
                .thenReturn(Flux.empty());

        StepVerifier.create(rateLimitService.isAllowed("client-1"))
                .expectNextMatches(RateLimitResponse::allowed)
                .verifyComplete();
    }

    @Test
    void isAllowed_Error_ReturnsAllowedWithDefault() {
        when(redisTemplate.execute(eq(rateLimiterScript), anyList(), anyList()))
                .thenReturn(Flux.error(new RuntimeException("Redis down")));

        StepVerifier.create(rateLimitService.isAllowed("client-1"))
                .expectNextMatches(RateLimitResponse::allowed)
                .verifyComplete();
    }

    @Test
    void getRemainingRequests_KeyExists_ReturnsValue() {
        when(redisTemplate.hasKey("rate_limit:client-1:tokens")).thenReturn(Mono.just(true));
        when(redisTemplate.opsForValue()).thenReturn(mock(org.springframework.data.redis.core.ReactiveValueOperations.class));
        when(redisTemplate.opsForValue().get("rate_limit:client-1:tokens")).thenReturn(Mono.just("30"));

        StepVerifier.create(rateLimitService.getRemainingRequests("client-1"))
                .expectNext(30L)
                .verifyComplete();
    }

    @Test
    void getRemainingRequests_KeyNotExists_ReturnsBurstCapacity() {
        when(redisTemplate.hasKey("rate_limit:client-1:tokens")).thenReturn(Mono.just(false));

        StepVerifier.create(rateLimitService.getRemainingRequests("client-1"))
                .expectNext(100L)
                .verifyComplete();
    }

    @Test
    void getRemainingRequests_Error_ReturnsDefault() {
        when(redisTemplate.hasKey("rate_limit:client-1:tokens"))
                .thenReturn(Mono.error(new RuntimeException("Redis error")));

        StepVerifier.create(rateLimitService.getRemainingRequests("client-1"))
                .expectNext(100L)
                .verifyComplete();
    }

    @Test
    void getRetryAfter_Allowed_ReturnsZero() {
        List<String> result = List.of("1", "49", "0");
        when(redisTemplate.execute(eq(rateLimiterScript), anyList(), anyList()))
                .thenReturn(Flux.just(result));

        StepVerifier.create(rateLimitService.getRetryAfter("client-1"))
                .expectNext(0L)
                .verifyComplete();
    }

    @Test
    void getRetryAfter_Denied_ReturnsRetryAfter() {
        List<String> result = List.of("0", "0", "30");
        when(redisTemplate.execute(eq(rateLimiterScript), anyList(), anyList()))
                .thenReturn(Flux.just(result));

        StepVerifier.create(rateLimitService.getRetryAfter("client-1"))
                .expectNext(30L)
                .verifyComplete();
    }

    @Test
    void getRateLimitStatus_KeysExist_ReturnsStatus() {
        when(redisTemplate.opsForValue()).thenReturn(mock(org.springframework.data.redis.core.ReactiveValueOperations.class));
        when(redisTemplate.opsForValue().multiGet(anyList())).thenReturn(Mono.just(List.of("25", "1234567890")));

        StepVerifier.create(rateLimitService.getRateLimitStatus("client-1"))
                .expectNextMatches(status -> status.remaining() == 25 && status.clientKey().equals("client-1"))
                .verifyComplete();
    }

    @Test
    void getRateLimitStatus_KeysEmpty_ReturnsDefault() {
        when(redisTemplate.opsForValue()).thenReturn(mock(org.springframework.data.redis.core.ReactiveValueOperations.class));
        when(redisTemplate.opsForValue().multiGet(anyList())).thenReturn(Mono.just(Collections.emptyList()));

        StepVerifier.create(rateLimitService.getRateLimitStatus("client-1"))
                .expectNextMatches(status -> status.remaining() == 100 && !status.isLimited())
                .verifyComplete();
    }

    @Test
    void getRateLimitStatus_Error_ReturnsDefault() {
        when(redisTemplate.opsForValue()).thenReturn(mock(org.springframework.data.redis.core.ReactiveValueOperations.class));
        when(redisTemplate.opsForValue().multiGet(anyList()))
                .thenReturn(Mono.error(new RuntimeException("Redis error")));

        StepVerifier.create(rateLimitService.getRateLimitStatus("client-1"))
                .expectNextMatches(status -> status.remaining() == 100 && !status.isLimited())
                .verifyComplete();
    }

    @Test
    void incrementRequestCount_IncrementsAndSetsExpiry() {
        when(redisTemplate.opsForValue()).thenReturn(mock(org.springframework.data.redis.core.ReactiveValueOperations.class));
        when(redisTemplate.opsForValue().increment("rate_limit:client-1:count")).thenReturn(Mono.just(1L));
        when(redisTemplate.expire(anyString(), any())).thenReturn(Mono.just(true));

        StepVerifier.create(rateLimitService.incrementRequestCount("client-1"))
                .expectNext(1L)
                .verifyComplete();
    }

    @Test
    void incrementRequestCount_Error_ReturnsZero() {
        when(redisTemplate.opsForValue()).thenReturn(mock(org.springframework.data.redis.core.ReactiveValueOperations.class));
        when(redisTemplate.opsForValue().increment("rate_limit:client-1:count"))
                .thenReturn(Mono.error(new RuntimeException("Redis error")));

        StepVerifier.create(rateLimitService.incrementRequestCount("client-1"))
                .expectNext(0L)
                .verifyComplete();
    }
}
