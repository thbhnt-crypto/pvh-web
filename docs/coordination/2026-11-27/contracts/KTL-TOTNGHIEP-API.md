# API kiểm tra lại, rèn luyện hè và thi tốt nghiệp THPT

CODEX-M11 · Backend Codex · Giao diện AGY · 28/11/2026

## Quy ước

Tiền tố `/api/v1`. Thành công trả `{data: ...}`. Lỗi dùng ProblemDetail với `code` và `detail` tiếng Việt. Thao tác ghi yêu cầu cookie phiên và `X-XSRF-TOKEN`. Dữ liệu cá nhân và tệp xuất dùng `Cache-Control: no-store`. Ngày, giờ dùng ISO 8601. Mốc nghiệp vụ dùng `Asia/Ho_Chi_Minh`. Phiên bản trong payload phải khớp phiên bản đang mở, sai trả `409 STALE_VERSION`. Các enum trạng thái có nhãn tiếng Việt trong kết quả.

## Kiểm tra lại và rèn luyện hè

Các đường dẫn tính từ `/retest/years/{yearId}`. BGH, giáo vụ có phạm vi toàn trường. GVCN theo lớp chủ nhiệm, GV bộ môn theo phân công môn và lớp. HS/PH đọc hồ sơ của mình hoặc liên kết đã xác minh. Admin kỹ thuật cần vai trò nghiệp vụ.

| Method và đường dẫn | Quyền và dữ liệu |
|---|---|
| GET `/cases?classId=&status=` | BGH, giáo vụ, GVCN. Danh sách hồ sơ theo phạm vi. |
| POST `/cases/generate` | BGH, giáo vụ. Lập danh sách từ tổng kết đã khóa, trả `{created,existing}`. Gọi lại không trùng hồ sơ. |
| GET `/cases/{studentId}` | BGH, giáo vụ, GVCN, HS/PH phạm vi cá nhân. Hồ sơ, các môn đủ điều kiện, lịch, kết quả và lịch sử xét lại. |
| GET `/schedule?classId=` | BGH, giáo vụ, GVCN/GV bộ môn đúng phạm vi. Danh sách dự kiểm tra theo môn. |
| PUT `/cases/{studentId}/subjects/{subjectId}/schedule` | BGH, giáo vụ. `{version,startsAt,location}`. Trả hồ sơ cập nhật. |
| PUT `/cases/{studentId}/summer-training` | GVCN đúng lớp hoặc BGH. `{version,result,notes,guardianConfirmed}`. `result=DAT|CHUA_DAT`. Trả hồ sơ cập nhật. |
| PUT `/cases/{studentId}/subjects/{subjectId}/result` | GV bộ môn được phân công hoặc BGH. `{version,score,commentResult,notes}`. Điểm 0–10 tối đa một chữ số thập phân hoặc nhận xét `DAT|CHUA_DAT`, đúng chế độ môn. |
| POST `/cases/{studentId}/review-preview` | BGH, giáo vụ. `{version}` → `{version,canFinalize,blockers,learningResult,conductResult,absenceSessions,outcome}`. |
| POST `/cases/{studentId}/finalize` | BGH. `{version,reason}`. Tạo revision học bạ và chốt lên lớp/ở lại. Cùng phiên bản đã chốt trả kết quả đã có. |
| GET `/cases/{studentId}/revisions` | Cùng phạm vi đọc chi tiết. Lịch sử dữ liệu trước/sau, lý do, người chốt, thời điểm và số revision học bạ. |

Hồ sơ trả `studentId,studentCode,fullName,classId,className,gradeLevel,version,status,statusLabel,originalLearningResult,originalConductResult,originalPromotionStatus,absenceSessions,training,subjects,latestRevision`. Trạng thái `PENDING,FINALIZED`. Mỗi môn trả `subjectId,subjectName,evaluationMode,originalScore,originalComment,startsAt,location,score,commentResult,notes`. `outcome` dùng `LEN_LOP|O_LAI`; lớp 12 đủ điều kiện học vụ là hoàn thành chương trình và còn phụ thuộc kết quả tốt nghiệp.

