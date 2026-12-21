package com.settleup.settle.exception;

/**
 * Thrown when an operation conflicts with existing state (e.g., duplicate email or invitation).
 */
public class ConflictException extends RuntimeException {
    public ConflictException(String message) {
        super(message);
    }
}
