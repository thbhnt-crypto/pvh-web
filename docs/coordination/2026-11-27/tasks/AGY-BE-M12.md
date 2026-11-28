# AGY-BE-M12 (GỘP M12 + M13, BẢN GỌN) — 8 phân hệ vận hành (backend)

> **28/11 18:25: chia đôi — AGY-BE chỉ làm Phần A (2.1–2.4), hợp đồng `contracts/VAN-HANH-A-API.md`. Phần B (3.1–3.4) do Codex làm: `tasks/CODEX-M12B.md`.**

The user approved this on 28/11 at 16:30: **M12 and M13 are merged into one compact milestone**. Each subsystem has **all its core functions, its own data and correct permissions, but few secondary screens**. Time budget: **~2.5 hours** (instead of 4). Basis: KH6 sections 1 (2.1–2.4, 3.1–3.4) and 6 (compact scope). Contract `contracts/VAN-HANH-API.md` within the first 15 minutes.

## Rules for the compact version (apply to all 8 subsystems)
- **1 main endpoint group per subsystem**: list with filters + pagination, detail, create/update, and **1–2 core business actions**. No separate statistics screens: each list returns a small `summary` (3–5 figures) for the UI's tile strip.
- **Migrations merged**: 1–2 Flyway files for the whole milestone (next number after the last migration on master), safe to run on a DB that already has data.
- **Data**: extend `seed-demo-school` deterministically (checksums must stay identical between runs), add DL checks for the new data, delete only by ID/prefix inside the seed. Volumes below; **reduced but never empty**.
- **Permissions**: enforce role + scope in the service layer (no reliance on the UI hiding things). Sensitive data (counselling) is audited.
- **Tests**: at least 3 integration tests per subsystem (happy path + wrong permission + 1 business rule). Full suite `mvnw test -DliveIntegration=true` passes.
- **Leave out** (state it in the report): configuring criteria through the UI, multi-step approval flows, real file attachments (store the file name only), separate statistics pages.

## 8 subsystems: core scope
| # | Subsystem | Core functions (required) | Business actions | Seed data | Criteria |
|---|---|---|---|---|---|
| 2.1 | **Class discipline competition** | Fixed criteria table (late arrival, uniform, cleanliness, order, merit points; the lesson-log A/B/C/D grade taken from M8 if present); record scores by day/class; **auto-total each week + ranking** | Record a score (giám thị / Đoàn), weekly totals | 12 weeks × 12 classes, a few entries per day | TD-01..03 |
| 2.2 | **Official correspondence + weekly work calendar** | One correspondence register (type DEN / DI: number, reference code, agency, summary, date, file name), assign a handler + deadline, status, overdue flag; weekly calendar (events per week, BGH/whole school) | Assign handling, complete, flag overdue | ~120 incoming, ~50 outgoing, 12 weeks of calendar | VT-01..03 |
| 2.3 | **Staff leave → substitute teaching** | Leave request (type, reason, from–to date/session); **1 approval step (PHT)** with the head of department view-only; **suggest a substitute teacher** (same subject, free in that period per the published timetable, fewest substitutions); confirm → create the substitution record (write to the lesson log if M8 exists) | Approve/reject, suggest + assign a substitute | ~40 requests, with substitute periods | NP-01..03 |
| 2.4 | **Parent meetings** | Meeting schedule per class (start of year, mid-term 1), invitation through in-system notifications (multi-channel if M9 exists), **parent confirms attendance**, homeroom teacher takes attendance + writes the minutes | Confirm attendance, take attendance, save minutes | Start of year + mid-term 1 × 12 classes | HP-01..03 |
| 3.1 | **Teacher professional evaluation + continuous training** | Teacher self-assesses against the **professional standard under TT20/2018** (5 standards, 15 criteria; levels Chưa đạt/Đạt/Khá/Tốt — check the original text), principal evaluates → rating; continuous training: record hours, total hours per year against the required level (check TT19/2019, otherwise write "thông lệ — cần thầy cô xác nhận") | Self-assessment, principal evaluation, record training hours | 2025–2026 fully evaluated; 2026–2027 training in progress | DG-01..03 |
| 3.2 | **School counselling** | Book a counselling session (student or homeroom teacher), counselling record **visible only to the counsellor + principal** (audit on every read), statuses booked → done | Book, write record | ~30 sessions (generic simulated content) | TV2-01..03 |
| 3.3 | **Clubs** | List of clubs (person in charge, meeting schedule), student registers/leaves, person in charge takes attendance per meeting | Register, take attendance | 8 clubs, ~250 memberships, a few meetings | CLB-01..03 |
| 3.4 | **Statistical reports to the Department of Education (Sở)** | 4 forms computed directly from data: enrolment by grade/gender/ethnicity; learning–conduct results; staff/teachers by qualification; facilities (rooms, equipment if M9 exists); view + **export Excel** (POI already available); **lock the reporting period** = store a snapshot | View, export Excel, lock period | Start of 2026–2027 period (open) + end of 2025–2026 period (locked) | BC-01..03 |

## Linking to KH5 modules
Only link when the module is already in master (M8 lesson log, M9 notifications/facilities). If it is not there yet, leave a clear extension point and record it in the report; **never block** on it.

## Report
`reports/AGY-BE-M12-REPORT.md`: table of the 8 subsystems → endpoints, tests, row counts per seed table, reference documents, what was left out because of the compact scope.
