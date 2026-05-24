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
class AuthenticationPreFilterTest {

    private AuthenticationPreFilter filter;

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
        filter = new AuthenticationPreFilter();
    }

    private void mockPath(String path) {
        RequestPath requestPath = mock(RequestPath.class);
        when(requestPath.value()).thenReturn(path);
        when(request.getPath()).thenReturn(requestPath);
    }

    private void mockClientIp() {
        when(request.getRemoteAddress()).thenReturn(new InetSocketAddress("127.0.0.1", 8080));
        when(headers.getFirst("X-Forwarded-For")).thenReturn(null);
        when(headers.getFirst("X-Real-IP")).thenReturn(null);
    }

    private void mockMutate() {
        when(request.mutate()).thenReturn(mock(ServerHttpRequest.Builder.class, RETURNS_SELF));
        when(exchange.mutate()).thenReturn(mock(ServerWebExchange.Builder.class, RETURNS_SELF));
    }

    private void stubBuilderHeaders() {
        ServerHttpRequest.Builder builder = mock(ServerHttpRequest.Builder.class, RETURNS_SELF);
        when(request.mutate()).thenReturn(builder);
        when(builder.header("X-Authenticated-User", "true")).thenReturn(builder);
        when(builder.header("X-Auth-Token-Provided", "true")).thenReturn(builder);
        when(builder.header("X-Client-IP", "127.0.0.1")).thenReturn(builder);
        when(builder.header(eq("X-Request-Timestamp"), anyString())).thenReturn(builder);
        when(exchange.mutate()).thenReturn(mock(ServerWebExchange.Builder.class, RETURNS_SELF));
    }

    @Test
    void filter_OpenEndpoint_AllowsWithoutAuth() {
        when(exchange.getRequest()).thenReturn(request);
        mockPath("/api/v1/auth/login");
        when(request.getMethod()).thenReturn(HttpMethod.POST);
        when(request.getHeaders()).thenReturn(headers);
        mockClientIp();

        Mono<Void> result = filter.filter(exchange, chain -> Mono.empty());
        StepVerifier.create(result).verifyComplete();
    }

    @Test
    void filter_MissingAuthHeader_ReturnsUnauthorized() {
        when(exchange.getRequest()).thenReturn(request);
        mockPath("/api/v1/users/me");
        when(request.getMethod()).thenReturn(HttpMethod.GET);
        when(request.getHeaders()).thenReturn(headers);
        mockClientIp();
        when(headers.getFirst("Authorization")).thenReturn(null);

        when(exchange.getResponse()).thenReturn(response);
        when(response.getHeaders()).thenReturn(new HttpHeaders());
        when(response.setStatusCode(any())).thenReturn(true);
        when(response.bufferFactory()).thenReturn(new org.springframework.core.io.buffer.DefaultDataBufferFactory());
        when(response.writeWith(any())).thenReturn(Mono.empty());

        StepVerifier.create(filter.filter(exchange, chain -> Mono.empty()))
                .verifyComplete();

        verify(response).setStatusCode(org.springframework.http.HttpStatus.UNAUTHORIZED);
    }

    @Test
    void filter_InvalidAuthHeaderPrefix_ReturnsUnauthorized() {
        when(exchange.getRequest()).thenReturn(request);
        mockPath("/api/v1/users/me");
        when(request.getMethod()).thenReturn(HttpMethod.GET);
        when(request.getHeaders()).thenReturn(headers);
        mockClientIp();
        when(headers.getFirst("Authorization")).thenReturn("Basic dXNlcjpwYXNz");

        when(exchange.getResponse()).thenReturn(response);
        when(response.getHeaders()).thenReturn(new HttpHeaders());
        when(response.setStatusCode(any())).thenReturn(true);
        when(response.bufferFactory()).thenReturn(new org.springframework.core.io.buffer.DefaultDataBufferFactory());
        when(response.writeWith(any())).thenReturn(Mono.empty());

        StepVerifier.create(filter.filter(exchange, chain -> Mono.empty()))
                .verifyComplete();

        verify(response).setStatusCode(org.springframework.http.HttpStatus.UNAUTHORIZED);
    }

    @Test
    void filter_EmptyBearerToken_ReturnsUnauthorized() {
        when(exchange.getRequest()).thenReturn(request);
        mockPath("/api/v1/users/me");
        when(request.getMethod()).thenReturn(HttpMethod.GET);
        when(request.getHeaders()).thenReturn(headers);
        mockClientIp();
        when(headers.getFirst("Authorization")).thenReturn("Bearer ");

        when(exchange.getResponse()).thenReturn(response);
        when(response.getHeaders()).thenReturn(new HttpHeaders());
        when(response.setStatusCode(any())).thenReturn(true);
        when(response.bufferFactory()).thenReturn(new org.springframework.core.io.buffer.DefaultDataBufferFactory());
        when(response.writeWith(any())).thenReturn(Mono.empty());

        StepVerifier.create(filter.filter(exchange, chain -> Mono.empty()))
                .verifyComplete();

        verify(response).setStatusCode(org.springframework.http.HttpStatus.UNAUTHORIZED);
    }

    @Test
    void filter_ValidBearerToken_PassesWithHeaders() {
        when(exchange.getRequest()).thenReturn(request);
        mockPath("/api/v1/users/me");
        when(request.getMethod()).thenReturn(HttpMethod.GET);
        when(request.getHeaders()).thenReturn(headers);
        mockClientIp();
        when(headers.getFirst("Authorization")).thenReturn("Bearer valid.jwt.token");

        stubBuilderHeaders();

        StepVerifier.create(filter.filter(exchange, chain -> Mono.empty()))
                .verifyComplete();
    }

    @Test
    void filter_ActuatorHealthEndpoint_AllowsWithoutAuth() {
        when(exchange.getRequest()).thenReturn(request);
        mockPath("/actuator/health");
        when(request.getMethod()).thenReturn(HttpMethod.GET);
        when(request.getHeaders()).thenReturn(headers);
        mockClientIp();

        StepVerifier.create(filter.filter(exchange, chain -> Mono.empty()))
                .verifyComplete();
    }

    @Test
    void filter_ActuatorInfoPrefix_AllowsWithoutAuth() {
        when(exchange.getRequest()).thenReturn(request);
        mockPath("/actuator/info/details");
        when(request.getMethod()).thenReturn(HttpMethod.GET);
        when(request.getHeaders()).thenReturn(headers);
        mockClientIp();

        StepVerifier.create(filter.filter(exchange, chain -> Mono.empty()))
                .verifyComplete();
    }

    @Test
    void filter_FallbackEndpoint_AllowsWithoutAuth() {
        when(exchange.getRequest()).thenReturn(request);
        mockPath("/fallback");
        when(request.getMethod()).thenReturn(HttpMethod.GET);
        when(request.getHeaders()).thenReturn(headers);
        mockClientIp();

        StepVerifier.create(filter.filter(exchange, chain -> Mono.empty()))
                .verifyComplete();
    }

    @Test
    void filter_HealthEndpoint_AllowsWithoutAuth() {
        when(exchange.getRequest()).thenReturn(request);
        mockPath("/health");
        when(request.getMethod()).thenReturn(HttpMethod.GET);
        when(request.getHeaders()).thenReturn(headers);
        mockClientIp();

        StepVerifier.create(filter.filter(exchange, chain -> Mono.empty()))
                .verifyComplete();
    }

    @Test
    void filter_ClientIpFromXForwardedFor_ExtractsCorrectly() {
        when(exchange.getRequest()).thenReturn(request);
        mockPath("/api/v1/auth/login");
        when(request.getMethod()).thenReturn(HttpMethod.POST);
        when(request.getHeaders()).thenReturn(headers);
        when(headers.getFirst("X-Forwarded-For")).thenReturn("192.168.1.1, 10.0.0.1");
        when(headers.getFirst("X-Real-IP")).thenReturn(null);
        when(request.getRemoteAddress()).thenReturn(null);

        StepVerifier.create(filter.filter(exchange, chain -> Mono.empty()))
                .verifyComplete();
    }
}
