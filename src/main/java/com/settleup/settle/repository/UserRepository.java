package com.settleup.settle.repository;

import com.settleup.settle.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

/**
 * Spring Data JPA repository for {@link User} persistence and lookup operations.
 */
public interface UserRepository extends JpaRepository<User, Long> {

    /**
     * Finds a user by their normalized email address.
     *
     * @param email lowercase trimmed email address
     * @return optional matching user
     */
    Optional<User> findByEmail(String email);

    /**
     * Checks whether a user already exists with the given email address.
     *
     * @param email lowercase trimmed email address
     * @return {@code true} if an account is already registered with the email
     */
    boolean existsByEmail(String email);
}
