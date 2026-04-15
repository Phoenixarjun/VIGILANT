package com.vigilant.api_gateway.exception;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.time.Instant;
import java.util.Map;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record ErrorResponse(
    int status,
    String error,
    String message,
    String path,
    Instant timestamp,
    Long retryAfterSeconds,
    Map<String, String> validationErrors
) {
    public static ErrorResponse of(int status, String error, String message, String path) {
        return new ErrorResponse(status, error, message, path, Instant.now(), null, null);
    }
    
    public static ErrorResponse rateLimitExceeded(String path, long retryAfterSeconds) {
        return new ErrorResponse(
            429,
            "Too Many Requests",
            "Rate limit exceeded. Try again in " + retryAfterSeconds + " seconds.",
            path,
            Instant.now(),
            retryAfterSeconds,
            null
        );
    }
    
    public static ErrorResponse unauthorized(String path, String message) {
        return new ErrorResponse(401, "Unauthorized", message, path, Instant.now(), null, null);
    }
    
    public static ErrorResponse forbidden(String path, String message) {
        return new ErrorResponse(403, "Forbidden", message, path, Instant.now(), null, null);
    }
    
    public static ErrorResponse notFound(String path, String message) {
        return new ErrorResponse(404, "Not Found", message, path, Instant.now(), null, null);
    }
    
    public static ErrorResponse badRequest(String path, String message) {
        return new ErrorResponse(400, "Bad Request", message, path, Instant.now(), null, null);
    }
    
    public static ErrorResponse serviceUnavailable(String path, String message) {
        return new ErrorResponse(503, "Service Unavailable", message, path, Instant.now(), null, null);
    }
    
    public static ErrorResponse internalServerError(String path) {
        return new ErrorResponse(
            500, 
            "Internal Server Error", 
            "An unexpected error occurred", 
            path, 
            Instant.now(), 
            null, 
            null
        );
    }
}
