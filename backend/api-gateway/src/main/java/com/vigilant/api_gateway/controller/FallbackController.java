package com.vigilant.api_gateway.controller;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/fallback")
@RequiredArgsConstructor
@Slf4j
public class FallbackController {

    @Value("${spring.application.name:api-gateway}")
    private String applicationName;

    @Value("${gateway.version:1.0.0}")
    private String gatewayVersion;

    @GetMapping("/auth")
    @ResponseStatus(HttpStatus.SERVICE_UNAVAILABLE)
    public Mono<Map<String, Object>> authFallback() {
        log.warn("Fallback triggered for auth-service");
        return Mono.just(createFallbackResponse(
            "auth-service",
            HttpStatus.SERVICE_UNAVAILABLE,
            "Auth service is temporarily unavailable. Please try again later."
        ));
    }

    @GetMapping("/users")
    @ResponseStatus(HttpStatus.SERVICE_UNAVAILABLE)
    public Mono<Map<String, Object>> usersFallback() {
        log.warn("Fallback triggered for user-service");
        return Mono.just(createFallbackResponse(
            "user-service",
            HttpStatus.SERVICE_UNAVAILABLE,
            "User service is temporarily unavailable. Please try again later."
        ));
    }

    @GetMapping("/alerts")
    @ResponseStatus(HttpStatus.SERVICE_UNAVAILABLE)
    public Mono<Map<String, Object>> alertsFallback() {
        log.warn("Fallback triggered for alert-service");
        return Mono.just(createFallbackResponse(
            "alert-service",
            HttpStatus.SERVICE_UNAVAILABLE,
            "Alert service is temporarily unavailable. Please try again later."
        ));
    }

    @GetMapping("/audit")
    @ResponseStatus(HttpStatus.SERVICE_UNAVAILABLE)
    public Mono<Map<String, Object>> auditFallback() {
        log.warn("Fallback triggered for audit-service");
        return Mono.just(createFallbackResponse(
            "audit-service",
            HttpStatus.SERVICE_UNAVAILABLE,
            "Audit service is temporarily unavailable. Please try again later."
        ));
    }

    @GetMapping("/feedback")
    @ResponseStatus(HttpStatus.SERVICE_UNAVAILABLE)
    public Mono<Map<String, Object>> feedbackFallback() {
        log.warn("Fallback triggered for feedback-service");
        return Mono.just(createFallbackResponse(
            "feedback-service",
            HttpStatus.SERVICE_UNAVAILABLE,
            "Feedback service is temporarily unavailable. Please try again later."
        ));
    }

    @GetMapping("/streams")
    @ResponseStatus(HttpStatus.SERVICE_UNAVAILABLE)
    public Mono<Map<String, Object>> streamsFallback() {
        log.warn("Fallback triggered for stream-aggregator");
        return Mono.just(createFallbackResponse(
            "stream-aggregator",
            HttpStatus.SERVICE_UNAVAILABLE,
            "Stream aggregator is temporarily unavailable. Please try again later."
        ));
    }

    @GetMapping
    @ResponseStatus(HttpStatus.SERVICE_UNAVAILABLE)
    public Mono<Map<String, Object>> fallback() {
        log.warn("Generic fallback triggered");
        return Mono.just(createFallbackResponse(
            "all-services",
            HttpStatus.SERVICE_UNAVAILABLE,
            "All services are temporarily unavailable. Please try again later."
        ));
    }

    private Map<String, Object> createFallbackResponse(String service, HttpStatus status, String message) {
        Map<String, Object> response = new HashMap<>();
        response.put("status", status.value());
        response.put("error", status.getReasonPhrase());
        response.put("message", message);
        response.put("service", service);
        response.put("timestamp", Instant.now().toString());
        response.put("application", applicationName);
        response.put("gatewayVersion", gatewayVersion);
        return response;
    }

    @GetMapping(value = "/health", produces = MediaType.APPLICATION_JSON_VALUE)
    public Mono<Map<String, Object>> healthCheck() {
        Map<String, Object> health = new HashMap<>();
        health.put("status", "UP");
        health.put("application", applicationName);
        health.put("gatewayVersion", gatewayVersion);
        health.put("timestamp", Instant.now().toString());
        health.put("services", Map.of(
            "auth-service", "FALLBACK",
            "user-service", "FALLBACK",
            "alert-service", "FALLBACK",
            "audit-service", "FALLBACK",
            "feedback-service", "FALLBACK",
            "stream-aggregator", "FALLBACK"
        ));
        return Mono.just(health);
    }
}
