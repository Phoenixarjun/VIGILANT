package com.vigilant.api_gateway.service.impl;

import com.vigilant.api_gateway.service.RateLimitService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.ReactiveStringRedisTemplate;
import org.springframework.data.redis.core.script.RedisScript;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Mono;

import java.time.Duration;
import java.time.Instant;
import java.util.Collections;
import java.util.List;

@Service
@RequiredArgsConstructor
@Slf4j
public class RateLimitServiceImpl implements RateLimitService {

    private final ReactiveStringRedisTemplate redisTemplate;
    private final RedisScript<List> rateLimiterScript;

    @Value("${spring.cloud.gateway.routes.filters.args[0].redis-rate-limiter.replenishRate:50}")
    private int replenishRate;

    @Value("${spring.cloud.gateway.routes.filters.args[0].redis-rate-limiter.burstCapacity:100}")
    private int burstCapacity;

    private static final String RATE_LIMIT_PREFIX = "rate_limit:";
    private static final Duration TTL = Duration.ofSeconds(120);

    @Override
    public Mono<RateLimitResponse> isAllowed(String clientKey) {
        String key = RATE_LIMIT_PREFIX + clientKey;
        long now = Instant.now().getEpochSecond();

        List<String> keys = Collections.singletonList(key);
        List<String> args = List.of(
            "1",
            String.valueOf(replenishRate),
            String.valueOf(burstCapacity),
            String.valueOf(now),
            "1"
        );

        return redisTemplate.execute(rateLimiterScript, keys, args)
            .singleOrEmpty()
            .map(result -> {
                if (result == null || result.isEmpty()) {
                    log.warn("Rate limiter script returned empty result for key: {}", clientKey);
                    return RateLimitResponse.allowed(burstCapacity - 1);
                }
                
                int allowed = Integer.parseInt(result.get(0).toString());
                long remaining = Long.parseLong(result.get(1).toString());
                long retryAfter = Long.parseLong(result.get(2).toString());

                if (allowed == 1) {
                    log.debug("Rate limit allowed for client: {}. Remaining: {}", clientKey, remaining);
                    return RateLimitResponse.allowed(remaining);
                } else {
                    log.warn("Rate limit exceeded for client: {}. Retry after: {}s", clientKey, retryAfter);
                    return RateLimitResponse.denied(retryAfter);
                }
            })
            .defaultIfEmpty(RateLimitResponse.allowed(burstCapacity))
            .doOnError(error -> {
                log.error("Error checking rate limit for client: {}", clientKey, error);
            })
            .onErrorReturn(RateLimitResponse.allowed(burstCapacity));
    }

    @Override
    public Mono<Long> getRemainingRequests(String clientKey) {
        String tokenKey = RATE_LIMIT_PREFIX + clientKey + ":tokens";
        
        return redisTemplate.hasKey(tokenKey)
            .flatMap(exists -> {
                if (exists) {
                    return redisTemplate.opsForValue().get(tokenKey)
                        .map(Long::parseLong)
                        .defaultIfEmpty((long) burstCapacity);
                }
                return Mono.just((long) burstCapacity);
            })
            .doOnError(error -> 
                log.error("Error getting remaining requests for client: {}", clientKey, error))
            .onErrorReturn((long) burstCapacity);
    }

    @Override
    public Mono<Long> getRetryAfter(String clientKey) {
        return isAllowed(clientKey)
            .map(response -> response.allowed() ? 0L : response.retryAfter())
            .doOnError(error -> 
                log.error("Error getting retry after for client: {}", clientKey, error))
            .onErrorReturn(0L);
    }

    @Override
    public Mono<RateLimitStatus> getRateLimitStatus(String clientKey) {
        String tokenKey = RATE_LIMIT_PREFIX + clientKey + ":tokens";
        String timestampKey = RATE_LIMIT_PREFIX + clientKey + ":timestamp";

        return redisTemplate.opsForValue().multiGet(List.of(tokenKey, timestampKey))
            .flatMap(values -> {
                if (values == null || values.isEmpty()) {
                    return Mono.just(new RateLimitStatus(
                        clientKey,
                        burstCapacity,
                        burstCapacity,
                        Instant.now().plus(TTL).getEpochSecond(),
                        false
                    ));
                }

                long remaining = values.get(0) != null ? Long.parseLong(values.get(0)) : burstCapacity;
                long timestamp = values.get(1) != null ? Long.parseLong(values.get(1)) : 0;
                
                long resetTime = timestamp + TTL.getSeconds();
                boolean isLimited = remaining <= 0;

                return Mono.just(new RateLimitStatus(
                    clientKey,
                    remaining,
                    burstCapacity,
                    resetTime,
                    isLimited
                ));
            })
            .doOnError(error -> 
                log.error("Error getting rate limit status for client: {}", clientKey, error))
            .onErrorReturn(new RateLimitStatus(
                clientKey,
                burstCapacity,
                burstCapacity,
                Instant.now().plus(TTL).getEpochSecond(),
                false
            ));
    }

    public Mono<Long> incrementRequestCount(String clientKey) {
        String counterKey = RATE_LIMIT_PREFIX + clientKey + ":count";
        
        return redisTemplate.opsForValue().increment(counterKey)
            .flatMap(count -> {
                if (count == 1) {
                    return redisTemplate.expire(counterKey, Duration.ofMinutes(1))
                        .thenReturn(count);
                }
                return Mono.just(count);
            })
            .doOnError(error -> 
                log.error("Error incrementing request count for client: {}", clientKey, error))
            .onErrorReturn(0L);
    }
}
