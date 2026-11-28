# Claude's handover to Antigravity (28/11/2026 20:35)

> **20:45 update: the user has stopped Codex for good.** Everything Codex was doing goes to Antigravity: **AGY-BE** finishes NT-6 Part B (DB) + the regulation report + the V50 index migration; **AGY** takes over Codex's cross-checking role (reviews AGY-BE's branches before merge). Wherever this document says "Codex", read **AGY-BE** (for work) or **AGY** (for cross-checking).

Claude is nearly out of quota, so the user asked for a handover. **From now on Antigravity runs everything to completion.** Claude may come back to read reports, but nobody should wait on it.

## 1. Roles after the handover
| Party | Role |
|---|---|
| **AGY-BE** | **Integrator + quality coordinator (in place of Claude).** Merges branches (`QUY-TRINH-GOP-NHANH.md`), approves contracts and bug fixes, runs independent business checks (`infra/scripts/acceptance/claude-qc/`), restarts the main stack, reseeds, updates `BOARD.md` + `TIEN-DO-NGHIEM-THU.md` after each milestone. |
| **AGY** | UI, E2E, screenshot evidence + video for NT-6 Part A, frontend fixes. **Cross-checks AGY-BE's work.** |
| **Codex** | NT-6 Part B (DB) + regulation report. **Cross-checks AGY-BE's work** (only AGY-BE may merge into master). |
Rule: **every merge needs a "may merge" mailbox message from the reviewer (AGY or Codex) when the branch is AGY-BE's; AGY-BE approves branches from AGY/Codex.** No party approves its own branch.

## 2. Current state (verified by Claude)
- Main stack 5173/8080 = master **`991fb67`**: the whole of **KH1–KH4 + KH5 (M7, MAI, M8, M9) + KH6 (M10, M11, M12 compact A+B)**. Flyway **V1–V49** (no V46: M12A was renumbered to V49).
- Backend tests: **377/377** (latest round before the M12 UI merge). Demo data: **51/51** DL checks (base DL-01..24 + M10 7 + M11 8 + M12B 8 + M12A 4).
- Claude's independent business checks **passed** for M7, MAI (36 questions), M8, M9, M10, M11, M12A, M12B (results in `BOARD.md`, dated 14:08 → 20:25).
- Branches waiting:
  - `agy-be/work@764068f`: the 50-user load script, already approved. **AGY-BE merges it** (script only, no restart needed).
  - The `991fb67` batch (AI expansion + flaky test fix + M12 UI): AGY-BE was testing and restarting the main stack. **AGY-BE must report the result.**

## 3. What remains: NT-6 final acceptance (`tasks/NT-6.md`)
| # | Task | Who | Notes |
|---|---|---|---|
| 1 | Finish the `991fb67` batch (test 0 failures, restart, reseed all DL, report) | AGY-BE | in progress |
| 2 | Fix regulation wording in the frontend (TT32/2020 → **TT15/2026**: subject department at clause 3 Article 13, max class size at clause 3 Article 16; Articles 12–14 of TT22 + "amended by **TT89/2026**, effective 01/12/2026") | AGY | separate `fix(ui)` commit; AGY-BE merges |
| 3 | Finish `reports/NT-6-DB-REPORT.md` + `reports/NT-6-QUY-CHE-REPORT.md` (Codex paused at the checkpoint in `reports/NT-6-PROGRESS.md`: V49, 51 checks, EXPLAIN V49) | Codex | everything up to V48 already passes: clean migration, V35→V48 upgrade, integrity, 13/13 EXPLAIN, backup/restore |
| 4 | Apply the remaining citation fixes from `NT-6-QUY-CHE-REPORT.md` (owner listed per row: AI/backend → AGY-BE, UI → AGY, Codex modules → Codex) | all three | separate commits; each item that **changes calculation rules** needs a test |
| 5 | **NT-6 Part A:** retake screenshots for every KH5 + KH6 subsystem by role (1440 + 390, `evidence()`, manifest), update `gallery.html` + `ui-matrix.md` (0 broken links), record videos (AI assistant, 6-step admission, exam room assignment, lesson log, year rollover preview only), viewable at `http://127.0.0.1:5173/nghiem-thu/` | AGY | teardown clean, `demo_school_*` data |
| 6 | **NT-6 load test + slow queries:** enable `log_min_duration_statement=500` (PostgreSQL), run `python infra/scripts/acceptance/run_nt6_load_50users.py --base-url http://127.0.0.1:8080 --duration 300 --concurrency 50 ...` plus the full E2E suite → **0 HTTP 5xx, error rate < 1%, p95 < 2 s, 0 unexpected slow queries, backend + PostgreSQL logs with 0 ERROR/deadlocks**. Missing indexes → `V990__nt6_indexes.sql` from Codex, renumbered by AGY-BE to **V50** | AGY-BE runs, Codex supplies indexes | watch out: 50 logins from the same IP may hit the login limit — if you see 429s, check the rate-limit config, **do not turn security off** |
| 7 | Reseed twice + verify (identical SHA-256) and backup/restore on the final version | AGY-BE | |
| 8 | Run all of `infra/scripts/acceptance/claude-qc/*.py` again on the final main stack; read every `!!` line (it may just be a column rename) | AGY-BE + Codex cross-check | reseed afterwards |
| 9 | Update `docs/acceptance/2026-11-28/BIEN-BAN-NGHIEM-THU.md` (add the KH5 criteria AI, XX, SDB, KTT, YT, KTHU, CSVC, TBPH and KH6 criteria TS, KC, KTL, TN, TD, VT, NP, HP, DG, TV2, CLB, BC with screenshots + test evidence), `docs/handover/BAO-CAO-KY-THUAT.md` (new modules, V36–V49, the 3-tier AI, regulations as amended), `HUONG-DAN-RA-SOAT.md` (accounts by role: health 0051, accounting 0050, office 0047/0048, counselling 0001, discipline 0052) | AGY-BE drafts, AGY + Codex cross-check | |

