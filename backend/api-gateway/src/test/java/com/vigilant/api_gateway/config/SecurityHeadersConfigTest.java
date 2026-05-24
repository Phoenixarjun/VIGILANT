package com.vigilant.api_gateway.config;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.mock.web.server.MockServerWebExchange;
import org.springframework.web.server.WebFilter;
import org.springframework.web.server.WebFilterChain;
import reactor.core.publisher.Mono;
import reactor.test.StepVerifier;

import static org.mockito.Mockito.*;

class SecurityHeadersConfigTest {

    private SecurityHeadersConfig config;

    @BeforeEach
    void setUp() {
        config = new SecurityHeadersConfig();
    }

    @Test
    void securityHeadersWebFilter_AddsSecurityHeaders() {
        WebFilter filter = config.securityHeadersWebFilter();
        MockServerWebExchange exchange = MockServerWebExchange.from(MockServerHttpRequest.get("/api/test").build());
        WebFilterChain chain = mock(WebFilterChain.class);
        when(chain.filter(exchange)).thenReturn(Mono.empty());

        StepVerifier.create(filter.filter(exchange, chain)).verifyComplete();

        org.assertj.core.api.Assertions.assertThat(
                exchange.getResponse().getHeaders().get("X-Content-Type-Options")
        ).contains("nosniff");
        org.assertj.core.api.Assertions.assertThat(
                exchange.getResponse().getHeaders().get("X-Frame-Options")
        ).contains("DENY");
        org.assertj.core.api.Assertions.assertThat(
                exchange.getResponse().getHeaders().get("Strict-Transport-Security")
        ).isNotEmpty();
    }

    @Test
    void requestValidationWebFilter_ValidPath_Passes() {
        WebFilter filter = config.requestValidationWebFilter();
        MockServerWebExchange exchange = MockServerWebExchange.from(MockServerHttpRequest.get("/api/v1/users").build());
        WebFilterChain chain = mock(WebFilterChain.class);
        when(chain.filter(exchange)).thenReturn(Mono.empty());

        StepVerifier.create(filter.filter(exchange, chain)).verifyComplete();
    }

    @Test
    void requestValidationWebFilter_PathTraversal_ReturnsBadRequest() {
        WebFilter filter = config.requestValidationWebFilter();
        MockServerWebExchange exchange = MockServerWebExchange.from(
                MockServerHttpRequest.get("/api/v1/../secret").build()
        );
        WebFilterChain chain = mock(WebFilterChain.class);

        StepVerifier.create(filter.filter(exchange, chain)).verifyComplete();

        org.assertj.core.api.Assertions.assertThat(
                exchange.getResponse().getStatusCode()
        ).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void requestValidationWebFilter_DoubleSlash_ReturnsBadRequest() throws Exception {
        WebFilter filter = config.requestValidationWebFilter();
        java.net.URI uri = new java.net.URI(null, null, "/api//v1/users", null);
        org.springframework.mock.http.server.reactive.MockServerHttpRequest request = 
                org.springframework.mock.http.server.reactive.MockServerHttpRequest.method(org.springframework.http.HttpMethod.GET, uri).build();
        MockServerWebExchange exchange = MockServerWebExchange.from(request);
        WebFilterChain chain = mock(WebFilterChain.class);
        when(chain.filter(exchange)).thenReturn(Mono.empty());

        StepVerifier.create(filter.filter(exchange, chain)).verifyComplete();

        org.assertj.core.api.Assertions.assertThat(
                exchange.getResponse().getStatusCode()
        ).isEqualTo(HttpStatus.BAD_REQUEST);
    }
}
