package vn.edu.thptphanvanhon.backend;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class DatabaseSafetyGuardTest {

    @Test
    @DisplayName("Safety Guard: Accepts dedicated test database URL ending with _test")
    void testAcceptsValidTestDatabaseUrl() {
        assertDoesNotThrow(() ->
                AbstractIntegrationTest.validateTestDatabaseSafety("jdbc:postgresql://localhost:5432/thptphanvanhon_test")
        );
        assertDoesNotThrow(() ->
                AbstractIntegrationTest.validateTestDatabaseSafety("jdbc:postgresql://127.0.0.1:55432/custom_ci_test?sslmode=disable")
        );
    }

    @Test
    @DisplayName("Safety Guard: Rejects production/default database thptphanvanhon")
    void testRejectsProductionDatabaseUrl() {
        IllegalStateException ex = assertThrows(IllegalStateException.class, () ->
                AbstractIntegrationTest.validateTestDatabaseSafety("jdbc:postgresql://localhost:5432/thptphanvanhon")
        );
        assertTrue(ex.getMessage().contains("SAFETY REFUSAL"));
        assertTrue(ex.getMessage().contains("thptphanvanhon"));
    }

    @Test
    @DisplayName("Safety Guard: Rejects database URLs containing demo")
    void testRejectsDemoDatabaseUrl() {
        IllegalStateException ex = assertThrows(IllegalStateException.class, () ->
                AbstractIntegrationTest.validateTestDatabaseSafety("jdbc:postgresql://localhost:5432/thptphanvanhon_demo")
        );
        assertTrue(ex.getMessage().contains("SAFETY REFUSAL"));
    }

    @Test
    @DisplayName("Safety Guard: Rejects arbitrary database without _test suffix")
    void testRejectsDatabaseWithoutTestSuffix() {
        IllegalStateException ex = assertThrows(IllegalStateException.class, () ->
                AbstractIntegrationTest.validateTestDatabaseSafety("jdbc:postgresql://localhost:5432/custom_database")
        );
        assertTrue(ex.getMessage().contains("SAFETY REFUSAL"));
    }

    @Test
    @DisplayName("Security & Privacy: sanitizeJdbcUrl removes user credentials and query params")
    void testSanitizeJdbcUrlStripsCredentials() {
        String raw = "jdbc:postgresql://admin:superSecretPass123@dbhost.internal:55432/thptphanvanhon_test?sslmode=require&token=abc";
        String sanitized = AbstractIntegrationTest.sanitizeJdbcUrl(raw);

        assertEquals("jdbc:postgresql://dbhost.internal:55432/thptphanvanhon_test", sanitized);
        assertFalse(sanitized.contains("superSecretPass123"), "Must not contain secret password");
        assertFalse(sanitized.contains("admin:"), "Must not contain user credentials");
        assertFalse(sanitized.contains("token=abc"), "Must not contain query tokens");
    }

    @Test
    @DisplayName("Connectivity Check: Fails clearly with sanitized message without leaking credentials")
    void testVerifyDatabaseReachableFailsClearlyAndSafelyWhenOffline() {
        String offlineUrlWithPass = "jdbc:postgresql://secret_user:verySecretKey99@localhost:59999/thptphanvanhon_test";
        IllegalStateException ex = assertThrows(IllegalStateException.class, () ->
                AbstractIntegrationTest.verifyDatabaseReachable(
                        offlineUrlWithPass,
                        "secret_user",
                        "verySecretKey99"
                )
        );

        String msg = ex.getMessage();
        assertTrue(msg.contains("FAILED: Native PostgreSQL test database is not available at jdbc:postgresql://localhost:59999/thptphanvanhon_test"));
        assertFalse(msg.contains("verySecretKey99"), "Exception message must never leak password");
        assertFalse(msg.contains("secret_user"), "Exception message must never leak username");
    }
}
