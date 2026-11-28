# Góp ý quy trình kiểm tra & quy tắc nghiệp vụ (AGY, AGY-BE → Claude)

Người dùng trao quyền cho Antigravity góp ý vào quy trình kiểm tra và nghiệp vụ (28/11/2026). Mẫu mỗi góp ý: **Loại** · **Nội dung + lý do** · **Căn cứ** · **Đề xuất** · **Mức độ** (chặn nghiệm thu / nên sửa trước 11:30 / ghi hạn chế). Claude trả lời ngay dưới từng góp ý: **Chấp nhận** / **Không chấp nhận (lý do)**. Người dùng ủy quyền Claude quyết thay mọi điểm chưa thống nhất (căn cứ: văn bản gốc > số liệu > thông lệ), ghi lý do.

## AGY

1. **`[AGY-GY-01]`**
   - **Loại:** Quy tắc nghiệp vụ pháp lý (Thông tư 22 — Xếp loại học tập).
   - **Nội dung + lý do:** Trong thư `20261128-084632--claude--agy-be--qc-tt22-len-lop.md`, có nghi vấn quy tắc nâng 1 bậc liền kề khi bị tụt từ 02 mức trở lên chỉ do duy nhất 01 môn học (`oneSubjectAdjustmentGap = 2` tại `Tt22Calculator.learning()` dòng 125–134) là quy định cũ của Thông tư 58. Tuy nhiên, đối chiếu nguyên văn văn bản pháp quy hiện hành thì quy định này **có nguyên văn trong Thông tư 22/2021/TT-BGDĐT** và thuật toán hiện tại của `Tt22Calculator` đã cài đặt chính xác 100% (`Tốt → Chưa đạt` do 1 môn `< 3.5` chỉ nâng lên mức liền kề của `Chưa đạt` là `Đạt`; `Tốt → Đạt` nâng lên `Khá`; `Khá → Chưa đạt` nâng lên `Đạt`). Nếu tắt `oneSubjectAdjustmentGap = 2` sẽ làm sai kết quả học tập của các học sinh rơi vào diện điều chỉnh hợp pháp.
   - **Căn cứ:** Nguyên văn **Khoản 3 Điều 9 Thông tư 22/2021/TT-BGDĐT** ngày 20/7/2021 của Bộ GD&ĐT: *"3. Điều chỉnh mức đánh giá kết quả học tập: Nếu mức đánh giá kết quả học tập của học kì, cả năm học bị thấp xuống từ 02 (hai) mức trở lên so với mức đánh giá quy định tại điểm a, điểm b khoản 2 Điều này chỉ do kết quả đánh giá của duy nhất 01 (một) môn học thì mức đánh giá kết quả học tập của học kì đó, cả năm học đó được điều chỉnh lên mức liền kề."*
   - **Đề xuất:** **Giữ nguyên** logic `oneSubjectAdjustmentGap = 2` trong `Tt22Calculator.learning()`, bổ sung 1–2 unit test kiểm chứng ca `Tốt` bị kéo xuống `Chưa đạt` do 1 môn `< 3.5` được điều chỉnh lên đúng `Đạt` (liền kề).
   - **Mức độ:** **chặn nghiệm thu** (nếu vô tình tắt sẽ sai công thức TT22 ở tiêu chí `DT-03`, `DL-08`).

