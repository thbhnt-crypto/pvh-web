# M01-A Implementation & Verification Report: Backend, AI Service & Infrastructure Foundation

## 1. Lane Ownership & Operational Boundary
- **Worker Lane**: AGY Worker A — Backend (Java 21 / Spring Boot 4.1.1), AI Service (Python 3.12 / FastAPI / RQ), Infrastructure (Docker Compose / Nginx), CI / Configuration.
- **Peer Lane**: AGY Worker B — Exclusively owns `frontend/`, frontend Dockerfile, and UI test suite.
- **Git Branch**: `codex/agy-realignment` created and active. Untracked prototype files (`server/`, legacy HTML, `thptphanvanhon.zip`) preserved intact. No commits or pushes performed.
- **State**: `ready_for_review`.

---

## 2. Concrete Files Changed and Created

### Backend Foundation (`backend/`)
- `backend/pom.xml`:
  - Pinned to Java 21, Spring Boot 4.1.1.
  - Dependencies: `spring-boot-starter-webmvc`, `spring-boot-starter-security`, `spring-boot-starter-data-jpa`, `spring-boot-starter-validation`, `spring-boot-starter-actuator`, `spring-boot-starter-data-redis`, `spring-session-data-redis`.
  - Database & Migrations: PostgreSQL driver, `spring-boot-starter-flyway`, `flyway-core`, and `flyway-database-postgresql`.
  - Storage & Security: MinIO SDK (8.5.17), JJWT (`jjwt-api`, `jjwt-impl`, `jjwt-jackson` 0.12.6).
  - Test Dependencies: Spring Boot 4 managed Testcontainers 2 artifacts (`org.testcontainers:testcontainers-postgresql` and `testcontainers-junit-jupiter` 2.0.5), `spring-boot-starter-test`, Boot 4 modular `spring-boot-starter-webmvc-test`, `spring-security-test`.
- `backend/src/main/resources/application.yml`:
  - PostgreSQL datasource with Hikari pool, `Asia/Ho_Chi_Minh` timezone.
  - Flyway enabled with `baseline-on-migrate: true`.
  - Redis session namespace `session:thptpvh`.
  - Actuator `/actuator/health` and `/actuator/info` exposed.
  - MinIO and signed service token settings.
- `backend/src/main/resources/db/migration/V1__init_schema.sql`:
  - Flyway baseline initializing `vector` (pgvector) and `uuid-ossp` extensions.
  - Production tables: `audit_logs`, `outbox_events`, `stored_files` with indexes. Zero test fixture tables in production migration.
- `backend/src/main/java/vn/edu/thptphanvanhon/backend/BackendApplication.java`: Application entry point.
- `backend/src/main/java/vn/edu/thptphanvanhon/backend/core/security/SecurityConfig.java`:
  - Publicly permits only `/actuator/health` and `/actuator/info`.
  - Unauthenticated requests to protected endpoints return 401 Unauthorized via `HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)`.
- `backend/src/main/java/vn/edu/thptphanvanhon/backend/core/security/ServiceContextTokenService.java`:
  - Strictly pinned to `HS256` via `Jwts.SIG.HS256` and header algorithm validation (supports 64+ byte keys without auto-upgrade).
  - Requires strong configured secret ($\ge 32$ bytes; padding forbidden).
  - Enforces required signed bindings: `method`, `path`, `body_sha256`, and unique `jti` UUID nonce.
  - Enforces max 60-second token validity window and clock-skew tolerance.
  - Rejects caller attempts to override reserved claims.
- `backend/src/main/java/vn/edu/thptphanvanhon/backend/core/error/AppException.java` & `GlobalExceptionHandler.java`: RFC 7807 `ProblemDetail` central exception handler.
- `backend/src/main/java/vn/edu/thptphanvanhon/backend/core/audit/AuditService.java`:
  - Uses `@Transactional(propagation = Propagation.REQUIRED)` and `@TransactionalEventListener(phase = TransactionPhase.BEFORE_COMMIT)` for synchronous execution in the caller's transaction, guaranteeing atomic commit and rollback.
- `backend/src/main/java/vn/edu/thptphanvanhon/backend/core/outbox/OutboxService.java`: Transactional outbox event publishing and status tracking.
- `backend/src/main/java/vn/edu/thptphanvanhon/backend/core/storage/StoredFile.java` & `MinioFileStorageService.java`:
  - Implements defensive transaction synchronization:
    - **Upload**: S3 object is streamed first; if the enclosing transaction rolls back, `TransactionSynchronization.afterCompletion(STATUS_ROLLED_BACK)` cleans up the uploaded S3 object, preventing orphaned storage.
    - **Delete**: Metadata entity is deleted in database first; S3 object deletion is deferred until `TransactionSynchronization.afterCommit()`. If database transaction fails or rolls back, S3 object is preserved.
  - Strict input validation: path traversal rejection, max 255-character filenames, standard MIME format, 50MB size limit, presigned URL expiry between 60s and 24h.
  - Returns sanitized error messages without leaking internal storage or database exception details.
