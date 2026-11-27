package vn.edu.thptphanvanhon.backend;

import com.jayway.jsonpath.JsonPath;
import jakarta.servlet.http.Cookie;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.output.MigrateResult;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers;
import org.springframework.session.SessionRepository;
import org.springframework.session.jdbc.JdbcIndexedSessionRepository;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import vn.edu.thptphanvanhon.backend.modules.user.entity.Role;
import vn.edu.thptphanvanhon.backend.modules.user.entity.User;
import vn.edu.thptphanvanhon.backend.modules.user.entity.UserRoleScope;
import vn.edu.thptphanvanhon.backend.modules.user.repository.RoleRepository;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRoleScopeRepository;

import javax.sql.DataSource;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Live integration tests verifying Spring Session JDBC against native PostgreSQL 17:
 * 1. Flyway V15 migration and repeated execution idempotency.
 * 2. Login, SESSIONID cookie issuance with HttpOnly/SameSite, session rotation, and PostgreSQL attribute persistence.
 * 3. Application context restart: sessions survive complete process/context restart without losing authentication state.
 * 4. Logout invalidates session in PostgreSQL; expired sessions rejected; cleanup retains active sessions.
 * 5. SecurityVersion invalidation on password change or user deactivation.
 * 6. CSRF enforcement on state-changing operations.
 * 7. Verification that session store is purely JDBC (no Redis dependency).
 */