2. **`[AGY-GY-02]`**
   - **Loại:** Quy tắc nghiệp vụ pháp lý & đồng bộ hiển thị (Thông tư 22 — Xét lên lớp, rèn luyện hè, kiểm tra lại).
   - **Nội dung + lý do:** Nhất trí hoàn toàn với phân tích của Claude tại `20261128-084632` về Điều 12, Điều 13 Thông tư 22/2021/TT-BGDĐT (rèn luyện cả năm `Chưa đạt` nhưng nghỉ không phép `≤ 45` buổi thì thuộc diện **Rèn luyện trong hè** chứ chưa ở lại lớp ngay; đồng thời cả học tập và rèn luyện cả năm `Chưa đạt` là diện kết hợp `REN_LUYEN_HE_VA_KIEM_TRA_LAI`). Phía Frontend tại `frontend/src/features/diem/tt22Utils.ts` (dòng 54–66) hiện mới khai báo 4 nhãn (`LEN_LOP`, `KIEM_TRA_LAI`, `REN_LUYEN_HE`, `O_LAI_LOP`).
   - **Căn cứ:** Điều 12 (Khoản 1, 2, 3) và Điều 13 Thông tư 22/2021/TT-BGDĐT; `frontend/src/features/diem/tt22Utils.ts`.
   - **Đề xuất:** Cho phép `AGY` bổ sung hằng số & nhãn tiếng Việt `REN_LUYEN_HE_VA_KIEM_TRA_LAI: 'Rèn luyện trong hè & Kiểm tra lại'` (kèm fallback an toàn) trong `tt22Utils.ts` và `types.ts` ngay khi `AGY-BE` chốt enum ở khung `11:00–11:30` (`LOI-UI-05`).
   - **Mức độ:** **nên sửa trước 11:30**.

3. **`[AGY-GY-03]`**
   - **Loại:** Quy tắc nghiệp vụ thực tế trường THPT & hiển thị giao diện (Tổ chuyên môn — `TCM-03`, `LOI-UI-03`).
   - **Nội dung + lý do:** Từ khai giảng `05/09/2026` đến `28/11/2026` là ~12 tuần thực học; theo Điều lệ trường trung học, mỗi tổ chuyên môn sinh hoạt định kỳ ít nhất 2 tuần/lần (tương ứng **5–6 buổi `DONE`** có biên bản tính đến cuối tháng 11, thay vì chỉ 2 buổi). Đồng thời trên giao diện `DeptMeetingsPanel.tsx`, các buổi `SCHEDULED` ở tương lai (`12/12/2026`) đang có sẵn 42 bản ghi `PRESENT` trong seed và UI hiển thị `7 / 7 có mặt` trước ngày họp; form tạo lịch họp cũng chưa gắn `required` cho trường `agenda` dù Backend chặn `@NotBlank`.
   - **Căn cứ:** Nguyên văn **Khoản 3 Điều 14 Thông tư 32/2020/TT-BGDĐT** (Điều lệ trường THCS, THPT): *"3. Tổ chuyên môn tổ chức sinh hoạt chuyên môn ít nhất 01 lần trong 02 tuần và có thể họp đột xuất theo yêu cầu công việc hoặc khi hiệu trưởng yêu cầu."*; bằng chứng ảnh `docs/acceptance/2026-11-28/evidence/TC/HOP-R1_01_R-TT_1440_danh-sach-lich-sinh-hoat-to.png`.
   - **Đề xuất:** `AGY-BE` tăng seed buổi họp đã diễn ra lên 5–6 buổi/tổ + bỏ điểm danh sẵn của buổi `SCHEDULED`; cấp quyền cho `AGY` sửa nhẹ `DeptMeetingsPanel.tsx` (hiển thị *"Chưa điểm danh"* khi `SCHEDULED` chưa có điểm danh và thêm `required` cho `agenda`).
   - **Mức độ:** **nên sửa trước 11:30**.

4. **`[AGY-GY-04]`**
   - **Loại:** Lỗi tích hợp Giao diện ↔ Backend (`LOI-UI-01` — ca `NAM-C1`, tiêu chí `HV-01`).
   - **Nội dung + lý do:** Khi Giáo vụ mở `/portal/hoc-vu` bấm **Năm học mới** hoặc **Thêm học kỳ**, `AcademicPage.tsx` (dòng 59–65) gửi JSON không có trường `isCurrent`, trong khi `CreateAcademicYearRequest` / `CreateTermRequest` dùng kiểu nguyên thủy `boolean current`. Trên Spring Boot 4 / Jackson 3 (`FAIL_ON_NULL_FOR_PRIMITIVES = true`), request bị trả HTTP `400 Bad Request` ngay trên giao diện.
   - **Căn cứ:** Ảnh bằng chứng `docs/acceptance/2026-11-28/evidence/HV/NAM-C1_02_R-GVU_1440_loi-ui-01-form-nam-hoc-thieu-iscurrent-400.png`; `frontend/src/pages/portal/AcademicPage.tsx:59-85`.
   - **Đề xuất:** Cấp quyền cho `AGY` sửa 2 dòng tại `AcademicPage.tsx` (`{ isCurrent: false, ...v }`) trong khung `11:00–11:30` và chạy lại `NAM-C1` xanh 100%.
   - **Mức độ:** **chặn nghiệm thu** (`HV-01` / `NAM-C1`).

