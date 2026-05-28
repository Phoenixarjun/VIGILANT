package com.vigilant.alert_service.exception;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.core.MethodParameter;
import org.springframework.validation.BeanPropertyBindingResult;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;

class GlobalExceptionHandlerTest {

    private GlobalExceptionHandler exceptionHandler;
    private MockHttpServletRequest request;

    @BeforeEach
    void setUp() {
        exceptionHandler = new GlobalExceptionHandler();
        request = new MockHttpServletRequest();
        request.setRequestURI("/api/v1/alerts/test");
    }

    @Test
    void testHandleAlertNotFound() {
        AlertNotFoundException ex = new AlertNotFoundException("Alert not found");
        ResponseEntity<ErrorResponse> response = exceptionHandler.handleAlertNotFound(ex, request);

        assertNotNull(response);
        assertEquals(HttpStatus.NOT_FOUND, response.getStatusCode());
        assertEquals("Alert not found", response.getBody().error());
        assertEquals("/api/v1/alerts/test", response.getBody().path());
        assertEquals(HttpStatus.NOT_FOUND.value(), response.getBody().status());
        assertNotNull(response.getBody().timestamp());
    }

    @Test
    void testHandleConcurrency() {
        AlertConcurrencyException ex = new AlertConcurrencyException("Alert state conflict");
        ResponseEntity<ErrorResponse> response = exceptionHandler.handleConcurrency(ex, request);

        assertNotNull(response);
        assertEquals(HttpStatus.CONFLICT, response.getStatusCode());
        assertEquals("Alert state conflict", response.getBody().error());
        assertEquals("/api/v1/alerts/test", response.getBody().path());
        assertEquals(HttpStatus.CONFLICT.value(), response.getBody().status());
    }

    @Test
    void testHandleOptimisticLockingFailure() {
        org.springframework.orm.ObjectOptimisticLockingFailureException ex =
                new org.springframework.orm.ObjectOptimisticLockingFailureException(Object.class, "id") {};

        ResponseEntity<ErrorResponse> response = exceptionHandler.handleOptimisticLockingFailure(ex, request);

        assertNotNull(response);
        assertEquals(HttpStatus.CONFLICT, response.getStatusCode());
        assertEquals("This case was already claimed or modified by another investigator. Please refresh your view.", response.getBody().error());
    }

    @Test
    void testHandleUnauthorized() {
        UnauthorizedAlertAccessException ex = new UnauthorizedAlertAccessException("Not allowed");
        ResponseEntity<ErrorResponse> response = exceptionHandler.handleUnauthorized(ex, request);

        assertNotNull(response);
        assertEquals(HttpStatus.FORBIDDEN, response.getStatusCode());
        assertEquals("Not allowed", response.getBody().error());
    }

    @Test
    void testHandleValidationExceptions() {
        // Constructing a minimum valid MethodArgumentNotValidException via reflection/mock
        MethodParameter parameter = mock(MethodParameter.class);
        BeanPropertyBindingResult bindingResult = new BeanPropertyBindingResult(new Object(), "target");
        MethodArgumentNotValidException ex = new MethodArgumentNotValidException(parameter, bindingResult);

        ResponseEntity<ErrorResponse> response = exceptionHandler.handleValidationExceptions(ex, request);

        assertNotNull(response);
        assertEquals(HttpStatus.BAD_REQUEST, response.getStatusCode());
        assertEquals("Validation failed", response.getBody().error());
    }

    @Test
    void testHandleGlobalException() {
        Exception ex = new Exception("Fatal system error");
        ResponseEntity<ErrorResponse> response = exceptionHandler.handleGlobalException(ex, request);

        assertNotNull(response);
        assertEquals(HttpStatus.INTERNAL_SERVER_ERROR, response.getStatusCode());
        assertEquals("Internal server error", response.getBody().error());
    }
}
