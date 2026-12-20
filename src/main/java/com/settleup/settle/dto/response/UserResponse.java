package com.settleup.settle.dto.response;

/**
 * Public user profile representation returned by auth and user endpoints.
 * Password hashes are intentionally excluded.
 *
 * @param userId unique user identifier
 * @param name   display name
 * @param email  normalized email address
 */
public record UserResponse(
        Long userId,
        String name,
        String email
) {
}