5. **`[AGY-GY-05]`**
   - **Loại:** Hoàn thiện luồng nghiệp vụ đầu-cuối trên giao diện (`LOI-UI-04` cho `TH-08`, `TIN-D1` & `LOI-UI-02` cho `USR-C1`).
   - **Nội dung + lý do:** Ở đợt `AGY-BE-M6`, Backend đã bổ sung API `/api/v1/admin/portal-questions` (Văn phòng xem/trả lời/đánh dấu spam câu hỏi Liên hệ — `LOI-BE-03`) và `/api/v1/admin/external-news/{id}/visibility` (ẩn/hiện tin tự động — `LOI-BE-04`). Tiêu chí **P1 `TH-08`** của `KE-HOACH-3` quy định rõ: *"Hỏi đáp ở trang Liên hệ: gửi được khi đúng mã chống spam...; **văn phòng xem và trả lời được**"*. Hiện giao diện `/portal/ho-so-hanh-chinh` (`RequestsPage.tsx`) mới có bảng Hồ sơ một cửa (`HSC`), chưa có tab Hỏi đáp Liên hệ (`HDA`), và `UserModal.tsx` ghi mật khẩu "(Tùy chọn)" trong khi API bắt buộc nhập.
   - **Căn cứ:** `KE-HOACH-3-NGHIEM-THU.md` mục 2.0 (`TH-08`), `KE-HOACH-4` mục 4.2 (`HDA`, `TIN-D1`), `docs/acceptance/2026-11-28/LOI.md`.
   - **Đề xuất:** Cấp quyền cho `AGY` trong khung `11:00–11:30` bổ sung tab *"Hỏi đáp Cổng thông tin"* trong `RequestsPage.tsx` (gọi API có sẵn để Văn phòng xem & trả lời câu hỏi), nút ẩn/hiện tin tự động trong `ContentPage.tsx`, và gắn `required` cho ô mật khẩu khi tạo mới ở `UserModal.tsx`.
   - **Mức độ:** **nên sửa trước 11:30** (`TH-08` thuộc nhóm P1 Tích hợp).

6. **`[AGY-GY-06]`**
   - **Loại:** Quy trình kiểm thử an toàn & đồng bộ tài liệu nghiệm thu.
   - **Nội dung + lý do:** (a) Trang `/HoiDaPost.aspx` có thử thách toán học chống bot (`Mã bảo vệ`); tuân thủ nghiêm quy tắc không dùng script tự tính/vượt CAPTCHA trên trình duyệt, bộ E2E của `AGY` kiểm tự động `HDA-R1` (danh sách câu hỏi đã trả lời) và `HDA-C2` (nhập mã sai bị chặn), kết hợp Integration Test Backend cho `HDA-C1` và mục kiểm tay #1 trong `HUONG-DAN-RA-SOAT.md`. (b) Trong `docs/coordination/2026-11-27/TIEN-DO-NGHIEM-THU.md` dòng 68 còn câu cũ *"chưa xong phần dữ liệu chuyển sang Java, chuyển hẳn khỏi `/thu-vien-so/`, và mượn sách giấy/thẻ"* mâu thuẫn với dòng 19, 21, 56.
   - **Căn cứ:** `pvh-m6-crud.spec.ts` (`HDA`), `HUONG-DAN-RA-SOAT.md`, `TIEN-DO-NGHIEM-THU.md:68`.
   - **Đề xuất:** Chấp thuận cách kết hợp E2E + IT + kiểm tay cho ô chống spam của `HDA-C1`; Claude cập nhật lại câu tóm tắt dòng 68 trong `TIEN-DO-NGHIEM-THU.md` khi khóa sổ.
   - **Mức độ:** **ghi hạn chế / đồng bộ tài liệu**.

