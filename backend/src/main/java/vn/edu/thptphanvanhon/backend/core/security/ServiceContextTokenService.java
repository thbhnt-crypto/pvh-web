package vn.edu.thptphanvanhon.backend.core.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jws;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.time.Instant;
import java.util.*;

/**
 * Standard JWT/JWS Signed Service-Context Token Service.
 * Implements internal Java &lt;-&gt; Python service authentication contract:
 * - Strictly pinned to HS256 (HMAC-SHA256) regardless of configured secret length.
 * - Secret must be &gt;= 32 bytes (256 bits); padding is forbidden.
 * - Enforces required method, path, and body SHA-256 digest bindings.
 * - Enforces required 'jti' UUID nonce identifier. Note: jti serves as a mandatory nonce;
 *   full distributed stateful replay-cache tracking is integrated at service consumption in M11.
 * - Enforces strict max 60-second validity window and clock skew bounds.
 * - Protects reserved claims from caller overrides.
 */
@Service
public class ServiceContextTokenService {

    public static final String EXPECTED_ALGORITHM = "HS256";
    public static final long MAX_TOKEN_VALIDITY_SECONDS = 60L;
    public static final long CLOCK_SKEW_LEEWAY_SECONDS = 5L;

    private static final Set<String> RESERVED_CLAIMS = Set.of(
            "iss", "sub", "aud", "exp", "nbf", "iat", "jti",
            "method", "path", "body_sha256"
    );

    private final SecretKey signingKey;
    private final String issuer;
    private final String audience;

    public ServiceContextTokenService(
            @Value("${app.security.service-jwt-secret}") String secret,
            @Value("${app.security.jwt-issuer:thpt-pvh-backend}") String issuer,
            @Value("${app.security.jwt-audience:thpt-pvh-ai}") String audience) {
        if (secret == null || secret.getBytes(StandardCharsets.UTF_8).length < 32) {
            throw new IllegalArgumentException("Configured service JWT secret must be at least 32 bytes (256 bits); padding is forbidden.");
        }
        if (issuer == null || issuer.isBlank()) {
            throw new IllegalArgumentException("Configured service JWT issuer cannot be blank.");
        }
        if (audience == null || audience.isBlank()) {
            throw new IllegalArgumentException("Configured service JWT audience cannot be blank.");
        }

        this.signingKey = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        this.issuer = issuer;
        this.audience = audience;
    }

    public String generateServiceToken(String method, String path, byte[] bodyBytes, Map<String, Object> callerClaims) {
        return generateBoundToken(method, path, bodyBytes, null, callerClaims);
    }

    public String generateServiceTokenForSubject(String method, String path, byte[] bodyBytes, String subject, Map<String, Object> callerClaims) {
        if (subject == null || subject.isBlank()) throw new IllegalArgumentException("Service subject required");
        return generateBoundToken(method, path, bodyBytes, subject, callerClaims);
    }

    private String generateBoundToken(String method, String path, byte[] bodyBytes, String subject, Map<String, Object> callerClaims) {
        validateMethodAndPath(method, path);

        if (callerClaims != null) {
            for (String key : callerClaims.keySet()) {
                if (RESERVED_CLAIMS.contains(key)) {
                    throw new IllegalArgumentException("Caller is not allowed to override reserved JWT claim: " + key);
                }
            }
        }

        Instant now = Instant.now();
        Instant expiry = now.plusSeconds(MAX_TOKEN_VALIDITY_SECONDS);
        String bodyHash = computeSha256(bodyBytes != null ? bodyBytes : new byte[0]);
        String jti = UUID.randomUUID().toString();

        var builder = Jwts.builder()
                .issuer(issuer)
                .audience().add(audience).and()
                .id(jti)
                .issuedAt(Date.from(now))
                .expiration(Date.from(expiry))
                .claim("method", method.toUpperCase())
                .claim("path", path)
                .claim("body_sha256", bodyHash);

        if (callerClaims != null && !callerClaims.isEmpty()) {
            builder.claims(callerClaims);
        }

        if (subject != null) builder.subject(subject);
        // Explicitly pin signing algorithm to HS256 regardless of key length
        return builder.signWith(signingKey, Jwts.SIG.HS256).compact();
    }

