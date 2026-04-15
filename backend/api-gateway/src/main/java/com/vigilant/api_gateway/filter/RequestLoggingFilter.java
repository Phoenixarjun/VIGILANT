package com.vigilant.api_gateway.filter;

import lombok.extern.slf4j.Slf4j;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.core.io.buffer.DataBuffer;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.http.server.reactive.ServerHttpResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;

@Component
@Slf4j
public class RequestLoggingFilter implements GlobalFilter, Ordered {

    private static final String REQUEST_START_TIME = "requestStartTime";
    private static final String REQUEST_ID = "X-Request-Id";

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        ServerHttpRequest request = exchange.getRequest();
        String requestIdHeader = request.getHeaders().getFirst(REQUEST_ID);
        final String requestId = (requestIdHeader != null && !requestIdHeader.isBlank()) 
            ? requestIdHeader 
            : UUID.randomUUID().toString();

        final Instant startTime = Instant.now();
        final String method = request.getMethod().name();
        final String path = request.getPath().value();
        final String clientIp = extractClientIp(exchange);
        String userAgent = request.getHeaders().getFirst("User-Agent");

        log.info("[{}] --> {} {} from {} (User-Agent: {})", 
            requestId, method, path, clientIp, userAgent != null ? userAgent : "unknown");

        ServerHttpRequest mutatedRequest = request.mutate()
            .header(REQUEST_ID, requestId)
            .build();

        ServerWebExchange mutatedExchange = exchange.mutate()
            .request(mutatedRequest)
            .build();

        mutatedExchange.getAttributes().put(REQUEST_START_TIME, startTime);
        mutatedExchange.getAttributes().put(REQUEST_ID, requestId);

        return chain.filter(mutatedExchange)
            .then(Mono.fromRunnable(() -> {
                Instant endTime = Instant.now();
                Duration duration = Duration.between(startTime, endTime);
                ServerHttpResponse response = mutatedExchange.getResponse();
                int statusCode = response.getStatusCode() != null 
                    ? response.getStatusCode().value() 
                    : 500;

                log.info("[{}] <-- {} {} completed with {} in {}ms from {}",
                    requestId,
                    method,
                    path,
                    statusCode,
                    duration.toMillis(),
                    clientIp);

                if (duration.toMillis() > 1000) {
                    log.warn("[{}] SLOW REQUEST: {} {} took {}ms", 
                        requestId, method, path, duration.toMillis());
                }

                if (statusCode >= 400) {
                    log.warn("[{}] ERROR RESPONSE: {} {} returned {} from {}",
                        requestId, method, path, statusCode, clientIp);
                }
            }))
            .doOnError(error -> {
                log.error("[{}] EXCEPTION in {} {}: {}", 
                    requestId, method, path, error.getMessage(), error);
            })
            .then();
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

    @Override
    public int getOrder() {
        return Ordered.LOWEST_PRECEDENCE;
    }
}
