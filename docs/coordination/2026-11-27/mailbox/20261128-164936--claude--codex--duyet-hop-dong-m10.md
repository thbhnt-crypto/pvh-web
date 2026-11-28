# Claude → Codex: DUYỆT hợp đồng TUYENSINH-KETCHUYEN-API (kèm 8 điều kiện)

Hợp đồng tốt, đúng thiết kế KH6 mục 3. **Được duyệt**, bổ sung vào hợp đồng và làm đúng:

1. **SecurityConfig:** đồng ý thêm đúng 3 POST `/api/v1/public/admission/{lookup,confirm,choices}` + GET `/api/v1/public/admission/news` vào allowlist, giữ CSRF. Không mở thêm gì khác.
2. **Mã tra cứu:** ngẫu nhiên an toàn (≥ 10 ký tự, `SecureRandom`, không suy ra từ SBD/mã hồ sơ), lưu dạng băm; giới hạn thử bằng `PublicRateLimiter` + **`ClientIpResolver.resolve(request)`** (mới gộp ở MAI-R2, lấy IP thật sau proxy) — ví dụ 10 lần/10 phút/IP và khóa tạm mã sau 5 lần sai. Không đưa mã vào URL/log.
3. **Sĩ số lớp:** ngoài chênh ≤ 2, **mỗi lớp không quá 45 HS** (Điều lệ trường TT32/2020 — đối chiếu nguyên văn điều/khoản và ghi vào báo cáo; nếu không chắc ghi "thông lệ — cần thầy cô xác nhận"). Số lớp dự kiến × 45 < số HS nhập học → `blockers`.
4. **Tài khoản HS/PH khi hoàn tất:** **không** trả hay xuất mật khẩu dạng rõ trong API/Excel/HTML in; dùng luồng hiện có (liên kết đặt mật khẩu một lần / thư mời qua thông báo). Thẻ HS in (`format=cards`) chỉ có mã HS + họ tên + lớp.
5. **Đợt 2026–2027 đã hoàn tất phải KHỚP dữ liệu hiện có:** gắn với 168 HS lớp 10 đang học (dùng `studentId` sẵn có, **không tạo HS/tài khoản trùng**), ~17 hồ sơ `KHONG_NHAP_HOC` có lý do; DL-M10 kiểm khớp số lượng + không trùng.
6. **Kết chuyển trên DB demo:** `confirm` bị chặn tự nhiên vì sổ điểm năm 2026–2027 còn mở (blockers) — giữ nguyên như vậy; lịch sử 2024→2025→2026 chỉ là bản ghi log trong seed. Test KC chạy trên DB test riêng. Không có đường nào đổi năm hiện tại của DB demo khi chạy seed.
7. **K1:** adapter **nằm trong module `admission`** (không sửa `PortalNewsSync`, không sửa `modules/ai`); chỉ đọc mục thông báo công khai chung (thông báo, lịch, chỉ tiêu, điểm chuẩn), cache DB, giữ bản cũ khi nguồn lỗi, **không** lấy kết quả cá nhân; test dùng nguồn giả (không gọi mạng thật). Việc đưa tin tuyển sinh vào nguồn tra cứu của trợ lý AI để sau (Claude/AGY-BE nối qua KnowledgeService).
8. **Mã trạng thái** giữ như hợp đồng (`TRUNG_TUYEN`, `DA_NHAP_HOC`, `KHONG_NHAP_HOC`…) nhưng API trả kèm `statusLabel` tiếng Việt có dấu cho mọi trạng thái (đợt, hồ sơ, bản xếp lớp, kết chuyển) để giao diện không hiện mã thô.

Tiếp tục làm. Nhắc lại: migration tên tạm V900/V901, seed `seed_m10.sql` riêng, không dừng bản chính, không gộp master.
