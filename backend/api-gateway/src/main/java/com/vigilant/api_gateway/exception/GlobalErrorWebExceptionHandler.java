package com.vigilant.api_gateway.exception;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.support.WebExchangeBindException;
import org.springframework.web.server.ServerWebExchange;
import org.springframework.web.server.WebExceptionHandler;
import reactor.core.publisher.Mono;

import java.net.ConnectException;
import java.time.Instant;
import java.util.stream.Collectors;

@Configuration
@Slf4j
public class GlobalErrorWebExceptionHandler {

    @Value("${spring.application.name:api-gateway}")
    private String applicationName;

    @Bean
    public WebExceptionHandler exceptionHandler() {
        return (ServerWebExchange exchange, Throwable ex) -> {
            if (ex instanceof RateLimitExceededException rateLimitEx) {
                return handleRateLimitExceeded(exchange, rateLimitEx);
            }
            
            var request = exchange.getRequest();
            HttpStatus status = HttpStatus.INTERNAL_SERVER_ERROR;
            String message = "An unexpected error occurred";
            String path = request.getPath().value();

            if (ex instanceof org.springframework.cloud.gateway.support.NotFoundException) {
                status = HttpStatus.NOT_FOUND;
                message = "Resource not found";
            } else if (ex instanceof WebExchangeBindException bindException) {
                status = HttpStatus.BAD_REQUEST;
                message = "Validation failed: " + bindException.getBindingResult().getFieldErrors()
                    .stream()
                    .map(fieldError -> fieldError.getField() + " " + fieldError.getDefaultMessage())
                    .collect(Collectors.joining(", "));
            } else if (ex instanceof org.springframework.web.server.ResponseStatusException responseStatusException) {
                status = HttpStatus.valueOf(responseStatusException.getStatusCode().value());
                message = responseStatusException.getReason() != null 
                    ? responseStatusException.getReason() 
                    : status.getReasonPhrase();
            } else if (ex instanceof ConnectException) {
                status = HttpStatus.SERVICE_UNAVAILABLE;
                message = "Backend service is unavailable";
            } else if (ex.getMessage() != null) {
                message = ex.getMessage();
            }

            log.error("Error handling request {} {}: {} - {}", 
                request.getMethod(), path, status.value(), message, ex);

            ErrorResponse errorResponse = ErrorResponse.of(
                status.value(),
                status.getReasonPhrase(),
                message,
                path
            );

            exchange.getResponse().setStatusCode(status);
            exchange.getResponse().getHeaders().setContentType(MediaType.APPLICATION_JSON);

            return exchange.getResponse().writeWith(
                Mono.just(exchange.getResponse().bufferFactory().wrap(
                    toJson(errorResponse).getBytes()
                ))
            );
        };
    }

    private Mono<Void> handleRateLimitExceeded(ServerWebExchange exchange, RateLimitExceededException ex) {
        log.warn("Rate limit exceeded: {} on {} from {}", 
            ex.getClientIp(), ex.getPath(), ex.getRetryAfterSeconds());
        
        ErrorResponse errorResponse = ErrorResponse.rateLimitExceeded(
            ex.getPath(), 
            ex.getRetryAfterSeconds()
        );
        
        exchange.getResponse().setStatusCode(HttpStatus.TOO_MANY_REQUESTS);
        exchange.getResponse().getHeaders().add("Retry-After", String.valueOf(ex.getRetryAfterSeconds()));
        exchange.getResponse().getHeaders().add("X-RateLimit-Reset", 
            String.valueOf(Instant.now().getEpochSecond() + ex.getRetryAfterSeconds()));
        exchange.getResponse().getHeaders().setContentType(MediaType.APPLICATION_JSON);
        
        return exchange.getResponse().writeWith(
            Mono.just(exchange.getResponse().bufferFactory().wrap(
                toJson(errorResponse).getBytes()
            ))
        );
    }

    private String toJson(ErrorResponse response) {
        StringBuilder sb = new StringBuilder();
        sb.append("{");
        sb.append("\"status\":").append(response.status()).append(",");
        sb.append("\"error\":\"").append(escapeJson(response.error())).append("\",");
        sb.append("\"message\":\"").append(escapeJson(response.message())).append("\",");
        sb.append("\"path\":\"").append(escapeJson(response.path())).append("\",");
        sb.append("\"timestamp\":\"").append(response.timestamp()).append("\"");
        if (response.retryAfterSeconds() != null) {
            sb.append(",\"retryAfterSeconds\":").append(response.retryAfterSeconds());
        }
        if (response.validationErrors() != null && !response.validationErrors().isEmpty()) {
            sb.append(",\"validationErrors\":{");
            var iter = response.validationErrors().entrySet().iterator();
            while (iter.hasNext()) {
                var entry = iter.next();
                sb.append("\"").append(escapeJson(entry.getKey())).append("\":\"")
                  .append(escapeJson(entry.getValue())).append("\"");
                if (iter.hasNext()) sb.append(",");
            }
            sb.append("}");
        }
        sb.append("}");
        return sb.toString();
    }

    private String escapeJson(String value) {
        if (value == null) return "";
        return value.replace("\\", "\\\\")
                    .replace("\"", "\\\"")
                    .replace("\n", "\\n")
                    .replace("\r", "\\r")
                    .replace("\t", "\\t");
    }
}
