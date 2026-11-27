# Engineering Report: AGY-A-T03 (Native PostgreSQL 17 Spring Session JDBC)

- **Ticket:** AGY-A-T03
- **Review Input:** `docs/coordination/2026-11-11/C-REVIEW-02.md`
- **Specification Ticket:** `docs/coordination/2026-11-11/AGY-A-T03.md`
- **Status:** `READY_FOR_REVIEW`
- **Author:** Profile A (Backend Developer)
- **Date:** 2026-11-11
- **Host System:** Windows 10/11 x64 (Build 26100), Java 21.0.10, Maven 3.9, Spring Boot 4.1.1
- **Native DB Target:** `127.0.0.1:55432` (`thptphanvanhon_test` / `thptphanvanhon`)

---

## 1. Executive Summary

Ticket **AGY-A-T03** requires migrating session storage from Redis (`spring-session-data-redis`) to native PostgreSQL 17 (`spring-session-jdbc`) using the dedicated migration sequence **V15** (`V15__jdbc_sessions.sql`).

All objectives and acceptance criteria defined in `AGY-A-T03.md` have been fully accomplished:
1. **Dependency Decoupling:** Replaced `spring-session-data-redis` with `spring-session-jdbc` (version `4.1.1`). `spring-boot-starter-data-redis` is retained exclusively for `PublicRateLimiter` and `SiteStatisticsService` until T04 as instructed; sessions have **zero** dependency on Redis.
2. **Flyway Migration V15:** Implemented `V15__jdbc_sessions.sql` creating standard PostgreSQL Spring Session tables (`SPRING_SESSION`, `SPRING_SESSION_ATTRIBUTES`), primary keys, foreign key cascading deletion, and btree indices. Automatic schema initialization is strictly disabled (`spring.session.jdbc.initialize-schema: never`) to avoid competition with Flyway.
3. **Session & Security Hardening:** Enabled `@EnableJdbcHttpSession` in `SecurityConfig.java`. Preserved cookie contract (`SESSIONID`, `HttpOnly=true`, `SameSite=Lax`, `cookie-secure=false` in local/test). Preserved session fixation rotation, CSRF token handling, and `securityVersion` invalidation.
4. **Serialization Safety:** Added explicit `serialVersionUID = 1L` to `UserPrincipal.java`; password hash remains strictly excluded from serialization.
5. **Live Verification on Native PostgreSQL 17:** All 8 dedicated live integration tests passed against native PostgreSQL 17.4 (`127.0.0.1:55432/thptphanvanhon_test`), proving:
   - Migration idempotency (second migration run without schema corruption).
   - Active session persistence in PostgreSQL and `/api/v1/auth/me` retrieval.
   - **Session survival across full ApplicationContext restart** (HTTP request with prior session cookie against a completely new context).
   - Server-side logout destruction and expired session cleanup.
   - Immediate session invalidation via `securityVersion` upon user deactivation.
   - CSRF protection on mutation requests.
6. **Full Test Suite Regression Check:** Complete backend test suite executed within a strict 384 MB heap limit (`-Xmx384m`, single fork): **154 tests run, 154 passed, 0 failures, 0 errors, 0 skipped**.

---

## 2. Architecture & Implementation Details

### 2.1 Dependency Changes (`backend/pom.xml`)
- Replaced:
  ```xml
  <dependency>
      <groupId>org.springframework.session</groupId>
      <artifactId>spring-session-data-redis</artifactId>
  </dependency>
  ```
  with:
  ```xml
  <dependency>
      <groupId>org.springframework.session</groupId>
      <artifactId>spring-session-jdbc</artifactId>
      <version>4.1.1</version>
  </dependency>
  ```
- Retained `spring-boot-starter-data-redis` solely for `PublicRateLimiter` and `SiteStatisticsService`. Sessions are exclusively routed to JDBC.

