package com.settleup.settle.controller;

import com.settleup.settle.dto.request.LoginRequest;
import com.settleup.settle.dto.request.RegisterRequest;
import com.settleup.settle.dto.response.ApiResponse;
import com.settleup.settle.dto.response.AuthResponse;
import com.settleup.settle.dto.response.UserResponse;
import com.settleup.settle.service.AuthService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Public authentication endpoints for user registration and JWT login under {@code /api/v1/auth}.
 */
@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;

    /**
     * Registers a new user account.
     *
     * @param request validated registration details
     * @return HTTP 201 Created with the newly registered user's profile
     */
    @PostMapping("/register")
    public ResponseEntity<ApiResponse<UserResponse>> register(@Valid @RequestBody RegisterRequest request) {
        UserResponse user = authService.register(request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("User registered successfully", user));
    }

    /**
     * Authenticates a user and returns a signed Bearer JWT.
     *
     * @param request validated login credentials
     * @return HTTP 200 OK with access token and user details
     */
    @PostMapping("/login")
    public ResponseEntity<ApiResponse<AuthResponse>> login(@Valid @RequestBody LoginRequest request) {
        AuthResponse auth = authService.login(request);
        return ResponseEntity.ok(ApiResponse.ok("Login successful", auth));
    }
}