Nghỉ quá 45 buổi, kết quả học tập và rèn luyện xử lý theo Điều 12. Điều 13 quản lý diện rèn luyện, xác nhận của gia đình và ý kiến GVCN. Điều 14 cho đánh giá lại môn nhận xét Chưa đạt hoặc môn tính điểm có ĐTBmcn dưới 5,0 khi rèn luyện đạt, kể cả sau rèn luyện hè. Khi còn Chưa đạt rèn luyện, không nhập lại điểm như thể đã đủ điều kiện. Nếu học sinh không thực hiện một môn, kết quả cũ của môn đó vẫn được dùng, việc chốt có lý do. Áp dụng đúng điều khoản hiệu lực của [Thông tư 22/2021](https://vanban.chinhphu.vn/?docid=203926&pageid=27160) và [Thông tư 89/2026](https://chinhphu.vn/?docid=220070&pageid=27160&typegroupid=6) (hiệu lực 01/12/2026, Điều 18–19). Tổng kết mới dùng điểm đánh giá lại thay điểm cả năm của đúng môn. Snapshot trước/sau và chữ ký revision cũ được giữ. Revision mới chờ ký theo luồng học bạ dự án.

## Đăng ký thi và xét tốt nghiệp

Các đường dẫn tính từ `/graduation`. M11 phục vụ học sinh lớp 12 GDPT của trường trong năm tổ chức kỳ thi, dữ liệu thi mô phỏng. Hồ sơ được chuẩn bị trong khi tổng kết còn mở, điều kiện dự thi chỉ xác nhận chính thức khi dữ liệu đủ. Môn bắt buộc `TOAN,VAN`, chọn đúng hai môn khác nhau theo Điều 3 và khoản 2 Điều 20. Các môn tự chọn thông thường lấy từ môn được học ở lớp 12, riêng Ngoại ngữ cho đăng ký ngoại ngữ khác trong danh mục bảy ngôn ngữ được quy định. Chỉ chọn một ngoại ngữ trong bài thi tự chọn. `CONG_NGHE_CN` và `CONG_NGHE_NN` cần hướng Công nghệ thực tế của lớp được cấu hình rõ.

| Method và đường dẫn | Quyền và dữ liệu |
|---|---|
| GET `/exams?yearId=` | Giáo vụ/BGH xem kỳ thi. |
| POST `/exams` | BGH. `{yearId,name,registrationOpens,registrationCloses,examDate,technologyTrack}`. `technologyTrack` tùy chọn, `CONG_NGHE_CN|CONG_NGHE_NN`. |
| POST `/exams/{id}/candidates/generate` | Giáo vụ/BGH. Lập danh sách HS lớp 12 trong năm tương ứng. Trả `{created,existing}`. |
| GET `/exams/{id}/candidates?classId=&status=` | Giáo vụ/BGH toàn trường. GVCN lớp mình. |
| GET `/exams/{id}/candidates/{studentId}` | Giáo vụ/BGH, GVCN đúng lớp, HS cá nhân. Trả hồ sơ cùng `eligibility` và danh mục `selectableSubjects`. |
| PUT `/exams/{id}/candidates/{studentId}/registration` | HS tự đăng ký hoặc giáo vụ/BGH hỗ trợ trong hạn. `{version,electiveSubjects:[code,code]}`. |
| POST `/exams/{id}/candidates/{studentId}/verify` | Giáo vụ/BGH. `{version,documents:{application,photo,identity,awardsEvidence},priorityPoints,incentivePoints}`. Hai trạng thái `VERIFIED` (hồ sơ) và `eligibility.eligible` (học vụ) hiển thị độc lập. |
| GET `/exams/{id}/export.xlsx` | Giáo vụ/BGH. XLSX nội bộ dùng M7, gồm lớp, mã HS, họ tên, ngày sinh, định danh và môn thi; chỉ xuất hồ sơ đã xác nhận và đủ điều kiện. Mẫu đối chiếu để nộp Sở. |
| PUT `/exams/{id}/candidates/{studentId}/result` | Giáo vụ/BGH sau ngày thi. `{version,examNumber,scores:[{subjectId,score}],absent,cancelled}`. Thang 0–10 tối đa hai chữ số thập phân. Trả đề xuất xét kết quả. |
| POST `/exams/{id}/decisions` | BGH. `{decisionReference,decisionDate,candidates:[{studentId,version,graduated}]}`. Ghi nhận quyết định đã phê duyệt kèm số tham chiếu, lưu vào cùng `year_rollover_graduations` của M10. |
| GET `/exams/{id}/candidates/{studentId}/certificate.html` | Giáo vụ/BGH hoặc HS đó. Chỉ xuất HTML in khi đã ghi quyết định công nhận. Bản mô phỏng có nhãn rõ. |

Kỳ thi trả `id,yearId,name,registrationOpens,registrationCloses,examDate,technologyTrack,demo,status,statusLabel`. Hồ sơ trả `studentId,studentCode,fullName,classId,className,status,statusLabel,version,electiveSubjects,requiredSubjects,selectableSubjects,documents,eligibility,result,decision`. `status=NOT_REGISTERED|REGISTERED|VERIFIED|RESULT_RECORDED|DECIDED`. `eligibility={eligible,pending,blockers,learningResult,conductResult,absenceSessions,yearAverages}`. `result={examNumber,scores,absent,cancelled,examAverage,schoolAverage,graduationScore,recommendedGraduated}`. `decision={graduated,decisionReference,decisionDate}`.

ĐXTN theo Điều 44, trung bình học bạ lớp 10:11:12 trọng số 1:2:3. Điều 45 yêu cầu điểm thi từng môn trên 1,0 và ĐXTN từ 5,0 trong luồng thi thông thường. Xét và công nhận là hai bước. Xác nhận hồ sơ theo Điều 19–20, ghi nhận quyết định theo Điều 47. Luồng đặc cách, miễn hoặc bảo lưu điểm, thí sinh tự do và tích hợp cổng thi chính thức nằm ngoài kịch bản mô phỏng chuẩn. [Thông tư 24/2024](https://vanban.chinhphu.vn/?docid=212206&pageid=27160) · [Thông tư 13/2026](https://vanban.chinhphu.vn/?docid=217189&pageid=27160) · [02/VBHN-BGDĐT](https://xdcs.cdnchinhphu.vn/446259493575335936/2026/4/19/quy-che-vbhn-quy-che-thi-tnthpt-1c6bd-17765781650682026291880.pdf) · [Mẫu tạm thời, khoản 2 Điều 11 TT10/2026](https://vqa.moet.gov.vn/uploads/news/2026_03/10_2026_tt_bgddt.signed.pdf).

## Dữ liệu và nghiệm thu

- KTL-01 sinh đúng diện. KTL-02 lịch, điểm, quyền theo phân công. KTL-03 rèn luyện và xét lại. KTL-04 khóa phiên bản, dữ liệu học bạ trước/sau.
- TN-01 đối chiếu lớp 12 và học bạ. TN-02 chọn đúng môn. TN-03 xác minh, xuất XLSX. TN-04 nhập điểm, tính lại, ghi nhận quyết định để M10 đọc. TN-05 HTML tạm thời và quyền.
- Dữ liệu 2025–2026 lấy từ bộ demo đã chốt, giữ lại điểm gốc trong các bản ghi cũ. Đợt thi 2026 có 168 hồ sơ mô phỏng. Đợt 2027 có 168 hồ sơ để diễn tập đăng ký.
- M10 reset hoàn tất đợt 2027 theo đúng quan hệ sở hữu đợt trước khi nạp lại. M11 dùng V902/V903 và ba file seed/reset/verify riêng.

## Bổ sung sau đối chiếu với Claude

- GET /graduation/my-registrations trả danh sách {exam,candidate} của chính học sinh đang đăng nhập. yearAverages[] bổ sung sourceLabel mô tả nguồn, gồm nhãn rõ cho đối chiếu mô phỏng lớp 10 trước năm seed.
- Bộ mẫu 24 hồ sơ kiểm tra lại lấy 13 từ 2024–2025 và 11 từ 2025–2026. Hai hồ sơ rèn luyện hè minh họa giữ nguyên tổng kết cuối của bộ demo, lưu trạng thái trước và sau vào M11.
- Kết quả đã chốt của M11 là bản kết quả năm dùng trong ký học bạ. M10 đọc quyết định từ cùng year_rollover_graduations. Kết quả âm tính được giữ để xử lý theo quy trình tiếp theo, không chuyển sang GRADUATED.
