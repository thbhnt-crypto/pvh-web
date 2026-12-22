# Kết quả Quét Tĩnh Mã Nguồn Giao diện (`frontend/src`)

> **LƯU Ý QUAN TRỌNG CHO CODEX:** Chỉ mở tệp này ở **PHA 2** (SAU KHI đã hoàn tất Pha 1 Mù Code trên Playwright MCP và lưu xong `luu-vet/nhat-ky-trai-nghiem-pha1.md`).

- **Thời điểm quét:** `2026-12-08T12:59:18.237Z`
- **Tổng tệp TS/TSX đã quét (bỏ test/fixtures):** **338** (trong đó **220** tệp `.tsx`)
- **Tổng khai báo Route tìm thấy:** **107**
- **Tổng chuỗi ứng viên thuật ngữ kỹ thuật/viết tắt trên UI:** **99**

---

## 1. Top 25 Màn hình / Panel Có Nguy cơ Quá tải Nhận thức Cao nhất

| # | Tệp nguồn | KB | Dòng | Button | Table | Tabs | Form.Item | Select | Modal/Drawer | Steps? | Tooltip | Empty | Điểm quá tải |
|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|:---:|---:|---:|---:|
| 1 | `frontend/src/pages/portal/YouthPage.tsx` | 42.9 | 601 | 32 | 10 | 1 | 29 | 14 | 11 | Có | 0 | 0 | **273** |
| 2 | `frontend/src/features/ngan-hang-de/ExamManagementPanel.tsx` | 76.2 | 1961 | 24 | 7 | 0 | 0 | 20 | 7 | Không | 0 | 1 | **224** |
| 3 | `frontend/src/features/tai-khoan-hs-ph/StudentParentAccountsPage.tsx` | 56.7 | 1518 | 16 | 3 | 1 | 30 | 13 | 5 | Không | 0 | 1 | **197** |
| 4 | `frontend/src/pages/portal/AcademicPage.tsx` | 32.1 | 537 | 23 | 8 | 1 | 6 | 21 | 2 | Không | 0 | 0 | **180** |
| 5 | `frontend/src/pages/portal/LearningPage.tsx` | 33.9 | 488 | 24 | 6 | 1 | 14 | 9 | 5 | Không | 0 | 0 | **178** |
| 6 | `frontend/src/features/tai-khoan-hs-ph/ParentMyChildrenDashboard.tsx` | 44.5 | 1131 | 15 | 7 | 1 | 9 | 4 | 2 | Không | 0 | 7 | **150** |
| 7 | `frontend/src/pages/portal/ContentPage.tsx` | 23.6 | 320 | 18 | 5 | 1 | 20 | 6 | 4 | Không | 0 | 0 | **150** |
| 8 | `frontend/src/features/ngan-hang-de/QuestionBankPanel.tsx` | 49.7 | 1297 | 12 | 2 | 0 | 16 | 13 | 4 | Không | 0 | 0 | **146** |
| 9 | `frontend/src/pages/portal/AttendancePage.tsx` | 23.2 | 358 | 16 | 5 | 1 | 11 | 10 | 5 | Không | 0 | 0 | **142** |
| 10 | `frontend/src/features/ho-so/StudentProfileDetailPage.tsx` | 36.8 | 867 | 11 | 4 | 1 | 12 | 1 | 2 | Không | 0 | 4 | **116** |
| 11 | `frontend/src/features/tkb/TimetablePage.tsx` | 40.5 | 934 | 12 | 2 | 1 | 3 | 8 | 1 | Không | 0 | 0 | **103** |
| 12 | `frontend/src/features/ho-so/StudentAffairsTab.tsx` | 27.2 | 746 | 9 | 2 | 0 | 14 | 7 | 3 | Không | 0 | 2 | **101** |
| 13 | `frontend/src/features/diem/Tt22GradebookPanel.tsx` | 37.2 | 1062 | 15 | 1 | 0 | 5 | 3 | 2 | Không | 4 | 0 | **93** |
| 14 | `frontend/src/features/van-thu/CorrespondencePage.tsx` | 23.5 | 680 | 4 | 2 | 1 | 14 | 5 | 3 | Không | 0 | 2 | **90** |
| 15 | `frontend/src/features/thu-vien/portal/LibrarianBooksPanel.tsx` | 21.5 | 603 | 11 | 2 | 0 | 9 | 3 | 2 | Không | 0 | 0 | **82** |
| 16 | `frontend/src/features/to-chuyen-mon/DeptMeetingsPanel.tsx` | 21.3 | 615 | 6 | 2 | 0 | 14 | 5 | 2 | Không | 0 | 1 | **82** |
| 17 | `frontend/src/pages/portal/ResearchPage.tsx` | 13 | 259 | 8 | 5 | 0 | 6 | 3 | 2 | Không | 0 | 0 | **81** |
| 18 | `frontend/src/features/y-te/HealthRecordDetailModal.tsx` | 25.6 | 622 | 7 | 0 | 0 | 21 | 3 | 1 | Không | 0 | 0 | **80** |
| 19 | `frontend/src/pages/portal/GradesPage.tsx` | 23.7 | 684 | 6 | 1 | 1 | 12 | 7 | 1 | Không | 0 | 0 | **80** |
| 20 | `frontend/src/features/to-chuyen-mon/SubjectDepartmentPage.tsx` | 24.4 | 648 | 6 | 3 | 1 | 3 | 4 | 2 | Không | 0 | 1 | **78** |
| 21 | `frontend/src/features/diem/StudentTranscriptPage.tsx` | 30.1 | 899 | 10 | 2 | 1 | 0 | 2 | 1 | Không | 0 | 0 | **74** |
| 22 | `frontend/src/features/to-chuyen-mon/DeptPlansPanel.tsx` | 24.4 | 681 | 7 | 1 | 0 | 10 | 4 | 2 | Không | 1 | 1 | **73** |
| 23 | `frontend/src/features/danh-gia-gv/StaffEvaluationPage.tsx` | 23.2 | 682 | 4 | 3 | 0 | 5 | 5 | 2 | Không | 0 | 2 | **72** |
| 24 | `frontend/src/features/hop-phu-huynh/ParentMeetingPage.tsx` | 21.3 | 612 | 5 | 2 | 0 | 9 | 5 | 2 | Không | 0 | 1 | **72** |
| 25 | `frontend/src/features/nghi-phep/StaffLeavePage.tsx` | 23.1 | 649 | 5 | 2 | 0 | 5 | 4 | 3 | Không | 0 | 2 | **71** |

