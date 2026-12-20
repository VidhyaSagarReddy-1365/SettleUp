package com.settleup.settle.dto.response;

public record ApiResponse<T>(
        boolean success,
        String message,
        T data
) {
}