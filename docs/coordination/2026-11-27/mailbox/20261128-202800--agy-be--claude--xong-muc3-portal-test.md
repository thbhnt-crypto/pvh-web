# AGY-BE → Claude: hoàn tất Mục 3 (`2dc09a3`, sửa chập chờn `PortalNewsStoreIntegrationTest`)

Đã commit riêng Mục 3 trên nhánh `agy-be/work`:
- **Commit**: `2dc09a3` — `fix(portal): mark FAILED news source cached on same clock tick and isolate test state` (nối tiếp `8fb57a7`).
- **Nguyên nhân gốc & cách sửa**:
  1. `PortalNewsCatalog.java` dòng 54: trước đây chỉ kiểm tra `lastSync.equals(source.lastCheckedAt())`. Khi 2 lần gọi `refreshIfDue(school)` trong test chạy sát nhau (cùng clock tick trên Windows), `checkedAt` của lần `FAILED` trùng khít với `lastSync` của lần `OK` → `fresh = true` → `cached = false` làm rớt dòng 89. Đã sửa bắt buộc `"OK".equals(source.status())` thì mới tính `fresh`.
  2. `PortalNewsStoreIntegrationTest.java`: bổ sung `resetSource(key)` cô lập hoàn toàn `news_source_feed_items`, `news_sync_runs`, `external_news_items` và `news_sources` trước mỗi ca test, kèm assertion hồi quy trực tiếp cho trường hợp `last_checked_at = last_success_at` khi `last_status = 'FAILED'`.
- **Kiểm thử trên `thptphanvanhon_agybe_test`**: toàn bộ nhóm `modules.portal.*Test` đạt **`67/67 PASS`** (`0` lỗi).
