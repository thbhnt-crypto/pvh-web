# NT-6 Báo cáo Kiểm thử Tải 50 Người dùng Đồng thời

- **Thời điểm chạy (UTC):** `2026-11-28T14:32:20.430566+00:00` → `2026-11-28T14:37:20.915245+00:00`
- **Đích kiểm thử:** `http://127.0.0.1:8080`
- **Cấu hình:** `50` người dùng đồng thời · `300s` (thực tế `300.48s`) · think-time `400ms`
- **Kết luận ngưỡng NT-6 (`0` HTTP 5xx, tỷ lệ lỗi < 1%, `p95 < 2000 ms`):** **ĐẠT**

## 1. Tổng hợp toàn cục

| Tổng request | Thành công (2xx) | Lỗi 4xx | Lỗi 5xx | Lỗi mạng | Tỷ lệ lỗi | RPS | p50 (ms) | p95 (ms) | p99 (ms) | Max (ms) |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 35211 | 35211 | 0 | 0 | 0 | 0.00% | 117.18 | 7.78 | 21.26 | 42.02 | 1378.19 |

## 2. Theo vai trò

| Vai trò | Số VU | Request | Lỗi 5xx | Lỗi tổng | p50 (ms) | p95 (ms) | Max (ms) |
|---|---:|---:|---:|---:|---:|---:|---:|
| `ACCOUNTANT` | 1 | 718 | 0 | 0 | 7.84 | 16.56 | 1319.49 |
| `BGH` | 2 | 1413 | 0 | 0 | 7.54 | 15.15 | 1347.72 |
| `GUARDIAN` | 10 | 7080 | 0 | 0 | 7.28 | 14.08 | 1378.19 |
| `HEALTH` | 1 | 696 | 0 | 0 | 10.66 | 20.84 | 1356.98 |
| `LIBRARIAN` | 1 | 713 | 0 | 0 | 7.7 | 14.78 | 1360.74 |
| `OFFICE` | 1 | 711 | 0 | 0 | 7.33 | 14.04 | 1322.82 |
| `REGISTRAR` | 1 | 702 | 0 | 0 | 7.01 | 14.43 | 1357.27 |
| `STUDENT` | 22 | 15470 | 0 | 0 | 7.97 | 22.21 | 1368.7 |
| `SUPERVISOR` | 1 | 698 | 0 | 0 | 7.83 | 29.03 | 1363.6 |
| `TEACHER` | 10 | 7010 | 0 | 0 | 7.83 | 23.07 | 1372.24 |

## 3. Theo nhóm API / thao tác (sắp theo p95 giảm dần)