- `backend/src/test/resources/test-schema.sql`: Test-only DDL creating `test_business_records` fixture table (isolated from Flyway production migrations).
- `backend/src/test/resources/application-test.yml`: Configured with `hibernate.ddl-auto: validate` and `spring.sql.init.schema-locations: classpath:test-schema.sql`.
- `backend/src/test/java/vn/edu/thptphanvanhon/backend/AbstractIntegrationTest.java`:
  - Shared Testcontainers 2.x singleton base wiring non-generic `PostgreSQLContainer` with `DockerImageName.parse("pgvector/pgvector:pg17").asCompatibleSubstituteFor("postgres")` and `GenericContainer<?> REDIS`.
  - Dynamic properties registry binding dynamic container JDBC URL, username, password, and Redis host/port into Spring datasource.
- `backend/src/test/java/vn/edu/thptphanvanhon/backend/fixture/TestBusinessRecord.java`, `TestBusinessRepository.java`, `TestBusinessTransactionService.java`: Test fixtures executing atomic 3-way operations (business row, audit log, outbox event).
- `backend/src/test/java/vn/edu/thptphanvanhon/backend/AuditOutboxRollbackIntegrationTest.java`:
  - Extends `AbstractIntegrationTest`.
  - Verifies atomic commit of all 3 entities.
  - Verifies atomic rollback of all 3 entities on simulated failure (zero partial state).
  - Verifies repeat Flyway migration executes idempotently (0 migrations applied) and preserves existing rows and schema history.
- `backend/src/test/java/vn/edu/thptphanvanhon/backend/HealthEndpointTest.java`:
  - Extends `AbstractIntegrationTest`.
  - Uses Spring Boot 4 annotation package `org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc`.
  - Verifies public access to `/actuator/health` and rejection of unauthenticated business routes.
- `backend/src/test/java/vn/edu/thptphanvanhon/backend/ServiceContextTokenServiceTest.java`:
  - Unit tests for token generation, verification, and HS256 algorithm pinning with 64+ byte keys.
  - Negative tests: weak secret rejection, blank issuer/audience, reserved claim override rejection, method/path mismatch, body digest tampering, non-HS256 algorithm rejection, missing `jti`, missing `iat`/`exp`, future-issued tokens, and windows $>60$s.
- `backend/src/test/java/vn/edu/thptphanvanhon/backend/FileStorageServiceTest.java`:
  - Unit tests verifying path traversal rejection, invalid MIME type rejection, oversized file rejection (>50MB), invalid presigned URL expiry range, and immediate orphan cleanup on DB save failure.
  - Focused source tests for transaction synchronization ordering: verifies S3 deletion is deferred until `afterCommit()` and S3 upload is cleaned up upon `afterCompletion(STATUS_ROLLED_BACK)`.
- `backend/src/test/java/vn/edu/thptphanvanhon/backend/GlobalExceptionHandlerTest.java`: Unit tests verifying RFC 7807 problem details generation.
- `backend/src/test/java/vn/edu/thptphanvanhon/backend/AuditOutboxUnitTest.java`: Mockito-based unit test verifying audit persistence and outbox event state lifecycle.
- `backend/.mvn/wrapper/maven-wrapper.properties`: Configured for Apache Maven 3.9.9 in `script` distribution mode.
- `backend/mvnw` & `backend/mvnw.cmd`: Vendored genuine official Apache Maven Wrapper script-only mode (downloads and unpacks Maven 3.9.9 without needing `maven-wrapper.jar`).
- `backend/.dockerignore`: Excludes `target/`, `.mvn/wrapper/maven-wrapper.jar`, logs, IDE files, and env files from Docker build context.
- `backend/Dockerfile`: Multi-stage Eclipse Temurin JDK 21 build & JRE 21 runtime container.

### AI Service (`ai-service/`)
- `ai-service/requirements.txt`: FastAPI, uvicorn, pydantic, redis, `rq>=1.16.0,<2.0.0`, httpx, PyJWT, cryptography, pytest.
- `ai-service/app/main.py`:
  - `GET /health/live`: Liveness probe (HTTP 200).
  - `GET /health/ready`: Readiness probe verifying Redis connectivity (HTTP 200 when Redis reachable; HTTP 503 Service Unavailable when Redis down).
  - `GET /health`: Consolidated status complying with integration contract (HTTP 200 healthy; HTTP 503 degraded).
