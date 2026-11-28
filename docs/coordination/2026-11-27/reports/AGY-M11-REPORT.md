# Báo cáo Hoàn thành AGY-M11 (Kiểm tra lại & Rèn luyện hè + Xét tốt nghiệp THPT)

- **Phụ trách:** Antigravity (`AGY` — Frontend & E2E)
- **Nhánh:** `agy/work` (trên nền `master@e8294e2` — `V1..V49`, backend M9/M11/M12A/M12B chạy sống tại `:8080`)
- **Ngày nghiệm thu:** 28/11/2026

## 1. Phạm vi triển khai & Khớp hợp đồng Backend thật

| Phân hệ | Đường dẫn UI | Đầu nối Backend thật (0 fallback mock) | Vai trò & Nghiệp vụ chính |
|---|---|---|---|
| **M11-A · Kiểm tra lại & Rèn luyện trong hè (Điều 12–14 TT22 & Điều 18–19 TT89/2026)** | `/portal/kiem-tra-lai/*` (`frontend/src/features/kiem-tra-lai/`) | `/api/v1/retest/years/{yearId}/{cases,cases/generate,cases/{id},schedule,cases/{id}/subjects/{sid}/schedule,cases/{id}/summer-training,cases/{id}/subjects/{sid}/result,cases/{id}/review-preview,cases/{id}/finalize,cases/{id}/revisions}` (`RetestController`) | BGH (`0043` — duyệt & chốt xét lại tạo Revision Học bạ), Giáo vụ (`0046` — quản lý diện & xếp lịch), GVCN (`0033` — đánh giá rèn luyện hè kèm xác nhận phụ huynh), GVBM thuần (`0005` — chỉ gọi `/schedule`, bị `403` nếu gọi trực tiếp `/cases`), HS (`student_0338`) & PH (`guardian_0337`) tra cứu cá nhân; Thủ thư (`0049`) bị chặn `403`. |
| **M11-B · Xét tốt nghiệp & Đăng ký dự thi TN THPT (TT24/2024, TT13/2026 & 02/VBHN-BGDĐT)** | `/portal/tot-nghiep/*` (`frontend/src/features/tot-nghiep/`) | `/api/v1/graduation/{exams,exams/{id}/candidates,exams/{id}/candidates/generate,exams/{id}/candidates/{sid}/registration,exams/{id}/candidates/{sid}/verify,exams/{id}/candidates/{sid}/result,exams/{id}/decisions,exams/{id}/export.xlsx,exams/{id}/candidates/{sid}/certificate.html,my-registrations}` (`GraduationController`) | Giáo vụ (`0046` — rà soát điều kiện học bạ 3 năm kèm `sourceLabel` *"Minh họa — dữ liệu trước năm seed"*, tách độc lập trạng thái `Đã xác nhận hồ sơ` vs `Chờ hoàn tất khóa tổng kết` trên kỳ thi `2027`, xuất `.xlsx` thật nộp Sở cho `168` thí sinh đủ điều kiện kỳ thi `2026`), BGH (`0043` — xem điểm thi 4 môn, ĐXTN, quyết định công nhận & in Giấy chứng nhận tạm thời A4 thật có nhãn `BẢN MÔ PHỎNG — KHÔNG CÓ GIÁ TRỊ PHÁP LÝ`), HS (`student_0338`) tra cứu cá nhân qua `/my-registrations`; GVBM ngoài phạm vi bị chặn & API `/exams` trả `403`. |

### Nối cổng nội bộ & lỗi thực tế phát hiện khi chạy E2E thật
- Nối lazy routes trong `frontend/src/App.tsx`, menu vai trò & breadcrumb trong `frontend/src/components/layout/DashboardLayout.tsx` (không sửa `portalMenuAccess.ts`), đăng ký 2 spec vào `frontend/playwright.pvh.config.ts`.
- **Phát hiện & sửa lỗi hợp đồng thực tế tại `kiem-tra-lai`:** `GET /api/v1/retest/years/{yearId}/cases` của backend trả danh sách tóm tắt (`subjects: []`), chỉ có `GET /cases/{studentId}` trả đủ danh sách môn thi lại (`RetestStore.details`). Đã bổ sung tự động nạp chi tiết môn cho các hồ sơ `originalLearningResult === 'CHUA_DAT'` trong `frontend/src/features/kiem-tra-lai/api.ts`, đồng bộ phân loại trong `labels.ts` và thống kê đầu trang `SummerReassessmentPage.tsx`.

## 2. Kết quả kiểm chứng tự động (Đơn luồng — 100% ĐẠT)

| Hạng mục | Lệnh kiểm tra | Kết quả |
|---|---|---|
| **Lint (`oxlint`)** | `npx oxlint` trên toàn bộ mã M11 + wiring + 2 spec E2E | **0 cảnh báo, 0 lỗi** |
| **Build (`tsc -b && vite build`)** | `npm run build` | **PASS (exit 0)** |
| **Vitest (Đơn vị & Phân quyền)** | `kiemTraLai.test.tsx` (3), `totNghiep.test.tsx` (3), `menuRoleMatrix.test.tsx` (5) | **11/11 PASS** |
| **Playwright E2E thật (`:5179 → :8080`)** | `npx playwright test -c playwright.pvh.config.ts e2e/pvh-m11-kiemtralai.spec.ts e2e/pvh-m11-totnghiep.spec.ts --project=msedge-desktop --workers=1` | **7/7 PASS** (`kiem-tra-lai` 3/3, `tot-nghiep` 4/4) |

## 3. Kiểm chứng sạch dữ liệu mẫu & Bằng chứng ảnh (19 PNG)

- **0 rác CSDL demo sau E2E:** Cả 2 kịch bản `pvh-m11-kiemtralai.spec.ts` và `pvh-m11-totnghiep.spec.ts` chạy hoàn toàn ở chế độ đọc/lọc/chuyển năm học & kỳ thi/mở Drawer Revision/tải `.xlsx` & kiểm tra workbook bằng `readXlsxWorkbook` (`>= 168` dòng)/mở `<iframe srcDoc>` bản in A4 `certificate.html` thật/kiểm chứng `403` phân quyền — không phát sinh bất kỳ bản ghi ghi đè nào vào CSDL mẫu.
- **0 mã thô tiếng Anh / 0 tràn ngang di động `390×844` / 0 lỗi console & 5xx:** được kiểm soát tự động bằng `attachEvidenceGuards(page)` + `evidence(...)`.
- **Thư mục bằng chứng:** `docs/coordination/2026-11-27/evidence/m11/DT/` (**19 ảnh PNG**, gồm 11 ảnh `KTL-01..KTL-04` và 8 ảnh `TN-01..TN-05`, kèm 3 ảnh di động `390px`).
