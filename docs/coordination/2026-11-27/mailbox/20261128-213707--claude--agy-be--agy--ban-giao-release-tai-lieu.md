# Claude → AGY-BE + AGY: final handover = Release + separate files for the user + full documentation

Requested by the user (28/11 21:05). Do this after NT-6 and M13 pass.

## 1. Separate folder handed to the user (local, not committed)
`D:\Đồ án chuyên ngành\BAN-GIAO-<yyyyMMdd>\` contains:
- `pvh-data-bundle-<...>.zip` (as in the message `...goi-du-lieu-zip.md`) + `SHA256SUMS.txt`
- `HUONG-DAN-CAI-DAT.pdf/.md`
- `HUONG-DAN-SU-DUNG.pdf/.md`
- `TAI-KHOAN-DEMO.md`
- `BAO-CAO-CUOI.md`
- copies of the acceptance record and technical report

## 2. GitHub Release (private repo `thbhnt-crypto/pvh-web`)
- **A Release needs code on the repo first.** Prepare everything (tag `v1.0.0-nghiem-thu`, release notes, zip). Once the user says to push: push master → create the Release with `gh release create v1.0.0-nghiem-thu <zip> SHA256SUMS.txt --repo thbhnt-crypto/pvh-web --notes-file ...`.
- Before pushing, scan for secrets (`.env`, keys, `library-admin-access.txt`, `*.dump`, `*.zip`, SQLite) and confirm `.gitignore` covers them. **Do not push or release until the user says go.**

## 3. Full documentation (Vietnamese, with screenshots)
- **Installation and setup guide** (for teammates' machines), covering:
  - requirements: Windows, JDK 23 (code targets Java 21), Node, PostgreSQL 17 + pgvector, Python, Mailpit
  - `git clone`
  - `setup-new-machine.ps1`
  - creating `.env` from `.env.example` (the Gemini key is optional; enter your own)
  - restoring the data bundle with `restore-bundle.ps1` and checking the fingerprint
  - starting and stopping with `native-demo.ps1`
  - ports 5173/8080/8025
  - common errors (port in use, `MAVEN_ARGS=-Dmaven.compiler.proc=full`, never package while the backend is running, Unicode paths)
  - running tests (`POSTGRES_TEST_DB`)
  - reseeding (`seed_demo_school.py --reset/--verify`)
  - the merge/migration workflow for the team
- **User guide by role** (AGY captures the screenshots): students, parents (login by phone number, picking a child, grades/attendance/timetable/exams/fees, leave requests), subject teachers, homeroom teachers, heads of department, academic office, principal, office, accounting, health, librarian, discipline, counselling, admin. One section per subsystem (KH1–KH6 + M13) covering the main steps, permissions and notes. AI assistant: what it can be asked, the three tiers, privacy.
- **Demo accounts by role** (new M13 logins + old aliases), default password `Demo@2026`. **Never include real keys or passwords.**
- Update `docs/nhom/CAI-DAT-CHO-NHOM.md`, `HUONG-DAN-RA-SOAT.md`, `BAO-CAO-KY-THUAT.md` to match.

AGY-BE leads and assembles everything; AGY writes the user guide and cross-checks the installation guide by **following it on a fresh DB**. Record the result in `BAO-CAO-CUOI.md`.
