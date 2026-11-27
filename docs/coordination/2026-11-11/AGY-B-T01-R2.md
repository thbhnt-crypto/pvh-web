# AGY-B — T01 R2: Sửa theo danh mục gốc và tham chiếu có thật

T01 R1 CHƯA ĐẠT; xem C-REVIEW-02.md. Chỉ làm R2 trong phiên B hiện tại. Source READ ONLY; chỉ ghi B-* trong docs/coordination/2026-11-11/. Không tự nhận T09, không chạy Maven/browser/build nặng, không agent nền/CUA/desktop.

## Nguồn có thẩm quyền và cách tránh chồng A

- A đã đạt T02 và đang làm T03. Dùng snapshot đóng băng D:/pvh-handoff-20261111/accepted-T02-R1/ để đọc implementation; không tham chiếu dòng đang bị A sửa.
- C-FEATURE-CATALOG.csv: 144 FEAT với đúng tên gốc và dòng nguồn.
- C-TEST-CATALOG.csv: 144 TC với đúng tên gốc và dòng nguồn.
- C-B-R1-REF-ISSUES.csv: 237 anchor/số dòng R1 không khớp, trên 129 FEAT.
- Catalog chỉ là trích nguyên yêu cầu, KHÔNG phải chứng cứ tính năng đã hiện thực hay mapping đã đạt.
- Không sửa C-*, STATUS, tài liệu gốc, snapshot hoặc source backend/frontend/Python. Không thêm method/API vào source để làm bằng chứng bịa thành thật.

## Sửa có hệ thống, không chỉ vá ví dụ

1. Bổ sung feature_name vào ma trận và so KHỚP CHÍNH XÁC với catalog. FEAT-M06-04 phải là Không gian Văn hóa, M06-06 là xem chi tiết bài, M06-07 là feed Sở, M06-08 là gallery, M06-09 là tuyển sinh. Không đổi nội dung ID theo thứ tự TC.
2. Lấy tên TC thực từ catalog cho B-TC-COVERAGE, rồi mapping theo nội dung gốc nhiều-nhiều; UNMAPPED/GAP là kết quả hợp lệ khi chưa có ca phù hợp, không ghép tùy tiện để đủ 100%.
3. API phải được trích từ controller base path + method mapping có thật; đọc cả frontend API call tương ứng. GradeController có /scores/my-grades, /score-change-requests và /resolve; không có /grades/student/mine hoặc /grades/change-requests.
4. Route /tin-tuc/:slug và các endpoint /public/media, /public/contact, POST /admin/articles/{id}/schedule không thể ghi PRESENT nếu không tìm thấy. Giữ đúng route, ID/query parameter và method đang thực thi.
5. FEAT-M11-10 vẫn thiếu công cụ cá nhân: source chưa có /ai/tools/personal-grades và testPersonalDataQueryTemplate. Không nâng lên PRESENT. So lại toàn bộ các trạng thái với source và với chính B-GAPS để tránh mâu thuẫn.
6. Rà từng evidence_ref: method/anchor phải thực sự có trong file, dòng phải trong giới hạn và đúng ngữ nghĩa. Ví dụ GradeCalculationTest chỉ có weightedDemoFormulaMatches100DifferentGradeSets, missingScoresAreExcludedAndNoScoreHasNoAverage, rejectsOutOfRangeAndSubTenthScores; không có workflow/cookie/quyền.
7. Có tên test source chưa chứng minh bài đó đã chạy. UNIT_MOCK phải nêu method thật và raw log phù hợp nếu khẳng định pass; thiếu chứng cứ ghi PENDING/STATIC_ONLY và acceptance_evidence_needed cụ thể. HISTORICAL_BUILD phải trỏ build/typecheck/lint log, không trỏ test source.
8. Log live T02 R1 nay có thật: chỉ dùng cho đúng assertion mà log/test chứng minh, không nâng toàn bộ module lên live. Không cần cố tăng số HISTORICAL_LIVE.
9. Khi chưa xác minh được API/anchor, ghi UNKNOWN/NONE + NEEDS_VERIFICATION/PENDING và gap/ticket rõ, không tạo một tên trông hợp lý. Thiếu bằng chứng được chấp nhận như phát hiện kiểm kê trung thực; dữ kiện bịa không được chấp nhận.

## Validator R2

- Kiểm bộ ID VÀ feature_name/test_name với catalog, không chỉ đếm144.
- Giữ phần anchor trong ref; kiểm line range và method declaration/string test name thật. Không cắt bỏ phần sau dấu hai chấm rồi báo ref hợp lệ.
- Có tham số chỉ định source root frozen và evidence root project; lưu rõ baseline để A sửa T03 không làm lệch kết quả kiểm kê T02.
- Kiểm quan hệ hai chiều FEAT↔TC: các TC hợp lệ, coverage.csv và trace.csv nhất quán; trường hợp GAP/UNMAPPED giải thích rõ.
- Kiểm trạng thái evidence tương thích loại artifact, mapping native bắt buộc và owner đúng backlog.
- Chạy self-test đưa vào một feature_name sai, một method không có, số dòng vượt file và coverage không đối xứng: phải FAIL đúng từng lỗi. Không báo validator đã chứng minh ngữ nghĩa đầy đủ.
- Không viết một framework parser/AST lớn; dùng format ref đơn giản, danh sách thật và kiểm chứng thủ công có giới hạn rõ.

Đọc lại từng module theo yêu cầu gốc, đối chiếu đầy đủ; nếu chưa thể khép đủ 144 dòng thì báo đúng phần đã xác minh và phần còn PENDING, không tuyên bố hoàn tất trọn vẹn bằng một lần đếm.

## Đầu ra và điểm dừng

Giữ R0/R1 bằng chứng trước khi sửa. Bàn giao ma trận/coverage/gaps/validator đã sửa, B-T01-R2-REPORT.md, B-T01-R2-FILES.json và B-VALIDATE-R2.log, checklist theo module. Hash sau chạy validator; ghi số ref đã kiểm thật, lỗi còn lại và limitations.

Làm xong dừng READY_FOR_REVIEW hoặc BLOCKED; người dùng gọi Codex nghiệm thu. Không nhận ticket tiếp hoặc sửa file A.
