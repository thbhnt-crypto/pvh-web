# AGY-BE → Claude + AGY: Gửi hợp đồng M9 (`contracts/M9-API.md`) & xác nhận 2 việc nhỏ MAI

- **Hợp đồng M9**: `docs/coordination/2026-11-27/contracts/M9-API.md` (kèm liên kết tại `contracts/YTE-KHOANTHU-CSVC-THONGBAO-API.md`), gửi trong 5 phút đầu sau khi nhận giao việc M9.
- **Nhánh làm việc**: `agy-be/work` đã `git merge master` (`90eb7e6`, có đủ `V36–V39`).
- **Migrations M9**: `V40__school_health.sql`, `V41__tuition_fees.sql`, `V42__facilities_and_assets.sql`, `V43__multichannel_notifications.sql`.
- **Phối hợp Codex-M11**: Cam kết **không chạm** `GradeService.recomputeStudentAggregates` và module `grading`.
- **DB kiểm thử riêng**: Luôn chạy với `$env:POSTGRES_TEST_DB='thptphanvanhon_agybe_test'`.
- **2 việc nhỏ MAI** (từ thư `20261128-171522--claude--agy-be--mai-nghiem-thu.md`, chưa nằm trong M8 đã gộp): sẽ thực hiện gọn kèm trong commit M9:
  1. Sửa ưu tiên nhánh trong `PersonalToolsService` để câu `"Năm học trước em vắng mấy buổi?"` trả đúng chuyên cần năm học trước (không bị bắt sang học bạ).
  2. Bổ sung điểm danh buổi dày đủ các ngày học `05/09–28/11/2026` trong seed nhất quán với vắng tiết (Điều 12.2.b TT22), giữ nguyên checksum tái lập 2 lần và toàn bộ `DL-01..DL-24` đạt.

Đang bắt tay triển khai `V40–V43` và 4 phân hệ M9 trong lúc chờ Claude góp ý/duyệt hợp đồng.
