# Engineering Report: AGY-A-T02 Revision R1 (Native PostgreSQL 17 + pgvector)

- **Ticket:** AGY-A-T02-R1
- **Review Input:** `docs/coordination/2026-11-11/C-REVIEW-01.md`
- **Revision Ticket:** `docs/coordination/2026-11-11/AGY-A-T02-R1.md`
- **Status:** `READY_FOR_REVIEW`
- **Author:** Profile A (Backend Developer)
- **Date:** 2026-11-11
- **Host System:** Windows 10/11 x64 (Build 26100), Visual Studio 2022 Community (MSVC 19.42), Java 21.0.10, Maven 3.9, Spring Boot 4.1.1
- **Native DB Target:** `127.0.0.1:55432` (`thptphanvanhon_test` / `thptphanvanhon`)

---

## 1. Executive Summary

Revision R1 resolves all 4 issues identified by the Codex review in `C-REVIEW-01.md`, and successfully establishes a **project-owned portable native PostgreSQL 17.4 + pgvector v0.8.7** environment at `D:/pvh-native/postgres17/` running on port `55432` completely in user space without requiring Windows Administrator elevation or Windows service registration.

All live integration tests—previously skipped due to the absence of native PostgreSQL—were executed directly against this native PostgreSQL 17 cluster. The full backend test suite executed **146 tests with 100% pass rate (146 passed, 0 failed, 0 skipped)** within a strict 384 MB heap limit (`-Xmx384m`, single fork).

---

## 2. Codex Review Issues Addressed (C-REVIEW-01)

| Issue # | Review Finding | Revision R1 Fix | Verification |
|---|---|---|---|
| **1** | Test count discrepancy in R0 report (145 passed vs 135 passed + 10 skipped). | Corrected accounting across all manifests. Full test suite now runs **146 passed (136 unit/guard + 10 live integration), 0 failed, 0 skipped**. | `docs/coordination/2026-11-11/A-T02-R1-TESTS.json` |
| **2** | Preflight script did not verify major version 17 and did not fail if extensions were missing. | `infra/scripts/pg-native-preflight.ps1` now queries `SHOW server_version;`, enforces regex `^17(\.|$|\s)`, and queries `pg_extension` in BOTH `thptphanvanhon` and `thptphanvanhon_test` verifying BOTH `vector` and `uuid-ossp`. Fails fast with exit code 1 if missing. | `docs/coordination/2026-11-11/A-T02-R1-logs/preflight.log` (Exit code 0) |
| **3** | Setup script did not use `ON_ERROR_STOP=1` and had empty parameter binding bug. | `infra/scripts/pg-native-setup-dbs.ps1` updated with `-v ON_ERROR_STOP=1`, `-w` non-interactive timeout, and pipes SQL via UTF-8 stdin (`Get-Content -Raw $SqlFile -Encoding UTF8 \| & psql ...`) to bypass Windows ANSI path issues with Vietnamese unicode folder names (`đồ án chuyên ngành`). | Executed with exit code 0 |
| **4** | Credential leak in JDBC connection failure diagnostic. | Added `sanitizeJdbcUrl(String)` to `AbstractIntegrationTest.java` to strip passwords, userinfo, and query parameters before emitting error logs. Added 2 regression tests in `DatabaseSafetyGuardTest.java` confirming credentials and query parameters are stripped. | 6/6 tests passed in `DatabaseSafetyGuardTest` |

---

## 3. Portable Native PostgreSQL 17 + pgvector Architecture

### 3.1 Why Native Portable Zip (No Administrator Elevation)
Standard PostgreSQL Windows installers (EnterpriseDB `.exe` downloaded via winget or web) require elevated UAC credentials to register a Windows service (`postgresql-x64-17`) and write into `C:\Program Files`. In non-elevated user environments, installation fails.

Furthermore, EnterpriseDB does **not** bundle the `pgvector` extension for PostgreSQL 17 on Windows. Earlier PostgreSQL 17 releases (17.0–17.2) had an upstream MSVC symbol export bug (`float_to_shortest_decimal_bufn` missing from `postgres.lib`), which was fixed in PostgreSQL 17.3+.

