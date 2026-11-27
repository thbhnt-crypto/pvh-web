# Kiệt — Quản trị và điều hành

## Phạm vi

Quản lý người dùng, cấp quyền, theo dõi vận hành và các công việc tổng hợp của nhà trường. Đây là nhóm giữ nền tảng chung để ba nhóm còn lại hoạt động đúng quyền.

| Nhóm việc | Màn hình/công cụ | Dữ liệu chính |
|---|---|---|
| Đăng nhập, hồ sơ, email/mật khẩu, tài khoản | `/login`, `/ho-so`, `/admin/nguoi-dung` | `users`, `roles`, `permissions`, `role_permissions`, `user_role_scopes`, bảng token, `SPRING_SESSION` |
| Phòng ban và thành viên | `/admin/phong-ban` | `departments`, `department_members` |
| Đoàn viên, hoạt động, thi đua, vinh danh | `/portal/doan-truong` | `youth_branches`, `youth_members`, `youth_activities`, `youth_emulation_logs`, `honor_periods`, `honor_nominees`, `school_achievements` |
| Dashboard, báo cáo, tải số liệu theo quyền | `/portal`, `/portal/bao-cao` | Tổng hợp từ bảng nghiệp vụ; `teacher_workload_targets`, thống kê truy cập |
| Thông báo và email | `/portal/thong-bao`, Mailpit local | `notifications`, `outbox_events`, `mail_deliveries` |
| Kiểm toán, khởi chạy/sao lưu | Trang quản trị theo quyền và script native | `audit_logs`, `stored_files`, PostgreSQL + tệp local |

## Luồng cần hiểu

**Tài khoản:** quản trị tạo/cập nhật tài khoản và cấp vai trò kèm phạm vi → người dùng đăng nhập → Java kiểm quyền cho từng API. Quyền ở cấp trường/lớp/phòng ban khác nhau; admin kỹ thuật không tự có quyền đọc toàn bộ học vụ.

**Thông báo:** sự kiện nghiệp vụ ghi vào outbox → bộ xử lý tạo thông báo/email → người nhận xem/đánh dấu đã đọc. Mailpit dùng kiểm email local, không phải bằng chứng đã gửi email ra ngoài thực tế.

**Đoàn/thi đua:** tạo hoạt động, duyệt theo quyền, ghi nhận tham gia/điểm thi đua; vinh danh có các bước duyệt/công bố. Báo cáo lấy dữ liệu server và áp dụng phạm vi người dùng.

## Đọc code

- Frontend: `frontend/src/pages/admin/`, `frontend/src/pages/portal/ProfilePage.tsx`, `YouthPage.tsx`, `ReportsPage.tsx`, `NotificationsPage.tsx`, `PrincipalOverview.tsx`, `TeacherWorkloads.tsx`.
- Backend: `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/auth`, `user`, `organization`, `youth`, `reporting`, `notification`; phần chung `core/security`, `core/audit`, `core/storage`.
- Schema: migration V1, V2, V10, V11, V15, V16, V21, V22 và migration bổ sung liên quan.
- Vận hành: `infra/scripts/native-demo.ps1`, `backup.ps1`, `restore-drill.ps1`; đọc [SETUP](../../SETUP.md) và [hướng dẫn API/database](CHATBOT-DATABASE-VA-API.md).

## Demo và nghiệm thu gọn

1. Admin mở tài khoản/phòng ban, trình bày vai trò và phạm vi.
2. So sánh một màn hình/API giữa hai vai trò: đúng quyền xem được, sai quyền bị từ chối.
3. Mở hoạt động/thi đua hoặc báo cáo, đổi bộ lọc và thấy dữ liệu server tương ứng.
4. Mở thông báo, đánh dấu đã đọc rồi F5; dùng Mailpit kiểm email thử nếu thay đổi luồng email.

Vận hành tại thư mục gốc:

```powershell
.\infra\scripts\native-demo.ps1 -Action Status
.\infra\scripts\native-demo.ps1 -Action Start -SkipBuild -WithAI
```

`-SkipBuild` chỉ dùng khi JAR và frontend đã được build đúng phiên bản. Sao lưu phải dừng ghi nghiệp vụ/worker trước; làm theo tài liệu backup, giữ dump cùng thư mục tệp và manifest. Không ghi đè database đang dùng để thử restore.

## Phối hợp và giải thích

Kiệt điều phối file cấu hình/menu/security và số migration mới khi các nhóm cùng thay đổi. Chủ nhóm nghiệp vụ vẫn quyết định quy tắc của phần mình. Không đổi `.env`, xóa uploads hoặc reset database để sửa lỗi giao diện.

Thuyết minh: “Em phụ trách tài khoản, phân quyền và điều hành. Hệ thống kiểm quyền ở backend, có thông báo/báo cáo theo phạm vi, nhật ký và công cụ sao lưu database kèm tệp.” Docker/Redis đang được tạm bỏ khỏi runtime; session, bộ đếm và hàng đợi cần thiết dùng PostgreSQL.
