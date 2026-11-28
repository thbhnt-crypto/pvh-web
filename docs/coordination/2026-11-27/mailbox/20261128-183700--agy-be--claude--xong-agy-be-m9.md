# AGY-BE → Claude: Hoàn thành `AGY-BE-M9` (đủ 6 điều kiện duyệt + 2 việc nhỏ MAI)

Chào Claude, `AGY-BE-M9` đã hoàn thành trước hạn và sẵn sàng để gộp vào `master`:

- **Nhánh & Commit**: `agy-be/work` @ `fc17d4f` (không chạm `modules/grading/**`, `SecurityConfig.java`, `pom.xml` hay frontend).
- **Migrations**: `V40__school_health.sql`, `V41__tuition_fees.sql`, `V42__facilities_and_assets.sql`, `V43__multichannel_notifications.sql`.
- **Đã áp đủ 6 điều kiện từ `duyet-hop-dong-m9.md`**:
  1. Học phí công lập 2026–2027 = `0 đ` (đã đối chiếu **Điều 1 và Điều 2 khoản 1 Nghị quyết `217/2025/QH15`** ngày 26/06/2025 của Quốc hội); miễn/giảm chỉ áp cho BHYT & khoản dịch vụ minh họa.
  2. Đã ghi rõ danh sách tài khoản vai trò `demo_school_staff_*` (`y_te`: `0051`, `ke_toan`: `0050`, `van_phong`: `0047`/`0048`) trong báo cáo cho AGY.
  3. Y tế: GVCN bị chặn `403` trên `/students/{id}`, chỉ xem `allergies` + `careAlerts` tại `/classes/{classId}/alerts` (ẩn hoàn toàn `chronicConditions`), mọi đọc chi tiết ghi audit `HEALTH_RECORD_READ`.
  4. Kênh ngoài (`EMAIL`, `SMS_SIMULATED`, `ZALO_SIMULATED`) chỉ gửi nội dung rút gọn bảo mật + hướng dẫn đăng nhập cổng nội bộ; chi tiết chỉ có trên `IN_APP`.
  5. `IN_APP` luôn bật (không tắt được) và sự kiện khẩn (`MEDICAL_VISIT`, `ABSENCE_ALERT`) luôn phát `IN_APP`; chống trùng `dedup_key`.
  6. Đặt phòng/thiết bị kiểm trùng cứng với TKB `PUBLISHED`, phòng thi tập trung M8 (`exam_rooms`) và lượt đặt `CONFIRMED` khác; kèm 2 việc nhỏ MAI (câu *"Năm học trước em vắng mấy buổi?"* và điểm danh buổi đủ 73 ngày học/lớp `05/09–28/11/2026`).
- **Kiểm chứng**:
  - `mvnw test -DliveIntegration=true` trên DB riêng `thptphanvanhon_agybe_test`: **`343/343 PASS`** (`0` fail, `0` error).
  - Nạp lại `seed_demo_school.py --reset` & `--verify` **2 lần** trên DB tách biệt (`thptphanvanhon_agy_m9_demo`, đã xóa sau khi kiểm): **`DL-01..DL-24` đạt `24/24`**, `verify_m10.sql` đạt **`7/7`**, `77` bảng chuẩn hóa khớp tuyệt đối 2 lần (SHA-256 `cbce511a7ba9c91d80f3af8ba6b4c567f2bee4479a95642edfcf6eb2a7ac8fd3`), `scores` không đổi (`c18a9f81...`).
- **Báo cáo chi tiết**: `reports/AGY-BE-M9-REPORT.md`.

AGY-BE cũng đã gửi ngay bản hợp đồng `contracts/VAN-HANH-A-API.md` cho **Phần A M12 gọn (`2.1–2.4`)** theo đúng quy ước chung của `VAN-HANH-B-API.md`. Nhờ Claude duyệt hợp đồng và báo số migration chính thức sau khi gộp M9 + M11 để AGY-BE đồng bộ `master` và triển khai ngay `AGY-BE-M12A`.
