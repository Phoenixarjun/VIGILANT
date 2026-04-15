package com.vigilant.api_gateway.config;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.reactive.ServerHttpResponse;
import org.springframework.web.server.ServerWebExchange;
import org.springframework.web.server.WebFilter;
import org.springframework.web.server.WebFilterChain;
import reactor.core.publisher.Mono;

import java.util.List;

@Configuration
@Slf4j
public class SecurityHeadersConfig {

    private static final List<String> ALLOWED_ORIGINS = List.of(
        "http://localhost:*",
        "https://*.vigilant.example.com",
        "https://vigilant.example.com"
    );

    private static final List<String> ALLOWED_HEADERS = List.of(
        "Accept",
        "Authorization",
        "Content-Type",
        "X-Requested-With",
        "X-User-Id",
        "X-API-Key",
        "X-Request-Id",
        "X-Correlation-Id",
        "Cache-Control",
        "Pragma"
    );

    @Value("${gateway.version:1.0.0}")
    private String gatewayVersion;

    @Bean
    public WebFilter securityHeadersWebFilter() {
        return (exchange, chain) -> {
            ServerHttpResponse response = exchange.getResponse();
            
            response.getHeaders().add("X-Content-Type-Options", "nosniff");
            response.getHeaders().add("X-Frame-Options", "DENY");
            response.getHeaders().add("X-XSS-Protection", "1; mode=block");
            response.getHeaders().add("X-Gateway-Version", gatewayVersion);
            response.getHeaders().add("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
            response.getHeaders().add("Content-Security-Policy", "default-src 'self'");
            response.getHeaders().add("Referrer-Policy", "strict-origin-when-cross-origin");
            
            return chain.filter(exchange);
        };
    }

    @Bean
    public WebFilter requestValidationWebFilter() {
        return (exchange, chain) -> {
            String path = exchange.getRequest().getPath().value();
            String method = exchange.getRequest().getMethod().name();
            
            if (HttpMethod.OPTIONS.name().equals(method)) {
                return handleCorsPreflight(exchange);
            }

            if (path.contains("..") || path.contains("//")) {
                log.warn("Potential path traversal attack detected: {}", path);
                exchange.getResponse().setStatusCode(HttpStatus.BAD_REQUEST);
                return exchange.getResponse().setComplete();
            }

            return chain.filter(exchange);
        };
    }

    private Mono<Void> handleCorsPreflight(ServerWebExchange exchange) {
        ServerHttpResponse response = exchange.getResponse();
        response.setStatusCode(HttpStatus.OK);
        
        String origin = exchange.getRequest().getHeaders().getFirst(HttpHeaders.ORIGIN);
        if (origin != null && isOriginAllowed(origin)) {
            response.getHeaders().add(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, origin);
            response.getHeaders().add(HttpHeaders.ACCESS_CONTROL_ALLOW_METHODS, 
                "GET,POST,PUT,DELETE,PATCH,OPTIONS,HEAD");
            response.getHeaders().add(HttpHeaders.ACCESS_CONTROL_ALLOW_HEADERS, 
                String.join(",", ALLOWED_HEADERS));
            response.getHeaders().add(HttpHeaders.ACCESS_CONTROL_EXPOSE_HEADERS,
                "X-Request-Id,X-RateLimit-Remaining,X-RateLimit-Reset,X-RateLimit-Limit,X-Gateway-Version");
            response.getHeaders().add(HttpHeaders.ACCESS_CONTROL_ALLOW_CREDENTIALS, "true");
            response.getHeaders().add(HttpHeaders.ACCESS_CONTROL_MAX_AGE, "3600");
            
            log.debug("CORS preflight request allowed for origin: {}", origin);
        } else {
            log.warn("CORS preflight request blocked - invalid origin: {}", origin);
        }
        
        return response.setComplete();
    }

    private boolean isOriginAllowed(String origin) {
        if (origin == null || origin.isBlank()) {
            return false;
        }
        return ALLOWED_ORIGINS.stream().anyMatch(pattern -> 
            pattern.endsWith("*") 
                ? origin.startsWith(pattern.substring(0, pattern.length() - 1))
                : origin.equals(pattern)
        );
    }
}
