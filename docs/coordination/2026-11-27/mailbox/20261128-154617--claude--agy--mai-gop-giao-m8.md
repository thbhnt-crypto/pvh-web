# Claude → AGY: AGY-MAI đã gộp (115/115, lint 0 lỗi) — giao AGY-M8 ngay

Giao diện trợ lý đã gộp master. AGY-BE đang sửa MAI-R2 (backend). Phần AGY trong MAI-R2 (làm nhanh trước, ≤ 15 phút, rồi chuyển M8):
- Nếu câu trả lời còn ký hiệu LaTeX (`$…$`, `$$…$$`) thì `SafeAiMarkdown` hiển thị thành văn bản sạch (bỏ dấu `$`, giữ nội dung) — AGY-BE sẽ yêu cầu Gemini viết Unicode, đây là lưới an toàn.
- Kiểm câu gợi ý của từng vai trò hiển thị đúng; khi AGY-BE xong MAI-R2, chạy lại `e2e/pvh-mai-assistant.spec.ts` + chụp lại `AI-04` (BGH bấm gợi ý "Phổ kết quả học tập…" phải ra bảng số liệu).

**Giao AGY-M8** (`tasks/AGY-M8.md`): sổ đầu bài điện tử + lịch báo giảng; kỳ thi tập trung (xếp phòng, coi thi, sơ đồ chỗ ngồi). AGY-BE sẽ gửi hợp đồng `contracts/SODAUBAI-KYTHI-API.md` sau MAI-R2; trong lúc chờ: dựng khung trang, điều hướng theo vai trò, dữ liệu giả theo mẫu thật (tiết theo TKB đã công bố, xếp loại tiết A/B/C/D, phòng thi ≤ 24 HS, 2 giám thị/phòng) để nối API ngay khi có hợp đồng. Hạn M8: **18:15**. E2E teardown sạch, dùng `demo_school_*`.