---

## 2. Ứng viên Thuật ngữ Kỹ thuật / Nội bộ Lộ ra Giao diện (theo 6 nhóm)

*(Codex cần đọc ngữ cảnh tệp để lọc bỏ chuỗi không hiển thị ra mắt người dùng nếu còn sót dương tính giả.)*

### 2.1. Thuật toán / Tối ưu hóa (dễ làm Giáo vụ đứng hình) (16 ứng viên)

| Tệp & Dòng | Chuỗi phát hiện |
|---|---|
| `frontend/src/features/ngan-hang-de/ExamManagementPanel.tsx:828` | Sinh đề tự động theo Ma trận đặc tả (Số câu × Mức độ × Hạt giống trộn đề) |
| `frontend/src/features/ngan-hang-de/ExamManagementPanel.tsx:928` | Hạt giống sinh ngẫu nhiên (Seed) — đổi Seed để trộn bộ câu hỏi khác cùng ma trận |
| `frontend/src/features/ngan-hang-de/ExamManagementPanel.tsx:940` | Mã hạt giống (Seed): |
| `frontend/src/features/ngan-hang-de/ExamManagementPanel.tsx:942` | Mã hạt giống trộn đề |
| `frontend/src/features/tkb/labels.ts:105` | Vi phạm cứng |
| `frontend/src/features/tkb/labels.ts:106` | Ràng buộc mềm |
| `frontend/src/features/tkb/TimetableConfigPanel.tsx:151` | Đã lưu trọng số ràng buộc mềm |
| `frontend/src/features/tkb/TimetableConfigPanel.tsx:370` | Trọng số ràng buộc mềm |
| `frontend/src/features/tkb/TimetablePage.tsx:559` | Vi phạm cứng (trùng lớp/GV/phòng) |
| `frontend/src/features/tkb/TimetablePage.tsx:564` | Cảnh báo ràng buộc mềm |
| `frontend/src/features/tkb/TimetablePage.tsx:666` | Không có vi phạm ràng buộc cứng hay mềm nào trên phiên bản này. |
| `frontend/src/features/tkb/TimetablePage.tsx:728` | Seed |
| `frontend/src/features/tkb/TimetablePage.tsx:919` | Hạt giống thuật toán (Seed cố định để tái lập kết quả) |
| `frontend/src/features/tkb/TimetablePage.tsx:920` | Nhập số nguyên seed |
| `frontend/src/pages/portal/ResearchPage.tsx:99` | Bảy đối chứng · ba hạt giống ngẫu nhiên |
| `frontend/src/pages/portal/ResearchPage.tsx:108` | Hạt giống |

