package com.vigilant.api_gateway.exception;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class ErrorResponseTest {

    @Test
    void of_CreatesStandardError() {
        ErrorResponse response = ErrorResponse.of(400, "Bad Request", "Invalid input", "/api/test");
        assertEquals(400, response.status());
        assertEquals("Bad Request", response.error());
        assertEquals("Invalid input", response.message());
        assertEquals("/api/test", response.path());
        assertNotNull(response.timestamp());
        assertNull(response.retryAfterSeconds());
    }

    @Test
    void rateLimitExceeded_Creates429Error() {
        ErrorResponse response = ErrorResponse.rateLimitExceeded("/api/test", 30);
        assertEquals(429, response.status());
        assertEquals("Too Many Requests", response.error());
        assertTrue(response.message().contains("Rate limit exceeded"));
        assertEquals(30, response.retryAfterSeconds());
    }

    @Test
    void unauthorized_Creates401Error() {
        ErrorResponse response = ErrorResponse.unauthorized("/api/test", "Missing token");
        assertEquals(401, response.status());
        assertEquals("Unauthorized", response.error());
        assertEquals("Missing token", response.message());
    }

    @Test
    void forbidden_Creates403Error() {
        ErrorResponse response = ErrorResponse.forbidden("/api/test", "Access denied");
        assertEquals(403, response.status());
        assertEquals("Forbidden", response.error());
    }

    @Test
    void notFound_Creates404Error() {
        ErrorResponse response = ErrorResponse.notFound("/api/test", "User not found");
        assertEquals(404, response.status());
        assertEquals("Not Found", response.error());
    }

    @Test
    void badRequest_Creates400Error() {
        ErrorResponse response = ErrorResponse.badRequest("/api/test", "Validation failed");
        assertEquals(400, response.status());
        assertEquals("Bad Request", response.error());
    }

    @Test
    void serviceUnavailable_Creates503Error() {
        ErrorResponse response = ErrorResponse.serviceUnavailable("/api/test", "Service down");
        assertEquals(503, response.status());
        assertEquals("Service Unavailable", response.error());
    }

    @Test
    void internalServerError_Creates500Error() {
        ErrorResponse response = ErrorResponse.internalServerError("/api/test");
        assertEquals(500, response.status());
        assertEquals("Internal Server Error", response.error());
    }
}