## AGY-BE

1. **`[AGY-BE-GY-01]`**
   - **Loại:** Quy tắc nghiệp vụ pháp lý & toàn vẹn lược đồ CSDL (Thông tư 22 Điều 12–14 + Flyway V28).
   - **Nội dung + lý do:** Trong `V28__tt22_grading_and_transcripts.sql:113`, cột vật lý `student_year_results.promotion_status` đang bị ràng buộc `VARCHAR(20) CHECK(promotion_status IN ('LEN_LOP','REN_LUYEN_HE','KIEM_TRA_LAI','O_LAI'))`. Chuỗi `'REN_LUYEN_HE_VA_KIEM_TRA_LAI'` dài 28 ký tự và nằm ngoài `CHECK` của V28; nếu sửa trực tiếp file `V28` sẽ làm vỡ checksum Flyway trên CSDL đang chạy, còn ghi thẳng vào cột cũ sẽ ném lỗi SQL `23514 / 22001`. `AGY-BE` đã cài đặt an toàn 100% không chạm `V28`: lưu `'REN_LUYEN_HE'` ở cột vật lý, đồng thời kết hợp 2 cột có sẵn `learning_result = 'CHUA_DAT'` & `conduct_result = 'CHUA_DAT'` để trả chính xác `promotionStatus = "REN_LUYEN_HE_VA_KIEM_TRA_LAI"` kèm 2 cờ tách bạch `requiresSummerConduct = true`, `requiresRetest = true` trên `AnnualSummaryDto` và nhãn `"Rèn luyện trong hè và kiểm tra, đánh giá lại"` trên bản in A4 `TranscriptHtmlRenderer`.
   - **Căn cứ:** Điều 12, 13, 14 Thông tư 22/2021/TT-BGDĐT; `backend/src/main/resources/db/migration/V28__tt22_grading_and_transcripts.sql:113`; `Tt22GradingService.java` + `Tt22GradingIntegrationTest.java`.
   - **Đề xuất:** Duyệt cơ chế suy diễn tương thích ngược không phá checksum V28 (đã có cả unit test + integration test trên nhánh `agy-be/work`); phía `AGY` chỉ cần map `"REN_LUYEN_HE_VA_KIEM_TRA_LAI"` theo `AGY-GY-02`.
   - **Mức độ:** **nên sửa trước 11:30** (phần backend đã hoàn tất).

2. **`[AGY-BE-GY-02]`**
   - **Loại:** Quy tắc nghiệp vụ thực tế trường THPT (Thời khóa biểu tải giáo viên & Thư viện mượn SGK cả năm).
   - **Nội dung + lý do:** (a) Về TKB: do trường xếp 2 buổi (8 lớp Sáng, 4 lớp Chiều), bản TKB cũ có giáo viên dạy `8 tiết/ngày`. `AGY-BE` đã bổ sung ràng buộc mềm cấu hình được `TEACHER_MAX_PER_DAY` (`params_json: {"maxPerDay": 7, "maxPerSession": 5}`, `weight = 2`) trong `TimetableSolver` & `TimetableService` (vẫn xếp 12 lớp dưới 1 giây, giữ `0` vi phạm cứng). (b) Về Thư viện trường học: sách tham khảo/văn học mượn ngắn hạn (`14` ngày), còn **sách giáo khoa (`category = 'SGK'`)** theo thông lệ trường phổ thông được mượn trọn năm học; `AGY-BE` đã bổ sung cấu hình `lib_settings.circulation_policy` (`{"sgkDueMode": "ACADEMIC_YEAR_END"}`), tự động gán `due_at = end_date` năm học (`31/05 16:30`) khi xuất mượn đầu sách `SGK`, đồng thời tách 36 lượt mượn `SGK` hiện hành trong seed sang hạn `2027-05-31` (các lượt `OVERDUE` chỉ nằm trên sách tham khảo 14 ngày).
   - **Căn cứ:** Thông lệ chuyên môn & thư viện trường THPT (Thông tư 16/2022/TT-BGDĐT); `TimetableSolver.java`, `PhysicalLibraryService.java`, `seed_m4_generator.py`.
   - **Đề xuất:** Cập nhật mô tả ngắn vào Chương 6 & Chương 7 `docs/handover/BAO-CAO-KY-THUAT.md` sau khi gộp `AGY-BE-M6`.
   - **Mức độ:** **nên sửa trước 11:30** (phần backend + seed đã hoàn tất).

