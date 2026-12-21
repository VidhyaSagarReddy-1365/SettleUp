package com.settleup.settle.exception;

/**
 * Thrown when authentication fails due to missing, invalid, or expired credentials.
 */
public class UnauthorizedException extends RuntimeException {
    public UnauthorizedException(String message) {
        super(message);
    }
}