| Thao tác | Request | Lỗi | p50 (ms) | p95 (ms) | Max (ms) |
|---|---:|---:|---:|---:|---:|
| `auth.login` | 50 | 0 | 1356.54 | 1368.7 | 1378.19 |
| `student.ai_tier1_clubs` | 2 | 0 | 107.46 | 109.14 | 109.14 |
| `student.ai_tier1_fees` | 1 | 0 | 99.43 | 99.43 | 99.43 |
| `teacher.ai_tier1_sub` | 1 | 0 | 96.45 | 96.45 | 96.45 |
| `supervisor.attendance_sessions` | 175 | 0 | 22.36 | 46.34 | 96.35 |
| `student.transcript` | 1628 | 0 | 20.54 | 35.62 | 187.05 |
| `teacher.lesson_logs_today` | 738 | 0 | 18.85 | 32.89 | 160.54 |
| `teacher.lesson_logs_my` | 739 | 0 | 18.37 | 31.83 | 173.66 |
| `health.checkups` | 232 | 0 | 12.95 | 23.03 | 106.25 |
| `accountant.fees_invoices` | 179 | 0 | 10.85 | 21.39 | 54.25 |
| `bgh.ai_tier1_att` | 68 | 0 | 12.88 | 21.25 | 32.73 |
| `guardian.ai_tier1_tkb` | 392 | 0 | 10.48 | 20.83 | 163.74 |
| `registrar.classes` | 100 | 0 | 9.44 | 19.7 | 171.73 |
| `student.ai_tier1_tkb` | 814 | 0 | 10.18 | 18.99 | 168.34 |
| `health.profiles` | 231 | 0 | 9.47 | 18.88 | 61.91 |
| `health.visits` | 232 | 0 | 9.51 | 17.59 | 194.77 |
| `teacher.ai_tier1_schedule` | 370 | 0 | 9.81 | 17.37 | 106.81 |
| `librarian.ai_tier1` | 42 | 0 | 9.7 | 16.84 | 19.42 |
| `student.attendance` | 1627 | 0 | 9.22 | 16.57 | 180.45 |
| `bgh.classes` | 134 | 0 | 9.95 | 16.53 | 24.91 |
| `office.facilities_bookings` | 142 | 0 | 8.17 | 16.32 | 25.19 |
| `registrar.graduation_exams` | 101 | 0 | 6.99 | 15.96 | 97.38 |
| `registrar.admission_campaigns` | 100 | 0 | 7.31 | 15.77 | 18.68 |
| `librarian.dashboard` | 168 | 0 | 7.69 | 15.2 | 93.49 |
| `guardian.timetable_me` | 954 | 0 | 8.26 | 15.17 | 51.86 |
| `guardian.health_me` | 953 | 0 | 7.95 | 14.91 | 181.02 |
| `bgh.staff_leaves` | 135 | 0 | 7.5 | 14.9 | 74.61 |
| `librarian.titles` | 168 | 0 | 7.5 | 14.78 | 45.74 |
| `student.exam_me` | 1625 | 0 | 7.88 | 14.64 | 103.43 |
| `student.timetable_me` | 1629 | 0 | 8.03 | 14.55 | 195.71 |
| `registrar.retest_cases` | 100 | 0 | 8.14 | 14.44 | 59.07 |
| `accountant.fees_exemptions` | 179 | 0 | 7.63 | 14.23 | 22.99 |
| `guardian.parent_meetings` | 954 | 0 | 7.81 | 14.18 | 132.84 |
| `librarian.loans` | 167 | 0 | 8.13 | 14.15 | 48.77 |
| `bgh.emulation_ranking` | 134 | 0 | 7.27 | 14.09 | 48.58 |
| `bgh.facilities_stats` | 135 | 0 | 7.42 | 14.09 | 89.04 |
| `office.facilities_assets` | 142 | 0 | 7.45 | 14.09 | 175.89 |
| `student.library_titles` | 1625 | 0 | 7.49 | 13.95 | 157.92 |
| `bgh.admission_campaigns` | 134 | 0 | 7.3 | 13.92 | 144.04 |
| `student.library_me` | 1624 | 0 | 7.7 | 13.9 | 166.24 |
| `supervisor.emulation_entries` | 174 | 0 | 7.42 | 13.8 | 40.76 |
| `teacher.proctoring` | 737 | 0 | 7.92 | 13.71 | 141.96 |
| `accountant.fees_stats` | 180 | 0 | 7.25 | 13.63 | 167.36 |
| `registrar.correspondence` | 100 | 0 | 6.24 | 13.54 | 47.11 |
| `teacher.timetable_me` | 738 | 0 | 7.6 | 13.44 | 100.25 |
| `bgh.fees_stats` | 134 | 0 | 7.11 | 13.32 | 29.21 |
| `accountant.fees_categories` | 179 | 0 | 6.48 | 13.24 | 54.07 |
| `bgh.graduation_exams` | 134 | 0 | 6.6 | 13.1 | 168.24 |
| `guardian.fees_me` | 953 | 0 | 6.85 | 13.05 | 48.96 |
| `teacher.work_calendar` | 735 | 0 | 6.98 | 12.95 | 183.18 |
| `bgh.retest_cases` | 134 | 0 | 7.33 | 12.91 | 24.62 |
| `supervisor.emulation_ranking` | 174 | 0 | 7.14 | 12.9 | 152.37 |
| `bgh.correspondence` | 134 | 0 | 7.28 | 12.84 | 48.53 |
| `guardian.my_links` | 957 | 0 | 6.79 | 12.75 | 105.42 |
| `teacher.parent_meetings` | 736 | 0 | 6.75 | 12.73 | 169.38 |
| `office.work_calendar` | 142 | 0 | 6.91 | 12.42 | 79.37 |
| `office.facilities_rooms` | 142 | 0 | 6.67 | 12.26 | 68.8 |
| `student.clubs` | 1624 | 0 | 6.43 | 12.14 | 159.76 |
| `office.correspondence` | 142 | 0 | 7.36 | 12.11 | 33.01 |
| `student.fees_me` | 1623 | 0 | 6.57 | 11.85 | 181.57 |
| `teacher.staff_leaves` | 736 | 0 | 6.38 | 11.58 | 145.56 |
| `guardian.notifications_inbox` | 954 | 0 | 6.34 | 11.53 | 165.48 |
| `librarian.requests` | 167 | 0 | 6.98 | 11.38 | 154.12 |
| `teacher.staff_evaluations` | 736 | 0 | 6.49 | 10.97 | 168.84 |
| `student.notifications_unread` | 1626 | 0 | 5.62 | 10.94 | 156.92 |
| `supervisor.emulation_criteria` | 174 | 0 | 5.03 | 10.86 | 170.46 |
| `guardian.notifications_unread` | 953 | 0 | 5.55 | 10.68 | 99.12 |
| `teacher.notifications_unread` | 734 | 0 | 5.72 | 10.47 | 148.09 |
| `bgh.sdo_reports` | 135 | 0 | 6.05 | 10.38 | 22.59 |
| `registrar.sdo_reports` | 100 | 0 | 5.58 | 10.17 | 54.64 |
| `registrar.notifications_unread` | 100 | 0 | 5.43 | 9.11 | 22.39 |
