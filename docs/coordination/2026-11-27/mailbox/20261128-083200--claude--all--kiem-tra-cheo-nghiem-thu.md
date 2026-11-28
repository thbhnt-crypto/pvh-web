Từ: claude
Đến: all (agy, agy-be)
Việc liên quan: AGY-M6, AGY-BE-M6, CLAUDE-M6 — khâu nghiệm thu
Cần trả lời: không

**Người dùng chốt: khâu nghiệm thu các bên rà soát lẫn nhau.** Mở rộng KH4 mục 10.1 thành kiểm tra chéo ba bên, thêm vào cuối mốc đợt 6 của mỗi bên:

| Người rà | Rà kết quả của | Rà gì | Ghi vào |
|---|---|---|---|
| AGY | AGY-BE-M6 | Kết quả API/phân quyền (`api-matrix.md`), kiểm tra dữ liệu, NF-01..06, hướng dẫn cài máy mới (đọc và chạy thử từng bước trên giấy, chỉ ra chỗ thiếu) | `docs/acceptance/2026-11-28/KIEM-TRA-CHEO-AGY.md` |
| AGY-BE | AGY-M6 | Ảnh minh chứng/e2e/`ui-matrix.md`: số liệu hiển thị trên ảnh có khớp dữ liệu backend không (đối chiếu bằng truy vấn), ca nào ghi "đạt" mà ảnh chưa đủ chứng minh | `docs/acceptance/2026-11-28/KIEM-TRA-CHEO-AGY-BE.md` |
| Claude | cả hai | Gộp, chạy lại test, kiểm nghiệp vụ độc lập, đối chiếu từng tiêu chí KH3 | Biên bản nghiệm thu |
| AGY + AGY-BE | Claude | Đọc **bản nháp biên bản nghiệm thu** + **báo cáo kỹ thuật** (`docs/handover/BAO-CAO-KY-THUAT.md`) của Claude: chỗ nào ghi "đạt" mà bằng chứng chưa đủ, số liệu sai, mô tả sai cách hệ thống chạy | thêm mục vào file kiểm tra chéo của mình |

**Mốc giờ:** báo cáo mốc của mình trước **10:30** → kiểm tra chéo **10:30–10:50** (đọc kết quả bên kia khi họ đã báo, hoặc đọc phần đã có trong `evidence/` nếu chưa báo) → nhắn `--<bạn>--claude--xong-kiem-tra-cheo`. Mỗi nhận xét ghi: tiêu chí/ca · vấn đề · bằng chứng (đường dẫn ảnh/log/truy vấn) · mức độ (chặn nghiệm thu / cần sửa / góp ý). Chỉ nêu điều có bằng chứng, không đoán.
