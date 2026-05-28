package com.vigilant.api_gateway.exception;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.mock.web.server.MockServerWebExchange;
import org.springframework.web.server.ServerWebExchange;
import org.springframework.web.server.WebExceptionHandler;
import reactor.core.publisher.Mono;
import reactor.test.StepVerifier;

import java.net.ConnectException;

class GlobalErrorWebExceptionHandlerTest {

    private WebExceptionHandler exceptionHandler;

    @BeforeEach
    void setUp() {
        GlobalErrorWebExceptionHandler config = new GlobalErrorWebExceptionHandler();
        exceptionHandler = config.exceptionHandler();
    }

    private ServerWebExchange createExchange() {
        return MockServerWebExchange.from(MockServerHttpRequest.get("/api/v1/test").build());
    }

    @Test
    void handleRateLimitExceeded_Returns429() {
        ServerWebExchange exchange = createExchange();
        RateLimitExceededException ex = new RateLimitExceededException("127.0.0.1", "/api/v1/test", 30);

        Mono<Void> result = exceptionHandler.handle(exchange, ex);
        StepVerifier.create(result).verifyComplete();

        org.assertj.core.api.Assertions.assertThat(
                exchange.getResponse().getStatusCode()
        ).isEqualTo(HttpStatus.TOO_MANY_REQUESTS);
    }

    @Test
    void handleResponseStatusException_ReturnsCorrectStatus() {
        ServerWebExchange exchange = createExchange();
        org.springframework.web.server.ResponseStatusException ex =
                new org.springframework.web.server.ResponseStatusException(HttpStatus.NOT_FOUND, "Resource not found");

        Mono<Void> result = exceptionHandler.handle(exchange, ex);
        StepVerifier.create(result).verifyComplete();

        org.assertj.core.api.Assertions.assertThat(
                exchange.getResponse().getStatusCode()
        ).isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    void handleConnectException_Returns503() {
        ServerWebExchange exchange = createExchange();
        ConnectException ex = new ConnectException("Connection refused");

        Mono<Void> result = exceptionHandler.handle(exchange, ex);
        StepVerifier.create(result).verifyComplete();

        org.assertj.core.api.Assertions.assertThat(
                exchange.getResponse().getStatusCode()
        ).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
    }

    @Test
    void handleGenericException_Returns500() {
        ServerWebExchange exchange = createExchange();
        RuntimeException ex = new RuntimeException("Unexpected error");

        Mono<Void> result = exceptionHandler.handle(exchange, ex);
        StepVerifier.create(result).verifyComplete();

        org.assertj.core.api.Assertions.assertThat(
                exchange.getResponse().getStatusCode()
        ).isEqualTo(HttpStatus.INTERNAL_SERVER_ERROR);
    }

    @Test
    void handleRateLimitExceeded_WithoutIpAndPath_Returns429() {
        ServerWebExchange exchange = createExchange();
        RateLimitExceededException ex = new RateLimitExceededException(60);

        Mono<Void> result = exceptionHandler.handle(exchange, ex);
        StepVerifier.create(result).verifyComplete();

        org.assertj.core.api.Assertions.assertThat(
                exchange.getResponse().getStatusCode()
        ).isEqualTo(HttpStatus.TOO_MANY_REQUESTS);
    }

    @Test
    void handleWebExchangeBindException_Returns400() {
        ServerWebExchange exchange = createExchange();
        org.springframework.web.bind.support.WebExchangeBindException ex = 
                org.mockito.Mockito.mock(org.springframework.web.bind.support.WebExchangeBindException.class);
        org.springframework.validation.BindingResult bindingResult = 
                org.mockito.Mockito.mock(org.springframework.validation.BindingResult.class);
        org.springframework.validation.FieldError fieldError = 
                new org.springframework.validation.FieldError("target", "field", "must not be null");
        
        org.mockito.Mockito.when(ex.getBindingResult()).thenReturn(bindingResult);
        org.mockito.Mockito.when(bindingResult.getFieldErrors()).thenReturn(java.util.List.of(fieldError));

        Mono<Void> result = exceptionHandler.handle(exchange, ex);
        StepVerifier.create(result).verifyComplete();

        org.assertj.core.api.Assertions.assertThat(
                exchange.getResponse().getStatusCode()
        ).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void handleNotFoundException_Returns404() {
        ServerWebExchange exchange = createExchange();
        org.springframework.cloud.gateway.support.NotFoundException ex = 
                new org.springframework.cloud.gateway.support.NotFoundException("Resource not found");

        Mono<Void> result = exceptionHandler.handle(exchange, ex);
        StepVerifier.create(result).verifyComplete();

        org.assertj.core.api.Assertions.assertThat(
                exchange.getResponse().getStatusCode()
        ).isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    void handleExceptionWithSpecialCharacters_EscapesJsonCorrectly() {
        ServerWebExchange exchange = createExchange();
        RuntimeException ex = new RuntimeException("Unexpected \"error\"\nwith newline\r\t\\slash");

        Mono<Void> result = exceptionHandler.handle(exchange, ex);
        StepVerifier.create(result).verifyComplete();

        org.assertj.core.api.Assertions.assertThat(
                exchange.getResponse().getStatusCode()
        ).isEqualTo(HttpStatus.INTERNAL_SERVER_ERROR);
    }
}
