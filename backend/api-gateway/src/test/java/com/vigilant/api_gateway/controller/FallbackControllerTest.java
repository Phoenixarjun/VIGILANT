package com.vigilant.api_gateway.controller;

import com.vigilant.api_gateway.config.TestRedisScriptConfig;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webflux.test.autoconfigure.WebFluxTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.redis.core.ReactiveStringRedisTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.reactive.server.WebTestClient;
import com.vigilant.api_gateway.filter.MetricsFilter;
import com.vigilant.api_gateway.service.impl.RateLimitServiceImpl;

@WebFluxTest(controllers = FallbackController.class)
@Import(TestRedisScriptConfig.class)
class FallbackControllerTest {

    @Autowired
    private WebTestClient webTestClient;

    @MockitoBean
    @SuppressWarnings("unused")
    private ReactiveStringRedisTemplate redisTemplate;

    @MockitoBean
    @SuppressWarnings("unused")
    private MetricsFilter metricsFilter;

    @MockitoBean
    @SuppressWarnings("unused")
    private RateLimitServiceImpl rateLimitServiceImpl;

    @Test
    void authFallback_ReturnsServiceUnavailable() {
        webTestClient.get().uri("/fallback/auth")
                .exchange()
                .expectStatus().isEqualTo(503)
                .expectBody()
                .jsonPath("$.status").isEqualTo(503)
                .jsonPath("$.service").isEqualTo("auth-service")
                .jsonPath("$.message").isEqualTo("Auth service is temporarily unavailable. Please try again later.");
    }

    @Test
    void usersFallback_ReturnsServiceUnavailable() {
        webTestClient.get().uri("/fallback/users")
                .exchange()
                .expectStatus().isEqualTo(503)
                .expectBody()
                .jsonPath("$.status").isEqualTo(503)
                .jsonPath("$.service").isEqualTo("user-service");
    }

    @Test
    void alertsFallback_ReturnsServiceUnavailable() {
        webTestClient.get().uri("/fallback/alerts")
                .exchange()
                .expectStatus().isEqualTo(503)
                .expectBody()
                .jsonPath("$.service").isEqualTo("alert-service");
    }

    @Test
    void auditFallback_ReturnsServiceUnavailable() {
        webTestClient.get().uri("/fallback/audit")
                .exchange()
                .expectStatus().isEqualTo(503)
                .expectBody()
                .jsonPath("$.service").isEqualTo("audit-service");
    }

    @Test
    void feedbackFallback_ReturnsServiceUnavailable() {
        webTestClient.get().uri("/fallback/feedback")
                .exchange()
                .expectStatus().isEqualTo(503)
                .expectBody()
                .jsonPath("$.service").isEqualTo("feedback-service");
    }

    @Test
    void streamsFallback_ReturnsServiceUnavailable() {
        webTestClient.get().uri("/fallback/streams")
                .exchange()
                .expectStatus().isEqualTo(503)
                .expectBody()
                .jsonPath("$.service").isEqualTo("stream-aggregator");
    }

    @Test
    void genericFallback_ReturnsServiceUnavailable() {
        webTestClient.get().uri("/fallback")
                .exchange()
                .expectStatus().isEqualTo(503)
                .expectBody()
                .jsonPath("$.service").isEqualTo("all-services")
                .jsonPath("$.error").isEqualTo("Service Unavailable");
    }

    @Test
    void healthCheck_ReturnsUp() {
        webTestClient.get().uri("/fallback/health")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.status").isEqualTo("UP")
                .jsonPath("$.services.auth-service").isEqualTo("FALLBACK")
                .jsonPath("$.services.alert-service").isEqualTo("FALLBACK");
    }
}