    public Claims verifyServiceToken(String token, String expectedMethod, String expectedPath, byte[] expectedBodyBytes) {
        if (token == null || token.isBlank()) {
            throw new JwtException("Service context token is required");
        }
        validateMethodAndPath(expectedMethod, expectedPath);

        Jws<Claims> jws = Jwts.parser()
                .verifyWith(signingKey)
                .requireIssuer(issuer)
                .requireAudience(audience)
                .build()
                .parseSignedClaims(token);

        // 1. Enforce strict HS256 algorithm verification
        String alg = jws.getHeader().getAlgorithm();
        if (!EXPECTED_ALGORITHM.equalsIgnoreCase(alg)) {
            throw new JwtException("Invalid JWT algorithm: expected " + EXPECTED_ALGORITHM + " but found " + alg);
        }

        Claims claims = jws.getPayload();

        // 2. Enforce jti presence and valid UUID format
        String jti = claims.getId();
        if (jti == null || jti.isBlank()) {
            throw new JwtException("Service token missing required 'jti' claim");
        }
        try {
            UUID.fromString(jti);
        } catch (IllegalArgumentException e) {
            throw new JwtException("Service token 'jti' is not a valid UUID: " + jti);
        }

        // 3. Enforce iat and exp timestamps with max 60s window
        Date issuedAtDate = claims.getIssuedAt();
        if (issuedAtDate == null) {
            throw new JwtException("Service token missing required 'iat' claim");
        }
        Date expirationDate = claims.getExpiration();
        if (expirationDate == null) {
            throw new JwtException("Service token missing required 'exp' claim");
        }

        Instant now = Instant.now();
        Instant iat = issuedAtDate.toInstant();
        Instant exp = expirationDate.toInstant();

        // Clock skew check on iat
        if (iat.isAfter(now.plusSeconds(CLOCK_SKEW_LEEWAY_SECONDS))) {
            throw new JwtException("Service token was issued in the future: " + iat);
        }

        // Token must not be older than MAX_TOKEN_VALIDITY_SECONDS
        if (now.isAfter(iat.plusSeconds(MAX_TOKEN_VALIDITY_SECONDS + CLOCK_SKEW_LEEWAY_SECONDS))) {
            throw new JwtException("Service token expired: issued more than " + MAX_TOKEN_VALIDITY_SECONDS + " seconds ago");
        }

        // Validity window between iat and exp must not exceed MAX_TOKEN_VALIDITY_SECONDS
        long tokenDuration = Duration.between(iat, exp).getSeconds();
        if (tokenDuration > MAX_TOKEN_VALIDITY_SECONDS) {
            throw new JwtException("Service token validity window (" + tokenDuration + "s) exceeds maximum allowed (" + MAX_TOKEN_VALIDITY_SECONDS + "s)");
        }

        if (exp.isBefore(now)) {
            throw new JwtException("Service token has expired at: " + exp);
        }

        // 4. Enforce method binding
        String tokenMethod = claims.get("method", String.class);
        if (tokenMethod == null || !tokenMethod.equalsIgnoreCase(expectedMethod)) {
            throw new JwtException("Service token method mismatch: expected " + expectedMethod + " but got " + tokenMethod);
        }

        // 5. Enforce path binding
        String tokenPath = claims.get("path", String.class);
        if (tokenPath == null || !tokenPath.equals(expectedPath)) {
            throw new JwtException("Service token path mismatch: expected " + expectedPath + " but got " + tokenPath);
        }

        // 6. Enforce body SHA-256 digest binding
        String expectedBodyHash = computeSha256(expectedBodyBytes != null ? expectedBodyBytes : new byte[0]);
        String tokenBodyHash = claims.get("body_sha256", String.class);
        if (tokenBodyHash == null || !tokenBodyHash.equalsIgnoreCase(expectedBodyHash)) {
            throw new JwtException("Service token body digest mismatch: expected " + expectedBodyHash + " but got " + tokenBodyHash);
        }

        return claims;
    }

    private void validateMethodAndPath(String method, String path) {
        if (method == null || method.isBlank()) {
            throw new IllegalArgumentException("HTTP method must not be null or blank");
        }
        if (path == null || path.isBlank() || !path.startsWith("/")) {
            throw new IllegalArgumentException("Request path must not be null or blank, and must start with '/'");
        }
    }

    public String computeSha256(byte[] data) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(data);
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 algorithm unavailable", e);
        }
    }
}
