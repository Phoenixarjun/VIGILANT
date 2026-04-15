package com.vigilant.api_gateway.config;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.reactive.CorsWebFilter;
import org.springframework.web.cors.reactive.UrlBasedCorsConfigurationSource;
import org.springframework.web.util.pattern.PathPatternParser;

import java.util.List;

@Configuration
@Slf4j
public class GatewayConfig {

    private static final List<String> ALLOWED_ORIGIN_PATTERNS = List.of(
        "http://localhost:*",
        "https://*.vigilant.example.com",
        "https://vigilant.example.com"
    );

    private static final List<String> ALLOWED_METHODS = List.of(
        "GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS", "HEAD"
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

    private static final List<String> EXPOSED_HEADERS = List.of(
        "X-Request-Id",
        "X-RateLimit-Remaining",
        "X-RateLimit-Reset",
        "X-RateLimit-Limit",
        "X-Gateway-Version"
    );

    private final String gatewayVersion;

    public GatewayConfig(
            @Value("${gateway.version:1.0.0}") String gatewayVersion,
            @Value("${spring.application.name:api-gateway}") String applicationName) {
        this.gatewayVersion = gatewayVersion;
        log.info("Initializing GatewayConfig for application: {}", applicationName);
    }

    @Bean
    public CorsWebFilter corsWebFilter() {
        CorsConfiguration config = new CorsConfiguration();
        
        config.setAllowedOriginPatterns(ALLOWED_ORIGIN_PATTERNS);
        config.setAllowedMethods(ALLOWED_METHODS);
        config.setAllowedHeaders(ALLOWED_HEADERS);
        config.setExposedHeaders(EXPOSED_HEADERS);
        config.setAllowCredentials(true);
        config.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource(
            new PathPatternParser()
        );
        source.registerCorsConfiguration("/**", config);
        source.registerCorsConfiguration("/api/**", config);
        source.registerCorsConfiguration("/actuator/**", config);

        log.info("CORS configuration applied: allowedOriginPatterns={}, allowedMethods={}, maxAge={}",
            config.getAllowedOriginPatterns(), config.getAllowedMethods(), config.getMaxAge());

        return new CorsWebFilter(source);
    }
}
