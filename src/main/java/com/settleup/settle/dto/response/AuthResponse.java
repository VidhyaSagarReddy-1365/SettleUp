package com.settleup.settle.dto.response;

/**
 * Response payload issued upon successful login containing the JWT access token
 * and authenticated user summary.
 *
 * @param accessToken signed Bearer JWT string
 * @param tokenType   token scheme (always {@code Bearer})
 * @param expiresInMs token validity duration in milliseconds
 * @param user        authenticated user's public profile
 */
public record AuthResponse(
        String accessToken,
        String tokenType,
        long expiresInMs,
        UserResponse user
) {
}
