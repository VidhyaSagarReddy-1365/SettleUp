package com.settleup.settle.exception;

/**
 * Thrown when an authenticated user lacks permission for the requested resource or action.
 */
public class ForbiddenException extends RuntimeException {
    public ForbiddenException(String message) {
        super(message);
    }
}
