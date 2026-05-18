package com.vigilant.alert_service.exception;

public class UnauthorizedAlertAccessException extends RuntimeException {
    public UnauthorizedAlertAccessException(String message) {
        super(message);
    }
}
