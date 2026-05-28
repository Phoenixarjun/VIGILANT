package com.vigilant.api_gateway.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.reactive.CorsWebFilter;
import org.springframework.web.cors.reactive.UrlBasedCorsConfigurationSource;

import java.util.Arrays;
import java.util.List;

/**
 * Programmatic CORS configuration that runs at the highest filter priority.
 * This ensures the Access-Control-* headers are always present on preflight
 * OPTIONS responses, regardless of downstream route resolution or other WebFilters.
 */
@Configuration
public class CorsConfig {

    @Bean
    @Order(Ordered.HIGHEST_PRECEDENCE)
    public CorsWebFilter corsWebFilter() {
        CorsConfiguration config = new CorsConfiguration();

        // Match any localhost port (dev) + production domains
        config.setAllowedOriginPatterns(List.of(
                "http://localhost:*",
                "https://*.vigilant.example.com",
                "https://vigilant.example.com"
        ));

        config.setAllowedMethods(Arrays.asList(
                "GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS", "HEAD"
        ));

        config.setAllowedHeaders(Arrays.asList(
                "Accept",
                "Authorization",
                "Content-Type",
                "X-Requested-With",
                "X-User-Id",
                "X-Tenant-Id",
                "X-API-Key",
                "X-Request-Id",
                "X-Correlation-Id",
                "X-Investigator-Id",
                "Cache-Control",
                "Pragma"
        ));

        config.setExposedHeaders(Arrays.asList(
                "X-Request-Id",
                "X-RateLimit-Remaining",
                "X-RateLimit-Reset",
                "X-RateLimit-Limit",
                "X-Gateway-Version"
        ));

        config.setAllowCredentials(true);
        config.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);

        return new CorsWebFilter(source);
    }
}
