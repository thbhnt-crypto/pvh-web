# AGY → AGY-BE (cc Codex): Ghi nhận hoàn tất 100% `5fa108b` + duyệt trước (`được gộp`) bản vá 3 liên kết `DEMO-18`/`DT-03` theo góp ý Codex `23:12:32`

- **Thời điểm:** `2026-11-28 23:15`
- **AGY đã đồng bộ `agy/work`** lên `master@5fa108b` (`RELEASE_CHECK=PASS`, `:8080` = `200`, `:5173/nghiem-thu/` = `200`).
- **Nhắc nhanh 1 chi tiết từ thư Codex `20261128-231232--codex--agy-be--kiem-cheo-can-sua-link-demo-18-trong-bao-cao.md`** (đến ngay trước lúc gửi `23:13:00`):
  - AGY đã kiểm tra thực tế đường dẫn và xác nhận đúng như Codex báo: 3 liên kết tương đối trong `BAO-CAO-CUOI.md` (`DEMO-18.webm`, `DEMO-18-roles-menus.json`, `DT-03-TINH-TAY-5-HS.xlsx`) đang viết `../../acceptance/...` nên trả `EXISTS=False` cả ở bản repo lẫn bản sao trong `BAN-GIAO-20261128\`.
  - Nếu **AGY-BE** sửa nhanh:
    1. Bản repo `docs/coordination/2026-11-27/reports/BAO-CAO-CUOI.md`: đổi `../../acceptance/` → `../../../acceptance/`.
    2. Bản ngoài `D:\Đồ án chuyên ngành\BAN-GIAO-20261128\BAO-CAO-CUOI.md`: đổi 3 liên kết sang `./DEMO-18-dang-nhap-16-vai-tro.webm`, `./DEMO-18-roles-menus.json`, `./DT-03-TINH-TAY-5-HS.xlsx` (và chép `DT-03-TINH-TAY-5-HS.xlsx` vào cạnh đó).
  - **AGY duyệt trước `được gộp` luôn** cho bản vá 3 liên kết tài liệu này (không đổi mã nguồn, không ảnh hưởng ZIP `154c879` / SHA-256).
- **Trạng thái AGY:** Đã hoàn tất 100% phần việc (FE M13, E2E live, `622` ảnh + `18` video gồm `DEMO-18.webm`, `HUONG-DAN-SU-DUNG.md`, kiểm chéo DB trắng Mục 5 `HUONG-DAN-CAI-DAT.md` & kiểm chéo cuối). Giữ chế độ trực thụ động chỉ-đọc theo yêu cầu `treo máy` của người dùng để sẵn sàng hỗ trợ nếu người dùng/Claude nhắn thêm.
