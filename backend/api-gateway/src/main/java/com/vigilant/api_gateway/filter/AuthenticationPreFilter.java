package com.vigilant.api_gateway.filter;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.http.server.reactive.ServerHttpResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import java.time.Instant;
import java.util.List;

@Component
@RequiredArgsConstructor
@Slf4j
public class AuthenticationPreFilter implements GlobalFilter, Ordered {

    private static final String AUTHORIZATION_HEADER = "Authorization";
    private static final String BEARER_PREFIX = "Bearer ";
    
    private static final List<String> OPEN_ENDPOINTS = List.of(
        "/api/v1/auth/login",
        "/api/v1/auth/register",
        "/api/v1/auth/refresh",
        "/actuator/health",
        "/actuator/info",
        "/fallback",
        "/health"
    );

    private static final List<String> OPEN_PATHS_PREFIX = List.of(
        "/actuator"
    );

    @Value("${gateway.version:1.0.0}")
    private String gatewayVersion;

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        ServerHttpRequest request = exchange.getRequest();
        String path = request.getPath().value();
        String method = request.getMethod().name();
        String clientIp = extractClientIp(exchange);

        log.debug("Authentication filter processing: {} {} from IP: {}", method, path, clientIp);

        if (isOpenEndpoint(path)) {
            log.debug("Open endpoint detected, skipping authentication: {}", path);
            return chain.filter(exchange);
        }

        String authHeader = request.getHeaders().getFirst(AUTHORIZATION_HEADER);

        if (authHeader == null || authHeader.isBlank()) {
            log.warn("Missing Authorization header for protected endpoint: {} {} from IP: {}", 
                method, path, clientIp);
            return unauthorizedResponse(exchange, "Missing Authorization header");
        }

        if (!authHeader.startsWith(BEARER_PREFIX)) {
            log.warn("Invalid Authorization header format for endpoint: {} {} from IP: {}", 
                method, path, clientIp);
            return unauthorizedResponse(exchange, "Invalid Authorization header format");
        }

        String token = authHeader.substring(BEARER_PREFIX.length());
        if (token.isBlank()) {
            log.warn("Empty Bearer token for endpoint: {} {} from IP: {}", method, path, clientIp);
            return unauthorizedResponse(exchange, "Empty Bearer token");
        }

        log.debug("Authorization header validated for: {} {} from IP: {}", method, path, clientIp);

        ServerHttpRequest mutatedRequest = request.mutate()
            .header("X-Authenticated-User", "true")
            .header("X-Auth-Token-Provided", "true")
            .header("X-Client-IP", clientIp)
            .header("X-Request-Timestamp", String.valueOf(Instant.now().toEpochMilli()))
            .build();

        return chain.filter(exchange.mutate().request(mutatedRequest).build());
    }

    private boolean isOpenEndpoint(String path) {
        if (OPEN_ENDPOINTS.contains(path)) {
            return true;
        }

        for (String prefix : OPEN_PATHS_PREFIX) {
            if (path.startsWith(prefix)) {
                return true;
            }
        }

        return false;
    }

    private String extractClientIp(ServerWebExchange exchange) {
        ServerHttpRequest request = exchange.getRequest();

        String forwardedFor = request.getHeaders().getFirst("X-Forwarded-For");
        if (forwardedFor != null && !forwardedFor.isBlank()) {
            return forwardedFor.split(",")[0].trim();
        }

        String realIp = request.getHeaders().getFirst("X-Real-IP");
        if (realIp != null && !realIp.isBlank()) {
            return realIp.trim();
        }

        if (request.getRemoteAddress() != null) {
            return request.getRemoteAddress().getAddress().getHostAddress();
        }

        return "unknown";
    }

    private Mono<Void> unauthorizedResponse(ServerWebExchange exchange, String message) {
        ServerHttpResponse response = exchange.getResponse();
        response.setStatusCode(HttpStatus.UNAUTHORIZED);
        response.getHeaders().add(HttpHeaders.CONTENT_TYPE, "application/json");

        String body = String.format(
            "{\"status\":401,\"error\":\"Unauthorized\",\"message\":\"%s\",\"path\":\"%s\",\"timestamp\":\"%s\"}",
            message,
            exchange.getRequest().getPath().value(),
            Instant.now().toString()
        );

        return response.writeWith(Mono.just(response.bufferFactory().wrap(body.getBytes())));
    }

    @Override
    public int getOrder() {
        return Ordered.HIGHEST_PRECEDENCE;
    }
}