### 3.2 Installation and Build Steps Executed
1. **Portable Binaries:** Downloaded official EnterpriseDB portable archive `postgresql-17.4-1-windows-x64-binaries.zip` and extracted to `D:\pvh-native\postgres17\pgsql\` (PostgreSQL 17.4 x64).
2. **pgvector Compilation:** Cloned `pgvector` v0.8.7 from GitHub into `D:\pvh-native\postgres17\pgvector-src\`. Using Visual Studio 2022 Community x64 build environment (`vcvars64.bat`), compiled with `nmake /F Makefile.win`.
   - Output: `vector.dll` (installed to `D:\pvh-native\postgres17\pgsql\lib\`) and `vector.control` / `vector--*.sql` (installed to `D:\pvh-native\postgres17\pgsql\share\extension\`).
3. **Cluster Initialization:** Initialized cluster in `D:\pvh-native\postgres17\data\` via `initdb.exe -U postgres -A trust -E UTF8`.
4. **Port Configuration:** Configured `postgresql.conf` with `port = 55432` and `listen_addresses = '127.0.0.1'` to avoid conflicts with default port 5432.
5. **Database & Extension Setup:** Executed `infra/scripts/pg-native-setup-dbs.ps1 -Port 55432` to create `thptphanvanhon` and `thptphanvanhon_test`, enabling `uuid-ossp` and `vector` in both.

---

## 4. Test Execution & Evidence

### 4.1 Preflight Verification (`pg-native-preflight.ps1`)
- **Command:** `powershell -ExecutionPolicy Bypass -File infra/scripts/pg-native-preflight.ps1 -Port 55432 -HostName 127.0.0.1`
- **Exit Code:** `0`
- **Output:**
  - `[OK] Found project-owned portable psql: D:\pvh-native\postgres17\pgsql\bin\psql.exe`
  - `[OK] pg_dump found at: D:\pvh-native\postgres17\pgsql\bin\pg_dump.exe`
  - `[OK] Project-owned / portable postgres processes running (PID count: 6)`
  - `[OK] TCP port 55432 is open and accepting connections.`
  - `[OK] Reported server version: 17.4`
  - `[OK] PostgreSQL major version 17 confirmed.`
  - `[OK] Database 'thptphanvanhon': both 'vector' and 'uuid-ossp' extensions verified.`
  - `[OK] Database 'thptphanvanhon_test': both 'vector' and 'uuid-ossp' extensions verified.`
  - `STATUS: READY_FOR_REVIEW - All preflight checks passed.`
- **Raw Log:** `docs/coordination/2026-11-11/A-T02-R1-logs/preflight.log`

### 4.2 Live Integration Tests (PostgreSQL 17.4 on Port 55432)
All tests run with `MAVEN_OPTS="-Xmx384m"`, `POSTGRES_PORT=55432`, `POSTGRES_TEST_DB=thptphanvanhon_test`, `POSTGRES_USER=postgres`, `POSTGRES_PASSWORD=""`:

| Test Suite | Class Name | Tests | Result | Highlights |
|---|---|:---:|:---:|---|
| **Audit & Outbox** | `AuditOutboxRollbackIntegrationTest` | 3 | **3 PASS** | Flyway applied 14 migrations (`v1`–`v14`) in 0.351s; Hibernate validated schema; atomic commit verified; atomic rollback verified; repeated Flyway migration executed 0 new migrations and preserved history. |
| **M02 Identity & Org** | `M02PostgresRedisIntegrationTest` | 2 | **2 PASS** | User and Department entities persisted and queried against native PostgreSQL. |
| **Academic & Attendance** | `AcademicAttendanceIntegrationTest` | 2 | **2 PASS** | 500-student CSV import batch applied without partial writes; 10 concurrent writers with optimistic locking verified (1 winner, 9 conflicts, 0 lost updates). |
| **Learning & Quiz** | `LearningQuizIntegrationTest` | 1 | **1 PASS** | 40 concurrent students joined game room and submitted quiz answers without lost responses. |
| **Actuator & Security** | `HealthEndpointTest` | 2 | **2 PASS** | `/actuator/health` endpoint accessible publicly; unauthenticated business endpoints rejected. |
| **Total Live Integration** | *5 test classes* | **10** | **10 PASS** | **100% pass on native PostgreSQL 17.4 + pgvector** |

### 4.3 Full Backend Test Suite
- **Command:** `.\mvnw.cmd test -DliveIntegration=true -DargLine='-Xmx384m' -DforkCount=1`
- **Exit Code:** `0`
- **Result:** **Tests run: 146, Failures: 0, Errors: 0, Skipped: 0** (Build time: 02:33 min)
- **Raw Log:** `docs/coordination/2026-11-11/A-T02-R1-logs/full-test-suite-live.log`

### 4.4 Cluster Restart & Persistence Verification
- Executed `pg_ctl stop -D "D:\pvh-native\postgres17\data" -m fast` (graceful fast shutdown).
- Restarted daemon via `postgres.exe -D "D:\pvh-native\postgres17\data"`.
- Verified `flyway_schema_history` row count: `14`.
- Verified relation count in `thptphanvanhon_test`: `72` tables.
- Verified committed business records persisted intact across restart.

---

## 5. Startup & Shutdown Commands for Developers

Helper scripts are placed in `infra/scripts/`:

```powershell
# Start project-owned portable PostgreSQL daemon (Port 55432)
powershell -ExecutionPolicy Bypass -File infra/scripts/pg-native-start.ps1

