package vn.edu.thptphanvanhon.backend;

import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.net.URI;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;

/**
 * Shared base class for integration tests requiring native PostgreSQL.
 * Testcontainers has been removed in favor of native PostgreSQL 17 + pgvector.
 *
 * Safety invariants:
 * 1. Blocks any execution against production or demo databases (must target a dedicated _test database).
 * 2. Emits a sanitized diagnostic when native PostgreSQL is offline or unreachable without leaking credentials.
 */
@ActiveProfiles("test")
public abstract class AbstractIntegrationTest {

    public static final String DEFAULT_TEST_DB = "thptphanvanhon_test";

    public static String getTestJdbcUrl() {
        String dbHost = System.getenv().getOrDefault("POSTGRES_HOST", "localhost");
        String dbPort = System.getenv().getOrDefault("POSTGRES_PORT", "5432");
        String dbName = System.getenv().getOrDefault("POSTGRES_TEST_DB", DEFAULT_TEST_DB);
        String explicitUrl = System.getenv("DATABASE_URL");
        return (explicitUrl != null && !explicitUrl.isBlank())
                ? explicitUrl
                : "jdbc:postgresql://" + dbHost + ":" + dbPort + "/" + dbName;
    }

    public static String getTestDbUser() {
        return System.getenv().getOrDefault("POSTGRES_USER", "postgres");
    }

    public static String getTestDbPassword() {
        return System.getenv().getOrDefault("POSTGRES_PASSWORD", "postgres");
    }

    @DynamicPropertySource
    static void configureAndValidateDatasource(DynamicPropertyRegistry registry) {
        String dbUser = getTestDbUser();
        String dbPassword = getTestDbPassword();
        String jdbcUrl = getTestJdbcUrl();

        // 1. Safety check: prevent accidental mutation of production or demo database
        validateTestDatabaseSafety(jdbcUrl);

        // 2. Connectivity check: fail fast with sanitized diagnostic if PG is not reachable
        verifyDatabaseReachable(jdbcUrl, dbUser, dbPassword);

        registry.add("spring.datasource.url", () -> jdbcUrl);
        registry.add("spring.datasource.username", () -> dbUser);
        registry.add("spring.datasource.password", () -> dbPassword);
    }

    public static String extractDatabaseName(String jdbcUrl) {
        if (jdbcUrl == null || jdbcUrl.isBlank()) {
            throw new IllegalStateException("SAFETY VIOLATION: Datasource URL is not configured for integration test.");
        }
        String cleanUrl = jdbcUrl.split("\\?")[0];
        int lastSlash = cleanUrl.lastIndexOf('/');
        if (lastSlash < 0 || lastSlash >= cleanUrl.length() - 1) {
            throw new IllegalStateException("SAFETY VIOLATION: Invalid JDBC URL format: " + cleanUrl);
        }
        return cleanUrl.substring(lastSlash + 1);
    }

    public static String sanitizeJdbcUrl(String jdbcUrl) {
        if (jdbcUrl == null || jdbcUrl.isBlank()) {
            return "[EMPTY_URL]";
        }
        try {
            // Strip jdbc: prefix for URI parsing if needed
            String clean = jdbcUrl.split("\\?")[0];
            String uriPart = clean.startsWith("jdbc:") ? clean.substring(5) : clean;
            URI uri = URI.create(uriPart);
            String host = (uri.getHost() != null) ? uri.getHost() : "unknown-host";
            int port = uri.getPort();
            String path = (uri.getPath() != null) ? uri.getPath() : "";
            return "jdbc:postgresql://" + host + (port > 0 ? (":" + port) : "") + path;
        } catch (Exception e) {
            // Fallback: extract db name safely without raw query/user info
            try {
                String db = extractDatabaseName(jdbcUrl);
                return "jdbc:postgresql://[sanitized-host]/" + db;
            } catch (Exception ex) {
                return "jdbc:postgresql://[sanitized]";
            }
        }
    }

    public static void validateTestDatabaseSafety(String jdbcUrl) {
        String databaseName = extractDatabaseName(jdbcUrl);

        // Disallow demo or production database names; require test database suffix
        if ("thptphanvanhon".equalsIgnoreCase(databaseName)
                || databaseName.toLowerCase().contains("prod")
                || databaseName.toLowerCase().contains("demo")
                || !databaseName.toLowerCase().endsWith("_test")) {
            throw new IllegalStateException(
                    "SAFETY REFUSAL: Integration tests must target a dedicated test database ending with '_test' "
                            + "(e.g., '" + DEFAULT_TEST_DB + "'). Current target database is: '" + databaseName + "'. "
                            + "Aborting to prevent corrupting demo or production data."
            );
        }
    }

    public static void verifyDatabaseReachable(String jdbcUrl, String username, String password) {
        DriverManager.setLoginTimeout(3);
        try (Connection conn = DriverManager.getConnection(jdbcUrl, username, password)) {
            // Connection successful
        } catch (SQLException e) {
            String sanitized = sanitizeJdbcUrl(jdbcUrl);
            throw new IllegalStateException(
                    "FAILED: Native PostgreSQL test database is not available at " + sanitized + ". "
                            + "Please ensure PostgreSQL 17 is running natively and the test database exists. "
                            + "Underlying error: " + e.getMessage(),
                    e
            );
        }
    }
}
