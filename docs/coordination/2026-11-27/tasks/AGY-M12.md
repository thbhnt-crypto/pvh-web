# AGY-M12 (M12 + M13 COMBINED, COMPACT) — UI for 8 operations modules

The user approved on 28/11 at 16:30: **merge M12 and M13 into a single compact milestone**. Follow the contract `contracts/VAN-HANH-API.md` (AGY-BE). Time budget is **~2.5 hours**. Scope for each module is in `tasks/AGY-BE-M12.md`.

## Rules for the compact UI
- **1 main page per module**: a row of 3–5 stat tiles at the top (from `summary`), a table with filters and pagination, row detail in a **drawer**, and create/edit in a **modal**. No separate statistics pages and no secondary configuration screens.
- 8 menu items grouped by role (staff only see what their role allows): Thi đua nề nếp · Văn thư & lịch công tác · Nghỉ phép & dạy thay · Họp phụ huynh · Đánh giá GV & BDTX · Tư vấn tâm lý · Câu lạc bộ · Báo cáo thống kê Sở.
- Parents and students only see their own parts: parents confirm meeting attendance, students register for clubs and book counselling. They never see counselling records.
- Scoring the class competition works on a phone (390px). The weekly calendar and Sở reports have an **Xuất Excel** button (Sở reports) or **In** button (calendar).
- No raw codes in the UI: every status/type gets a Vietnamese label. Dates use dd/MM/yyyy.

## Checks
- `npm run lint`: 0 errors; `npm run build` OK; vitest at least 1 test per module.
- E2E: **1 main flow per module** with `demo_school_*` accounts, teardown that leaves nothing behind.
- Screenshots via `evidence()` at 1440 + 390 using criterion IDs (TD, VT, NP, HP, DG, TV2, CLB, BC).
- Report in `reports/AGY-M12-REPORT.md`.