# Check preflight status
powershell -ExecutionPolicy Bypass -File infra/scripts/pg-native-preflight.ps1 -Port 55432

# Setup databases and extensions
powershell -ExecutionPolicy Bypass -File infra/scripts/pg-native-setup-dbs.ps1 -Port 55432

# Run live integration tests
$env:POSTGRES_PORT = "55432"
$env:MAVEN_OPTS = "-Xmx384m"
cd backend
.\mvnw.cmd test -Dtest=AuditOutboxRollbackIntegrationTest -DliveIntegration=true

# Stop PostgreSQL daemon cleanly
powershell -ExecutionPolicy Bypass -File infra/scripts/pg-native-stop.ps1
```

---

## 6. SHA256 Evidence Manifest

| File Path | SHA256 Hash | Category |
|---|---|---|
| `docs/coordination/2026-11-11/AGY-A-T02.md` | `29b8cca6d6b469c2e75465e118b70a1cb34bf45868ed25706f7f8849e73e35ae` | Original Ticket |
| `docs/coordination/2026-11-11/C-REVIEW-01.md` | `77b01726e5a55c79f1b0374a3e605a6a22eb09f637d70bff547df01575c6bf24` | Review Input |
| `docs/coordination/2026-11-11/AGY-A-T02-R1.md` | `61044ad6edbef54ba01c743408defb9534fbd6ffe218d20a2185e1c438a47b3f` | Revision Ticket |
| `docs/coordination/2026-11-11/A-T02-REPORT.md` | `26a3b539787e025eb3d457d77616a3fb8fb097bbcfe4849eaab60d3182d6fd2f` | Preserved R0 Report |
| `docs/coordination/2026-11-11/A-T02-TESTS.json` | `e862cd62fbf56209001aa1ed79c5e183835e807964b498f72f631bb23a7359cd` | Preserved R0 Tests |
| `docs/coordination/2026-11-11/A-T02-FILES.json` | `caa83aecdb6654a786c57e61601028d341950213eb95b79a11965854e8d8a764` | Preserved R0 Files |
| `backend/pom.xml` | `41a7a084cb8a457ce8245537bd752f8350a7d7051752628ee89acac4c7b294c9` | Modified Code |
| `backend/src/main/resources/application-local.yml` | `42950ef1d638f94c5367b181fb4f23b14b2ffa6ef4d90ea8a1b3beacf470839f` | Modified Code |
| `backend/src/test/java/vn/edu/thptphanvanhon/backend/AbstractIntegrationTest.java` | `a141d361ccc3b37244ff44eeab31104b75bb5b73705df03384c4fe4d392ae530` | Modified Code |
| `backend/src/test/java/vn/edu/thptphanvanhon/backend/DatabaseSafetyGuardTest.java` | `f8bdf40394a7665bd6d00f62f7b23da08418f4161499b8bf57db580bca072881` | Modified Code |
| `backend/src/test/resources/application-test.yml` | `01f83370df2c00eb41ec1d952b31dcab1f4a19e093a4ac99590ac14dc24c5d96` | Modified Code |
| `infra/scripts/pg-native-preflight.ps1` | `f25c34d002626ab44272329e4662f1fc56df3891504950ebf32f7e881307c82a` | Modified Code |
| `infra/scripts/pg-native-setup-dbs.ps1` | `3e58ce59f4c6a4dbe89bca9828daf242305fbc6a6dea30ce7f612c9f86dacf04` | Modified Code |
| `infra/scripts/pg-native-init-dbs.sql` | `8b23606027c73eeeb5e0d63bd5c4388427bae0039f8dc3b5e66a87609d4a7bfa` | Modified Code |
| `infra/scripts/pg-native-start.ps1` | `ee7211655ed50887ce34409c0c55ffee6a53c21e66c47ff24eaac6b7edd2552d` | Modified Code |
| `infra/scripts/pg-native-stop.ps1` | `b8beb732c5c100f86cf54fe36088db83a00616023537b8126df77f5d0808c57f` | Modified Code |
| `D:/pvh-native/postgres17/pgsql/bin/postgres.exe` | `52b66494b50eb6f2df9ec560b09e9ddc7eaa0af5a4247c1c144277ba82080486` | Native Binary |
| `D:/pvh-native/postgres17/pgsql/lib/vector.dll` | `a32db50bd195b00c5f83c0059c2fbbca7306bafe1ca934f7038adeef97beb36f` | Compiled Extension |
| `docs/coordination/2026-11-11/A-T02-R1-logs/preflight.log` | `2b84168c270a6a10ef9fd4559ff294e98650b6a622fc1aaa0c9a5424fdb55fa5` | Raw Test Evidence |
| `docs/coordination/2026-11-11/A-T02-R1-logs/live-audit-rollback.log` | `64bb1ec133f79afe2e698fbd9b93c9862fea2282c33fbb9bd2bc48c76d547d2f` | Raw Test Evidence |
| `docs/coordination/2026-11-11/A-T02-R1-logs/live-m02-postgres.log` | `3907bcb2c19ab804b668e6a73ea3b4660a8644acd21e6f647dd0575a79231efb` | Raw Test Evidence |
| `docs/coordination/2026-11-11/A-T02-R1-logs/live-academic-attendance.log` | `0fa77889f0e0f8a601a5d941369cccddf344fa5ffb2810934bbc07a3f6e31683` | Raw Test Evidence |
| `docs/coordination/2026-11-11/A-T02-R1-logs/live-learning-quiz.log` | `e6db6c7bffaf98e3c375edc64075fb8fa987f6bd86a023c8283c4af24dd08275` | Raw Test Evidence |
| `docs/coordination/2026-11-11/A-T02-R1-logs/live-health-endpoint.log` | `b32c2fbad8f5463cf27f082f041332b04a6e82227b20079ac43ef7692b719bc5` | Raw Test Evidence |
| `docs/coordination/2026-11-11/A-T02-R1-logs/full-test-suite-live.log` | `8476cc67a2b9a6650a707438435e13c17b1515baee7562b236294684b5590030` | Raw Test Evidence |

---

## 7. Status & Conclusion

Status: **`READY_FOR_REVIEW`**

Profile A has completed all assigned tasks under Revision R1 within the authorized file write scope. No further tickets (such as T03) have been started, and no other workers have been launched.

---

### Ponytail Notes
- **Skipped / not checked:** Did not start Docker Desktop, Redis daemon, or MinIO storage as they were outside ticket scope. Did not modify any frontend or AI-service files.
- **Risk:** The native PostgreSQL daemon is located on drive `D:/pvh-native/postgres17/` and listens on `127.0.0.1:55432`. If the machine reboots, `infra/scripts/pg-native-start.ps1` must be invoked to restart the daemon before running live integration tests.
