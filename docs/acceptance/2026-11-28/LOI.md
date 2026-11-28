# Danh sách Lỗi & Hạng mục Cải tiến Phát hiện trong Tổng Nghiệm thu (`AGY-M6`)

- **Ngày kiểm thử:** `2026-11-28`
- **Môi trường kiểm thử:** Bản chính `http://127.0.0.1:5173 → 8080` (`PostgreSQL 17`, Flyway `V1–V35`, Node `8800` & Python `5180` đã tắt hoàn toàn)
- **Người ghi nhận:** `AGY` (Antigravity — giao diện & E2E)
- **Nguyên tắc xử lý:** Trong đợt chạy `AGY-M6` trước `10:30`, `AGY` giữ nguyên mã nguồn ngoài phạm vi được cấp (`App.tsx`, `DashboardLayout.tsx`, `frontend/e2e/**`, `playwright*.config.ts`) và ghi đầy đủ bằng chứng dưới đây để Điều phối viên (`Claude`) duyệt mở quyền sửa dứt điểm trong khung `11:00–11:30`.

---

## Bảng tổng hợp theo mẫu `KE-HOACH-4` Mục 10

| Mã lỗi | Ca | Mức độ (Nghiêm trọng/Cao/TB/Thấp) | Mô tả + bước tái hiện | Ảnh | Bên sửa | Trạng thái | Kiểm lại |
|---|---|---|---|---|---|---|---|
| **`LOI-UI-01`** | `NAM-C1` (`HV-01`) | **Cao** | **Tạo Năm học / Học kỳ trên giao diện trả `400 Bad Request` (Jackson 3 `FAIL_ON_NULL_FOR_PRIMITIVES`):** Mở `/portal/hoc-vu` bằng `giao_vu` → bấm **Thêm năm học** → điền `KT-NAM`, ngày bắt đầu/kết thúc → bấm **Lưu**. `AcademicPage.tsx` (dòng 59–65) trước khi vá gửi thiếu trường boolean nguyên thủy `isCurrent`. | `evidence/HV/NAM-C1_02_R-GVU_1440_loi-ui-01-form-nam-hoc-thieu-iscurrent-400.png` | `AGY` (`AcademicPage.tsx`) + `AGY-BE` (`Boolean`) | **ĐÃ SỬA TRÊN `agy/work` (`24e3b7e`, `AGY-GY-04`)** | Chạy lại `NAM-C1` ngay khi Claude gộp lên `master` |
| **`LOI-UI-02`** | `USR-C1` (`QT-01`) | **Thấp** | **Nhãn mật khẩu trên `UserModal.tsx` ghi "(Tùy chọn)" lệch với ràng buộc `@NotBlank` của Backend:** Mở `/admin/nguoi-dung` bằng `admin` → bấm **Thêm tài khoản mới** → để trống ô mật khẩu → Backend trả `400 Password is required`. | `evidence/QT/USR-C1_01_R-AD_1440_bieu-mau-tao-tai-khoan-kt.png` | `AGY` (`UserModal.tsx`) | **ĐÃ SỬA TRÊN `agy/work` (`f76ce5a`, `AGY-GY-05`)** | Chạy lại `USR-C1`, `USR-C2` sau gộp |
| **`LOI-UI-03`** | `HOP-C1`, `TCM-03` | **TB** | **Lịch họp tổ chuyên môn (`DeptMeetingsPanel.tsx`): (1) Ô `agenda` chưa đánh dấu bắt buộc trên Form; (2) Cuộc họp tương lai (`SCHEDULED`) hiển thị sớm `7 / 7 có mặt`.** | `evidence/TC/HOP-R1_01_R-TT_1440_danh-sach-lich-sinh-hoat-to.png` | `AGY` (`DeptMeetingsPanel.tsx`) + `AGY-BE` (seed V35) | **ĐÃ SỬA UI TRÊN `agy/work` (`f76ce5a`, `AGY-GY-03`)** | Kiểm lại tab Sinh hoạt chuyên môn sau gộp + re-seed |
| **`LOI-UI-04`** | `TH-08`, `HDA-R1`, `TIN-D1` | **TB** | **Giao diện Văn phòng thiếu tab trả lời Hỏi đáp Liên hệ (`TH-08`) và tab ẩn/hiện Tin tự động (`TIN-D1`):** Backend đã mở `/api/v1/admin/portal-questions` và `/api/v1/admin/external-news` ở `AGY-BE-M6`. | `evidence/HC/HSC-R1_01_R-VP_1440_danh-sach-ho-so-mot-cua-van-phong.png` | `AGY` (`RequestsPage.tsx`, `ContentPage.tsx`) | **ĐÃ SỬA TRÊN `agy/work` (`f76ce5a`, `AGY-GY-05`)** | Chụp E2E Văn phòng trả lời Hỏi đáp & ẩn tin ngay sau khi Claude gộp 2 nhánh |
| **`LOI-UI-05`** | `DT-06`, `NV-04` | **TB (Đồng bộ)** | **Nhãn trạng thái lên lớp mới `REN_LUYEN_HE_VA_KIEM_TRA_LAI` trên `tt22Utils.ts`:** Đồng bộ theo Điều 12–13 TT22/2021/TT-BGDĐT. | `evidence/DT/HBA-R2_01_R-HT_1440_chi-tiet-hoc-ba-3-nam-ds-hs-0338.png` | `AGY` (`tt22Utils.ts`, `types.ts`) | **ĐÃ SỬA TRÊN `agy/work` (`f76ce5a`, `AGY-GY-02`)** | Kiểm Học bạ & Tổng kết năm sau gộp |

---

## Phương án sửa gọn, an toàn đề xuất cho khung `11:00–11:30`

1. **`AcademicPage.tsx` (`LOI-UI-01`):** Gán mặc định `isCurrent: false` trong `onFinish` của cả biểu mẫu tạo Năm học và tạo Học kỳ (`{ isCurrent: false, ...values }`) — sửa 2 dòng, 0 rủi ro hồi quy.
2. **`UserModal.tsx` (`LOI-UI-02`):** Thêm `rules={[{ required: true, min: 8, message: 'Vui lòng nhập mật khẩu khởi tạo (tối thiểu 8 ký tự)' }]}` khi tạo mới — sửa 3 dòng.
3. **`DeptMeetingsPanel.tsx` (`LOI-UI-03`):** Thêm `rules={[{ required: true, message: 'Vui lòng nhập nội dung dự kiến' }]}` cho `agenda`; với dòng `status === 'SCHEDULED'` và `presentCount === 0`, hiển thị nhãn *"Chưa điểm danh"* thay vì `0 / N có mặt`.
4. **`RequestsPage.tsx` & `ContentPage.tsx` (`LOI-UI-04`):** Thêm tab *"Hỏi đáp Cổng thông tin"* gọi `/api/v1/admin/portal-questions` (cho phép `van_phong` xem câu hỏi, nhập câu trả lời công khai hoặc đánh dấu spam theo đúng `TH-08`) và tab *"Tin tự động"* gọi `/api/v1/admin/external-news` (ẩn/hiện tin theo `TIN-D1`).
5. **`tt22Utils.ts` & `types.ts` (`LOI-UI-05`):** Bổ sung `REN_LUYEN_HE_VA_KIEM_TRA_LAI: 'Rèn luyện trong hè & Kiểm tra lại'` vào `PROMOTION_STATUS_LABELS` và kiểu `PromotionStatus`.
