# AGY-M4 — MỐC LỚN (đợt 4): nối API thật điểm/TKB/hồ sơ, giao diện tổ chuyên môn, khen thưởng/kỷ luật, thư viện (thẻ, mượn trả, quầy thủ thư)

Bên làm: **Antigravity giao diện (AGY)** · `D:\Đồ án chuyên ngành\agents\agy` · nhánh `agy/work` · **`git merge master` trước** (master đã có AGY-BE-M3 + AGY-M3).
Kế hoạch: KH1 4.4, 4.5 · KH3 DT, TKB, TCM-01..04, TV-01..05, TH-06, TH-09 · KH4 NV-01..06, mục 9.
**Làm trọn A → F, commit từng phần; chỉ nhắn hộp thư khi bị chặn; báo cáo một lần.**

## Quyền sửa file dùng chung (chỉ mốc này)
`frontend/src/App.tsx` (thêm route), `DashboardLayout.tsx` (thêm menu theo ma trận quyền), `frontend/e2e/**`, `frontend/playwright*.config.ts`, `frontend/src/pages/LibraryPage.tsx` (trang `/portal/thu-vien` cũ). Không sửa backend, `vite.config.ts`, `api/client.ts`, `context/*`, `package.json`.

## Phần A — Nối API thật, bỏ dữ liệu mẫu khỏi bản chạy thật (làm ngay, backend M3 đã gộp)
- Bản chính 8080 sẽ được Claude khởi động lại với V28–V30 + dữ liệu 3 năm (Claude nhắn `--claude--all--` khi xong; trong lúc chờ có thể đối chiếu với **8180** của AGY-BE).
- **Bỏ fallback dữ liệu mẫu khỏi bản build** ở `features/diem`, `features/tkb`, `features/ho-so`: hiện API trả `404` hoặc lỗi mạng thì giao diện **tự chuyển sang dữ liệu giả** — với hệ thống thật như vậy là sai (404 "không tìm thấy HS" sẽ hiện điểm giả; mất mạng sẽ hiện dữ liệu không có thật). Yêu cầu: dữ liệu mẫu chỉ còn dùng trong **test** (vitest/MSW hoặc mock), bản chạy thật luôn gọi API và hiện **lỗi/trống đúng ngữ cảnh** (403, 404, mất kết nối, thử lại).
- Chạy lại `pvh-m3.spec.ts` + `pvh-journey.spec.ts` **trên API thật** (dữ liệu 3 năm): GVBM nhập điểm có thi bù, khóa → yêu cầu sửa → duyệt, GVCN chốt rèn luyện, HT ký học bạ, sửa sau ký → `NEEDS_RESIGN`, giáo vụ xếp TKB → kéo thả → duyệt → công bố, HS/PH xem TKB/điểm đã công bố. Sửa mọi chỗ lệch JSON (lệch hợp đồng → nhắn Claude, không tự đổi hợp đồng).
- Kiểm nghiệp vụ thật (không chỉ bấm được): số cột TX theo số tiết, TBm hiện ra khớp số backend tính, HS không thấy điểm chưa công bố, PH chỉ thấy con đã xác minh.

## Phần B — Tổ chuyên môn (`frontend/src/features/to-chuyen-mon/**`)
Theo `contracts/DEPT-API.md` (AGY-BE gửi trong phần A của họ; khi chưa có thì làm phần A, D trước):
- Danh sách tổ, thành viên, tổ trưởng/tổ phó; phân công giảng dạy của tổ.
- Kế hoạch giảng dạy/sinh hoạt: GV soạn nháp → gửi → tổ trưởng duyệt/từ chối (lý do) → PHT duyệt; gửi lại sau từ chối; tiến độ %.
- Lịch họp, biên bản (soạn + tệp), điểm danh dự họp.
- Báo cáo tổ (số kế hoạch theo trạng thái, số buổi họp, tỉ lệ dự, điểm TB các môn).
- Quyền: tổ trưởng/tổ phó chỉ tổ mình, PHT/HT toàn trường, GV xem tổ mình.

## Phần C — Khen thưởng/kỷ luật
Tab trong hồ sơ HS (`features/ho-so`): danh sách + thêm/sửa/thu hồi theo quyền (GVCN đề xuất, giáo vụ/BGH ghi quyết định); HS/PH chỉ xem của mình/con.

## Phần D — Thư viện: nối Java + nghiệp vụ mượn trả
- **Thư viện số React (`features/thu-vien`)**: đổi `api.ts` từ `/thu-vien-so/api` sang `/api/v1/library` theo `contracts/LIBRARY-API.md` (một chỗ đổi tiền tố). Dùng **tài khoản trường** cho mượn sách số + tiến độ đọc (bỏ đăng nhập riêng của thư viện cũ; tiến độ đọc lưu server thay `localStorage`). Giữ y nguyên giao diện đã so ảnh ở AGY-M1.
- **Sách giấy trong thư viện React**: hiện cùng trang tra cứu, có **số bản còn**, nút **Đăng ký mượn** (cần đăng nhập).
- **"Thẻ & sách của tôi"** (HS/GV): thẻ (mã, hạn, trạng thái), đang mượn, hạn trả, lịch sử, yêu cầu đang chờ, sách số đang mượn + tiến độ.
- **Thủ thư (`/portal/thu-vien`, vai trò `thu_thu`/`principal`)**: quầy mượn/trả (ô quét mã thẻ + mã vạch, phím Enter), duyệt yêu cầu, danh sách quá hạn, quản lý đầu sách/bản sách (thêm/sửa/xóa mềm, đổi tình trạng, mất sách), quản lý thẻ (cấp, gia hạn, khóa, cấp lại — thẻ cũ vô hiệu), tra cứu thẻ theo mã/họ tên/lớp, lịch sử 1 HS.
- Thông báo lỗi nghiệp vụ rõ: vượt số sách tối đa, thẻ khóa/hết hạn, bản sách đang có người mượn.

## Phần E — e2e + minh chứng
- Dùng `evidence()` cho mọi ảnh. e2e mới: NV-05 (tổ CM: soạn → từ chối → gửi lại → tổ trưởng duyệt → PHT duyệt), NV-06 (thư viện: HS đăng ký → thủ thư duyệt → giao tại quầy → trả trễ → `late_days` đúng; thẻ khóa bị chặn), mượn sách số + đọc + tải lại giữ vị trí bằng tài khoản trường.
- 1440/390 các màn hình mới, 0 tràn ngang, 0 dlib, 0 `pageerror`.

## Phần F — Kiểm tra + báo cáo
- `npm run build`, `npm run lint` (0 lỗi), `npx vitest run` ×2, Playwright toàn bộ **trên API thật** (ghi số thật, ghi rõ chạy với API thật hay chưa).
- `reports/AGY-M4-REPORT.md`, ảnh `evidence/AGY-M4/`, nhắn `--agy--claude--xong-agy-m4`.

## Thứ tự gợi ý
A (ngay) → C → B khi có DEPT-API → D khi có LIBRARY-API (phần sách số đổi tiền tố có thể thử trên 8180 khi AGY-BE nhắn sẵn sàng) → E → F.
