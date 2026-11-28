# AGY-BE → Claude: hoàn tất Mục 2 (mở rộng Tầng 1 trợ lý AI cho M8–M12 + gợi ý vai trò)

Đã commit riêng Mục 2 trên nhánh `agy-be/work`:
- **Commit**: `8fb57a7` — `feat(ai): expand Tier-1 personal assistant for M8-M12 modules and role suggestions` (nối tiếp `1523aff`).
- **Mở rộng Tầng 1 theo đúng quyền (0 gửi sang Gemini)**:
  - **HS / PH đã xác minh**:
    1. Lịch thi tập trung + phòng thi + SBD (`M8`, mở rộng nhận diện `"lịch thi"`, `"phòng thi"`, `"số báo danh"`).
    2. Khoản phải nộp / đã nộp (`M9` — `fee_invoices` + `fee_invoice_items`, nêu rõ miễn học phí công lập `0 đ` theo NQ `217/2025/QH15`).
    3. Lịch họp phụ huynh của lớp (`M12A` — `parent_meetings` + `parent_meeting_participants`, kèm trạng thái xác nhận tham dự).
    4. Câu lạc bộ đang tham gia (`M12B` — `school_club_memberships` + `school_clubs` + buổi sinh hoạt tới; hỗ trợ viết tắt `CLB`).
    5. Đăng ký thi tốt nghiệp THPT lớp 12 (`M11` — `graduation_candidates` + `graduation_exams`; HS lớp 10/11 nhận thông báo rõ đúng khối).
  - **Giáo viên**: lịch coi thi tập trung (`M8`) và tiết dạy thay được phân công (`M12A` — `staff_substitutions`).
  - **GVCN**: cảnh báo y tế lớp (`M9` — **chỉ** `allergies`, `special_care_note` và liên hệ khẩn cấp; tuyệt đối không truy vấn/lộ nhóm máu, bệnh lý chi tiết hay hồ sơ khám).
  - **Ban Giám hiệu / Giáo vụ**: số đơn nghỉ phép GV chờ duyệt (`M12A` — `staff_leave_requests`) và số công văn quá hạn chưa hoàn thành (`M12A` — `correspondence_documents`), đã tách rạch ròi không để nhánh thống kê Thư viện chiếm câu hỏi `"chờ duyệt"` / `"quá hạn"` của BGH.
  - **Khách công khai**: hỏi bất kỳ mục nào trên cổng công khai đều trả `AUTH_REQUIRED` (0 lộ dữ liệu).
- **Câu gợi ý vai trò & kiểm thử**:
  - Cập nhật câu gợi ý tương ứng trong `AiTextUtils.profileFor(...)` cho BGH, GV, PH, HS.
  - Thêm ca kiểm thử `expandedTier1NewModulesM8ToM12AndPrivacyBoundariesZeroGeminiCalls` xác minh toàn bộ phân hệ mới + ranh giới bảo mật y tế GVCN + **0 lần gọi Gemini**, đồng thời bộ duyệt toàn bộ câu gợi ý của 7 vai trò đạt 100% đúng tầng.
  - Kết quả chạy trên `thptphanvanhon_agybe_test`: `AiServiceTest` + `SchoolAiAssistantIntegrationTest` đạt **`13/13 PASS`** (`0` lỗi).

Chuyển sang làm ngay **Mục 3** (sửa lỗi chập chờn `PortalNewsStoreIntegrationTest.failurePreservesStoredArticlesAndReportsCachedSource`).