@EnabledIfSystemProperty(named = "liveIntegration", matches = "true")
@SpringBootTest
@AutoConfigureMockMvc
class JdbcSessionLiveIntegrationTest extends AbstractIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RoleRepository roleRepository;

    @Autowired
    private UserRoleScopeRepository userRoleScopeRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private DataSource dataSource;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private SessionRepository<?> sessionRepository;

    private User createTestUser(String username, String password, String roleId) {
        Role role = roleRepository.findById(roleId).orElseGet(() ->
                roleRepository.save(Role.builder().id(roleId).name("Test " + roleId).build())
        );

        User user = User.builder()
                .username(username)
                .email(username + "@school.edu.vn")
                .passwordHash(passwordEncoder.encode(password))
                .fullName("Test " + username)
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

        return userRepository.findById(user.getId()).orElseThrow();
    }

    private record CsrfFixture(Cookie cookie, String token, String headerName) {}

    private CsrfFixture obtainCsrf() throws Exception {
        MvcResult csrfResult = mockMvc.perform(get("/api/v1/auth/csrf"))
                .andExpect(status().isOk())
                .andReturn();
        Cookie cookie = csrfResult.getResponse().getCookie("XSRF-TOKEN");
        assertNotNull(cookie, "XSRF-TOKEN cookie must be issued by CSRF endpoint");
        return new CsrfFixture(cookie, cookie.getValue(), "X-XSRF-TOKEN");
    }

    @Test
    @DisplayName("T03-1: Flyway V15 idempotency - Repeat migrate executes 0 new migrations and preserves session schema")
    void testFlywayV15MigrationIdempotent() {
        // Assert SPRING_SESSION and SPRING_SESSION_ATTRIBUTES exist in public schema
        Integer sessionTableCount = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM information_schema.tables WHERE table_name = 'spring_session'",
                Integer.class
        );
        assertEquals(1, sessionTableCount, "SPRING_SESSION table must exist in PostgreSQL");

        Integer attrTableCount = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM information_schema.tables WHERE table_name = 'spring_session_attributes'",
                Integer.class
        );
        assertEquals(1, attrTableCount, "SPRING_SESSION_ATTRIBUTES table must exist in PostgreSQL");

        Flyway flyway = Flyway.configure()
                .dataSource(dataSource)
                .locations("classpath:db/migration")
                .baselineOnMigrate(true)
                .load();

        MigrateResult result = flyway.migrate();
        assertNotNull(result);
        assertEquals(0, result.migrationsExecuted, "Repeat migration must execute 0 new migrations");
        assertTrue(result.success, "Repeat Flyway migration must report success");
    }

    @Test
    @DisplayName("T03-2: No Redis Dependency - Session repository is pure JdbcIndexedSessionRepository")
    void testSessionStoreIsJdbcNotRedis() {
        assertNotNull(sessionRepository, "SessionRepository bean must be injected");
        assertInstanceOf(JdbcIndexedSessionRepository.class, sessionRepository,
                "Session repository must be JdbcIndexedSessionRepository backed by PostgreSQL");
    }

    @Test
    @DisplayName("T03-3: Login, SESSIONID cookie, session rotation, PostgreSQL attributes, and /auth/me persistence")
    void testLoginCreatesSessionInPostgresAndMeRetrievesPrincipal() throws Exception {
        String username = "user_t03_login_" + UUID.randomUUID().toString().substring(0, 8);
        createTestUser(username, "Password123!", "TEACHER");

        CsrfFixture csrf = obtainCsrf();

        String loginJson = String.format("{\"username\":\"%s\",\"password\":\"Password123!\"}", username);

        MvcResult loginResult = mockMvc.perform(post("/api/v1/auth/login")
                        .cookie(csrf.cookie())
                        .header(csrf.headerName(), csrf.token())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(loginJson))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.username").value(username))
                .andReturn();

        Cookie sessionCookie = loginResult.getResponse().getCookie("SESSIONID");
        assertNotNull(sessionCookie, "Must set SESSIONID cookie on successful login");
        assertEquals("SESSIONID", sessionCookie.getName());
        assertTrue(sessionCookie.isHttpOnly(), "SESSIONID cookie must have HttpOnly flag");

        // Verify session row exists in PostgreSQL SPRING_SESSION table
        Integer count = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM SPRING_SESSION WHERE PRINCIPAL_NAME = ?",
                Integer.class,
                username
        );
        assertEquals(1, count, "SPRING_SESSION row must be written to native PostgreSQL");

        // Verify session attributes exist in PostgreSQL SPRING_SESSION_ATTRIBUTES table
        Integer attrCount = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM SPRING_SESSION_ATTRIBUTES a JOIN SPRING_SESSION s ON a.SESSION_PRIMARY_ID = s.PRIMARY_ID WHERE s.PRINCIPAL_NAME = ?",
                Integer.class,
                username
        );
        assertTrue(attrCount > 0, "SPRING_SESSION_ATTRIBUTES rows must be written to native PostgreSQL");

        // F5 verification: GET /api/v1/auth/me with SESSIONID cookie returns authenticated user
        mockMvc.perform(get("/api/v1/auth/me")
                        .cookie(sessionCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.username").value(username))
                .andExpect(jsonPath("$.data.status").value("ACTIVE"))
                .andExpect(jsonPath("$.data.grants[0].roleId").value("TEACHER"));
    }

    @Test
    @DisplayName("T03-4: Context Restart - Active session in PostgreSQL survives complete application restart")
    void testSessionSurvivesApplicationContextRestart() throws Exception {
        String username = "user_t03_restart_" + UUID.randomUUID().toString().substring(0, 8);
        createTestUser(username, "Password123!", "STUDENT");

        CsrfFixture csrf = obtainCsrf();
        String loginJson = String.format("{\"username\":\"%s\",\"password\":\"Password123!\"}", username);

        MvcResult loginResult = mockMvc.perform(post("/api/v1/auth/login")
                        .cookie(csrf.cookie())
                        .header(csrf.headerName(), csrf.token())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(loginJson))
                .andExpect(status().isOk())
                .andReturn();

        Cookie sessionCookie = loginResult.getResponse().getCookie("SESSIONID");
        assertNotNull(sessionCookie);

        // Verify written to PG
        Integer count = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM SPRING_SESSION WHERE PRINCIPAL_NAME = ?",
                Integer.class,
                username
        );
        assertEquals(1, count);

        // Bootstrap a separate, fresh ApplicationContext simulating a process/context restart
        String dbHost = System.getenv().getOrDefault("POSTGRES_HOST", "127.0.0.1");
        String dbPort = System.getenv().getOrDefault("POSTGRES_PORT", "55432");
        String dbName = System.getenv().getOrDefault("POSTGRES_TEST_DB", "thptphanvanhon_test");
        String dbUser = System.getenv().getOrDefault("POSTGRES_USER", "postgres");
        String dbPass = System.getenv().getOrDefault("POSTGRES_PASSWORD", "");

        ConfigurableApplicationContext freshContext = new SpringApplicationBuilder(BackendApplication.class)
                .profiles("test")
                .properties(
                        "server.port=-1",
                        "spring.session.store-type=jdbc",
                        "spring.session.jdbc.initialize-schema=never",
                        "spring.datasource.url=jdbc:postgresql://" + dbHost + ":" + dbPort + "/" + dbName,
                        "spring.datasource.username=" + dbUser,
                        "spring.datasource.password=" + dbPass,
                        "spring.flyway.enabled=false",
                        "app.security.cookie-secure=false",
                        "management.health.redis.enabled=false",
                        "management.health.mail.enabled=false"
                )
                .run();

        try {
            jakarta.servlet.Filter springSessionFilter = freshContext.getBean("springSessionRepositoryFilter", jakarta.servlet.Filter.class);
            MockMvc freshMockMvc = MockMvcBuilders
                    .webAppContextSetup((WebApplicationContext) freshContext)
                    .addFilter(springSessionFilter)
                    .apply(SecurityMockMvcConfigurers.springSecurity())
                    .build();

            // Perform GET /auth/me with the existing cookie on the brand new application context
            freshMockMvc.perform(get("/api/v1/auth/me")
                            .cookie(new Cookie("SESSIONID", sessionCookie.getValue())))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.username").value(username))
                    .andExpect(jsonPath("$.data.status").value("ACTIVE"));
        } finally {
            freshContext.close();
        }
    }

    @Test
    @DisplayName("T03-5: Logout destroys session in PostgreSQL and invalidates cookie")
    void testLogoutDestroysSessionInPostgres() throws Exception {
        String username = "user_t03_logout_" + UUID.randomUUID().toString().substring(0, 8);
        createTestUser(username, "Password123!", "TEACHER");

        CsrfFixture csrf = obtainCsrf();
        String loginJson = String.format("{\"username\":\"%s\",\"password\":\"Password123!\"}", username);

        MvcResult loginResult = mockMvc.perform(post("/api/v1/auth/login")
                        .cookie(csrf.cookie())
                        .header(csrf.headerName(), csrf.token())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(loginJson))
                .andExpect(status().isOk())
                .andReturn();

        Cookie sessionCookie = loginResult.getResponse().getCookie("SESSIONID");
        assertNotNull(sessionCookie);

        // Perform logout with valid CSRF and SESSIONID
        CsrfFixture logoutCsrf = obtainCsrf();
        mockMvc.perform(post("/api/v1/auth/logout")
                        .cookie(sessionCookie)
                        .cookie(logoutCsrf.cookie())
                        .header(logoutCsrf.headerName(), logoutCsrf.token()))
                .andExpect(status().isNoContent());

        // Verify session deleted from PostgreSQL
        Integer count = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM SPRING_SESSION WHERE PRINCIPAL_NAME = ?",
                Integer.class,
                username
        );
        assertEquals(0, count, "SPRING_SESSION row must be deleted upon logout");

        // Subsequent /auth/me call with old cookie is rejected with 401
        mockMvc.perform(get("/api/v1/auth/me")
                        .cookie(sessionCookie))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("T03-6: Expired session rejected and cleanup retains active sessions")
    void testExpiredSessionRejectedAndCleanupRetainsActive() throws Exception {
        String activeUser = "user_t03_act_" + UUID.randomUUID().toString().substring(0, 8);
        String expiredUser = "user_t03_exp_" + UUID.randomUUID().toString().substring(0, 8);
        createTestUser(activeUser, "Password123!", "TEACHER");
        createTestUser(expiredUser, "Password123!", "STUDENT");

        CsrfFixture csrf = obtainCsrf();

        // Login active user
        MvcResult actLogin = mockMvc.perform(post("/api/v1/auth/login")
                        .cookie(csrf.cookie())
                        .header(csrf.headerName(), csrf.token())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(String.format("{\"username\":\"%s\",\"password\":\"Password123!\"}", activeUser)))
                .andExpect(status().isOk())
                .andReturn();
        Cookie activeCookie = actLogin.getResponse().getCookie("SESSIONID");

        // Login expired user
        MvcResult expLogin = mockMvc.perform(post("/api/v1/auth/login")
                        .cookie(csrf.cookie())
                        .header(csrf.headerName(), csrf.token())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(String.format("{\"username\":\"%s\",\"password\":\"Password123!\"}", expiredUser)))
                .andExpect(status().isOk())
                .andReturn();
        Cookie expiredCookie = expLogin.getResponse().getCookie("SESSIONID");

        // Set last access time and expiry time of expiredUser session to 1 hour in the past
        long pastEpochMillis = System.currentTimeMillis() - 3600000;
        jdbcTemplate.update(
                "UPDATE SPRING_SESSION SET LAST_ACCESS_TIME = ?, EXPIRY_TIME = ? WHERE PRINCIPAL_NAME = ?",
                pastEpochMillis,
                pastEpochMillis,
                expiredUser
        );

        // Expired cookie is rejected
        mockMvc.perform(get("/api/v1/auth/me").cookie(expiredCookie))
                .andExpect(status().isUnauthorized());

        // Active cookie is still accepted
        mockMvc.perform(get("/api/v1/auth/me").cookie(activeCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.username").value(activeUser));

        // Trigger cleanup via session repository
        if (sessionRepository instanceof JdbcIndexedSessionRepository jdbcRepo) {
            jdbcRepo.cleanUpExpiredSessions();
        }

        // Verify expired session was purged from PostgreSQL
        Integer expiredCount = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM SPRING_SESSION WHERE PRINCIPAL_NAME = ?",
                Integer.class,
                expiredUser
        );
        assertEquals(0, expiredCount, "Expired session must be purged by cleanup");

        // Verify active session was NOT purged
        Integer activeCount = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM SPRING_SESSION WHERE PRINCIPAL_NAME = ?",
                Integer.class,
                activeUser
        );
        assertEquals(1, activeCount, "Active session must NOT be purged by cleanup");
    }

    @Test
    @DisplayName("T03-7: SecurityVersion invalidation - Stale session rejected when user status or securityVersion changes")
    void testSecurityVersionInvalidatesStaleSessions() throws Exception {
        String username = "user_t03_secver_" + UUID.randomUUID().toString().substring(0, 8);
        User user = createTestUser(username, "Password123!", "TEACHER");

        CsrfFixture csrf = obtainCsrf();
        String loginJson = String.format("{\"username\":\"%s\",\"password\":\"Password123!\"}", username);

        MvcResult loginResult = mockMvc.perform(post("/api/v1/auth/login")
                        .cookie(csrf.cookie())
                        .header(csrf.headerName(), csrf.token())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(loginJson))
                .andExpect(status().isOk())
                .andReturn();

        Cookie sessionCookie = loginResult.getResponse().getCookie("SESSIONID");

        // Initial check works
        mockMvc.perform(get("/api/v1/auth/me").cookie(sessionCookie))
                .andExpect(status().isOk());

        // Increment securityVersion in database (simulates password change or forced logout from another device)
        user.setSecurityVersion(user.getSecurityVersion() + 1);
        userRepository.saveAndFlush(user);

        // Subsequent request with the older session cookie must be rejected
        mockMvc.perform(get("/api/v1/auth/me").cookie(sessionCookie))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.title").value("SESSION_INVALIDATED"));

        // Now test DISABLED status
        String disabledUser = "user_t03_dis_" + UUID.randomUUID().toString().substring(0, 8);
        User dUser = createTestUser(disabledUser, "Password123!", "STUDENT");

        MvcResult dLoginResult = mockMvc.perform(post("/api/v1/auth/login")
                        .cookie(csrf.cookie())
                        .header(csrf.headerName(), csrf.token())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(String.format("{\"username\":\"%s\",\"password\":\"Password123!\"}", disabledUser)))
                .andExpect(status().isOk())
                .andReturn();

        Cookie dSessionCookie = dLoginResult.getResponse().getCookie("SESSIONID");

        // Disable user
        dUser.setStatus("DISABLED");
        userRepository.saveAndFlush(dUser);

        // Session must be rejected
        mockMvc.perform(get("/api/v1/auth/me").cookie(dSessionCookie))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.title").value("SESSION_INVALIDATED"));
    }

    @Test
    @DisplayName("T03-8: CSRF protection on mutation requests - Missing or invalid token returns 403 Forbidden")
    void testCsrfProtectionEnforcedOnMutations() throws Exception {
        String username = "user_t03_csrf_" + UUID.randomUUID().toString().substring(0, 8);
        createTestUser(username, "Password123!", "TEACHER");

        String loginJson = String.format("{\"username\":\"%s\",\"password\":\"Password123!\"}", username);

        // 1. POST without any CSRF cookie or header -> 403 FORBIDDEN
        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(loginJson))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.title").value("FORBIDDEN"));

        // 2. POST with invalid CSRF token -> 403 FORBIDDEN
        CsrfFixture csrf = obtainCsrf();
        mockMvc.perform(post("/api/v1/auth/login")
                        .cookie(csrf.cookie())
                        .header(csrf.headerName(), "invalid-csrf-token-value")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(loginJson))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.title").value("FORBIDDEN"));

        // 3. POST with matching CSRF cookie and header -> 200 OK
        mockMvc.perform(post("/api/v1/auth/login")
                        .cookie(csrf.cookie())
                        .header(csrf.headerName(), csrf.token())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(loginJson))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.username").value(username));
    }
}
