package com.vigilant.api_gateway.exception;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class RateLimitExceededExceptionTest {

    @Test
    void constructor_WithAllFields_SetsCorrectValues() {
        RateLimitExceededException ex = new RateLimitExceededException("192.168.1.1", "/api/test", 30);
        assertEquals("192.168.1.1", ex.getClientIp());
        assertEquals("/api/test", ex.getPath());
        assertEquals(30, ex.getRetryAfterSeconds());
        assertTrue(ex.getMessage().contains("192.168.1.1"));
        assertTrue(ex.getMessage().contains("/api/test"));
    }

    @Test
    void constructor_WithRetryOnly_SetsDefaults() {
        RateLimitExceededException ex = new RateLimitExceededException(60);
        assertEquals("unknown", ex.getClientIp());
        assertEquals("unknown", ex.getPath());
        assertEquals(60, ex.getRetryAfterSeconds());
    }
}
