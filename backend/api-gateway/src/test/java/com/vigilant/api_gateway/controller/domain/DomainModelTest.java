package com.vigilant.api_gateway.controller.domain;

import com.vigilant.api_gateway.service.RateLimitService.RateLimitResponse;
import com.vigilant.api_gateway.service.RateLimitService.RateLimitStatus;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class DomainModelTest {

    @Test
    void rateLimitResponse_Allowed_CreatesAllowedResponse() {
        RateLimitResponse response = RateLimitResponse.allowed(45);
        assertTrue(response.allowed());
        assertEquals(45, response.remaining());
        assertEquals(0, response.retryAfter());
        assertNotNull(response.timestamp());
    }

    @Test
    void rateLimitResponse_Denied_CreatesDeniedResponse() {
        RateLimitResponse response = RateLimitResponse.denied(30);
        assertFalse(response.allowed());
        assertEquals(0, response.remaining());
        assertEquals(30, response.retryAfter());
    }

    @Test
    void rateLimitStatus_RecordsAllFields() {
        RateLimitStatus status = new RateLimitStatus("client-1", 25, 100, 1234567890L, false);
        assertEquals("client-1", status.clientKey());
        assertEquals(25, status.remaining());
        assertEquals(100, status.limit());
        assertEquals(1234567890L, status.resetTime());
        assertFalse(status.isLimited());
    }
}
