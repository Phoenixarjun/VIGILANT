package com.vigilant.api_gateway.infrastructure;

import org.junit.jupiter.api.Test;
import org.springframework.cloud.gateway.filter.ratelimit.KeyResolver;
import org.springframework.cloud.gateway.filter.ratelimit.RedisRateLimiter;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.mock.web.server.MockServerWebExchange;
import reactor.test.StepVerifier;

import static org.junit.jupiter.api.Assertions.*;

class RedisRateLimiterConfigTest {

    private final RedisRateLimiterConfig config = new RedisRateLimiterConfig();

    @Test
    void redisRateLimiter_CreatesWithDefaultValues() {
        RedisRateLimiter rateLimiter = config.redisRateLimiter();
        assertNotNull(rateLimiter);
    }

    @Test
    void ipKeyResolver_ExtractsIpAddress() {
        KeyResolver resolver = config.ipKeyResolver();
        MockServerWebExchange exchange = MockServerWebExchange.from(
                MockServerHttpRequest.get("/test").remoteAddress(new java.net.InetSocketAddress("10.0.0.1", 8080))
        );

        resolver.resolve(exchange)
                .as(StepVerifier::create)
                .expectNext("10.0.0.1")
                .verifyComplete();
    }
}