### 2.2. Mã phân hệ / Tài liệu nội bộ dev lộ ra UI (1 ứng viên)

| Tệp & Dòng | Chuỗi phát hiện |
|---|---|
| `frontend/src/features/tot-nghiep/GraduationRecognitionPanel.tsx:604` | Sẽ ghi nhận quyết định cho ${recordableForDecision.length} hồ sơ đã có kết quả thi hợp lệ và đồng bộ trực tiếp sang bảng kết chuyển M10. |

### 2.3. Thuật ngữ kỹ thuật phần mềm / dữ liệu (26 ứng viên)

| Tệp & Dòng | Chuỗi phát hiện |
|---|---|
| `frontend/src/components/admin/UserModal.tsx:285` | Phạm vi (Scope Type) |
| `frontend/src/components/admin/UserRoleScopeModal.tsx:179` | Phạm vi (Scope) |
| `frontend/src/components/admin/UserRoleScopeModal.tsx:189` | Mã đối tượng (Scope ID) |
| `frontend/src/components/auth/ResetPasswordForm.tsx:139` | Nhập hoặc dán chuỗi token |
| `frontend/src/features/bao-cao-so/SdoReportPage.tsx:133` | Đã khóa kỳ báo cáo & lưu cứng snapshot 4 biểu thống kê. |
| `frontend/src/features/bao-cao-so/SdoReportPage.tsx:258` | Kỳ đã khóa snapshot |
| `frontend/src/features/bao-cao-so/SdoReportPage.tsx:296` | Khóa kỳ báo cáo này và đóng băng snapshot 4 biểu? |
| `frontend/src/features/diem/StudentTranscriptPage.tsx:287` | Xác nhận ký duyệt Học bạ năm học ${yearItem.academicYearName} (Revision ${yearItem.signoff.revision})? |
| `frontend/src/features/kiem-tra-lai/FinalPromotionReviewPanel.tsx:296` | Chốt xét lại lên lớp / ở lại lớp & Lưu vết Học bạ (Snapshot trước/sau) |
| `frontend/src/features/kiem-tra-lai/FinalPromotionReviewPanel.tsx:489` | Không thể tải lịch sử Revision xét lại |
| `frontend/src/features/kiem-tra-lai/SummerReassessmentPage.tsx:500` | Xét lại lên lớp & Revision Học bạ |
| `frontend/src/features/kiem-tra-lai/SummerReassessmentPage.tsx:664` | Học bạ đã tạo Revision |
| `frontend/src/features/ngan-hang-de/QuestionBankPanel.tsx:1101` | Nhập hàng loạt câu hỏi (Excel .xlsx / CSV / GIFT / Moodle XML) |
| `frontend/src/features/ngan-hang-de/QuestionBankPanel.tsx:1126` | Mẫu CSV (.csv) |
| `frontend/src/features/ngan-hang-de/QuestionBankPanel.tsx:1159` | Bảng tính CSV (.csv) |
| `frontend/src/features/tuyen-sinh/AdmissionSourcePanel.tsx:319` | Chế độ 2: API Máy chủ Sở (K2) |
| `frontend/src/features/tuyen-sinh/AdmissionSourcePanel.tsx:454` | Nhật ký các lần nhập tệp Excel & đồng bộ API Máy chủ Sở |
| `frontend/src/features/tuyen-sinh/AdmissionSourcePanel.tsx:473` | Chưa có lượt nhập Excel hoặc đồng bộ API nào trong đợt này |
| `frontend/src/pages/auth/VerifyEmailPage.tsx:132` | Đang tiến hành xác thực token... |
| `frontend/src/pages/auth/VerifyEmailPage.tsx:193` | Nhập chuỗi token từ email |
| `frontend/src/pages/portal/AcademicPage.tsx:303` | Nhập CSV học sinh |
| `frontend/src/pages/portal/AcademicPage.tsx:305` | CSV UTF-8, tối đa 500 dòng / 2 MB. Kiểm tra dữ liệu trước khi nhập. Nếu có dòng lỗi, toàn bộ tệp sẽ không được ghi. |
| `frontend/src/pages/portal/AcademicPage.tsx:344` | Nhập CSV |
| `frontend/src/pages/portal/AcademicPage.tsx:345` | Xuất CSV |
| `frontend/src/pages/portal/AiPage.tsx:165` | ${o.title} · bản ${o.revision} |
| `frontend/src/pages/portal/ReportsPage.tsx:229` | : selected.payload ? |

