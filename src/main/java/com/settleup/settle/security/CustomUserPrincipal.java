package com.settleup.settle.security;

import com.settleup.settle.entity.User;
import lombok.Getter;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.util.Collection;
import java.util.List;

/**
 * Custom {@link UserDetails} implementation encapsulating the authenticated SettleUp user's
 * ID, display name, email, and BCrypt password hash.
 */
@Getter
public class CustomUserPrincipal implements UserDetails {

    /** Unique database identifier of the authenticated user. */
    private final Long id;

    /** Display name of the user. */
    private final String name;

    /** Normalized login email used as the Spring Security username. */
    private final String email;

    /** BCrypt-encoded password hash. */
    private final String passwordHash;

    /** Granted authorities assigned to every authenticated user. */
    private final Collection<? extends GrantedAuthority> authorities;

    /**
     * Constructs a security principal from a persisted {@link User} entity.
     *
     * @param user authenticated user entity
     */
    public CustomUserPrincipal(User user) {
        this.id = user.getId();
        this.name = user.getName();
        this.email = user.getEmail();
        this.passwordHash = user.getPasswordHash();
        this.authorities = List.of(new SimpleGrantedAuthority("ROLE_USER"));
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return authorities;
    }

    @Override
    public String getPassword() {
        return passwordHash;
    }

    @Override
    public String getUsername() {
        return email;
    }
}
