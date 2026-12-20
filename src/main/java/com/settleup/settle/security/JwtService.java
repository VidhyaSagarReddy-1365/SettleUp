package com.settleup.settle.security;

import com.nimbusds.jose.JOSEException;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.JWSSigner;
import com.nimbusds.jose.JWSVerifier;
import com.nimbusds.jose.crypto.MACSigner;
import com.nimbusds.jose.crypto.MACVerifier;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import com.settleup.settle.entity.User;
import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.text.ParseException;
import java.time.Instant;
import java.util.Date;
import java.util.Optional;

/**
 * Handles creation and cryptographic verification of HMAC-SHA256 JSON Web Tokens (JWT)
 * using the Nimbus JOSE + JWT library.
 */
@Service
public class JwtService {

    /** Claim key storing the authenticated user's numeric database ID. */
    private static final String USER_ID_CLAIM = "userId";

    /** Raw JWT signing secret configured via environment variable {@code JWT_SECRET}. */
    @Value("${app.jwt.secret}")
    private String jwtSecret;

    /** Token validity duration in milliseconds (defaults to 1 hour). */
    @Value("${app.jwt.expiration-ms:3600000}")
    private long expirationMs;

    /** Derived 256-bit HMAC key bytes used for signing and verifying tokens. */
    private byte[] signingKey;

    /**
     * Derives a 256-bit signing key from {@code app.jwt.secret} on startup.
     * Hashing via SHA-256 ensures a fixed 32-byte key suitable for HS256.
     */
    @PostConstruct
    protected void initKey() {
        if (jwtSecret == null || jwtSecret.isBlank()) {
            throw new IllegalStateException("JWT secret must be configured via app.jwt.secret / JWT_SECRET");
        }
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            this.signingKey = digest.digest(jwtSecret.getBytes(StandardCharsets.UTF_8));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 algorithm unavailable for JWT key derivation", ex);
        }
    }

    /**
     * Generates a signed HS256 JWT containing the user's email as subject and user ID claim.
     *
     * @param user authenticated user entity
     * @return serialized compact JWT string
     */
    public String generateToken(User user) {
        Instant now = Instant.now();
        Instant expiresAt = now.plusMillis(expirationMs);

        JWTClaimsSet claims = new JWTClaimsSet.Builder()
                .subject(user.getEmail())
                .claim(USER_ID_CLAIM, user.getId())
                .issueTime(Date.from(now))
                .expirationTime(Date.from(expiresAt))
                .build();

        try {
            SignedJWT signedJwt = new SignedJWT(new JWSHeader(JWSAlgorithm.HS256), claims);
            JWSSigner signer = new MACSigner(signingKey);
            signedJwt.sign(signer);
            return signedJwt.serialize();
        } catch (JOSEException ex) {
            throw new IllegalStateException("Failed to sign JWT token", ex);
        }
    }

    /**
     * Validates a JWT's signature and expiration timestamp and returns the subject email.
     *
     * @param token compact JWT string
     * @return optional email subject if the token is authentic and unexpired
     */
    public Optional<String> validateAndExtractEmail(String token) {
        try {
            SignedJWT signedJwt = SignedJWT.parse(token);
            JWSVerifier verifier = new MACVerifier(signingKey);
            if (!signedJwt.verify(verifier)) {
                return Optional.empty();
            }

            JWTClaimsSet claims = signedJwt.getJWTClaimsSet();
            Date expiration = claims.getExpirationTime();
            if (expiration == null || expiration.before(new Date())) {
                return Optional.empty();
            }
            return Optional.ofNullable(claims.getSubject());
        } catch (ParseException | JOSEException ex) {
            return Optional.empty();
        }
    }

    /**
     * Returns configured token expiration duration in milliseconds.
     *
     * @return expiration duration in milliseconds
     */
    public long getExpirationMs() {
        return expirationMs;
    }
}
