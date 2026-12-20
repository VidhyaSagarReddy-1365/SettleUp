package com.settleup.settle.exception;

/**
 * Thrown when a requested domain entity (user, group, expense, etc.) does not exist.
 */
public class ResourceNotFoundException extends RuntimeException {
    public ResourceNotFoundException(String message) {
        super(message);
    }
}