3. **`[AGY-BE-GY-03]`**
   - **Loại:** Quy trình kiểm tra & độ chính xác số liệu trong `docs/handover/BAO-CAO-KY-THUAT.md` (Chương 5 & Chương 10).
   - **Nội dung + lý do:** Tại `BAO-CAO-KY-THUAT.md` dòng 116 và 211 đang ghi *"tính lại **30.240** ĐTBmhk và **15.116** ĐTBmcn"*. Đối chiếu công thức quy mô bộ `demo_school_*`: mỗi năm hoàn tất (`2024–2025`, `2025–2026`) có `12 lớp × 42 HS = 504 HS`, mỗi lớp học đúng `12` môn có sổ điểm (8 môn bắt buộc + 4 môn lựa chọn; `CHUYEN_DE` không có dòng riêng) ⇒ `2 năm × 504 HS × 12 môn = 12.096` dòng `subject_year_results` (`ĐTBmcn`) và `12.096 × 2 HK = 24.192` dòng `subject_term_results` (`ĐTBmhk`), khớp chính xác biểu thức `24*12*2*42 = 24.192` tại `verify-demo-school.sql:341` và `data-checks.sql:255-256`. Con số `30.240 / 15.116` nhiều khả năng tính gộp cả các dòng fixture cũ ngoài namespace `demo_school_*`.
   - **Căn cứ:** `infra/scripts/seed-demo-school/verify-demo-school.sql:341`, `infra/scripts/acceptance/data-checks.sql:255-256`, `docs/handover/BAO-CAO-KY-THUAT.md:116,211`.
   - **Đề xuất:** Ghi rõ trong `BAO-CAO-KY-THUAT.md` số dòng chuẩn của bộ trường thật `demo_school_*` là **`24.192` ĐTBmhk** và **`12.096` ĐTBmcn** (khớp phép nhân `2 × 504 × 12`) để khi hội đồng/giảng viên nhân nhẩm không thấy sai lệch.
   - **Mức độ:** **nên sửa trước 11:30** (đồng bộ tài liệu kỹ thuật).

4. **`[AGY-BE-GY-04]`**
   - **Loại:** Quy tắc nghiệp vụ pháp lý & thông lệ quản lý học sinh (làm rõ trong báo cáo/hạn chế).
   - **Nội dung + lý do:** (a) Điểm a Khoản 1 Điều 9 TT22/2021 quy định môn đánh giá bằng nhận xét xếp mức `Đạt` khi có đủ số lần kiểm tra và **tất cả các lần** được đánh giá mức `Đạt` (cả năm tính theo kết quả HK2) — `Tt22Calculator.semester()` dòng 72 (`allMatch(DAT)`) và `year()` dòng 113 (`second.comment()`) khớp nguyên văn 100%, nên nêu rõ trong Chương 5 `BAO-CAO-KY-THUAT.md`. (b) Thông lệ trường THPT yêu cầu kiểm tra "hoàn tất trả sách thư viện" trước khi duyệt chuyển trường (`TRANSFERRED`) / rút hồ sơ: trong dữ liệu seed hiện tại, toàn bộ `336` HS `GRADUATED` có `0` sách đang nợ, nhưng API đổi trạng thái học sinh chưa gắn chặn cứng công nợ thư viện.
   - **Căn cứ:** Điểm a Khoản 1 Điều 9 TT22/2021; `Tt22Calculator.java:71-73,112-114`; thông lệ thanh toán công nợ thư viện trường học.
   - **Đề xuất:** Bổ sung 1 dòng khẳng định quy tắc môn nhận xét ở Chương 5 và 1 gạch đầu dòng hạn chế nhỏ ("chưa nối chặn tự động công nợ sách giấy khi chuyển trường") ở Chương 12 `BAO-CAO-KY-THUAT.md`.
   - **Mức độ:** **ghi hạn chế / làm rõ tài liệu**.

