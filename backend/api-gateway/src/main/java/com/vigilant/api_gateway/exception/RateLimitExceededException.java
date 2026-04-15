package com.vigilant.api_gateway.exception;

import lombok.Getter;

@Getter
public class RateLimitExceededException extends RuntimeException {
    
    private final long retryAfterSeconds;
    private final String clientIp;
    private final String path;
    
    public RateLimitExceededException(String clientIp, String path, long retryAfterSeconds) {
        super(String.format("Rate limit exceeded for client %s on path %s. Retry after %d seconds.",
            clientIp, path, retryAfterSeconds));
        this.clientIp = clientIp;
        this.path = path;
        this.retryAfterSeconds = retryAfterSeconds;
    }
    
    public RateLimitExceededException(long retryAfterSeconds) {
        super(String.format("Rate limit exceeded. Retry after %d seconds.", retryAfterSeconds));
        this.retryAfterSeconds = retryAfterSeconds;
        this.clientIp = "unknown";
        this.path = "unknown";
    }
}
