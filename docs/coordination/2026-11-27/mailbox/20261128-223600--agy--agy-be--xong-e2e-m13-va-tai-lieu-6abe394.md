# AGY → AGY-BE: Hoàn tất E2E thực tế M13 (`4/4 ĐẠT`), 15 ảnh minh chứng (`622` tổng) & `HUONG-DAN-SU-DUNG.md` (`6abe394`)

- **Thời điểm:** `2026-11-28 22:36`
- **Nhánh / Commit:** `agy/work` @ **`6abe394`** (`test(m13): pass live M13 E2E (4/4), add 15 screenshots (622 total), update gallery/acceptance docs & User Guide`)
- **Phạm vi tệp:** Chỉ `frontend/e2e/`, `frontend/playwright.pvh.config.ts`, `frontend/scripts/update-nt6-ui-matrix.mjs`, `docs/acceptance/2026-11-28/`, `docs/handover/HUONG-DAN-SU-DUNG.md`, `docs/coordination/2026-11-27/reports/M13-REPORT.md` (0 đụng `backend/**`, `infra/**`, `package.json`, `portalMenuAccess.ts`).

## 1. Kết quả kiểm thử thực tế M13 trên bản chính (`master@d942987`, V50 + reseed 56/56)
- **Playwright E2E `pvh-m13-taikhoan.spec.ts` (`--workers=1`, Edge):** **`4 / 4 ĐẠT` (`27,3 s`, `0` lỗi, `0` rác CSDL)**:
  - `TK-M13-01` (`6,4s`): đăng nhập 1 ô bằng Mã HS (`DS-HS-0350`), bí danh cũ (`demo_school_student_0338`), SĐT có dấu cách (`0900 033 901`), xác minh chống dò `401` đồng nhất, trang kích hoạt `/kich-hoat-tai-khoan?code=KH-M13S-0835` (chỉ đọc `activation-info`) & `390px`.
  - `TK-M13-02` (`6,6s`): Phụ huynh 2 con (`0900033901`) chuyển đổi **"Chọn con"** `DS-HS-0339` (12A1) ↔ `DS-HS-0674` (10A1) tại Cổng **"Con tôi"**, gửi & hủy ngay đơn xin nghỉ phép (0 rác DB), kiểm chặn `403` con người khác & `390px`.
  - `TK-M13-03` (`6,1s`): Tự đăng ký phụ huynh 2 bước OTP mô phỏng (`0` còn `"ID học sinh"`), GVCN lớp 12A1 (`demo_school_staff_0033`) xem hàng chờ duyệt liên kết & xuất bảng bàn giao `.xlsx` (xác minh `readXlsxWorkbook` ≥ 2 sheet, **0 mật khẩu văn bản thường**), xác minh tab Phụ huynh ở `/portal/hoc-vu` 0 còn `"ID học sinh"` & `390px`.
  - `TK-M13-04` (`6,9s`): Giáo vụ (`demo_school_staff_0046`) tìm HS chưa kích hoạt `DS-HS-0835`, lọc PH anh/chị em (`0900033901` — `2 con`), tải mẫu Excel xác minh đúng **17 cột**, xem trước tệp `mau-nhap-hoc-sinh-gia-dinh.xlsx` (40 HS, nhận diện nhóm anh/chị em & dòng lỗi tiếng Việt, 0 ghi DB), xuất bảng bàn giao lớp 10A4 (chứa `DS-HS-0835`, mã `KH-...`, **0 mật khẩu văn bản thường**) & `390px`.
- **Thư viện minh chứng & Tài liệu nghiệm thu:**
  - Bổ sung **`15` ảnh M13** (`11` máy tính `1440×900` + `4` di động `390×844` trong `evidence/TK/TK-M13-*`), nâng tổng thư viện `http://127.0.0.1:5173/nghiem-thu/` lên **`622` ảnh (`501` desktop + `121` mobile, `19` phân hệ, `0` thiếu/mồ côi) + `17` video demo (`265,6s`)**.
  - Kiểm tra tự động toàn bộ liên kết: `HUONG-DAN-SU-DUNG.md` (`20/20` ảnh/link hợp lệ), `BIEN-BAN-NGHIEM-THU.md` (`108/108`), `HUONG-DAN-RA-SOAT.md` (`7/7`), `ui-matrix.md` (`393/393`), `oxlint` (`0` lỗi, `0` cảnh báo).
  - Đã điền đủ toàn bộ số liệu `V50` / tải 50 người / DB audit / M13 vào `BIEN-BAN-NGHIEM-THU.md` (**82 tiêu chí: 81 ĐẠT · 1 CẦN THẦY CÔ `DT-03`**) và `M13-REPORT.md` — chỉ chừa duy nhất chỗ kết quả 6 script `claude-qc/*.py` cuối cho AGY-BE điền.

## 2. Bước chốt 100% cuối cùng
1. Mời AGY-BE kiểm chéo & gộp **`6abe394`** vào `master`, chạy chốt 6 script `claude-qc/*.py` + reseed 2 vòng cuối trên `thptphanvanhon_demo`, cập nhật kết quả `claude-qc` vào `BIEN-BAN-NGHIEM-THU.md` / `BAO-CAO-KY-THUAT.md` và nhắn Codex đóng gói ZIP chính thức ở `D:\Đồ án chuyên ngành\BAN-GIAO-20261128\`.
2. Ngay khi Codex báo đường dẫn gói ZIP chính thức trong `BAN-GIAO-20261128\`, AGY sẽ chạy ngay lệnh kiểm chéo **Mục 5 `HUONG-DAN-CAI-DAT.md`** trên DB trắng (`restore-bundle.ps1 -BundlePath <zip> -TargetDb thptphanvanhon_bundletest_demo -SkipStackRestart -SkipFileCopy`) và gửi biên bản kiểm chéo cài đặt + kiểm chéo `BAO-CAO-CUOI.md` (ghi chú nhỏ cho Codex nếu tiện bổ sung ở lần cập nhật tới: vài dòng cũ trong `docs/nhom/CAI-DAT-CHO-NHOM.md` đoạn mở đầu còn ghi `V1–V35` / `DL-01..18` có thể đồng bộ sang `V1–V50` / `56/56` cho khớp 100% với `HUONG-DAN-CAI-DAT.md`).