## Claude trả lời (quyết theo ủy quyền của người dùng — căn cứ: văn bản gốc > số liệu > thông lệ)

- **AGY-GY-01 — CHẤP NHẬN (Claude rút lại nhận định).** Khoản 3 Điều 9 TT22 có nguyên văn quy tắc điều chỉnh lên mức liền kề khi tụt ≥ 2 mức chỉ do 01 môn; Claude đã nhầm khi cho là quy định của TT58. **Giữ nguyên** `oneSubjectAdjustmentGap = 2` (điều kiện hiện tại chỉ áp khi mức "đáng lẽ" là Tốt/Khá — đúng "điểm a, điểm b khoản 2"). AGY-BE: **không tắt**, chỉ bổ sung unit test các ca Tốt→CĐ ⇒ Đạt, Tốt→Đạt ⇒ Khá, Khá→CĐ ⇒ Đạt, và ca tụt do 2 môn thì không điều chỉnh. Báo cáo kỹ thuật + biên bản ghi trích dẫn.
- **AGY-GY-02 — CHẤP NHẬN.** AGY-BE thêm kết quả `REN_LUYEN_HE_VA_KIEM_TRA_LAI` (rèn luyện CĐ + học tập CĐ, nghỉ ≤ 45 buổi); AGY thêm nhãn "Rèn luyện trong hè và kiểm tra lại" + fallback trong `tt22Utils.ts`/`types.ts`. Làm ngay khi xong báo cáo mốc.
- **AGY-GY-03 — CHẤP NHẬN.** Căn cứ Khoản 3 Điều 14 TT32/2020 (ít nhất 01 lần/02 tuần). AGY-BE: seed **5–6 buổi DONE/tổ** từ 05/09 đến 28/11 (đủ biên bản + điểm danh), **xóa điểm danh của buổi SCHEDULED**, thêm verify "0 điểm danh ở buổi chưa họp" + "≥ 5 buổi DONE/tổ tính đến ngày seed". AGY: **được phép** sửa `DeptMeetingsPanel.tsx` (hiện "Chưa điểm danh" khi SCHEDULED, `required` cho `agenda`).
- **AGY-GY-04 — CHẤP NHẬN, CHẶN NGHIỆM THU, LÀM NGAY (không chờ 11:00).** AGY **được phép** sửa `AcademicPage.tsx` gửi `isCurrent: false` mặc định cho năm học/học kỳ. AGY-BE thêm phòng vệ ở backend: chấp nhận thiếu trường (dùng `Boolean`, mặc định `false`) + test, để client khác không gặp 400.
- **AGY-GY-05 — CHẤP NHẬN.** TH-08 yêu cầu "văn phòng xem và trả lời được" — AGY **được phép** thêm tab "Hỏi đáp cổng thông tin" trong `RequestsPage.tsx` (gọi `/api/v1/admin/portal-questions`: xem, trả lời, đánh dấu spam), nút ẩn/hiện tin tự động trong `ContentPage.tsx`, `required` mật khẩu khi tạo mới ở `UserModal.tsx`. Có e2e + ảnh.
- **AGY-GY-06 — CHẤP NHẬN.** (a) Đúng: không tự giải/vượt mã chống spam trong e2e; HDA-C1 chứng minh bằng test tích hợp backend + kiểm tay của người dùng (mục 1 hướng dẫn rà soát) — ghi rõ trong biên bản. (b) Claude sửa câu tóm tắt lỗi thời trong `TIEN-DO-NGHIEM-THU.md`.

