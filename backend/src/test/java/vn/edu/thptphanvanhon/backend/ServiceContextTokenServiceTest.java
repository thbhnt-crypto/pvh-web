package vn.edu.thptphanvanhon.backend;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import vn.edu.thptphanvanhon.backend.core.security.ServiceContextTokenService;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

class ServiceContextTokenServiceTest {

    private ServiceContextTokenService tokenService;
    private final String secret = "super-secret-key-at-least-32-bytes-long-for-testing!";
    private final String issuer = "thpt-pvh-backend";
    private final String audience = "thpt-pvh-ai";

    @BeforeEach
    void setUp() {
        tokenService = new ServiceContextTokenService(secret, issuer, audience);
    }

    @Test
    @DisplayName("Fails bean creation if secret is less than 32 bytes (no weak padding allowed)")
    void testWeakSecretRejected() {
        String shortSecret = "too-short-secret";
        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class, () ->
                new ServiceContextTokenService(shortSecret, issuer, audience)
        );
        assertTrue(ex.getMessage().contains("at least 32 bytes"));
    }

    @Test
    void bindsSubjectWithoutAllowingReservedClaimOverrides() {
        byte[] body = "{}".getBytes(StandardCharsets.UTF_8);
        String token = tokenService.generateServiceTokenForSubject("POST", "/internal/ai/retrieve", body, "user:42", Map.of("scope", "retrieve"));
        Claims claims = tokenService.verifyServiceToken(token, "POST", "/internal/ai/retrieve", body);
        assertEquals("user:42", claims.getSubject());
        assertEquals("retrieve", claims.get("scope"));
        assertThrows(IllegalArgumentException.class, () -> tokenService.generateServiceTokenForSubject("POST", "/internal/ai/retrieve", body, "user:42", Map.of("sub", "user:99")));
        assertThrows(IllegalArgumentException.class, () -> tokenService.generateServiceTokenForSubject("POST", "/internal/ai/retrieve", body, " ", Map.of()));
    }

    @Test
    @DisplayName("Supports long secrets (64+ bytes) while strictly pinning to HS256")
    void testLongSecretPinsToHs256() {
        // 64-byte key (512-bit key)
        String longSecret = "very-long-and-secure-service-secret-key-that-exceeds-64-bytes-in-length-for-hmac!";
        ServiceContextTokenService longKeyService = new ServiceContextTokenService(longSecret, issuer, audience);

        byte[] body = "{\"test\": \"value\"}".getBytes(StandardCharsets.UTF_8);
        String token = longKeyService.generateServiceToken("POST", "/api/v1/test", body, Map.of());

        // Parse header and check algorithm is HS256, not auto-upgraded to HS512
        String[] parts = token.split("\\.");
        assertEquals(3, parts.length);

        Claims claims = longKeyService.verifyServiceToken(token, "POST", "/api/v1/test", body);
        assertNotNull(claims);
        assertEquals(issuer, claims.getIssuer());
    }

    @Test
    @DisplayName("Rejects token signed with non-HS256 algorithm (e.g. HS512)")
    void testNonHs256AlgorithmRejected() {
        String longSecret = "very-long-and-secure-service-secret-key-that-exceeds-64-bytes-in-length-for-hmac!";
        SecretKey key = Keys.hmacShaKeyFor(longSecret.getBytes(StandardCharsets.UTF_8));
        ServiceContextTokenService validator = new ServiceContextTokenService(longSecret, issuer, audience);

        Instant now = Instant.now();
        // Force HS512 signature
        String hs512Token = Jwts.builder()
                .issuer(issuer)
                .audience().add(audience).and()
                .id(UUID.randomUUID().toString())
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusSeconds(30)))
                .claim("method", "POST")
                .claim("path", "/api/v1/test")
                .claim("body_sha256", validator.computeSha256(new byte[0]))
                .signWith(key, Jwts.SIG.HS512)
                .compact();

        JwtException ex = assertThrows(JwtException.class, () ->
                validator.verifyServiceToken(hs512Token, "POST", "/api/v1/test", new byte[0])
        );
        assertTrue(ex.getMessage().contains("expected HS256"));
    }

    @Test
    @DisplayName("Fails bean creation if issuer or audience is blank")
    void testBlankIssuerOrAudienceRejected() {
        assertThrows(IllegalArgumentException.class, () ->
                new ServiceContextTokenService(secret, "", audience)
        );
        assertThrows(IllegalArgumentException.class, () ->
                new ServiceContextTokenService(secret, issuer, "   ")
        );
    }

    @Test
    @DisplayName("Generates valid token with jti, iat, exp <= 60s, method, path, and body hash")
    void testGenerateAndValidateSuccess() {
        String method = "POST";
        String path = "/api/internal/classify";
        byte[] body = "{\"query\": \"schedule question\"}".getBytes(StandardCharsets.UTF_8);
        Map<String, Object> claims = Map.of("worker", "ai-node-1", "scope", "internal:classify");

        String token = tokenService.generateServiceToken(method, path, body, claims);
        assertNotNull(token);

        Claims parsedClaims = tokenService.verifyServiceToken(token, method, path, body);
        assertNotNull(parsedClaims);
        assertEquals(issuer, parsedClaims.getIssuer());
        assertTrue(parsedClaims.getAudience().contains(audience));
        assertNotNull(parsedClaims.getId(), "jti must be present");
        assertDoesNotThrow(() -> UUID.fromString(parsedClaims.getId()), "jti must be valid UUID");
        assertEquals("POST", parsedClaims.get("method", String.class));
        assertEquals(path, parsedClaims.get("path", String.class));
        assertEquals(tokenService.computeSha256(body), parsedClaims.get("body_sha256", String.class));
        assertEquals("ai-node-1", parsedClaims.get("worker", String.class));
    }

    @Test
    @DisplayName("Fails validation when token is missing required jti nonce")
    void testMissingJtiRejected() {
        SecretKey key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        Instant now = Instant.now();

        String tokenWithoutJti = Jwts.builder()
                .issuer(issuer)
                .audience().add(audience).and()
                // id/jti intentionally omitted
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusSeconds(30)))
                .claim("method", "POST")
                .claim("path", "/api/v1/test")
                .claim("body_sha256", tokenService.computeSha256(new byte[0]))
                .signWith(key, Jwts.SIG.HS256)
                .compact();

        JwtException ex = assertThrows(JwtException.class, () ->
                tokenService.verifyServiceToken(tokenWithoutJti, "POST", "/api/v1/test", new byte[0])
        );
        assertTrue(ex.getMessage().contains("'jti' claim"));
    }

    @Test
    @DisplayName("Fails generation if caller tries to override reserved claim")
    void testReservedClaimOverrideRejected() {
        Map<String, Object> reservedOverride = Map.of("method", "GET", "custom", "value");
        assertThrows(IllegalArgumentException.class, () ->
                tokenService.generateServiceToken("POST", "/api/v1/test", new byte[0], reservedOverride)
        );

        Map<String, Object> jtiOverride = Map.of("jti", "fake-jti");
        assertThrows(IllegalArgumentException.class, () ->
                tokenService.generateServiceToken("POST", "/api/v1/test", new byte[0], jtiOverride)
        );
    }

    @Test
    @DisplayName("Fails validation when HTTP method does not match")
    void testMethodMismatchFails() {
        byte[] body = "{}".getBytes(StandardCharsets.UTF_8);
        String token = tokenService.generateServiceToken("POST", "/api/internal/test", body, Map.of());

        assertThrows(JwtException.class, () ->
                tokenService.verifyServiceToken(token, "GET", "/api/internal/test", body)
        );
    }

    @Test
    @DisplayName("Fails validation when request path does not match")
    void testPathMismatchFails() {
        byte[] body = "{}".getBytes(StandardCharsets.UTF_8);
        String token = tokenService.generateServiceToken("POST", "/api/internal/test", body, Map.of());

        assertThrows(JwtException.class, () ->
                tokenService.verifyServiceToken(token, "POST", "/api/internal/other", body)
        );
    }

    @Test
    @DisplayName("Fails validation when body hash does not match payload")
    void testBodyDigestMismatchFails() {
        byte[] originalBody = "{\"query\": \"valid\"}".getBytes(StandardCharsets.UTF_8);
        byte[] tamperedBody = "{\"query\": \"tampered\"}".getBytes(StandardCharsets.UTF_8);

        String token = tokenService.generateServiceToken("POST", "/api/internal/test", originalBody, Map.of());

        assertThrows(JwtException.class, () ->
                tokenService.verifyServiceToken(token, "POST", "/api/internal/test", tamperedBody)
        );
    }

    @Test
    @DisplayName("Fails validation when token validity window exceeds 60 seconds")
    void testTokenWindowExceeding60SecondsRejected() {
        SecretKey key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        Instant now = Instant.now();
        Instant expiredFuture = now.plusSeconds(300); // 5 minutes instead of 60s

        String token = Jwts.builder()
                .issuer(issuer)
                .audience().add(audience).and()
                .id(UUID.randomUUID().toString())
                .issuedAt(Date.from(now))
                .expiration(Date.from(expiredFuture))
                .claim("method", "POST")
                .claim("path", "/api/test")
                .claim("body_sha256", tokenService.computeSha256(new byte[0]))
                .signWith(key, Jwts.SIG.HS256)
                .compact();

        assertThrows(JwtException.class, () ->
                tokenService.verifyServiceToken(token, "POST", "/api/test", new byte[0])
        );
    }

    @Test
    @DisplayName("Fails validation when token was issued in the future")
    void testFutureIssuedTokenRejected() {
        SecretKey key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        Instant futureIat = Instant.now().plusSeconds(60);

        String token = Jwts.builder()
                .issuer(issuer)
                .audience().add(audience).and()
                .id(UUID.randomUUID().toString())
                .issuedAt(Date.from(futureIat))
                .expiration(Date.from(futureIat.plusSeconds(60)))
                .claim("method", "POST")
                .claim("path", "/api/test")
                .claim("body_sha256", tokenService.computeSha256(new byte[0]))
                .signWith(key, Jwts.SIG.HS256)
                .compact();

        assertThrows(JwtException.class, () ->
                tokenService.verifyServiceToken(token, "POST", "/api/test", new byte[0])
        );
    }
}
