package vn.edu.thptphanvanhon.backend;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.boot.web.server.servlet.context.ServletWebServerApplicationContext;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.session.Session;
import org.springframework.session.SessionRepository;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.user.dto.GrantDto;
import vn.edu.thptphanvanhon.backend.modules.user.dto.UpdateUserRoleRequest;
import vn.edu.thptphanvanhon.backend.modules.user.entity.Role;
import vn.edu.thptphanvanhon.backend.modules.user.entity.User;
import vn.edu.thptphanvanhon.backend.modules.user.entity.UserRoleScope;
import vn.edu.thptphanvanhon.backend.modules.user.repository.RoleRepository;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRoleScopeRepository;
import vn.edu.thptphanvanhon.backend.modules.user.service.UserService;

import java.io.IOException;
import java.net.*;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

/**
 * End-to-end live integration tests over real loopback TCP HTTP (JDK HttpClient)
 * against embedded Tomcat and Native PostgreSQL 17.
 *
 * Evidence level: PG_LIVE + REAL_TCP_HTTP
 *
 * Validates:
 * 1. Real HTTP login, Set-Cookie flags (SESSIONID, HttpOnly, SameSite=Lax, Secure per profile), and session ID rotation against fixation.
 * 2. True application context shutdown and restart: Server 1 is completely closed and port confirmed dead BEFORE Server 2 is started.
 * 3. Logout invalidation in PostgreSQL and 401 rejection on cookie reuse.
 * 4. Password change flow via real HTTP API invalidating other sessions while keeping current session active.
 * 5. Role change / deactivation flow invalidating active sessions via securityVersion.
 * 6. CSRF protection enforcement on state-changing mutation requests.
 * 7. Verification that configured spring.session.timeout takes effect in the JDBC repository and database columns.
 */