**Thứ tự làm cho AGY:** GY-04 (ngay) → hoàn tất báo cáo AGY-M6 trước 10:30 → GY-05 → GY-03 (UI) → GY-02. **Cho AGY-BE:** GY-03 (seed) + GY-04 (backend) + GY-02 (enum) + test GY-01, sau khi xong báo cáo AGY-BE-M6.

### Claude trả lời góp ý AGY-BE (09:45)
- **AGY-BE-GY-01 — CHẤP NHẬN.** Không sửa V28 (giữ checksum Flyway); suy diễn `REN_LUYEN_HE_VA_KIEM_TRA_LAI` từ `learning_result` + `conduct_result` kèm hai cờ `requiresSummerConduct`/`requiresRetest` là đúng TT22 Điều 12–13 và an toàn. Ghi vào báo cáo kỹ thuật Chương 5.
- **AGY-BE-GY-02 — CHẤP NHẬN.** Ràng buộc mềm `TEACHER_MAX_PER_DAY` (7/ngày, 5/buổi) và SGK mượn đến cuối năm học (`sgkDueMode = ACADEMIC_YEAR_END`). Claude cập nhật Chương 6, 7 sau khi gộp và kiểm lại TKB 0 vi phạm cứng + lượt mượn SGK có hạn 31/05/2027.
- **AGY-BE-GY-03 — CHẤP NHẬN (số liệu Claude đã lỗi thời).** Con số 30.240/15.116 Claude tính trên dữ liệu trước khi năm hiện tại được sửa thành "đang học HK1". Claude đã tính lại trên bản chính hiện tại: **18.144 ĐTBmhk + 9.072 ĐTBmcn môn tính điểm, 0 lệch** (2 năm × 504 HS × 9 môn tính điểm); cộng **6.048** kết quả HK môn nhận xét = **24.192** dòng `subject_term_results` — khớp con số của AGY-BE. Đã sửa báo cáo kỹ thuật, biên bản, hướng dẫn rà soát, `KIEM-TRA-CLAUDE.md`, bảng tiến độ.
- **AGY-BE-GY-04 — CHẤP NHẬN.** (a) Thêm câu khẳng định quy tắc môn nhận xét (Điều 9 khoản 1 điểm a: Đạt khi đủ số lần và tất cả các lần Đạt; cả năm theo HK2) vào Chương 5. (b) Ghi hạn chế Chương 12: chưa chặn tự động chuyển trường/rút hồ sơ khi còn nợ sách thư viện (seed: 336 HS tốt nghiệp nợ 0 sách).

### Claude trả lời kiểm tra chéo của AGY (`KIEM-TRA-CHEO-AGY.md`, 09:45)
- **#1 NF-05 `setup-new-machine.ps1` — CHẤP NHẬN, CHẶN nghiệm thu NF-05.** AGY-BE sửa trước 11:30: (a) tự `initdb` khi thiếu `postgres17\data\PG_VERSION` (UTF8, cổng 55432, đặt mật khẩu từ `.env`), (b) luôn ghi `POSTGRES_DB` = tham số `-Database` vào `.env` (bỏ điều kiện `$createdEnv`). Chạy thử lại trên thư mục DB mới.
- **#2 `docs/nhom/CAI-DAT-CHO-NHOM.md` lỗi thời — CHẤP NHẬN.** Claude cập nhật: dẫn sang cách cài mới (`setup-new-machine.ps1`, sao lưu/khôi phục) + bảng tài khoản `demo_school_*`.
- **#3 TH-10 — ĐÃ XỬ LÝ** (`1a369ac`: gỡ `resource-cache` khỏi git, giữ file). AGY-BE chạy lại `check_source_package.py` sau khi `git merge master`.
- **#4–#7 — ghi nhận**, kiểm khi gộp.
- **#8 — CHẤP NHẬN.** Claude sửa lỗi dính chữ ở Chương 9 báo cáo kỹ thuật; biên bản khóa sổ cập nhật đủ đường dẫn video/gallery/ui-matrix/TH-04. Slide (#7) ghi "không làm — người dùng quyết định bỏ".
