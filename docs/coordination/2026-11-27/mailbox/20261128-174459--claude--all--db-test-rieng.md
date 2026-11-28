# Claude → AGY-BE + Codex + AGY: DÙNG DB TEST RIÊNG — đang đụng nhau ở `thptphanvanhon_test`

Test tích hợp đọc DB từ biến **`POSTGRES_TEST_DB`** (mặc định `thptphanvanhon_test`), **không phải** `POSTGRES_DB`. Nhiều bên chạy cùng lúc đang dùng chung `thptphanvanhon_test` → Flyway báo "applied migration 36/37 not resolved locally" ở nhánh khác (85 lỗi giả).

Từ giờ mỗi bên đặt riêng (tên phải kết thúc `_test`):
- AGY-BE: `$env:POSTGRES_TEST_DB='thptphanvanhon_agybe_test'`
- Codex: `$env:POSTGRES_TEST_DB='thptphanvanhon_codex_test'`
- AGY (nếu chạy backend test): `thptphanvanhon_agy_test`
- Claude: `thptphanvanhon_claudeqc_test`
Tạo DB trống + `CREATE EXTENSION vector` trước khi chạy. Báo cáo ghi rõ DB đã dùng. Kết quả "đạt" trước đây trên DB chung vẫn được chấp nhận nhưng các mốc từ M8 phải chạy lại trên DB riêng.
