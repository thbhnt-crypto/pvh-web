# AGY-BE-M10 — Tuyển sinh lớp 10 + xếp lớp (kèm K1, K2); Kết chuyển năm học (backend)

> **28/11 16:35: chuyển cho Codex làm song song — xem `tasks/CODEX-M10.md`. AGY-BE không làm phiếu này** (sau M9 chuyển thẳng M11).

Căn cứ: [KH6](../../../implementation/KE-HOACH-6-CHU-TRINH-NAM-HOC.md) mục 1.1, 1.2, **3 (thiết kế chi tiết 6 bước + K1 + K2)**, 4, 5. Giao sau khi M9 gộp. Hợp đồng `contracts/TUYENSINH-KETCHUYEN-API.md` trong 15 phút đầu. Ủy quyền migration V43, V44 (đánh số nối tiếp thực tế), module mới, mở rộng seed + bộ đọc tin (nguồn tuyển sinh công khai), máy chủ Sở giả lập (trong test + bật được khi demo).
- Đủ 6 bước tuyển sinh; nhập file dùng hạ tầng xem trước của M7; trang xác nhận nhập học công khai bằng mã tra cứu; chọn tổ hợp + chỉ tiêu; xếp lớp tự động (cùng tổ hợp, sĩ số chênh ≤ 2, cân bằng giới/điểm) + chỉnh tay + BGH duyệt; hoàn tất tạo mã HS, hồ sơ, tài khoản HS, mời PH.
- K1 nguồn tuyển sinh công khai (thông báo, lịch, chỉ tiêu, điểm chuẩn) + API cho trang chính; K2 `AdmissionSource` (file + API) + máy chủ Sở giả lập, chống trùng, nhật ký đồng bộ.
- Kết chuyển năm học: chạy thử → xác nhận → hoàn tác trong ngày; lên lớp, ở lại, tốt nghiệp ra trường, chép phân công.
- Dữ liệu: đợt 2026–2027 hoàn tất khớp 168 HS lớp 10 hiện có (~185 trúng tuyển, ~17 không nhập học); đợt mô phỏng 2027–2028 (~180 HS, file mẫu + dữ liệu máy chủ giả lập); lịch sử kết chuyển các năm.
- Test tích hợp TS-01..10, KC-01..05; seed checksum; DL mới. Báo cáo `reports/AGY-BE-M10-REPORT.md`.
