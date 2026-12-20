package com.settleup.settle.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Request payload for changing the authenticated user's password.
 *
 * @param currentPassword existing password for verification
 * @param newPassword     replacement password (8 to 72 characters)
 */
public record ChangePasswordRequest(

        @NotBlank(message = "Current password is required")
        String currentPassword,

        @NotBlank(message = "New password is required")
        @Size(min = 8, max = 72, message = "New password must contain 8 to 72 characters")
        String newPassword
) {
}
