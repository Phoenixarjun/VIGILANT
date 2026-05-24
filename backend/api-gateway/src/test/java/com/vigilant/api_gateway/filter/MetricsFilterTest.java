package com.vigilant.api_gateway.filter;

import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.http.HttpMethod;
import org.springframework.http.server.RequestPath;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;
import reactor.test.StepVerifier;

import java.net.InetSocketAddress;

import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class MetricsFilterTest {

    private MetricsFilter filter;
    private MeterRegistry meterRegistry;

    @Mock
    private ServerWebExchange exchange;

    @Mock
    private ServerHttpRequest request;

    @Mock
    private org.springframework.http.HttpHeaders headers;

    @BeforeEach
    void setUp() {
        meterRegistry = new SimpleMeterRegistry();
        filter = new MetricsFilter(meterRegistry, "api-gateway");
    }

    private void mockPath(String path) {
        RequestPath requestPath = mock(RequestPath.class);
        when(requestPath.value()).thenReturn(path);
        when(request.getPath()).thenReturn(requestPath);
    }

    @Test
    void filter_RecordsSuccessMetrics() {
        when(exchange.getRequest()).thenReturn(request);
        mockPath("/api/v1/users/me");
        when(request.getMethod()).thenReturn(HttpMethod.GET);
        when(request.getHeaders()).thenReturn(headers);
        when(headers.getFirst("X-Forwarded-For")).thenReturn(null);
        when(headers.getFirst("X-Real-IP")).thenReturn(null);
        when(request.getRemoteAddress()).thenReturn(new InetSocketAddress("127.0.0.1", 8080));

        when(exchange.getResponse()).thenReturn(mock(org.springframework.http.server.reactive.ServerHttpResponse.class));

        StepVerifier.create(filter.filter(exchange, chain -> Mono.empty()))
                .verifyComplete();

        org.assertj.core.api.Assertions.assertThat(
                meterRegistry.get("gateway.requests.total").counter().count()
        ).isPositive();
    }

    @Test
    void filter_RecordsErrorMetrics() {
        when(exchange.getRequest()).thenReturn(request);
        mockPath("/api/v1/users/me");
        when(request.getMethod()).thenReturn(HttpMethod.GET);
        when(request.getHeaders()).thenReturn(headers);
        when(headers.getFirst("X-Forwarded-For")).thenReturn(null);
        when(headers.getFirst("X-Real-IP")).thenReturn(null);
        when(request.getRemoteAddress()).thenReturn(new InetSocketAddress("127.0.0.1", 8080));

        StepVerifier.create(filter.filter(exchange, chain -> Mono.error(new RuntimeException("Connection refused"))))
                .expectError(RuntimeException.class)
                .verify();

        org.assertj.core.api.Assertions.assertThat(
                meterRegistry.get("gateway.errors.total").counter().count()
        ).isPositive();
    }

    @Test
    void filter_RecordsRateLimitErrorWhen429() {
        when(exchange.getRequest()).thenReturn(request);
        mockPath("/api/v1/users/me");
        when(request.getMethod()).thenReturn(HttpMethod.GET);
        when(request.getHeaders()).thenReturn(headers);
        when(headers.getFirst("X-Forwarded-For")).thenReturn(null);
        when(headers.getFirst("X-Real-IP")).thenReturn(null);
        when(request.getRemoteAddress()).thenReturn(new InetSocketAddress("127.0.0.1", 8080));

        StepVerifier.create(filter.filter(exchange, chain -> Mono.error(new RuntimeException("429 Too Many Requests"))))
                .expectError(RuntimeException.class)
                .verify();

        org.assertj.core.api.Assertions.assertThat(
                meterRegistry.get("gateway.ratelimit.exceeded").counter().count()
        ).isPositive();
    }

    @Test
    void filter_PathTemplate_ExtractsUserPattern() {
        when(exchange.getRequest()).thenReturn(request);
        mockPath("/api/v1/users/42");
        when(request.getMethod()).thenReturn(HttpMethod.GET);
        when(request.getHeaders()).thenReturn(headers);
        when(headers.getFirst("X-Forwarded-For")).thenReturn(null);
        when(headers.getFirst("X-Real-IP")).thenReturn(null);
        when(request.getRemoteAddress()).thenReturn(new InetSocketAddress("127.0.0.1", 8080));

        when(exchange.getResponse()).thenReturn(mock(org.springframework.http.server.reactive.ServerHttpResponse.class));

        StepVerifier.create(filter.filter(exchange, chain -> Mono.empty()))
                .verifyComplete();
    }

    @Test
    void filter_RecordsSlowRequest() {
        when(exchange.getRequest()).thenReturn(request);
        mockPath("/api/v1/users/me");
        when(request.getMethod()).thenReturn(HttpMethod.GET);
        when(request.getHeaders()).thenReturn(headers);
        when(headers.getFirst("X-Forwarded-For")).thenReturn(null);
        when(headers.getFirst("X-Real-IP")).thenReturn(null);
        when(request.getRemoteAddress()).thenReturn(new InetSocketAddress("127.0.0.1", 8080));

        when(exchange.getResponse()).thenReturn(mock(org.springframework.http.server.reactive.ServerHttpResponse.class));

        StepVerifier.create(filter.filter(exchange, chain -> Mono.delay(java.time.Duration.ofMillis(1100)).then()))
                .verifyComplete();

        org.assertj.core.api.Assertions.assertThat(
                meterRegistry.get("gateway.slow.requests").counter().count()
        ).isPositive();
    }

    @Test
    void filter_RecordsCancelledRequest() {
        when(exchange.getRequest()).thenReturn(request);
        mockPath("/api/v1/users/me");
        when(request.getMethod()).thenReturn(HttpMethod.GET);
        when(request.getHeaders()).thenReturn(headers);
        when(headers.getFirst("X-Forwarded-For")).thenReturn(null);
        when(headers.getFirst("X-Real-IP")).thenReturn(null);
        when(request.getRemoteAddress()).thenReturn(new InetSocketAddress("127.0.0.1", 8080));

        StepVerifier.create(filter.filter(exchange, chain -> Mono.never()))
                .thenCancel()
                .verify();

        org.assertj.core.api.Assertions.assertThat(
                meterRegistry.get("gateway.requests.cancelled").counter().count()
        ).isPositive();
    }

    @Test
    void filter_ExtractsClientIpFromForwardedFor() {
        when(exchange.getRequest()).thenReturn(request);
        mockPath("/api/v1/users/me");
        when(request.getMethod()).thenReturn(HttpMethod.GET);
        when(request.getHeaders()).thenReturn(headers);
        when(headers.getFirst("X-Forwarded-For")).thenReturn("192.168.0.1, 10.0.0.1");
        when(headers.getFirst("X-Real-IP")).thenReturn(null);

        when(exchange.getResponse()).thenReturn(mock(org.springframework.http.server.reactive.ServerHttpResponse.class));

        StepVerifier.create(filter.filter(exchange, chain -> Mono.empty()))
                .verifyComplete();

        org.assertj.core.api.Assertions.assertThat(
                meterRegistry.get("gateway.requests.by.client").tag("client_ip", "192.168.0.1").counter().count()
        ).isPositive();
    }

    @Test
    void filter_ExtractsClientIpFromRealIp() {
        when(exchange.getRequest()).thenReturn(request);
        mockPath("/api/v1/users/me");
        when(request.getMethod()).thenReturn(HttpMethod.GET);
        when(request.getHeaders()).thenReturn(headers);
        when(headers.getFirst("X-Forwarded-For")).thenReturn(null);
        when(headers.getFirst("X-Real-IP")).thenReturn("172.16.0.1");

        when(exchange.getResponse()).thenReturn(mock(org.springframework.http.server.reactive.ServerHttpResponse.class));

        StepVerifier.create(filter.filter(exchange, chain -> Mono.empty()))
                .verifyComplete();

        org.assertj.core.api.Assertions.assertThat(
                meterRegistry.get("gateway.requests.by.client").tag("client_ip", "172.16.0.1").counter().count()
        ).isPositive();
    }

    @Test
    void filter_HandlesNullRemoteAddress() {
        when(exchange.getRequest()).thenReturn(request);
        mockPath("/api/v1/users/me");
        when(request.getMethod()).thenReturn(HttpMethod.GET);
        when(request.getHeaders()).thenReturn(headers);
        when(headers.getFirst("X-Forwarded-For")).thenReturn(null);
        when(headers.getFirst("X-Real-IP")).thenReturn(null);
        when(request.getRemoteAddress()).thenReturn(null);

        when(exchange.getResponse()).thenReturn(mock(org.springframework.http.server.reactive.ServerHttpResponse.class));

        StepVerifier.create(filter.filter(exchange, chain -> Mono.empty()))
                .verifyComplete();

        org.assertj.core.api.Assertions.assertThat(
                meterRegistry.get("gateway.requests.by.client").tag("client_ip", "unknown").counter().count()
        ).isPositive();
    }

    @Test
    void getOrder_ReturnsCorrectOrder() {
        org.assertj.core.api.Assertions.assertThat(filter.getOrder()).isEqualTo(org.springframework.core.Ordered.HIGHEST_PRECEDENCE + 1);
    }
}