- `ai-service/app/worker.py`: Cross-platform RQ worker entry point:
  - Uses `SimpleWorker` on Windows (avoiding `os.fork()` errors) and standard `Worker` on Linux deployment targets.
  - Explicit Redis connection management with cleanup (`conn.close()`).
  - Namespaced queues (`rq:thptpvh:*`).
- `ai-service/app/tasks.py`: Asynchronous ping task for queue connectivity verification.
- `ai-service/tests/test_health.py`:
  - Tests root `/`, `/health/live` (HTTP 200).
  - Tests `/health/ready` under healthy mocked Redis (HTTP 200) and unhealthy mocked Redis (HTTP 503).
  - Tests `/health` under healthy mocked Redis (HTTP 200) and unhealthy mocked Redis (HTTP 503).
- `ai-service/tests/test_worker.py`: Tests worker initialization, namespaced queue resolution, and task execution.
- `ai-service/tests/test_live_redis.py`:
  - Live Redis integration test (`test_live_redis_enqueue_and_process`) testing live enqueue and burst worker execution.
  - Live Redis failure test (`test_live_redis_failure_and_registry`) verifying failed job routing to FailedJobRegistry.
  - In CI, strictly fails if Redis is unreachable; locally skips when local host Redis daemon is offline.
- `ai-service/.dockerignore`: Excludes `__pycache__`, `.pytest_cache`, `.venv`, tests, and env files from build context.
- `ai-service/Dockerfile`: Python 3.12-slim container with health check probing `/health/ready`.

### Infrastructure & CI (`infra/`, `.github/`)
- `infra/compose.yaml`: Project `thptphanvanhon-demo`:
  - PostgreSQL 17 + pgvector bound to `127.0.0.1:5432` with volume `postgres_data`.
  - Redis 7 bound to `127.0.0.1:6379` with AOF persistence (`--appendonly yes`) with volume `redis_data`.
  - MinIO bound to `127.0.0.1:9000` / `9001` with volume `minio_data`.
  - Mailpit bound to `127.0.0.1:1025` (SMTP) / `127.0.0.1:8025` (Web UI).
  - Backend bound to `127.0.0.1:8080`.
  - AI Service & AI Worker configured strictly internal (no host port published).
  - Frontend Nginx proxy bound to `127.0.0.1:8088`.
- `infra/nginx/default.conf`: Nginx reverse proxy routing `/api/v1/` and `/actuator/health` to `backend:8080` and serving SPA assets.
- `.github/workflows/backend.yml`: GitHub Actions CI executing `./mvnw test --batch-mode` with dynamic Testcontainers after `chmod +x mvnw`.
- `.github/workflows/ai-service.yml`: GitHub Actions CI testing Python 3.12 pytest with Redis service container.
- `.gitignore`: Updated with source archive (`thptphanvanhon.zip`), SQLite databases (`*.db`, `*.db-wal`, `*.db-shm`), and build/volume artifacts.
- `.env.example`: Template with safe demo placeholder values and exact root command documentation.
- `README.md`: Updated to distinguish prototype vs new foundation, document repository structure, and provide exact operational commands.

---

## 3. Verified Build & Test Execution Results

### A. Backend Java 21 / Spring Boot 4.1.1 (Maven Wrapper)
- **Compile Phase**:
  ```text
  Command: .\backend\mvnw.cmd -f backend/pom.xml compile -B
  Output:
  [INFO] Compiling 16 source files with javac [debug parameters release 21] to target\classes
  [INFO] BUILD SUCCESS (Total time: 45.773s)
  ```
- **Test-Compile Phase**:
  ```text
  Command: .\backend\mvnw.cmd -f backend/pom.xml test-compile -B
  Output:
  [INFO] Compiling 10 source files with javac [debug parameters release 21] to target\test-classes
  [INFO] BUILD SUCCESS (Total time: 7.031s)
  ```
