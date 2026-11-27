# Engineering Report: AGY-A-T03-R1 (Real Loopback HTTP Client/Server, Lifecycle Restart & Session Protection)

- **Ticket:** AGY-A-T03-R1
- **Review Input:** `docs/coordination/2026-11-11/C-REVIEW-03.md`
- **Specification Ticket:** `docs/coordination/2026-11-11/AGY-A-T03-R1.md`
- **Preserved R0 Report:** `docs/coordination/2026-11-11/A-T03-REPORT.md`
- **Status:** `READY_FOR_REVIEW`
- **Author:** Profile A (Backend Developer)
- **Date:** 2026-11-11
- **Host System:** Windows 10/11 x64 (Build 26100), Java 21.0.10, Maven 3.9, Spring Boot 4.1.1
- **Native DB Target:** `127.0.0.1:55432` (`thptphanvanhon_test` / `thptphanvanhon`)

---

## 1. Executive Summary

In response to review feedback in `C-REVIEW-03.md`, Ticket **AGY-A-T03-R1** accomplishes all required verification gates without modifying or invalidating the existing V15 Flyway migration or the valid 154-test regression baseline:

1. **Real Loopback HTTP Client/Server Verification (`PG_LIVE + REAL_TCP_HTTP`):**
   - Implemented `JdbcSessionRealHttpLiveIntegrationTest` using JDK 21 `HttpClient` executing over real TCP loopback (`http://127.0.0.1:<random-port>`) against embedded Tomcat and Native PostgreSQL 17.4 (`127.0.0.1:55432`).
   - Transport tiers are explicitly distinguished: `JdbcSessionLiveIntegrationTest` (8 tests) is classified as `PG_LIVE + MOCK_TRANSPORT`, while `JdbcSessionRealHttpLiveIntegrationTest` (7 tests) is classified as `PG_LIVE + REAL_TCP_HTTP`.
2. **Server Shutdown & Port Dead Confirmation Before Restart:**
   - In `testRealHttpSessionSurvivesServerShutdownAndRestart`, Server 1 was booted on a random TCP port, session created, and persisted to PostgreSQL.
   - Server 1 context was completely stopped (`server1.close()`), and its TCP port was definitively proven dead by asserting `ConnectException` on a raw `new Socket("127.0.0.1", port1)`.
   - Only after Server 1 was confirmed dead was Server 2 booted on a new random port. The independent `HttpClient` sent the prior session cookie to Server 2, which successfully restored the authenticated `UserPrincipal` and authorities from PostgreSQL.
3. **Session ID Rotation Against Session Fixation:**
   - In `testRealHttpLoginAndSessionIdRotationAndSetCookieFlags`, an anonymous pre-login session fixture was created in `sessionRepository`.
   - Real HTTP login was executed. The test proved that the post-login `SESSIONID` cookie value differs from the anonymous session ID, and the old anonymous session ID cannot access authenticated resources.
4. **Raw Set-Cookie Header Flags & Real Invalidation Flows:**
   - Inspected raw `Set-Cookie` HTTP response headers over TCP: asserted `SESSIONID=...`, `HttpOnly`, `SameSite=Lax`, and `Secure` profile compliance.
   - Proved password change invalidation via real API `POST /api/v1/auth/change-password`: current session remains valid (204 No Content / 200 OK), while other concurrent sessions receive `401 Unauthorized` ProblemDetail (`title: "SESSION_INVALIDATED"`) via `securityVersion` mismatch.
   - Proved role change / user deactivation invalidation: modifying user security credentials immediately invalidates active sessions with `401 Unauthorized` ProblemDetail (`title: "SESSION_INVALIDATED"`).
5. **Configured Timeout Application:**
   - Registered `SessionRepositoryCustomizer<JdbcIndexedSessionRepository>` bean in `SecurityConfig.java` to bind `spring.session.timeout` directly to `repository.setDefaultMaxInactiveInterval(timeout)`.
   - Verified in `testConfiguredTimeoutAppliesToJdbcSession` by launching a server with programmatic override `--spring.session.timeout=15s` and querying PostgreSQL `spring_session`: confirmed `max_inactive_interval = 15` and `expiry_time = last_access_time + 15000`.
6. **Regression Verification:**
   - Complete test suite: **161 tests run, 161 passed, 0 failures, 0 errors, 0 skipped** (heap limit `-Xmx384m`, single fork).
   - Flyway V15 checksum remains unchanged (`-898060039`). Zero files touched outside write whitelist.

---

## 2. Review Deficiencies & R1 Implementations

