package com.settleup.settle.controller;

import com.settleup.settle.dto.request.ChangePasswordRequest;
import com.settleup.settle.dto.request.UpdateProfileRequest;
import com.settleup.settle.dto.response.ApiResponse;
import com.settleup.settle.dto.response.UserResponse;
import com.settleup.settle.service.UserService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Protected endpoints for retrieving and updating the logged-in user's profile
 * and password under {@code /api/v1/users}.
 */
@RestController
@RequestMapping("/api/v1/users")
@RequiredArgsConstructor
public class UserController {

    private final UserService userService;

    /**
     * Retrieves the profile of the user identified by the Bearer JWT.
     *
     * @return authenticated user's profile
     */
    @GetMapping("/me")
    public ResponseEntity<ApiResponse<UserResponse>> getCurrentUserProfile() {
        return ResponseEntity.ok(ApiResponse.ok("Profile fetched successfully", userService.getProfile()));
    }

    /**
     * Updates the authenticated user's profile display name.
     *
     * @param request validated profile update request
     * @return updated user profile
     */
    @PutMapping("/me")
    public ResponseEntity<ApiResponse<UserResponse>> updateCurrentUserProfile(
            @Valid @RequestBody UpdateProfileRequest request
    ) {
        UserResponse updated = userService.updateProfile(request);
        return ResponseEntity.ok(ApiResponse.ok("Profile updated successfully", updated));
    }

    /**
     * Changes the authenticated user's password after verifying their current password.
     *
     * @param request validated password change request
     * @return confirmation message
     */
    @PutMapping("/me/password")
    public ResponseEntity<ApiResponse<Void>> changePassword(@Valid @RequestBody ChangePasswordRequest request) {
        userService.changePassword(request);
        return ResponseEntity.ok(ApiResponse.ok("Password updated successfully"));
    }
}