### 2.4. Trạng thái / Mã lỗi kỹ thuật lộ nguyên bản (15 ứng viên)

| Tệp & Dòng | Chuỗi phát hiện |
|---|---|
| `frontend/src/components/auth/PrivateRoute.tsx:78` | 403 — Không có quyền truy cập |
| `frontend/src/components/auth/PrivateRoute.tsx:89` | 403 — Quyền hạn không hợp lệ |
| `frontend/src/components/auth/PrivateRoute.tsx:100` | 403 — Từ chối truy cập |
| `frontend/src/features/bao-cao-so/SdoReportPage.tsx:158` | 403 — Không có quyền truy cập |
| `frontend/src/features/cau-lac-bo/ClubsPage.tsx:183` | 403 — Không có quyền truy cập |
| `frontend/src/features/danh-gia-gv/StaffEvaluationPage.tsx:192` | 403 — Không có quyền truy cập |
| `frontend/src/features/hop-phu-huynh/ParentMeetingPage.tsx:196` | 403 — Không có quyền truy cập |
| `frontend/src/features/kiem-tra-lai/SummerReassessmentPage.tsx:428` | 403 — Không có quyền truy cập |
| `frontend/src/features/ngan-hang-de/ExamBankPage.tsx:75` | 403 — Không có quyền truy cập |
| `frontend/src/features/nghi-phep/StaffLeavePage.tsx:180` | 403 — Không có quyền truy cập |
| `frontend/src/features/so-dau-bai/TeachingSchedulePanel.tsx:166` | (val != null ? |
| `frontend/src/features/thi-dua/EmulationPage.tsx:176` | 403 — Không có quyền truy cập |
| `frontend/src/features/tu-van-tam-ly/CounselingPage.tsx:175` | 403 — Khu vực bảo mật Tư vấn tâm lý |
| `frontend/src/features/van-thu/CorrespondencePage.tsx:174` | 403 — Không có quyền truy cập |
| `frontend/src/pages/NotFoundPage.tsx:8` | 404 — Không tìm thấy trang yêu cầu |

### 2.5. Pha trộn tiếng Anh trong giao diện tiếng Việt (11 ứng viên)

| Tệp & Dòng | Chuỗi phát hiện |
|---|---|
| `frontend/src/components/layout/DashboardLayout.tsx:391` | Học trực tuyến & Quiz |
| `frontend/src/features/ngan-hang-de/importPreviewUtils.ts:131` | Thiếu loại câu hỏi (cột 1: MCQ, TRUE_FALSE_4, SHORT_ANSWER hoặc ESSAY). |
| `frontend/src/features/ngan-hang-de/importPreviewUtils.ts:158` | Câu hỏi MCQ phải có tối thiểu phương án A và B (cột 5, 6). |
| `frontend/src/features/ngan-hang-de/importPreviewUtils.ts:165` | Đáp án đúng MCQ |
| `frontend/src/features/ngan-hang-de/labels.ts:45` | MCQ (4 lựa chọn) |
| `frontend/src/features/tkb/labels.ts:60` | Phòng thực hành / Lab |
| `frontend/src/features/tuyen-sinh/EnrollmentChecklistPanel.tsx:221` | Chưa xác nhận online |
| `frontend/src/pages/portal/LearningPage.tsx:351` | Mã phòng Quiz |
| `frontend/src/pages/portal/LearningPage.tsx:362` | PIN |
| `frontend/src/pages/portal/LearningPage.tsx:462` | Học trực tuyến & Quiz |
| `frontend/src/pages/portal/LearningPage.tsx:477` | Quiz trực tiếp & Ngân hàng |

### 2.6. Viết tắt chuyên ngành / thông tư (cần kiểm tra có Tooltip giải thích không) (30 ứng viên)

| Tệp & Dòng | Chuỗi phát hiện |
|---|---|
| `frontend/src/components/layout/DashboardLayout.tsx:418` | Đánh giá GV & BDTX |
| `frontend/src/features/csvc/BookingRequestModal.tsx:313` | Mục đích bài dạy / Tên bài thực hành theo PPCT |
| `frontend/src/features/danh-gia-gv/StaffEvaluationPage.tsx:181` | Đã ghi nhận hoạt động bồi dưỡng thường xuyên (BDTX). |
| `frontend/src/features/danh-gia-gv/StaffEvaluationPage.tsx:261` | Tiến độ BDTX (chuẩn 120 tiết) |
| `frontend/src/features/danh-gia-gv/StaffEvaluationPage.tsx:470` | Đạt chỉ báo ≥ 120 tiết BDTX |
| `frontend/src/features/danh-gia-gv/StaffEvaluationPage.tsx:534` | Tiến độ BDTX |
| `frontend/src/features/danh-gia-gv/StaffEvaluationPage.tsx:631` | Ghi nhận hoạt động Bồi dưỡng thường xuyên (BDTX) |
| `frontend/src/features/danh-gia-gv/StaffEvaluationPage.tsx:646` | Chương trình BDTX |
| `frontend/src/features/diem/ClassConductSummaryPanel.tsx:150` | Học tập (TT22) |
| `frontend/src/features/ho-so/StudentProfileDetailPage.tsx:446` | Tổ hợp môn CT 2018 |
| `frontend/src/features/ket-chuyen/RolloverDryRunPreviewPanel.tsx:416` | Tổ hợp môn CT 2018 |
| `frontend/src/features/so-dau-bai/LessonEntryDrawerModal.tsx:384` | Tiết PPCT ${p.ppctNumber}: ${p.lessonTitle}${p.chapterTitle ? |
| `frontend/src/features/so-dau-bai/LessonEntryDrawerModal.tsx:403` | Số tiết PPCT |
| `frontend/src/features/so-dau-bai/printHtml.ts:144` | Tiết PPCT |
| `frontend/src/features/so-dau-bai/TeachingSchedulePanel.tsx:161` | Tiết PPCT |
| `frontend/src/features/so-dau-bai/TeachingSchedulePanel.tsx:169` | Tên bài dạy theo PPCT / Kế hoạch bài dạy |
| `frontend/src/features/tkb/labels.ts:136` | Chưa xếp đủ số tiết/tuần theo CT 2018 |
| `frontend/src/features/tkb/labels.ts:212` | Tổ Sử – Địa – GDKT&PL |
| `frontend/src/features/tkb/TimetableConfigPanel.tsx:101` | Đã đồng bộ phân bố tiết từ phân công giảng dạy và CT 2018 |
| `frontend/src/features/tkb/TimetableConfigPanel.tsx:460` | Phân bố tiết CT 2018 & Phòng học |
| `frontend/src/features/to-chuyen-mon/labels.ts:26` | Tổ Sử – Địa – GDKT&PL |
| `frontend/src/features/to-chuyen-mon/labels.ts:30` | Tổ Sử – Địa – GDKT&PL |
| `frontend/src/features/tro-ly-ai/SchoolAiChatPanel.tsx:349` | quy chế TT22 |
| `frontend/src/features/tu-van-tam-ly/CounselingPage.tsx:176` | Phân hệ Tư vấn tâm lý học đường (TT18/2025) giới hạn nghiêm ngặt cho Cán bộ tư vấn được phân công, Hiệu trưởng, GVCN (chỉ xem lịch tối thiểu của lớp) và Học sinh (lịch cá nhân). |
| `frontend/src/features/tu-van-tam-ly/CounselingPage.tsx:342` | Nguyên tắc bảo mật & Kiểm toán truy cập (TT18/2025) |
| `frontend/src/features/tuyen-sinh/AdmissionManagementPage.tsx:420` | Bước 1 — Cấu hình đợt tuyển sinh lớp 10, Chỉ tiêu tổ hợp CT 2018 & Thời hạn |
| `frontend/src/features/y-te/PeriodicCheckupAndBhytPanel.tsx:295` | Phiếu khám sức khỏe định kỳ (TTLT 13/2016/TTLT-BYT-BGDĐT) |
| `frontend/src/pages/portal/GradesPage.tsx:610` | Bảng điểm lớp (TT22) |
| `frontend/src/pages/portal/PortalDashboardPage.tsx:110` | Tổ Sử - Địa - GDKT&PL |
| `frontend/src/pages/portal/ReportsPage.tsx:361` | Mức học tập (TT22) |
