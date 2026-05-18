package com.vigilant.alert_service.exception;

public class AlertConcurrencyException extends RuntimeException {
    public AlertConcurrencyException(String message) {
        super(message);
    }
}