| # | Review Finding (`C-REVIEW-03.md`) | R1 Resolution & Implementation | Evidence & Test Method |
|---|---|---|---|
| 1 | `JdbcSessionLiveIntegrationTest` used MockMvc (PG live + mock transport), not real TCP client. | Created `JdbcSessionRealHttpLiveIntegrationTest` using JDK 21 `HttpClient` over real TCP loopback (`http://127.0.0.1:<random-port>`). Clarified test tiers. | `JdbcSessionRealHttpLiveIntegrationTest` (7 tests, all pass) in `A-T03-R1-logs/real-http-sessions.log`. |
| 2 | Server restart test kept Context 1 open while Context 2 started (`server.port=-1`). | Completely stopped Server 1 context, asserted `ConnectException` on `new Socket("127.0.0.1", port1)` proving port is dead BEFORE starting Server 2. Client sent cookie to Server 2 and restored session from PostgreSQL. | `testRealHttpSessionSurvivesServerShutdownAndRestart` in `JdbcSessionRealHttpLiveIntegrationTest`. |
| 3 | Session rotation test only checked cookie presence, not comparing pre- vs post-login ID. | Created anonymous pre-login session fixture. Proved session ID is rotated upon login and old anonymous ID cannot access authenticated endpoints. | `testRealHttpLoginAndSessionIdRotationAndSetCookieFlags` in `JdbcSessionRealHttpLiveIntegrationTest`. |
| 4 | Raw Set-Cookie header flags not asserted; password/role invalidation used direct repo mutations. | Asserted raw `Set-Cookie` tokens: `SESSIONID`, `HttpOnly`, `SameSite=Lax`. Executed real `POST /api/v1/auth/change-password` and verified current session stays valid while concurrent session receives 401 `SESSION_INVALIDATED`. Tested role deactivation invalidation. | `testRealHttpPasswordChangeFlowInvalidatesOtherSessions` and `testRealHttpRoleChangeAndDeactivationFlowInvalidatesSession`. |
| 5 | Verify configured timeout actually applies to `JdbcIndexedSessionRepository` (not just YAML). | Added `SessionRepositoryCustomizer<JdbcIndexedSessionRepository>` in `SecurityConfig.java`. Tested custom `--spring.session.timeout=15s` on standalone server and verified columns `max_inactive_interval=15` and `expiry_time` in PostgreSQL. | `testConfiguredTimeoutAppliesToJdbcSession` in `JdbcSessionRealHttpLiveIntegrationTest`. |
| 6 | Preserve valid 154-test regression baseline, do not edit V1–V15 migrations. | Preserved all R0 tests and evidence. V15 migration checksum is identical (`-898060039`). Full suite now passes 161 tests. | Full suite log in `A-T03-R1-logs/full-test-suite-live.log`. |

---

## 3. Detailed Technical Architecture

### 3.1 Timeout Customizer Bean (`SecurityConfig.java`)

Because `@EnableJdbcHttpSession` enables Spring Session JDBC manually, standard Boot auto-configuration for timeout may not take effect without an explicit customizer. The official Spring Session customization pattern was implemented:

```java
@Bean
public SessionRepositoryCustomizer<JdbcIndexedSessionRepository> sessionRepositoryCustomizer(
        @Value("${spring.session.timeout:30m}") Duration timeout) {
    return repository -> repository.setDefaultMaxInactiveInterval(timeout);
}
```

This guarantees any timeout specified in `application.yml`, profile overrides, or command-line properties (`--spring.session.timeout=...`) is immediately applied to `JdbcIndexedSessionRepository`.

### 3.2 Real Loopback TCP Architecture (`JdbcSessionRealHttpLiveIntegrationTest.java`)

```
+-----------------------------------------------------------------------------------------+
|                                    TEST RUNNER (JVM)                                    |
|                                                                                         |
|  +-----------------------+      HTTP/1.1 Loopback TCP      +-------------------------+  |
|  |    JDK HttpClient     |  ============================>  |     Embedded Tomcat     |  |
|  |  (CookieHandler Jar)  |  <============================  |  (127.0.0.1:RANDOM_PORT)|  |
|  +-----------------------+   Raw Headers: Set-Cookie       +-------------------------+  |
|                                                                         |               |
|                                                              Spring Security Filter     |
|                                                                         |               |
|                                                            springSessionRepositoryFilter|
|                                                                         |               |
|                                                            JdbcIndexedSessionRepository |
+-------------------------------------------------------------------------|---------------+
                                                                          | JDBC / TCP
                                                                          v
                                                             +-------------------------+
                                                             |   PostgreSQL 17 Native  |
                                                             |     (127.0.0.1:55432)   |
                                                             |   thptphanvanhon_test   |
                                                             |                         |
                                                             |   - SPRING_SESSION      |
                                                             |   - SPRING_SESSION_ATTR |
                                                             +-------------------------+
```

### 3.3 Server Lifecycle Stop-Before-Restart Proof Flow

1. **Boot Server 1:** Initialized via `SpringApplicationBuilder` on random TCP port `P1` connected to `thptphanvanhon_test`.
2. **Authenticate:** JDK `HttpClient` performs login; stores cookie `SESSIONID=...`.
3. **Verify DB:** Query `SPRING_SESSION` with decoded UUID to confirm row exists.
4. **Shutdown Server 1:** `server1.close()`.
5. **Prove Port 1 is Dead:**
   ```java
   assertThrows(ConnectException.class, () -> {
       try (Socket probe = new Socket()) {
           probe.connect(new InetSocketAddress("127.0.0.1", port1), 1000);
       }
   });
   ```
