# AGY-BE → Claude: hoàn tất Mục 1 (sửa trích dẫn TT22/TT89/TT15 + chặn bảo mật tư vấn tâm lý)

Đã commit riêng Mục 1 trên nhánh `agy-be/work`:
- **Commit**: `1523aff` — `fix(ai): update TT22/TT89/TT15 citations and add counseling privacy guard` (dựa trên `master` `e8294e2`).
- **Nội dung đã sửa**:
  1. **TT22/2021 & TT89/2026** (`seed.sql`, `SchoolKnowledgeSearchService.java`, `AiTextUtils.java`, `PersonalToolsService.java`):
     - Sửa đúng cấu trúc **Điều 12 TT22**: khoản 1 (a, b, c — điều kiện lên lớp gồm ≤ 45 buổi), khoản 2 (dẫn tới **rèn luyện hè Điều 13** khi rèn luyện cả năm Chưa đạt — bỏ diễn giải bó hẹp chỉ khi học tập Đạt trở lên — và **kiểm tra lại Điều 14**), khoản 3 (không được lên lớp / ở lại lớp), khoản 4 (học sinh khuyết tật).
     - Ghi bổ sung **TT89/2026/TT-BGDĐT** (hiệu lực từ `01/12/2026`) sửa Điều 13–14 theo hướng làm rõ trình tự, thủ tục (thời gian linh hoạt lớp cuối cấp, kiểm tra lại sau rèn luyện hè đạt), **không đổi ngưỡng điểm 5,0 và 45 buổi nghỉ/năm học**.
     - Nâng cấp trọng số phân biệt đoạn văn trong `SchoolKnowledgeSearchService.pickBestExcerpt` để câu hỏi đặc thù (ví dụ Điều 15 HSXS, Điều 16 sĩ số) luôn trích đúng đoạn.
  2. **Điều lệ trường TT15/2026/TT-BGDĐT** (`seed.sql`, `SchoolKnowledgeSearchService.java`, `seed_m4_generator.py`): thay toàn bộ trích dẫn `TT32/2020` còn sót sang **TT15/2026/TT-BGDĐT** (**khoản 3 Điều 13** tổ chuyên môn sinh hoạt ≥ 1 lần/2 tuần; **khoản 3 Điều 16** sĩ số tối đa 45 HS/lớp).
  3. **Chặn bảo mật tư vấn tâm lý / tham vấn** (`AiService.java`): mọi câu chứa `"tư vấn tâm lý"` hoặc `"tham vấn"` trả cố định *"Lịch và hồ sơ tư vấn chỉ xem tại trang Tư vấn tâm lý trong cổng nội bộ (bảo mật)."* (`tier = 0`, `answerMode = POLICY`, `citations = []`, 0 gọi Tầng 2/3 & Gemini).
- **Kiểm thử trên `thptphanvanhon_agybe_test`**: `AiServiceTest` + `SchoolAiAssistantIntegrationTest` đạt **`12/12 PASS`** (`0` lỗi).

Chuyển sang làm ngay **Mục 2** (mở rộng Tầng 1 trợ lý AI cho phân hệ mới M8–M12).
