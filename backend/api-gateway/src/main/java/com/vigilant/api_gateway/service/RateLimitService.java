package com.vigilant.api_gateway.service;

import reactor.core.publisher.Mono;

import java.time.Instant;

public interface RateLimitService {
    
    Mono<RateLimitResponse> isAllowed(String clientKey);
    
    Mono<Long> getRemainingRequests(String clientKey);
    
    Mono<Long> getRetryAfter(String clientKey);
    
    Mono<RateLimitStatus> getRateLimitStatus(String clientKey);
    
    record RateLimitResponse(
        boolean allowed,
        long remaining,
        long retryAfter,
        Instant timestamp
    ) {
        public static RateLimitResponse allowed(long remaining) {
            return new RateLimitResponse(true, remaining, 0, Instant.now());
        }
        
        public static RateLimitResponse denied(long retryAfter) {
            return new RateLimitResponse(false, 0, retryAfter, Instant.now());
        }
    }
    
    record RateLimitStatus(
        String clientKey,
        long remaining,
        long limit,
        long resetTime,
        boolean isLimited
    ) {}
}
