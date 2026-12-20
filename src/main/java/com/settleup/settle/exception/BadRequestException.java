package com.settleup.settle.exception;

/**
 * Thrown when client input fails business-rule validation.
 */
public class BadRequestException extends RuntimeException {
    public BadRequestException(String message) {
        super(message);
    }
}