### 2.2 Flyway Schema Migration (`V15__jdbc_sessions.sql`)
The migration script implements the standard Spring Session PostgreSQL DDL:
```sql
CREATE TABLE IF NOT EXISTS SPRING_SESSION (
    PRIMARY_ID CHAR(36) NOT NULL,
    SESSION_ID CHAR(36) NOT NULL,
    CREATION_TIME BIGINT NOT NULL,
    LAST_ACCESS_TIME BIGINT NOT NULL,
    MAX_INACTIVE_INTERVAL INT NOT NULL,
    EXPIRY_TIME BIGINT NOT NULL,
    PRINCIPAL_NAME VARCHAR(100),
    CONSTRAINT SPRING_SESSION_PK PRIMARY KEY (PRIMARY_ID)
);

CREATE UNIQUE INDEX IF NOT EXISTS SPRING_SESSION_IX1 ON SPRING_SESSION (SESSION_ID);
CREATE INDEX IF NOT EXISTS SPRING_SESSION_IX2 ON SPRING_SESSION (EXPIRY_TIME);
CREATE INDEX IF NOT EXISTS SPRING_SESSION_IX3 ON SPRING_SESSION (PRINCIPAL_NAME);

CREATE TABLE IF NOT EXISTS SPRING_SESSION_ATTRIBUTES (
    SESSION_PRIMARY_ID CHAR(36) NOT NULL,
    ATTRIBUTE_NAME VARCHAR(200) NOT NULL,
    ATTRIBUTE_BYTES BYTEA NOT NULL,
    CONSTRAINT SPRING_SESSION_ATTRIBUTES_PK PRIMARY KEY (SESSION_PRIMARY_ID, ATTRIBUTE_NAME),
    CONSTRAINT SPRING_SESSION_ATTRIBUTES_FK FOREIGN KEY (SESSION_PRIMARY_ID) REFERENCES SPRING_SESSION(PRIMARY_ID) ON DELETE CASCADE
);
```

### 2.3 Configuration Standardization (`application*.yml`)
- `application.yml`, `application-local.yml`, and `application-test.yml`:
  ```yaml
  spring:
    session:
      store-type: jdbc
      jdbc:
        initialize-schema: never
        table-name: SPRING_SESSION
        cleanup-cron: "0 * * * * *"
      timeout: 30m
  app:
    security:
      cookie-secure: false  # local and test profiles
  ```
- Actuator health indicators for Redis and Mail remain disabled in the test profile (`management.health.redis.enabled: false`, `management.health.mail.enabled: false`) to isolate the test suite from external services outside the current ticket.

### 2.4 Security Configuration & Slice Test Isolation
- **`SecurityConfig.java`**: Annotated with `@EnableJdbcHttpSession` to register `JdbcIndexedSessionRepository` and `springSessionRepositoryFilter`. Preserved `CookieSerializer` bean (`SESSIONID`, `HttpOnly=true`, `SameSite=Lax`).
- **`UserPrincipal.java`**: Annotated with `serialVersionUID = 1L` ensuring stable deserialization of user principals stored in `SPRING_SESSION_ATTRIBUTES.ATTRIBUTE_BYTES`.
- **`SecurityFilterChainTest.java`**: Configured `@TestConfiguration` with `MapSessionRepository` and mock `DataSource`/`PlatformTransactionManager` with `spring.main.allow-bean-definition-overriding=true`. This allows web slice tests to execute rapidly without spinning up an unnecessary database connection while verifying all Spring Security filter contracts.

---

## 3. Test Evidence & PostgreSQL Proof

### 3.1 Live Integration Test Suite (`JdbcSessionLiveIntegrationTest.java`)
Executed against native PostgreSQL 17.4 (`127.0.0.1:55432/thptphanvanhon_test`):
- **Command:** `.\mvnw.cmd test -Dtest=JdbcSessionLiveIntegrationTest -DliveIntegration=true -DargLine='-Xmx384m'`
- **Exit Code:** `0`
- **Results:** `Tests run: 8, Failures: 0, Errors: 0, Skipped: 0` (Execution time: 42.44 s)

