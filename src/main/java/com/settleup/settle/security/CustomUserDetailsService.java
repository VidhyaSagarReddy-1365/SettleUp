package com.settleup.settle.security;

import com.settleup.settle.entity.User;
import com.settleup.settle.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

import java.util.Locale;

/**
 * Loads SettleUp user details from PostgreSQL for Spring Security authentication
 * and JWT filter verification.
 */
@Service
@RequiredArgsConstructor
public class CustomUserDetailsService implements UserDetailsService {

    private final UserRepository userRepository;

    /**
     * Loads a user by normalized email address.
     *
     * @param email raw or normalized login email
     * @return authenticated user principal
     * @throws UsernameNotFoundException if no account exists with the given email
     */
    @Override
    public UserDetails loadUserByUsername(String email) throws UsernameNotFoundException {
        String normalized = email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
        User user = userRepository.findByEmail(normalized)
                .orElseThrow(() -> new UsernameNotFoundException("User not found for email: " + normalized));
        return new CustomUserPrincipal(user);
    }
}
