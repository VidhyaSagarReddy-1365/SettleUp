package com.settleup.settle.dto.response;

public record UserResponse(
        Long userId,
        String name,
        String email
) {
}