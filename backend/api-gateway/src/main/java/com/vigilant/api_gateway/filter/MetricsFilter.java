package com.vigilant.api_gateway.filter;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.http.server.reactive.ServerHttpResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.TimeUnit;

@Component
@Slf4j
public class MetricsFilter implements GlobalFilter, Ordered {

    private final MeterRegistry meterRegistry;
    
    private final Counter totalRequestsCounter;
    private final Counter totalErrorsCounter;
    private final Counter rateLimitExceededCounter;
    private final Timer requestDurationTimer;

    private final String applicationName;

    public MetricsFilter(MeterRegistry meterRegistry, 
                         @Value("${spring.application.name:api-gateway}") String applicationName) {
        this.meterRegistry = meterRegistry;
        this.applicationName = applicationName;
        
        this.totalRequestsCounter = Counter.builder("gateway.requests.total")
            .description("Total number of requests processed by the gateway")
            .tag("application", this.applicationName)
            .register(meterRegistry);

        this.totalErrorsCounter = Counter.builder("gateway.errors.total")
            .description("Total number of errors in the gateway")
            .tag("application", this.applicationName)
            .register(meterRegistry);

        this.rateLimitExceededCounter = Counter.builder("gateway.ratelimit.exceeded")
            .description("Total number of rate limit exceeded errors")
            .tag("application", this.applicationName)
            .register(meterRegistry);

        this.requestDurationTimer = Timer.builder("gateway.request.duration")
            .description("Request duration in the gateway")
            .tag("application", this.applicationName)
            .publishPercentiles(0.5, 0.95, 0.99)
            .publishPercentileHistogram()
            .register(meterRegistry);
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        ServerHttpRequest request = exchange.getRequest();
        String method = request.getMethod().name();
        String path = extractPathTemplate(exchange);
        String clientIp = extractClientIp(exchange);

        Instant startTime = Instant.now();

        totalRequestsCounter.increment();

        Counter.builder("gateway.requests.by.method")
            .description("Requests by HTTP method")
            .tag("method", method)
            .tag("path", path)
            .tag("application", applicationName)
            .register(meterRegistry)
            .increment();

        Counter.builder("gateway.requests.by.client")
            .description("Requests by client IP")
            .tag("client_ip", clientIp)
            .tag("application", applicationName)
            .register(meterRegistry)
            .increment();

        return chain.filter(exchange)
            .doOnSuccess(aVoid -> {
                recordSuccessMetrics(method, path, clientIp, startTime);
            })
            .doOnError(error -> {
                recordErrorMetrics(method, path, clientIp, error);
            })
            .doOnCancel(() -> {
                log.warn("Request cancelled: {} {} from {}", method, path, clientIp);
                Counter.builder("gateway.requests.cancelled")
                    .tag("method", method)
                    .tag("path", path)
                    .tag("application", applicationName)
                    .register(meterRegistry)
                    .increment();
            });
    }

    private void recordSuccessMetrics(String method, String path, String clientIp, Instant startTime) {
        Duration duration = Duration.between(startTime, Instant.now());
        requestDurationTimer.record(duration.toMillis(), TimeUnit.MILLISECONDS);

        Counter.builder("gateway.responses.success")
            .tag("method", method)
            .tag("path", path)
            .tag("application", applicationName)
            .register(meterRegistry)
            .increment();

        if (duration.toMillis() > 1000) {
            Counter.builder("gateway.slow.requests")
                .tag("method", method)
                .tag("path", path)
                .tag("application", applicationName)
                .register(meterRegistry)
                .increment();
        }
    }

    private void recordErrorMetrics(String method, String path, String clientIp, Throwable error) {
        totalErrorsCounter.increment();

        Counter.builder("gateway.errors.by.type")
            .tag("error_type", error.getClass().getSimpleName())
            .tag("method", method)
            .tag("path", path)
            .tag("application", applicationName)
            .register(meterRegistry)
            .increment();

        if (error.getMessage() != null && error.getMessage().contains("429")) {
            rateLimitExceededCounter.increment();
        }

        log.error("Request error: {} {} - {}: {}", method, path, error.getClass().getSimpleName(), error.getMessage());
    }

    private String extractPathTemplate(ServerWebExchange exchange) {
        String path = exchange.getRequest().getPath().value();
        
        return path
            .replaceAll("/api/v1/users/\\d+", "/api/v1/users/{id}")
            .replaceAll("/api/v1/auth/[^/]+", "/api/v1/auth/{action}")
            .replaceAll("/api/v1/alerts/\\d+", "/api/v1/alerts/{id}");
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
        return Ordered.HIGHEST_PRECEDENCE + 1;
    }
}
