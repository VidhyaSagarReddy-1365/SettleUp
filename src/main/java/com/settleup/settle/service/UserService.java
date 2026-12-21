package com.settleup.settle.service;

import com.settleup.settle.dto.request.ChangePasswordRequest;
import com.settleup.settle.dto.request.UpdateProfileRequest;
import com.settleup.settle.dto.response.UserResponse;
import com.settleup.settle.entity.User;
import com.settleup.settle.exception.BadRequestException;
import com.settleup.settle.exception.ResourceNotFoundException;
import com.settleup.settle.exception.UnauthorizedException;
import com.settleup.settle.repository.UserRepository;
import com.settleup.settle.security.CustomUserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Provides authenticated user resolution, profile retrieval/updates,
 * and password management.
 */
@Service
@RequiredArgsConstructor
public class UserService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    /**
     * Extracts the currently authenticated user's database ID from the JWT SecurityContext.
     *
     * @return authenticated user's primary key
     * @throws UnauthorizedException if no authenticated principal is present
     */
    public Long getCurrentUserId() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !(authentication.getPrincipal() instanceof CustomUserPrincipal principal)) {
            throw new UnauthorizedException("Authentication required");
        }
        return principal.getId();
    }

    /**
     * Loads the persisted {@link User} entity for the currently authenticated JWT principal.
     *
     * @return persisted {@link User}
     */
    public User getCurrentUser() {
        Long userId = getCurrentUserId();
        return userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Authenticated user not found"));
    }

    /**
     * Returns the public profile DTO for the currently authenticated user.
     *
     * @return current user's {@link UserResponse}
     */
    @Transactional(readOnly = true)
    public UserResponse getProfile() {
        User user = getCurrentUser();
        return toUserResponse(user);
    }

    /**
     * Updates the authenticated user's display name.
     *
     * @param request validated profile update payload
     * @return updated {@link UserResponse}
     */
    @Transactional
    public UserResponse updateProfile(UpdateProfileRequest request) {
        User user = getCurrentUser();
        user.setName(request.name().trim());
        User saved = userRepository.save(user);
        return toUserResponse(saved);
    }

    /**
     * Verifies the user's current password and updates it to a new BCrypt-hashed password.
     *
     * @param request validated password change payload
     */
    @Transactional
    public void changePassword(ChangePasswordRequest request) {
        User user = getCurrentUser();
        if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new BadRequestException("Current password is incorrect");
        }
        if (passwordEncoder.matches(request.newPassword(), user.getPasswordHash())) {
            throw new BadRequestException("New password must differ from current password");
        }
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        userRepository.save(user);
    }

    /**
     * Converts a {@link User} entity to a safe {@link UserResponse} omitting password hashes.
     *
     * @param user persisted user entity
     * @return public user response
     */
    public static UserResponse toUserResponse(User user) {
        return new UserResponse(user.getId(), user.getName(), user.getEmail());
    }
}