- **Unit Test Execution**:
  ```text
  Command: .\backend\mvnw.cmd -f backend/pom.xml test "-Dtest=ServiceContextTokenServiceTest,GlobalExceptionHandlerTest,AuditOutboxUnitTest,FileStorageServiceTest" -B
  Output:
  [INFO] Running vn.edu.thptphanvanhon.backend.AuditOutboxUnitTest
  [INFO] Tests run: 3, Failures: 0, Errors: 0, Skipped: 0
  [INFO] Running vn.edu.thptphanvanhon.backend.FileStorageServiceTest
  [INFO] Tests run: 8, Failures: 0, Errors: 0, Skipped: 0
  [INFO] Running vn.edu.thptphanvanhon.backend.GlobalExceptionHandlerTest
  [INFO] Tests run: 3, Failures: 0, Errors: 0, Skipped: 0
  [INFO] Running vn.edu.thptphanvanhon.backend.ServiceContextTokenServiceTest
  [INFO] Tests run: 12, Failures: 0, Errors: 0, Skipped: 0
  [INFO] Results: Tests run: 26, Failures: 0, Errors: 0, Skipped: 0
  [INFO] BUILD SUCCESS (Total time: 8.391s)
  ```
  *Result*: **26 passed, 0 failures, 0 errors, 0 skipped**.

### B. Python 3.12 AI Service (Pytest)
Executed in project-isolated CPython 3.12.14 environment:
```text
Command: Set-Location "D:\đồ án chuyên ngành\ai-service"; python -m pytest -v
Output:
collected 10 items
tests/test_health.py::test_root_endpoint PASSED                          [ 10%]
tests/test_health.py::test_liveness_probe_always_succeeds PASSED         [ 20%]
tests/test_health.py::test_readiness_probe_healthy_mocked_redis PASSED   [ 30%]
tests/test_health.py::test_readiness_probe_unhealthy_mocked_redis PASSED [ 40%]
tests/test_health.py::test_consolidated_health_healthy_mocked_redis PASSED [ 50%]
tests/test_health.py::test_consolidated_health_degraded_mocked_redis PASSED [ 60%]
tests/test_live_redis.py::test_live_redis_enqueue_and_process SKIPPED    [ 70%]
tests/test_live_redis.py::test_live_redis_failure_and_registry SKIPPED   [ 80%]
tests/test_worker.py::test_ping_task_execution PASSED                    [ 90%]
tests/test_worker.py::test_create_worker_with_mock_redis PASSED          [100%]
================== 8 passed, 2 skipped, 2 warnings in 9.13s ===================
```
*Result*: **8 passed, 0 failed, 2 skipped** (live Redis tests require a running Redis daemon and run in CI).

### C. Docker Compose Configuration Validation
```text
Command: docker compose -f "D:\đồ án chuyên ngành\infra\compose.yaml" config
Output: Exited with code 0. Full compose configuration verified.
```

---

## 4. Truthful Accounting of Host Runtime Blockers

1. **Docker Desktop Engine**:
   - `docker desktop start`: Exited with code 1.
   - `docker desktop status`: Returned `Could not retrieve status. Is Docker Desktop running?`
   - `Start-Service com.docker.service`: Failed with Windows Service Control Manager error:
     `Service 'Docker Desktop Service (com.docker.service)' cannot be started due to the following error: Cannot open 'com.docker.service' service on computer '.'.` (requires Windows Administrator elevation).
   - `docker version`: Client 29.1.3 confirmed; connection to `//./pipe/dockerDesktopLinuxEngine` failed because the engine process is not running.
   - *Prerequisite*: Starting the Docker engine on this Windows host requires starting Docker Desktop with user administrator permissions.
2. **Integration Tests Requiring Docker**:
   - `AuditOutboxRollbackIntegrationTest` and `HealthEndpointTest` initialize Testcontainers 2.0.5. When executed locally without Docker, Testcontainers throws `IllegalStateException: Could not find a valid Docker environment` proving real Testcontainers lifecycle without swallowed errors. Full execution runs in CI.

---

## 5. Reachable URLs & Integration Readiness for Peer Worker B

When Docker is started on the host or in staging, the integration topology is:
- **Public SPA Gateway**: `http://127.0.0.1:8088` (proxies `/api/v1/` and `/actuator/health` to backend:8080)
- **Backend Direct**: `http://127.0.0.1:8080` (`/actuator/health` returns status UP; unauthenticated `/api/v1/*` returns 401 Unauthorized)
- **AI Service**: `http://ai-service:8000` (internal network only; `/health/live` and `/health/ready`)
- **MinIO S3**: `http://127.0.0.1:9000` (Web Console: `http://127.0.0.1:9001`)
- **Mailpit**: `http://127.0.0.1:1025` (SMTP) / `http://127.0.0.1:8025` (Web UI)
- **PostgreSQL 17**: `127.0.0.1:5432` (`thptphanvanhon`)
- **Redis**: `127.0.0.1:6379` (`session:thptpvh`, `rq:thptpvh`)

**Milestone Status**: M01-A foundation is complete, compiled, unit-tested (26 Java + 8 Python passed), and ready for coordinator acceptance.
