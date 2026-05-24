package com.vigilant.api_gateway.filter;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.RequestPath;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.http.server.reactive.ServerHttpResponse;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;
import reactor.test.StepVerifier;

import java.net.InetSocketAddress;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class RequestLoggingFilterTest {

    private RequestLoggingFilter filter;

    @Mock
    private ServerWebExchange exchange;

    @Mock
    private ServerHttpRequest request;

    @Mock
    private ServerHttpResponse response;

    @Mock
    private HttpHeaders headers;

    @BeforeEach
    void setUp() {
        filter = new RequestLoggingFilter();
    }

    private void mockPath(String path) {
        RequestPath requestPath = mock(RequestPath.class);
        when(requestPath.value()).thenReturn(path);
        when(request.getPath()).thenReturn(requestPath);
    }

    private void mockMutate() {
        ServerHttpRequest.Builder requestBuilder = mock(ServerHttpRequest.Builder.class, RETURNS_SELF);
        ServerWebExchange.Builder exchangeBuilder = mock(ServerWebExchange.Builder.class, RETURNS_SELF);
        when(request.mutate()).thenReturn(requestBuilder);
        when(requestBuilder.build()).thenReturn(request);
        when(exchange.mutate()).thenReturn(exchangeBuilder);
        when(exchangeBuilder.build()).thenReturn(exchange);
    }

    @Test
    void filter_LogsRequestAndResponse_Success() {
        when(exchange.getRequest()).thenReturn(request);
        when(exchange.getResponse()).thenReturn(response);
        mockPath("/api/v1/test");
        when(request.getMethod()).thenReturn(HttpMethod.GET);
        when(request.getHeaders()).thenReturn(headers);
        when(headers.getFirst("X-Request-Id")).thenReturn(null);
        when(headers.getFirst("User-Agent")).thenReturn("test-agent");
        when(headers.getFirst("X-Forwarded-For")).thenReturn(null);
        when(headers.getFirst("X-Real-IP")).thenReturn(null);
        when(request.getRemoteAddress()).thenReturn(new InetSocketAddress("192.168.1.1", 8080));

        mockMutate();
        when(response.getStatusCode()).thenReturn(HttpStatus.OK);

        StepVerifier.create(filter.filter(exchange, chain -> Mono.empty()))
                .verifyComplete();
    }

    @Test
    void filter_LogsWithProvidedRequestId() {
        when(exchange.getRequest()).thenReturn(request);
        when(exchange.getResponse()).thenReturn(response);
        mockPath("/api/v1/test");
        when(request.getMethod()).thenReturn(HttpMethod.POST);
        when(request.getHeaders()).thenReturn(headers);
        when(headers.getFirst("X-Request-Id")).thenReturn("custom-id-123");
        when(headers.getFirst("User-Agent")).thenReturn(null);
        when(headers.getFirst("X-Forwarded-For")).thenReturn(null);
        when(headers.getFirst("X-Real-IP")).thenReturn(null);
        when(request.getRemoteAddress()).thenReturn(new InetSocketAddress("10.0.0.1", 8080));

        mockMutate();
        when(response.getStatusCode()).thenReturn(HttpStatus.OK);

        StepVerifier.create(filter.filter(exchange, chain -> Mono.empty()))
                .verifyComplete();
    }

    @Test
    void filter_LogsError_OnException() {
        when(exchange.getRequest()).thenReturn(request);
        when(exchange.getResponse()).thenReturn(response);
        mockPath("/api/v1/error");
        when(request.getMethod()).thenReturn(HttpMethod.GET);
        when(request.getHeaders()).thenReturn(headers);
        when(headers.getFirst("X-Request-Id")).thenReturn(null);
        when(headers.getFirst("User-Agent")).thenReturn("agent");
        when(headers.getFirst("X-Forwarded-For")).thenReturn(null);
        when(headers.getFirst("X-Real-IP")).thenReturn(null);
        when(request.getRemoteAddress()).thenReturn(new InetSocketAddress("10.0.0.1", 8080));

        mockMutate();

        StepVerifier.create(filter.filter(exchange, chain -> Mono.error(new RuntimeException("Test error"))))
                .expectError(RuntimeException.class)
                .verify();
    }

    @Test
    void filter_LogsErrorResponse_When4xxStatusCode() {
        when(exchange.getRequest()).thenReturn(request);
        when(exchange.getResponse()).thenReturn(response);
        mockPath("/api/v1/notfound");
        when(request.getMethod()).thenReturn(HttpMethod.GET);
        when(request.getHeaders()).thenReturn(headers);
        when(headers.getFirst("X-Request-Id")).thenReturn(null);
        when(headers.getFirst("User-Agent")).thenReturn("agent");
        when(headers.getFirst("X-Forwarded-For")).thenReturn(null);
        when(headers.getFirst("X-Real-IP")).thenReturn(null);
        when(request.getRemoteAddress()).thenReturn(new InetSocketAddress("10.0.0.1", 8080));

        mockMutate();
        when(response.getStatusCode()).thenReturn(HttpStatus.BAD_REQUEST);

        StepVerifier.create(filter.filter(exchange, chain -> Mono.empty()))
                .verifyComplete();
    }

    @Test
    void filter_LogsSlowRequest() {
        when(exchange.getRequest()).thenReturn(request);
        when(exchange.getResponse()).thenReturn(response);
        mockPath("/api/v1/test");
        when(request.getMethod()).thenReturn(HttpMethod.GET);
        when(request.getHeaders()).thenReturn(headers);
        when(headers.getFirst("X-Request-Id")).thenReturn(null);
        when(headers.getFirst("User-Agent")).thenReturn(null);
        when(headers.getFirst("X-Forwarded-For")).thenReturn(null);
        when(headers.getFirst("X-Real-IP")).thenReturn(null);
        when(request.getRemoteAddress()).thenReturn(new InetSocketAddress("10.0.0.1", 8080));

        mockMutate();
        when(response.getStatusCode()).thenReturn(HttpStatus.OK);

        StepVerifier.create(filter.filter(exchange, chain -> Mono.delay(java.time.Duration.ofMillis(1100)).then()))
                .verifyComplete();
    }

    @Test
    void filter_ExtractsClientIpFromForwardedFor() {
        when(exchange.getRequest()).thenReturn(request);
        when(exchange.getResponse()).thenReturn(response);
        mockPath("/api/v1/test");
        when(request.getMethod()).thenReturn(HttpMethod.GET);
        when(request.getHeaders()).thenReturn(headers);
        when(headers.getFirst("X-Request-Id")).thenReturn(null);
        when(headers.getFirst("User-Agent")).thenReturn(null);
        when(headers.getFirst("X-Forwarded-For")).thenReturn("192.168.0.1, 10.0.0.1");
        when(headers.getFirst("X-Real-IP")).thenReturn(null);

        mockMutate();
        when(response.getStatusCode()).thenReturn(HttpStatus.OK);

        StepVerifier.create(filter.filter(exchange, chain -> Mono.empty()))
                .verifyComplete();
    }

    @Test
    void filter_ExtractsClientIpFromRealIp() {
        when(exchange.getRequest()).thenReturn(request);
        when(exchange.getResponse()).thenReturn(response);
        mockPath("/api/v1/test");
        when(request.getMethod()).thenReturn(HttpMethod.GET);
        when(request.getHeaders()).thenReturn(headers);
        when(headers.getFirst("X-Request-Id")).thenReturn(null);
        when(headers.getFirst("User-Agent")).thenReturn(null);
        when(headers.getFirst("X-Forwarded-For")).thenReturn(null);
        when(headers.getFirst("X-Real-IP")).thenReturn("172.16.0.1");

        mockMutate();
        when(response.getStatusCode()).thenReturn(HttpStatus.OK);

        StepVerifier.create(filter.filter(exchange, chain -> Mono.empty()))
                .verifyComplete();
    }

    @Test
    void filter_HandlesNullRemoteAddress() {
        when(exchange.getRequest()).thenReturn(request);
        when(exchange.getResponse()).thenReturn(response);
        mockPath("/api/v1/test");
        when(request.getMethod()).thenReturn(HttpMethod.GET);
        when(request.getHeaders()).thenReturn(headers);
        when(headers.getFirst("X-Request-Id")).thenReturn(null);
        when(headers.getFirst("User-Agent")).thenReturn(null);
        when(headers.getFirst("X-Forwarded-For")).thenReturn(null);
        when(headers.getFirst("X-Real-IP")).thenReturn(null);
        when(request.getRemoteAddress()).thenReturn(null);

        mockMutate();
        when(response.getStatusCode()).thenReturn(HttpStatus.OK);

        StepVerifier.create(filter.filter(exchange, chain -> Mono.empty()))
                .verifyComplete();
    }

    @Test
    void getOrder_ReturnsLowestPrecedence() {
        org.assertj.core.api.Assertions.assertThat(filter.getOrder()).isEqualTo(org.springframework.core.Ordered.LOWEST_PRECEDENCE);
    }
}
