# AGY-B — T01 R1: Sửa truy vết chức năng và mức bằng chứng

Codex đã nghiệm thu lượt 1: CHƯA ĐẠT. Đọc C-REVIEW-01.md phần B. Chỉ sửa T01, chưa chuyển T09/T17/T32. Giữ source READ ONLY; chỉ ghi B-* trong docs/coordination/2026-11-11/. A đang sở hữu nền PG/backend/scripts.

Không agent/CLI worker mới, CUA, desktop, build/browser/Maven nặng hoặc sửa source. Dùng snapshot baseline để đối chiếu trạng thái trước sửa của A; routing và nghiệp vụ không thuộc A có thể đọc bản hiện hành.

## Bắt buộc sửa

1. So khớp NỘI DUNG từng FEAT với NỘI DUNG TC. 144 dòng cùng hậu tố hiện tại không phải truy vết đúng. Các ví dụ FEAT-M05-04→TC-M05-05, FEAT-M05-05→TC-M05-06 và M06 trong review phải sửa, nhưng cần rà cả 144 dòng.
2. Điều chỉnh tiêu chí được Codex chấp thuận: hai danh mục gốc có 144 FEAT và 144 TC, không ép mỗi FEAT đúng một TC, không ép TC duy nhất trên mỗi dòng. test_id được liệt kê nhiều TC bằng dấu chấm phẩy; một TC có thể phủ nhiều FEAT. Không có TC phù hợp thì ghi GAP_TEST_MISSING và đề xuất case riêng, không tự bịa ID đã có.
3. Lập danh sách coverage của toàn bộ 144 TC gốc trong B-TC-COVERAGE.csv: TC đã được map vào FEAT nào, hoặc UNMAPPED với lý do. Không che thiếu coverage bằng cách ghép số.
4. Đối chiếu đường dẫn UI với frontend/src/App.tsx, component/function thực; API với controller base path + method mapping; schema với migration/entity. Route con giả như /portal/grades, /portal/content, /portal/student/practice-quiz phải thay bằng path thật và tên tab/function. Không ghi PracticeQuizPage/LuckyWheelPage/AiAssistantModal/TeacherPortalPage nếu không có file.
5. AdministrativeController thật dùng /api/v1/public/admin-requests. Không tồn tại mô hình /public/administrative-requests/track và /public/feedback như CSV đang ghi. Phải khảo sát implementation thật, không chuyển tên từ prototype.
6. Rà từng evidence_state: browser transport fixture là UNIT_MOCK, build/lint là HISTORICAL_BUILD, chỉ đọc source là STATIC_ONLY; live chỉ khi có log/ca chạy backend+DB thật đúng chức năng. Thiếu chứng cứ ghi PENDING, không lấy chữ Real của prototype làm live mới.
7. Thêm source_refs, evidence_refs, mapping_note vào CSV hoặc bảng phụ liên kết feature_id. Mỗi dòng có đường dẫn và anchor/dòng/function kiểm chứng được; muốn ghi UNIT_MOCK thì trỏ test/method thật, muốn ghi HISTORICAL_BUILD/LIVE thì trỏ raw log phù hợp. Không suy mọi chức năng trong module đã test chỉ vì có một test file.
8. Sửa GAP-01: chuyển trạng thái đã nằm trong EnrollmentInput/enrollStudent và modal Xếp/chuyển lớp với enum TRANSFERRED/GRADUATED/DROPPED. Phân biệt thiếu nút xóa riêng với thiếu hành vi. Không kiến nghị TRANSFERRED_OUT hoặc API trùng.
9. Sửa GAP-03: DELETE alias nhận body, frontend dùng PUT withdraw; chưa có bằng chứng client/proxy lỗi 400. Không kết luận vi phạm chuẩn hay bắt buộc đổi API từ quan sát này. Các vấn đề khác cũng phân biệt đã chứng minh và nghi vấn.
10. Không lấy 129 PRESENT hoặc 30 HISTORICAL_LIVE hiện tại làm tiến độ đã nghiệm thu. Cập nhật thống kê sau sửa.

## Validator và bằng chứng

Sửa B-VALIDATE.py: so bộ FEAT với nguồn gốc, bộ TC với TEST-PLAN, hỗ trợ mapping nhiều-nhiều/GAP, kiểm đường dẫn source/evidence tồn tại và owner ticket có trong backlog; native mapping bắt buộc thiếu phải FAIL, không chỉ warning. Không tuyên bố validator tự kiểm đúng toàn bộ ngữ nghĩa; có checklist đối chiếu thủ công theo module.

Tự chạy validator nhẹ, thêm các ca input lỗi đơn giản chứng minh validator chặn ID/refs/evidence thiếu hoặc sai; đây là test artifact, không là E2E sản phẩm. Không dùng validator chỉ đếm để kết luận nội dung hợp lệ 100%.

Giữ bản R0 của CSV/report/log/hash trước khi sửa; cập nhật B-FEATURE-TRACE.csv, B-GAPS.md và validator. Bàn giao B-T01-R1-REPORT.md, B-T01-R1-FILES.json, B-VALIDATE-R1.log cùng coverage và checklist, hash file sau chạy.

Làm xong dừng READY_FOR_REVIEW hoặc BLOCKED. Không tự chuyển ticket, không sửa nguồn dù phát hiện lỗi; người dùng gọi Codex nghiệm thu.