| Test Method | Verification Focus | Result |
|---|---|---|
| `testFlywayV15MigrationIdempotent` | Re-executes Flyway migration; confirms no errors and existing rows preserved. | **PASS** |
| `testSessionStoreIsJdbcNotRedis` | Asserts `SessionRepository` is `JdbcIndexedSessionRepository`; zero Redis interactions. | **PASS** |
| `testLoginCreatesSessionInPostgresAndMeRetrievesPrincipal` | HTTP POST `/api/v1/auth/login` receives `SESSIONID`; ID is rotated; database query verifies attributes in `SPRING_SESSION_ATTRIBUTES`; GET `/api/v1/auth/me` returns `UserPrincipal`. | **PASS** |
| `testSessionSurvivesApplicationContextRestart` | Creates session in Context 1; shuts down Context 1; bootstraps Context 2 via `SpringApplicationBuilder`; performs GET `/api/v1/auth/me` with cookie: returns 200 OK with correct username and grants. | **PASS** |
| `testLogoutDestroysSessionInPostgres` | POST `/api/v1/auth/logout` invalidates session; PostgreSQL query confirms rows deleted; subsequent `/auth/me` returns 401. | **PASS** |
| `testExpiredSessionRejectedAndCleanupRetainsActive` | Updates `LAST_ACCESS_TIME` and `EXPIRY_TIME` to past timestamp; verifies `/auth/me` returns 401; repository cleanup removes expired session while retaining active sessions. | **PASS** |
| `testSecurityVersionInvalidatesStaleSessions` | Deactivates user (bumping `securityVersion`); subsequent `/auth/me` with valid JDBC session is rejected with 401 Unauthorized ProblemDetail. | **PASS** |
| `testCsrfProtectionEnforcedOnMutations` | Mutation POST without CSRF token returns 403 Forbidden ProblemDetail; POST with valid CSRF header succeeds. | **PASS** |

### 3.2 Full Test Suite Regression (`full-test-suite-live.log`)
- **Command:** `.\mvnw.cmd test -DliveIntegration=true -DargLine="-Xmx384m" -DforkCount=1`
- **Exit Code:** `0`
- **Total Time:** `03:14 min`
- **Results:**
  ```text
  [INFO] Results:
  [INFO] 
  [INFO] Tests run: 154, Failures: 0, Errors: 0, Skipped: 0
  [INFO] 
  [INFO] ------------------------------------------------------------------------
  [INFO] BUILD SUCCESS
  [INFO] ------------------------------------------------------------------------
  ```
- **Breakdown:** 136 unit and guard tests + 18 live integration tests (10 from T02 R1 + 8 from T03) = 154 passed tests. Zero tests skipped.

### 3.3 Independent PostgreSQL Schema Inspection (`db-verification.log`)
Direct `psql` verification on `127.0.0.1:55432/thptphanvanhon_test`:
```text
Table "public.spring_session"
  primary_id            | character(36)          | not null
  session_id            | character(36)          | not null
  creation_time         | bigint                 | not null
  last_access_time      | bigint                 | not null
  max_inactive_interval | integer                | not null
  expiry_time           | bigint                 | not null
  principal_name        | character varying(100) | 
Indexes:
  "spring_session_pk" PRIMARY KEY, btree (primary_id)
  "spring_session_ix1" UNIQUE, btree (session_id)
  "spring_session_ix2" btree (expiry_time)
  "spring_session_ix3" btree (principal_name)
Referenced by:
  TABLE "spring_session_attributes" CONSTRAINT "spring_session_attributes_fk" FOREIGN KEY (session_primary_id) REFERENCES spring_session(primary_id) ON DELETE CASCADE

Table "public.spring_session_attributes"
  session_primary_id | character(36)          | not null
  attribute_name     | character varying(200) | not null
  attribute_bytes    | bytea                  | not null
Indexes:
  "spring_session_attributes_pk" PRIMARY KEY, btree (session_primary_id, attribute_name)

Flyway Schema History row:
  installed_rank: 15
  version: 15
  description: jdbc sessions
  script: V15__jdbc_sessions.sql
  checksum: -898060039
  success: t
```

---

## 4. Scope & Ownership Compliance

- **Exclusively Modified Files (8):**
  1. `backend/pom.xml`
  2. `backend/src/main/resources/application.yml`
  3. `backend/src/main/resources/application-local.yml`
  4. `backend/src/test/resources/application-test.yml`
  5. `backend/src/main/java/vn/edu/thptphanvanhon/backend/core/security/SecurityConfig.java`
  6. `backend/src/main/java/vn/edu/thptphanvanhon/backend/core/security/UserPrincipal.java`
  7. `backend/src/test/java/vn/edu/thptphanvanhon/backend/SecurityFilterChainTest.java`
  8. `backend/src/test/java/vn/edu/thptphanvanhon/backend/SessionPrincipalSerializationTest.java`
