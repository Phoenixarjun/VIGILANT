package com.vigilant.api_gateway.config;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.reactive.ServerHttpResponse;
import org.springframework.web.server.WebFilter;

@Configuration
@Slf4j
public class SecurityHeadersConfig {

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
            response.getHeaders().add("Referrer-Policy", "strict-origin-when-cross-origin");
            
            return chain.filter(exchange);
        };
    }

    @Bean
    public WebFilter requestValidationWebFilter() {
        return (exchange, chain) -> {
            String path = exchange.getRequest().getPath().value();

            if (path.contains("..") || path.contains("//")) {
                log.warn("Potential path traversal attack detected: {}", path);
                exchange.getResponse().setStatusCode(HttpStatus.BAD_REQUEST);
                return exchange.getResponse().setComplete();
            }

            return chain.filter(exchange);
        };
    }
}