@EnabledIfSystemProperty(named = "liveIntegration", matches = "true")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class JdbcSessionRealHttpLiveIntegrationTest extends AbstractIntegrationTest {

    @LocalServerPort
    private int localPort;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RoleRepository roleRepository;

    @Autowired
    private UserRoleScopeRepository userRoleScopeRepository;

    @Autowired
    private UserService userService;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @SuppressWarnings("rawtypes")
    @Autowired
    private SessionRepository sessionRepository;

    private static String extractDbSessionId(String cookieValue) {
        if (cookieValue == null || cookieValue.isBlank()) {
            return cookieValue;
        }
        try {
            byte[] decoded = Base64.getDecoder().decode(cookieValue);
            String str = new String(decoded, StandardCharsets.UTF_8);
            if (str.length() == 36 && str.contains("-")) {
                return str;
            }
        } catch (Exception ignored) {
            // Value is already raw UUID
        }
        return cookieValue;
    }

    private User createTestUser(String username, String rawPassword, String roleId) {
        Role role = roleRepository.findById(roleId).orElseGet(() ->
                roleRepository.save(Role.builder().id(roleId).name("Test " + roleId).build())
        );

        User user = User.builder()
                .username(username)
                .email(username + "@school.invalid")
                .passwordHash(passwordEncoder.encode(rawPassword))
                .fullName("RealHttp Test " + username)
                .status("ACTIVE")
                .failedLoginAttempts(0)
                .mustChangePassword(false)
                .securityVersion(1L)
                .build();
        user = userRepository.saveAndFlush(user);

        UserRoleScope scope = UserRoleScope.builder()
                .user(user)
                .role(role)
                .scopeType("GLOBAL")
                .scopeId("*")
                .build();
        userRoleScopeRepository.saveAndFlush(scope);

        user.getGrants().add(scope);
        return user;
    }

    private static class HttpTestClient {
        final HttpClient client;
        final CookieManager cookieManager;

        HttpTestClient() {
            this.cookieManager = new CookieManager(null, CookiePolicy.ACCEPT_ALL);
            this.client = HttpClient.newBuilder()
                    .cookieHandler(this.cookieManager)
                    .version(HttpClient.Version.HTTP_1_1)
                    .connectTimeout(Duration.ofSeconds(5))
                    .build();
        }

        String fetchCsrf(String baseUrl) throws Exception {
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(baseUrl + "/api/v1/auth/csrf"))
                    .GET()
                    .build();
            HttpResponse<String> res = client.send(req, HttpResponse.BodyHandlers.ofString());
            assertEquals(200, res.statusCode());

            return cookieManager.getCookieStore().getCookies().stream()
                    .filter(c -> "XSRF-TOKEN".equals(c.getName()))
                    .findFirst()
                    .map(HttpCookie::getValue)
                    .orElseThrow(() -> new IllegalStateException("XSRF-TOKEN cookie not found in response"));
        }

        HttpResponse<String> login(String baseUrl, String username, String password) throws Exception {
            String csrf = fetchCsrf(baseUrl);
            String body = String.format("{\"username\":\"%s\",\"password\":\"%s\"}", username, password);
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(baseUrl + "/api/v1/auth/login"))
                    .header("Content-Type", "application/json")
                    .header("X-XSRF-TOKEN", csrf)
                    .POST(HttpRequest.BodyPublishers.ofString(body))
                    .build();
            return client.send(req, HttpResponse.BodyHandlers.ofString());
        }

        Optional<String> getSessionIdCookie() {
            return cookieManager.getCookieStore().getCookies().stream()
                    .filter(c -> "SESSIONID".equals(c.getName()))
                    .findFirst()
                    .map(HttpCookie::getValue);
        }
    }

    private ConfigurableApplicationContext startStandaloneServer(String... args) {
        List<String> cmdArgs = new ArrayList<>(List.of(
                "--server.port=0",
                "--spring.profiles.active=test",
                "--spring.session.store-type=jdbc",
                "--spring.session.jdbc.initialize-schema=never",
                "--app.security.cookie-secure=false",
                "--management.health.redis.enabled=false",
                "--management.health.mail.enabled=false",
                "--spring.datasource.url=" + getTestJdbcUrl(),
                "--spring.datasource.username=" + getTestDbUser(),
                "--spring.datasource.password=" + getTestDbPassword()
        ));
        if (args != null && args.length > 0) {
            cmdArgs.addAll(Arrays.asList(args));
        }

        return new SpringApplicationBuilder(BackendApplication.class)
                .run(cmdArgs.toArray(new String[0]));
    }

    private int getServerPort(ConfigurableApplicationContext context) {
        var webAppCtx = (ServletWebServerApplicationContext) context;
        return webAppCtx.getWebServer().getPort();
    }

    private void assertPortClosed(int port) {
        try (Socket socket = new Socket()) {
            socket.connect(new InetSocketAddress("127.0.0.1", port), 500);
            fail("Expected TCP port " + port + " to be closed, but socket connection succeeded!");
        } catch (IOException expected) {
            // Success: connection refused proves port is closed
        }
    }

    @Test
    @DisplayName("TCP HTTP: Login verifies Set-Cookie flags and enforces session ID rotation against fixation")
    void testRealHttpLoginAndSessionIdRotationAndSetCookieFlags() throws Exception {
        String username = "r1_rot_" + UUID.randomUUID().toString().substring(0, 8);
        createTestUser(username, "SecretPass123!", "teacher");

        String baseUrl = "http://127.0.0.1:" + localPort;
        HttpTestClient testClient = new HttpTestClient();

        // 1. Pre-login anonymous session fixture
        @SuppressWarnings("unchecked")
        Session anonSession = sessionRepository.createSession();
        sessionRepository.save(anonSession);
        String anonDbSessionId = anonSession.getId();

        // Attach Base64 encoded anonymous session cookie to client
        String anonCookieValue = Base64.getEncoder().encodeToString(anonDbSessionId.getBytes(StandardCharsets.UTF_8));
        HttpCookie anonCookie = new HttpCookie("SESSIONID", anonCookieValue);
        anonCookie.setPath("/");
        anonCookie.setDomain("127.0.0.1");
        testClient.cookieManager.getCookieStore().add(URI.create(baseUrl), anonCookie);

        // Verify anon session is in PostgreSQL
        Integer anonCountBefore = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM spring_session WHERE session_id = ?",
                Integer.class,
                anonDbSessionId
        );
        assertEquals(1, anonCountBefore, "Anonymous session must be in PostgreSQL before login");

        // 2. Perform real HTTP Login
        HttpResponse<String> loginRes = testClient.login(baseUrl, username, "SecretPass123!");
        assertEquals(200, loginRes.statusCode(), "Real HTTP login must succeed with 200 OK");

        // 3. Inspect raw TCP Set-Cookie header
        List<String> setCookies = loginRes.headers().allValues("Set-Cookie");
        assertFalse(setCookies.isEmpty(), "Set-Cookie headers must be present on TCP login response");

        String sessionSetCookie = setCookies.stream()
                .filter(c -> c.startsWith("SESSIONID="))
                .findFirst()
                .orElseThrow(() -> new AssertionError("SESSIONID Set-Cookie header missing from TCP response"));

        assertTrue(sessionSetCookie.contains("HttpOnly"), "SESSIONID cookie must have HttpOnly flag");
        assertTrue(sessionSetCookie.toLowerCase().contains("samesite=lax"), "SESSIONID cookie must have SameSite=Lax");
        assertFalse(sessionSetCookie.toLowerCase().contains("secure;"),
                "SESSIONID cookie in test profile must not have Secure flag (app.security.cookie-secure=false)");

        // 4. Verify Session ID Rotation (Anti-Fixation)
        String newRawCookie = testClient.getSessionIdCookie()
                .orElseThrow(() -> new AssertionError("Client must have received rotated SESSIONID"));
        String newDbSessionId = extractDbSessionId(newRawCookie);
        assertNotEquals(anonDbSessionId, newDbSessionId, "Session ID must be rotated upon authentication (anti-fixation)");

        // Old anonymous session ID must not be authenticated with the user principal
        Integer oldAuthenticatedCount = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM spring_session WHERE session_id = ? AND principal_name IS NOT NULL",
                Integer.class,
                anonDbSessionId
        );
        assertEquals(0, oldAuthenticatedCount, "Old anonymous session ID must not become authenticated");

        // New session ID must be present in PostgreSQL with the principal name
        Integer newCount = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM spring_session WHERE session_id = ? AND principal_name = ?",
                Integer.class,
                newDbSessionId,
                username
        );
        assertEquals(1, newCount, "New session ID must be saved in PostgreSQL with principal");

        // 5. Subsequent GET /auth/me returns 200 OK and correct user
        HttpRequest meReq = HttpRequest.newBuilder()
                .uri(URI.create(baseUrl + "/api/v1/auth/me"))
                .GET()
                .build();
        HttpResponse<String> meRes = testClient.client.send(meReq, HttpResponse.BodyHandlers.ofString());
        assertEquals(200, meRes.statusCode());
        String returnedUser = JsonPath.read(meRes.body(), "$.data.username");
        assertEquals(username, returnedUser);
    }

    @Test
    @DisplayName("TCP HTTP: Session survives server shutdown; Server 1 closed BEFORE Server 2 started")
    void testRealHttpSessionSurvivesServerShutdownAndRestart() throws Exception {
        String username = "r1_srv_" + UUID.randomUUID().toString().substring(0, 8);
        createTestUser(username, "SecretPass123!", "teacher");

        HttpTestClient client = new HttpTestClient();
        String rawCookieValue;
        String dbSessionId;

        // Step 1: Boot Server 1 on random port
        ConfigurableApplicationContext server1 = startStandaloneServer();
        int port1 = getServerPort(server1);
        try {
            String baseUrl1 = "http://127.0.0.1:" + port1;
            HttpResponse<String> loginRes = client.login(baseUrl1, username, "SecretPass123!");
            assertEquals(200, loginRes.statusCode(), "Server 1 login must succeed");

            rawCookieValue = client.getSessionIdCookie()
                    .orElseThrow(() -> new AssertionError("SESSIONID cookie must be stored in client"));
            dbSessionId = extractDbSessionId(rawCookieValue);

            // Verify session in PostgreSQL
            Integer inDb = jdbcTemplate.queryForObject(
                    "SELECT count(*) FROM spring_session WHERE session_id = ? AND principal_name = ?",
                    Integer.class,
                    dbSessionId,
                    username
            );
            assertEquals(1, inDb, "Session must exist in PostgreSQL before Server 1 shutdown");
        } finally {
            // Step 2: Stop Server 1 completely BEFORE starting Server 2
            server1.close();
        }

        // Verify Server 1 port is completely closed and unreachable
        assertPortClosed(port1);

        // Step 3: Boot Server 2 on a fresh random port
        ConfigurableApplicationContext server2 = startStandaloneServer();
        int port2 = getServerPort(server2);
        try {
            String baseUrl2 = "http://127.0.0.1:" + port2;

            // Step 4: Client makes real HTTP request to Server 2 with the saved session cookie
            HttpRequest meReq = HttpRequest.newBuilder()
                    .uri(URI.create(baseUrl2 + "/api/v1/auth/me"))
                    .header("Cookie", "SESSIONID=" + rawCookieValue)
                    .GET()
                    .build();
            HttpResponse<String> meRes = client.client.send(meReq, HttpResponse.BodyHandlers.ofString());

            assertEquals(200, meRes.statusCode(), "Server 2 must accept session restored from PostgreSQL");
            String returnedUser = JsonPath.read(meRes.body(), "$.data.username");
            assertEquals(username, returnedUser, "Server 2 must return correct principal");
            List<String> roleIds = JsonPath.read(meRes.body(), "$.data.grants[*].roleId");
            assertTrue(roleIds.contains("teacher"), "Principal must have assigned teacher role");
        } finally {
            server2.close();
        }
        assertPortClosed(port2);
    }

    @Test
    @DisplayName("TCP HTTP: Logout invalidates session in PostgreSQL; subsequent reuse returns 401")
    void testRealHttpLogoutAndReuseRejection() throws Exception {
        String username = "r1_lgo_" + UUID.randomUUID().toString().substring(0, 8);
        createTestUser(username, "SecretPass123!", "teacher");

        String baseUrl = "http://127.0.0.1:" + localPort;
        HttpTestClient client = new HttpTestClient();

        HttpResponse<String> loginRes = client.login(baseUrl, username, "SecretPass123!");
        assertEquals(200, loginRes.statusCode());
        String rawCookie = client.getSessionIdCookie().orElseThrow();
        String dbSessionId = extractDbSessionId(rawCookie);

        // Call Logout with CSRF
        String csrf = client.fetchCsrf(baseUrl);
        HttpRequest logoutReq = HttpRequest.newBuilder()
                .uri(URI.create(baseUrl + "/api/v1/auth/logout"))
                .header("X-XSRF-TOKEN", csrf)
                .POST(HttpRequest.BodyPublishers.noBody())
                .build();
        HttpResponse<String> logoutRes = client.client.send(logoutReq, HttpResponse.BodyHandlers.ofString());
        assertTrue(logoutRes.statusCode() == 200 || logoutRes.statusCode() == 204, "Logout must return 200 OK or 204 No Content");

        // Verify session row deleted from PostgreSQL
        Integer sessionCount = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM spring_session WHERE session_id = ?",
                Integer.class,
                dbSessionId
        );
        assertEquals(0, sessionCount, "Session must be deleted from PostgreSQL upon logout");

        // Attempting to reuse the logged-out cookie returns 401 ProblemDetail
        HttpRequest meReq = HttpRequest.newBuilder()
                .uri(URI.create(baseUrl + "/api/v1/auth/me"))
                .GET()
                .build();
        HttpResponse<String> meRes = client.client.send(meReq, HttpResponse.BodyHandlers.ofString());
        assertEquals(401, meRes.statusCode());
        assertTrue(meRes.headers().firstValue("Content-Type").orElse("").contains("application/problem+json"));
        assertEquals("UNAUTHORIZED", JsonPath.read(meRes.body(), "$.title"));
    }

    @Test
    @DisplayName("TCP HTTP: Password change via API invalidates other sessions while keeping current session valid")
    void testRealHttpPasswordChangeFlowInvalidatesOtherSessions() throws Exception {
        String username = "r1_pwd_" + UUID.randomUUID().toString().substring(0, 8);
        createTestUser(username, "InitialPass123!", "teacher");

        String baseUrl = "http://127.0.0.1:" + localPort;

        // Session A
        HttpTestClient clientA = new HttpTestClient();
        HttpResponse<String> loginA = clientA.login(baseUrl, username, "InitialPass123!");
        assertEquals(200, loginA.statusCode());

        // Session B (second independent client)
        HttpTestClient clientB = new HttpTestClient();
        HttpResponse<String> loginB = clientB.login(baseUrl, username, "InitialPass123!");
        assertEquals(200, loginB.statusCode());

        // Verify both sessions can call /auth/me
        HttpResponse<String> meA1 = clientA.client.send(HttpRequest.newBuilder()
                .uri(URI.create(baseUrl + "/api/v1/auth/me")).GET().build(), HttpResponse.BodyHandlers.ofString());
        assertEquals(200, meA1.statusCode());

        HttpResponse<String> meB1 = clientB.client.send(HttpRequest.newBuilder()
                .uri(URI.create(baseUrl + "/api/v1/auth/me")).GET().build(), HttpResponse.BodyHandlers.ofString());
        assertEquals(200, meB1.statusCode());

        // Client A changes password via real HTTP API
        String csrfA = clientA.fetchCsrf(baseUrl);
        String changePwdBody = "{\"currentPassword\":\"InitialPass123!\",\"newPassword\":\"NewSecretPass456!\"}";
        HttpRequest changeReq = HttpRequest.newBuilder()
                .uri(URI.create(baseUrl + "/api/v1/auth/change-password"))
                .header("Content-Type", "application/json")
                .header("X-XSRF-TOKEN", csrfA)
                .POST(HttpRequest.BodyPublishers.ofString(changePwdBody))
                .build();
        HttpResponse<String> changeRes = clientA.client.send(changeReq, HttpResponse.BodyHandlers.ofString());
        assertTrue(changeRes.statusCode() == 200 || changeRes.statusCode() == 204, "Password change must succeed with 200 or 204");

        // Client A (current session) must remain authenticated
        HttpResponse<String> meA2 = clientA.client.send(HttpRequest.newBuilder()
                .uri(URI.create(baseUrl + "/api/v1/auth/me")).GET().build(), HttpResponse.BodyHandlers.ofString());
        assertEquals(200, meA2.statusCode(), "Current session must remain valid after password change");
        assertEquals(username, JsonPath.read(meA2.body(), "$.data.username"));

        // Client B (other session) must be rejected with 401 due to securityVersion mismatch (SESSION_INVALIDATED)
        HttpResponse<String> meB2 = clientB.client.send(HttpRequest.newBuilder()
                .uri(URI.create(baseUrl + "/api/v1/auth/me")).GET().build(), HttpResponse.BodyHandlers.ofString());
        assertEquals(401, meB2.statusCode(), "Other session must be invalidated upon password change");
        assertEquals("SESSION_INVALIDATED", JsonPath.read(meB2.body(), "$.title"));
    }

    @Test
    @DisplayName("TCP HTTP: Role change / deactivation invalidates active session on next request")
    void testRealHttpRoleChangeAndDeactivationFlowInvalidatesSession() throws Exception {
        String username = "r1_role_" + UUID.randomUUID().toString().substring(0, 8);
        User user = createTestUser(username, "SecretPass123!", "teacher");

        String baseUrl = "http://127.0.0.1:" + localPort;
        HttpTestClient client = new HttpTestClient();

        HttpResponse<String> loginRes = client.login(baseUrl, username, "SecretPass123!");
        assertEquals(200, loginRes.statusCode());

        HttpResponse<String> me1 = client.client.send(HttpRequest.newBuilder()
                .uri(URI.create(baseUrl + "/api/v1/auth/me")).GET().build(), HttpResponse.BodyHandlers.ofString());
        assertEquals(200, me1.statusCode());

        // Update user roles via administrative UserService (role changed to 'student')
        User adminUser = createTestUser("admin_" + UUID.randomUUID().toString().substring(0, 8), "AdminPass123!", "admin");
        UserPrincipal adminPrincipal = UserPrincipal.create(adminUser);

        UpdateUserRoleRequest roleReq = new UpdateUserRoleRequest();
        roleReq.setGrants(List.of(GrantDto.builder().roleId("student").scopeType("GLOBAL").scopeId("*").build()));
        userService.updateUserRoles(user.getId(), roleReq, adminPrincipal);

        // Client tries to call /auth/me with previous session: rejected with 401 (SESSION_INVALIDATED)
        HttpResponse<String> me2 = client.client.send(HttpRequest.newBuilder()
                .uri(URI.create(baseUrl + "/api/v1/auth/me")).GET().build(), HttpResponse.BodyHandlers.ofString());
        assertEquals(401, me2.statusCode(), "Session must be invalidated after role update");
        assertEquals("SESSION_INVALIDATED", JsonPath.read(me2.body(), "$.title"));
    }

    @Test
    @DisplayName("TCP HTTP: Mutation POST without CSRF token returns 403 Forbidden ProblemDetail")
    void testRealHttpCsrfProtectionEnforcedOnMutations() throws Exception {
        String baseUrl = "http://127.0.0.1:" + localPort;
        HttpClient rawClient = HttpClient.newHttpClient();

        HttpRequest loginNoCsrf = HttpRequest.newBuilder()
                .uri(URI.create(baseUrl + "/api/v1/auth/login"))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString("{\"username\":\"any\",\"password\":\"pass\"}"))
                .build();
        HttpResponse<String> res = rawClient.send(loginNoCsrf, HttpResponse.BodyHandlers.ofString());

        assertEquals(403, res.statusCode(), "Mutation without CSRF token must return 403 Forbidden");
        assertTrue(res.headers().firstValue("Content-Type").orElse("").contains("application/problem+json"));
        assertEquals("FORBIDDEN", JsonPath.read(res.body(), "$.title"));
    }

    @Test
    @DisplayName("TCP HTTP & PG: Configured spring.session.timeout takes effect on repository and PostgreSQL columns")
    void testConfiguredTimeoutAppliesToJdbcSession() throws Exception {
        // Start standalone server with explicit custom timeout: 15 seconds
        ConfigurableApplicationContext customTimeoutServer = startStandaloneServer("--spring.session.timeout=15s");
        int customPort = getServerPort(customTimeoutServer);
        try {
            String username = "r1_to_" + UUID.randomUUID().toString().substring(0, 8);
            createTestUser(username, "SecretPass123!", "teacher");

            String baseUrl = "http://127.0.0.1:" + customPort;
            HttpTestClient client = new HttpTestClient();

            HttpResponse<String> loginRes = client.login(baseUrl, username, "SecretPass123!");
            assertEquals(200, loginRes.statusCode());
            String rawCookie = client.getSessionIdCookie().orElseThrow();
            String dbSessionId = extractDbSessionId(rawCookie);

            // Query PostgreSQL spring_session table for max_inactive_interval and expiry_time
            Map<String, Object> sessionRow = jdbcTemplate.queryForMap(
                    "SELECT max_inactive_interval, creation_time, last_access_time, expiry_time FROM spring_session WHERE session_id = ?",
                    dbSessionId
            );

            int maxInactiveInterval = ((Number) sessionRow.get("max_inactive_interval")).intValue();
            long lastAccessTime = ((Number) sessionRow.get("last_access_time")).longValue();
            long expiryTime = ((Number) sessionRow.get("expiry_time")).longValue();

            // Assert custom timeout of 15 seconds was applied
            assertEquals(15, maxInactiveInterval, "max_inactive_interval in PostgreSQL must be 15 seconds");
            assertEquals(lastAccessTime + (15 * 1000L), expiryTime,
                    "expiry_time must equal last_access_time + 15,000ms");
        } finally {
            customTimeoutServer.close();
        }
        assertPortClosed(customPort);
    }
}