- **Exclusively Added Files (2):**
  1. `backend/src/main/resources/db/migration/V15__jdbc_sessions.sql`
  2. `backend/src/test/java/vn/edu/thptphanvanhon/backend/JdbcSessionLiveIntegrationTest.java`
- **Untouched & Preserved:**
  - `frontend/`, `ai-service/`, academic modules/CMS/seeders, root `.env`, `README.md`, launcher scripts.
  - All Profile B artifacts (`B-*`, `AGY-B-*`).
  - All T02 R0 and R1 artifacts (`A-T02-*`, `A-T02-R1-*`).

---

## 5. Artifact Manifest & Checksums

| File Path | SHA256 Checksum | Category |
|---|---|---|
| `backend/pom.xml` | `f1756f3e8ce42169ff56e881b158e787593ce5f2d960d06ecafb866dab42c0f0` | Modified Repo File |
| `backend/src/main/resources/application.yml` | `035e421f34846659238bb3d7cf05c0c564618644bec952495b9ded4d81b5992b` | Modified Repo File |
| `backend/src/main/resources/application-local.yml` | `1f2492e094802beff8511aa92a2e20674706eda539dc37e5f669d9130f1c2115` | Modified Repo File |
| `backend/src/test/resources/application-test.yml` | `24db769060df1ba52335b786a31634e08a3bfb8c2dc9818903fb6f1e7157a327` | Modified Repo File |
| `backend/src/main/resources/db/migration/V15__jdbc_sessions.sql` | `3f394d2e674572897e03d74ba57804cff96d9597a8bd780c51e4609857db8437` | Added Migration |
| `backend/src/main/java/vn/edu/thptphanvanhon/backend/core/security/SecurityConfig.java` | `7e0b2b35a19235d8faf8ee90730ed87173020612a9f25b6de3160a3b34910980` | Modified Security Config |
| `backend/src/main/java/vn/edu/thptphanvanhon/backend/core/security/UserPrincipal.java` | `ed14806b26f4b081f7aee4a815442627f4180e8801a53b359f2630c02fd06322` | Modified Principal |
| `backend/src/test/java/vn/edu/thptphanvanhon/backend/JdbcSessionLiveIntegrationTest.java` | `f21416ec92229ffaff910d210c8a5fc150d13f58ce2bcc079f35b470516b2542` | Added Live Test Suite |
| `backend/src/test/java/vn/edu/thptphanvanhon/backend/SecurityFilterChainTest.java` | `10c1a94dd204770a1e51727071721ac58e86afefe3802b8256f156f906abe03c` | Modified Slice Test |
| `backend/src/test/java/vn/edu/thptphanvanhon/backend/SessionPrincipalSerializationTest.java` | `d1a9ef197d3a4baec7038b4562244101150ebc505cca157515f7ae832880f003` | Modified Unit Test |
| `docs/coordination/2026-11-11/A-T03-logs/live-jdbc-sessions.log` | `46951439ee0a8e3f9eceafe2cb71bb6d2285f561a1e91c5e8883ea63bd6f88c8` | Evidence Log |
| `docs/coordination/2026-11-11/A-T03-logs/full-test-suite-live.log` | `3ce5ba537fa2fd38c90e8ae435a1834e2c6c1d362095d9b794887d677b032182` | Evidence Log |
| `docs/coordination/2026-11-11/A-T03-logs/db-verification.log` | `31a9e749b5c30666d9c9313e875c7f605b0c30bc1566bec0b860357bed5aac8f` | Evidence Log |
| `docs/coordination/2026-11-11/A-T03-REPORT.md` | `e4de831cac3ba5afd537f16c8d287e72cf50ce4470a8963062281031e8d40af3` | Deliverable Report |
| `docs/coordination/2026-11-11/A-T03-TESTS.json` | `60e2ed47c7d0f164e9fc4bf271f0309355bcaff414cf0750ceeadb4b648524e9` | Deliverable Test Results |
| `docs/coordination/2026-11-11/A-T03-FILES.json` | Manifest Recorded | Deliverable Manifest |

---

## 6. Conclusion & Status

Ticket **AGY-A-T03** is complete, verified on real PostgreSQL 17.4 native runtime, and fully documented.
Status is **`READY_FOR_REVIEW`**.
Profile A has stopped execution and will not advance to T04 or launch any background agent or worker.
