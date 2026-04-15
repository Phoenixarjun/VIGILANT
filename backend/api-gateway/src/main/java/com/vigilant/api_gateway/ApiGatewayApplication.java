package com.vigilant.api_gateway;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.ComponentScan;
import lombok.extern.slf4j.Slf4j;

@SpringBootApplication
@ComponentScan(basePackages = "com.vigilant.api_gateway")
@Slf4j
public class ApiGatewayApplication {

    public static void main(String[] args) {
        log.info("Starting VIGILANT API Gateway...");
        log.info("Java Version: {}", System.getProperty("java.version"));
        log.info("Java Vendor: {}", System.getProperty("java.vendor"));
        log.info("Available Processors: {}", Runtime.getRuntime().availableProcessors());
        log.info("Max Memory: {} MB", Runtime.getRuntime().maxMemory() / 1024 / 1024);
        
        SpringApplication.run(ApiGatewayApplication.class, args);
        
        log.info("VIGILANT API Gateway started successfully!");
    }
}
