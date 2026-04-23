package com.vigilant.api_gateway.config;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;

@Configuration
@Slf4j
public class GatewayConfig {

    private final String gatewayVersion;

    public GatewayConfig(
            @Value("${gateway.version:1.0.0}") String gatewayVersion,
            @Value("${spring.application.name:api-gateway}") String applicationName) {
        this.gatewayVersion = gatewayVersion;
        log.info("Initializing GatewayConfig for application: {}, version: {}", applicationName, gatewayVersion);
    }
}