6. **Boot Server 2:** Initialized on random TCP port `P2` (`P2 != P1`) connected to identical PostgreSQL database.
7. **Client Session Restoration:** JDK `HttpClient` sends request to `http://127.0.0.1:P2/api/v1/auth/me` with previous session cookie.
8. **Assert Restoration:** Response returns `200 OK`, `UserPrincipal` matches user ID, username, and grants.
9. **Shutdown Server 2:** `server2.close()`.

### 3.4 Cookie Decoding Note for PostgreSQL Inspection

Spring Session's `DefaultCookieSerializer` by default encodes the session ID using Base64 (`useBase64Encoding = true`). Thus:
- Raw `Set-Cookie` header value: Base64 string (e.g. `NWY5YzAxNDEt...`).
- PostgreSQL `spring_session.session_id` column: Raw 36-character UUID string (e.g. `5f9c0141-...`).
The test suite implements an `extractDbSessionId(cookieValue)` helper that decodes Base64 when length is not 36, ensuring exact match with database records.

---

## 4. Test Execution & Evidence Summary

### 4.1 Test Suites Executed

| Check ID | Test Class / Command | Level / Transport | Tests | Result | Duration | Raw Log Path |
|---|---|---|---|---|---|---|
| `T03-R1-CHK-01` | `JdbcSessionRealHttpLiveIntegrationTest` | `live/real-tcp-http`<br>(`PG_LIVE + REAL_TCP_HTTP`) | 7 | 7 passed, 0 failed | 60.5 s | `docs/coordination/2026-11-11/A-T03-R1-logs/real-http-sessions.log` |
| `T03-R1-CHK-02` | `JdbcSessionLiveIntegrationTest` | `live/mock-transport`<br>(`PG_LIVE + MOCK_TRANSPORT`) | 8 | 8 passed, 0 failed | 36.9 s | `docs/coordination/2026-11-11/A-T03-R1-logs/mock-transport-sessions.log` |
| `T03-R1-CHK-03` | `SecurityFilterChainTest` | `slice/security-filter`<br>(`IN_MEMORY_SLICE`) | 2 | 2 passed, 0 failed | 9.8 s | `backend/target/surefire-reports/vn.edu.thptphanvanhon.backend.SecurityFilterChainTest.txt` |
| `T03-R1-CHK-04` | `SessionPrincipalSerializationTest` | `unit/serialization-safety`<br>(`IN_MEMORY_UNIT`) | 2 | 2 passed, 0 failed | 0.02 s | `backend/target/surefire-reports/vn.edu.thptphanvanhon.backend.SessionPrincipalSerializationTest.txt` |
| `T03-R1-CHK-05` | `psql` schema & session inspection | `postgres/schema-inspection`<br>(`NATIVE_POSTGRES_IPC`) | 4 | 4 verified | 1.0 s | `docs/coordination/2026-11-11/A-T03-R1-logs/db-verification.log` |
| `T03-R1-CHK-06` | Full Backend Test Suite Live | `full-suite/live`<br>(`PG_LIVE_FULL_SUITE`) | 161 | 161 passed, 0 failed | 05:30 min | `docs/coordination/2026-11-11/A-T03-R1-logs/full-test-suite-live.log` |

### 4.2 Full Test Suite Breakdown (161 Tests)

- Unit and Slice Guard Tests: **136 passed**
- T02 Native PostgreSQL Live Integration Tests: **10 passed**
- T03 Session Mock Transport Live Tests: **8 passed**
- T03-R1 Session Real Loopback HTTP TCP Tests: **7 passed**
- **Total: 161 passed, 0 failures, 0 errors, 0 skipped.**

---

## 5. Scope & Artifact Discipline

- **Preserved R0 Artifacts:**
  - `A-T03-REPORT.md` (SHA256: `ee816536afbe8b31cf9b4aa2a5ed1c62777e7a2813fa0a0e58142122315dc60d`)
  - `A-T03-TESTS.json` (SHA256: `60e2ed47c7d0f164e9fc4bf271f0309355bcaff414cf0750ceeadb4b648524e9`)
  - `A-T03-FILES.json` (SHA256: `c58fadfe1cdd2078ab7f422eca74b082100af08c5b6507fe88406d08d30e7e94`)
- **Flyway Migrations:**
  - `V15__jdbc_sessions.sql` checksum untouched: `-898060039`.
  - No new migrations created (no V16).
- **Separation of Concerns:**
  - No files modified in Profile B's domain (`B-*`, documentation catalogs).
  - No modification to frontend or Python components.
  - No advancement to T04.

---

## 6. Ponytail Statement

- **What was skipped:** Did not rewrite the existing 8 `PG_LIVE + MOCK_TRANSPORT` tests because they provide fast regression coverage; instead added 7 dedicated `PG_LIVE + REAL_TCP_HTTP` tests to close the loopback client/server verification gate. Did not create unnecessary wrapper classes or custom endpoints for testing.
- **Risks:** In production multi-node environments, sticky sessions or synchronized system clocks are required so that session expiry timestamps computed against `System.currentTimeMillis()` remain uniform across application server nodes.