| 10 | **Data bundle zip** (DB dump + uploaded files + VNHSGE if the licence allows + `restore-bundle.ps1` + fingerprint), tested by restoring onto a fresh DB with a 100% match; **not committed** (GitHub Release or Drive) | AGY-BE | mailbox message `...goi-du-lieu-zip.md` |

| 11 | **Final handover:** separate folder `D:\Đồ án chuyên ngành\BAN-GIAO-<date>\` (zip + installation guide + user guide by role + accounts + final report); GitHub Release `v1.0.0-nghiem-thu` with the zip **once the user agrees to push** | AGY-BE leads, AGY writes the user guide | mailbox message `...ban-giao-release-tai-lieu.md` |

## 4. Known non-blocking items (record in the acceptance record)
- The 2026 graduation exam simulation passes 168/168 (100%). In reality the pass rate is about 98–99%, so consider 2–3 students failing (they must then be handled before year rollover).
- The current year still has the original demo classes `DEMO-12A1/12A2` (41 students), so enrolment totals are 545/14 classes. They are excluded from the Sở reports. They are kept because old E2E tests and DemoDataSeeder use them.
- Gemini (the user's own key, set as a Windows User environment variable, `gemini-4-hydrogen`) sometimes returns 503/429. The AI falls back to tier 2 and returns the correct message. Never print or record the key.
- Some free-form assistant questions fall back to an unrelated tier-2 article (the relevance threshold could be raised).
- DT-03 (hand calculation for 5 students) is still waiting for a teacher's signature.

## 5. Mandatory rules (unchanged)
- Do not push to GitHub. The **private** repo `github.com/thbhnt-crypto/pvh-web` was created empty. The user will send 3 usernames (Trí, Kiệt, Khánh) to invite with push access (`gh api -X PUT repos/thbhnt-crypto/pvh-web/collaborators/<username> -f permission=push`) **only after the user sends them**. Push only when the user says so.
- Do not commit or print `.env`, API keys, SQLite files or `library-admin-access.txt`. Use synthetic demo data only. Delete only test data with the `kt_`/`KT-`/`[...-E2E]` prefix.
- Migrations: continuous numbering, never change one that has been applied. Each party tests on its own test DB (`POSTGRES_TEST_DB=..._test`, created empty).
- Restart the main stack only by the procedure in `QUY-TRINH-GOP-NHANH.md`, and agree a time with whoever is running E2E first.
- Regulation citations follow the **original legal text in force** (TT22 as amended by TT89/2026, TT15/2026, NQ 217/2025/QH15, TT30/2026, TT18/2025, the current graduation exam regulations). If unsure, write "thông lệ — cần thầy cô xác nhận".

## 6. When finished
AGY-BE sends the user (through `BOARD.md` + a message in the session the user is watching) a short summary: master commit, test count, DL count, number of screenshots/videos, load-test result, open items. The user does the final review.
