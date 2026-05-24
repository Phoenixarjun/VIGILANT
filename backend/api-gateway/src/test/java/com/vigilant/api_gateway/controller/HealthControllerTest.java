package com.vigilant.api_gateway.controller;

import com.vigilant.api_gateway.config.TestRedisScriptConfig;
import com.vigilant.api_gateway.filter.MetricsFilter;
import com.vigilant.api_gateway.service.impl.RateLimitServiceImpl;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webflux.test.autoconfigure.WebFluxTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.redis.connection.ReactiveRedisConnection;
import org.springframework.data.redis.connection.ReactiveRedisConnectionFactory;
import org.springframework.data.redis.core.ReactiveStringRedisTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.reactive.server.WebTestClient;
import reactor.core.publisher.Mono;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@WebFluxTest(controllers = HealthController.class)
@Import(TestRedisScriptConfig.class)
class HealthControllerTest {

    @Autowired
    private WebTestClient webTestClient;

    @MockitoBean
    private ReactiveStringRedisTemplate redisTemplate;

    @MockitoBean
    @SuppressWarnings("unused")
    private MetricsFilter metricsFilter;

    @MockitoBean
    @SuppressWarnings("unused")
    private RateLimitServiceImpl rateLimitServiceImpl;

    @Test
    void gatewayHealth_ReturnsOk() {
        webTestClient.get().uri("/actuator/health/gateway")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.status").isEqualTo("UP")
                .jsonPath("$.application").isEqualTo("api-gateway")
                .jsonPath("$.description").isEqualTo("VIGILANT API Gateway - High-Performance Fraud Detection System");
    }

    @Test
    void info_ReturnsApplicationInfo() {
        webTestClient.get().uri("/actuator/info")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.application.name").isEqualTo("api-gateway")
                .jsonPath("$.application.description").isEqualTo("VIGILANT API Gateway");
    }

    @Test
    void gatewayMetrics_ReturnsJvmMetrics() {
        webTestClient.get().uri("/actuator/metrics/gateway")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.application").isEqualTo("api-gateway")
                .jsonPath("$.jvm.memory").exists()
                .jsonPath("$.jvm.processors").exists()
                .jsonPath("$.threads").exists();
    }

    @Test
    void health_RedisUp_ReturnsUp() {
        ReactiveRedisConnectionFactory factory = mock(ReactiveRedisConnectionFactory.class);
        ReactiveRedisConnection connection = mock(ReactiveRedisConnection.class);
        when(redisTemplate.getConnectionFactory()).thenReturn(factory);
        when(factory.getReactiveConnection()).thenReturn(connection);
        when(connection.ping()).thenReturn(Mono.just("PONG"));

        webTestClient.get().uri("/actuator/health")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.status").isEqualTo("UP")
                .jsonPath("$.components.redis").isEqualTo("UP");
    }

    @Test
    void health_RedisDown_ReturnsDown() {
        ReactiveRedisConnectionFactory factory = mock(ReactiveRedisConnectionFactory.class);
        ReactiveRedisConnection connection = mock(ReactiveRedisConnection.class);
        when(redisTemplate.getConnectionFactory()).thenReturn(factory);
        when(factory.getReactiveConnection()).thenReturn(connection);
        when(connection.ping()).thenReturn(Mono.error(new RuntimeException("Redis connection refused")));

        webTestClient.get().uri("/actuator/health")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.status").isEqualTo("DOWN")
                .jsonPath("$.components.redis").isEqualTo("DOWN");
    }

    @Test
    void redisHealth_Up_ReturnsUp() {
        ReactiveRedisConnectionFactory factory = mock(ReactiveRedisConnectionFactory.class);
        ReactiveRedisConnection connection = mock(ReactiveRedisConnection.class);
        when(redisTemplate.getConnectionFactory()).thenReturn(factory);
        when(factory.getReactiveConnection()).thenReturn(connection);
        when(connection.ping()).thenReturn(Mono.just("PONG"));

        webTestClient.get().uri("/actuator/health/redis")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.status").isEqualTo("UP")
                .jsonPath("$.component").isEqualTo("Redis");
    }

    @Test
    void redisHealth_Down_ReturnsDown() {
        ReactiveRedisConnectionFactory factory = mock(ReactiveRedisConnectionFactory.class);
        ReactiveRedisConnection connection = mock(ReactiveRedisConnection.class);
        when(redisTemplate.getConnectionFactory()).thenReturn(factory);
        when(factory.getReactiveConnection()).thenReturn(connection);
        when(connection.ping()).thenReturn(Mono.error(new RuntimeException("Timeout")));

        webTestClient.get().uri("/actuator/health/redis")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.status").isEqualTo("DOWN")
                .jsonPath("$.component").isEqualTo("Redis");
    }

    @Test
    void status_RedisUp_ReturnsOperational() {
        ReactiveRedisConnectionFactory factory = mock(ReactiveRedisConnectionFactory.class);
        ReactiveRedisConnection connection = mock(ReactiveRedisConnection.class);
        when(redisTemplate.getConnectionFactory()).thenReturn(factory);
        when(factory.getReactiveConnection()).thenReturn(connection);
        when(connection.ping()).thenReturn(Mono.just("PONG"));

        webTestClient.get().uri("/actuator/status")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.status").isEqualTo("OPERATIONAL")
                .jsonPath("$.components.redis.status").isEqualTo("UP");
    }

    @Test
    void status_RedisDown_ReturnsDegraded() {
        ReactiveRedisConnectionFactory factory = mock(ReactiveRedisConnectionFactory.class);
        ReactiveRedisConnection connection = mock(ReactiveRedisConnection.class);
        when(redisTemplate.getConnectionFactory()).thenReturn(factory);
        when(factory.getReactiveConnection()).thenReturn(connection);
        when(connection.ping()).thenReturn(Mono.error(new RuntimeException("Redis down")));

        webTestClient.get().uri("/actuator/status")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.status").isEqualTo("DEGRADED")
                .jsonPath("$.components.redis.status").isEqualTo("DOWN");
    }
}
