package com.vigilant.api_gateway.controller;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.ReactiveStringRedisTemplate;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

import java.lang.management.ManagementFactory;
import java.time.Instant;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.Map;

@RestController
@RequestMapping("/actuator")
@RequiredArgsConstructor
@Slf4j
public class HealthController {

    @Value("${spring.application.name:api-gateway}")
    private String applicationName;

    @Value("${gateway.version:1.0.0}")
    private String gatewayVersion;

    private final ReactiveStringRedisTemplate redisTemplate;

    @GetMapping("/health/gateway")
    public Mono<Map<String, Object>> gatewayHealth() {
        Map<String, Object> health = new HashMap<>();
        health.put("status", "UP");
        health.put("application", applicationName);
        health.put("gatewayVersion", gatewayVersion);
        health.put("timestamp", Instant.now().toString());
        health.put("description", "VIGILANT API Gateway - High-Performance Fraud Detection System");
        
        Map<String, Object> details = new HashMap<>();
        details.put("javaVersion", Runtime.version().toString());
        details.put("zone", ZoneId.systemDefault().toString());
        health.put("details", details);
        
        return Mono.just(health);
    }

    @GetMapping("/health/redis")
    public Mono<Map<String, Object>> redisHealth() {
        return redisTemplate.getConnectionFactory()
            .getReactiveConnection()
            .ping()
            .map(pong -> {
                Map<String, Object> health = new HashMap<>();
                health.put("status", "UP");
                health.put("component", "Redis");
                health.put("response", pong);
                health.put("timestamp", Instant.now().toString());
                return health;
            })
            .onErrorResume(error -> {
                log.error("Redis health check failed", error);
                Map<String, Object> health = new HashMap<>();
                health.put("status", "DOWN");
                health.put("component", "Redis");
                health.put("error", error.getMessage());
                health.put("timestamp", Instant.now().toString());
                return Mono.just(health);
            });
    }

    @GetMapping("/info")
    public Mono<Map<String, Object>> info() {
        Map<String, Object> info = new HashMap<>();
        
        Map<String, Object> app = new HashMap<>();
        app.put("name", applicationName);
        app.put("version", gatewayVersion);
        app.put("description", "VIGILANT API Gateway");
        app.put("environment", System.getenv().getOrDefault("SPRING_PROFILES_ACTIVE", "local"));
        
        Map<String, Object> java = new HashMap<>();
        java.put("version", Runtime.version().toString());
        java.put("vendor", System.getProperty("java.vendor", "Unknown"));
        java.put("runtime", System.getProperty("java.runtime.name", "Unknown"));
        
        Map<String, Object> system = new HashMap<>();
        system.put("os", System.getProperty("os.name", "Unknown"));
        system.put("processors", Runtime.getRuntime().availableProcessors());
        system.put("maxMemory", Runtime.getRuntime().maxMemory());
        system.put("totalMemory", Runtime.getRuntime().totalMemory());
        system.put("freeMemory", Runtime.getRuntime().freeMemory());
        
        info.put("application", app);
        info.put("java", java);
        info.put("system", system);
        info.put("timestamp", Instant.now().toString());
        
        return Mono.just(info);
    }

    @GetMapping("/metrics/gateway")
    public Mono<Map<String, Object>> gatewayMetrics() {
        Map<String, Object> metrics = new HashMap<>();
        
        Runtime runtime = Runtime.getRuntime();
        
        Map<String, Object> jvm = new HashMap<>();
        jvm.put("memory", Map.of(
            "max", runtime.maxMemory(),
            "total", runtime.totalMemory(),
            "free", runtime.freeMemory(),
            "used", runtime.totalMemory() - runtime.freeMemory()
        ));
        jvm.put("processors", runtime.availableProcessors());
        jvm.put("uptime", ManagementFactory.getRuntimeMXBean().getUptime());
        
        Map<String, Object> thread = new HashMap<>();
        ThreadGroup threadGroup = Thread.currentThread().getThreadGroup();
        while (threadGroup.getParent() != null) {
            threadGroup = threadGroup.getParent();
        }
        thread.put("activeCount", threadGroup.activeCount());
        thread.put("activeGroupCount", threadGroup.activeGroupCount());
        thread.put("maxPriority", threadGroup.getMaxPriority());
        thread.put("name", threadGroup.getName());
        
        metrics.put("jvm", jvm);
        metrics.put("threads", thread);
        metrics.put("application", applicationName);
        metrics.put("gatewayVersion", gatewayVersion);
        metrics.put("timestamp", Instant.now().toString());
        
        return Mono.just(metrics);
    }

    @GetMapping(value = "/status", produces = MediaType.APPLICATION_JSON_VALUE)
    public Mono<Map<String, Object>> status() {
        return redisTemplate.getConnectionFactory()
            .getReactiveConnection()
            .ping()
            .map(pong -> {
                Map<String, Object> status = new HashMap<>();
                status.put("status", "OPERATIONAL");
                status.put("application", applicationName);
                status.put("version", gatewayVersion);
                status.put("timestamp", Instant.now().toString());
                
                Map<String, Object> components = new HashMap<>();
                components.put("api-gateway", Map.of("status", "UP"));
                components.put("redis", Map.of("status", "UP", "ping", pong));
                status.put("components", components);
                
                return status;
            })
            .onErrorResume(error -> {
                Map<String, Object> status = new HashMap<>();
                status.put("status", "DEGRADED");
                status.put("application", applicationName);
                status.put("version", gatewayVersion);
                status.put("timestamp", Instant.now().toString());
                
                Map<String, Object> components = new HashMap<>();
                components.put("api-gateway", Map.of("status", "UP"));
                components.put("redis", Map.of("status", "DOWN", "error", error.getMessage()));
                status.put("components", components);
                
                return Mono.just(status);
            });
    }

    @GetMapping("/health")
    public Mono<Map<String, Object>> health() {
        return redisTemplate.getConnectionFactory()
            .getReactiveConnection()
            .ping()
            .map(pong -> {
                Map<String, Object> health = new HashMap<>();
                health.put("status", "UP");
                health.put("application", applicationName);
                health.put("gatewayVersion", gatewayVersion);
                health.put("timestamp", Instant.now().toString());
                
                Map<String, String> components = new HashMap<>();
                components.put("api-gateway", "UP");
                components.put("redis", "UP");
                health.put("components", components);
                
                return health;
            })
            .onErrorResume(error -> {
                log.error("Health check failed", error);
                Map<String, Object> health = new HashMap<>();
                health.put("status", "DOWN");
                health.put("application", applicationName);
                health.put("gatewayVersion", gatewayVersion);
                health.put("timestamp", Instant.now().toString());
                
                Map<String, String> components = new HashMap<>();
                components.put("api-gateway", "UP");
                components.put("redis", "DOWN");
                health.put("components", components);
                health.put("error", error.getMessage());
                
                return Mono.just(health);
            });
    }
}
