package com.settleup.settle.service;

import com.settleup.settle.dto.request.LoginRequest;
import com.settleup.settle.dto.request.RegisterRequest;
import com.settleup.settle.dto.response.AuthResponse;
import com.settleup.settle.dto.response.UserResponse;
import com.settleup.settle.entity.User;
import com.settleup.settle.exception.ConflictException;
import com.settleup.settle.exception.UnauthorizedException;
import com.settleup.settle.repository.UserRepository;
import com.settleup.settle.security.JwtService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;

/**
 * Handles user registration, email normalization, BCrypt credential verification,
 * and JWT issuance upon login.
 */
@Service
@RequiredArgsConstructor
public class AuthService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuthenticationManager authenticationManager;
    private final JwtService jwtService;

    /**
     * Registers a new SettleUp user after normalizing email and verifying uniqueness.
     *
     * @param request validated registration request
     * @return created user's public profile
     */
    @Transactional
    public UserResponse register(RegisterRequest request) {
        String normalizedEmail = normalizeEmail(request.email());
        if (userRepository.existsByEmail(normalizedEmail)) {
            throw new ConflictException("An account with this email already exists");
        }

        User user = User.builder()
                .name(request.name().trim())
                .email(normalizedEmail)
                .passwordHash(passwordEncoder.encode(request.password()))
                .build();

        User saved = userRepository.save(user);
        return UserService.toUserResponse(saved);
    }

    /**
     * Authenticates a user via Spring Security and generates a signed Bearer JWT.
     *
     * @param request validated login request
     * @return JWT token payload with user profile
     */
    @Transactional(readOnly = true)
    public AuthResponse login(LoginRequest request) {
        String normalizedEmail = normalizeEmail(request.email());

        try {
            authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(normalizedEmail, request.password())
            );
        } catch (BadCredentialsException ex) {
            throw new UnauthorizedException("Invalid email or password");
        }

        User user = userRepository.findByEmail(normalizedEmail)
                .orElseThrow(() -> new UnauthorizedException("Invalid email or password"));

        String token = jwtService.generateToken(user);
        return new AuthResponse(
                token,
                "Bearer",
                jwtService.getExpirationMs(),
                UserService.toUserResponse(user)
        );
    }

    /**
     * Normalizes an email address by trimming surrounding whitespace and converting to lowercase.
     *
     * @param rawEmail email input from client
     * @return normalized email string
     */
    public static String normalizeEmail(String rawEmail) {
        return rawEmail == null ? "" : rawEmail.trim().toLowerCase(Locale.ROOT);
    }
}
