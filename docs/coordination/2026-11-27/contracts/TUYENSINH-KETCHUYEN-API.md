# API tuyển sinh lớp 10 và kết chuyển năm học

Mốc CODEX-M10 · Backend Codex · Giao diện AGY  
Căn cứ KH6 mục 1.1, 1.2, 3–5 và hợp đồng M7.

## Quy ước

Tiền tố `/api/v1`. JSON thành công dùng `{data: ...}`, lỗi dùng ProblemDetail tiếng Việt, mã lỗi trong `code`. ID là số nguyên, ngày ISO 8601, thời điểm ISO 8601 có múi giờ. Mốc nghiệp vụ theo `Asia/Ho_Chi_Minh`. POST/PUT/DELETE dùng cookie phiên và `X-XSRF-TOKEN`; ba thao tác công khai chỉ cần CSRF và mã tra cứu. Dữ liệu hồ sơ, mã tra cứu và tệp xuất cá nhân dùng `Cache-Control: no-store`. Giáo vụ và BGH cần quyền toàn trường. GVCN chỉ nhận lớp được phân công sau hoàn tất; tài khoản quản trị kỹ thuật không có quyền nghiệp vụ.

## Tuyển sinh nội bộ

Toàn bộ đường dẫn trong bảng tính từ `/admission`.

| Method và đường dẫn | Quyền | Request / data trả về |
|---|---|---|
| GET `/campaigns` | Giáo vụ, BGH | Danh sách đợt |
| POST `/campaigns` | Giáo vụ, BGH | `{academicYearId, intakeYear, quota, plannedClasses, enrollmentDeadline, choiceDeadline, demo, offers:[{combinationCode,quota,specializationCodes:[]}], diversifyFeederSchools}`. `academicYearId` có thể để trống tới lúc hoàn tất. Trả đợt mới |
| GET `/campaigns/{id}` | Giáo vụ, BGH | Đợt, chỉ tiêu và tổng số theo trạng thái, số chỗ còn theo tổ hợp |
| DELETE `/campaigns/{id}` | Giáo vụ, BGH | Xóa đợt mô phỏng trước hoàn tất. Trả `{deleted:true}` |
| GET `/campaigns/{id}/applications` | Giáo vụ, BGH | Danh sách hồ sơ, gồm trạng thái, checklist, lựa chọn và phân lớp. Query tùy chọn `status` |
| GET `/campaigns/{id}/import/template?sample=false` | Giáo vụ, BGH | .xlsx rỗng hoặc mẫu giả lập với `sample=true` cho đợt demo 2027 |
| POST `/campaigns/{id}/import/preview` | Giáo vụ, BGH | Multipart `file` .xlsx ≤ 5 MB. Trả `{previewToken,valid,canImport,totalRows,validRowCount,errorRowCount,fileErrors,rows:[{rowNumber,applicationCode,examNumber,fullName,valid,errors}]}` |
| POST `/campaigns/{id}/import/confirm` | Giáo vụ, BGH | Multipart cùng `file` + `previewToken`. Trả `{inserted,duplicates}` |
| POST `/campaigns/{id}/sync` | Giáo vụ, BGH | Đồng bộ AdmissionSource API đã cấu hình. Trả `{inserted,duplicates}` |
| GET `/campaigns/{id}/sync-logs` | Giáo vụ, BGH | `[{id,source,status,inserted,duplicates,message,createdAt}]` |
| POST `/campaigns/{id}/lookup-notifications` | Giáo vụ, BGH | Đưa thông báo mã tra cứu cho hồ sơ trúng tuyển đủ địa chỉ giả lập vào hàng đợi, trả `{queued}` |
| PUT `/campaigns/{id}/applications/{applicationId}/enrollment` | Giáo vụ, BGH | `{status,reason,checklist:{transcript,birthCertificate,graduationCertificate,photo}}`, trả hồ sơ. Xác nhận ý định và nhận hồ sơ giấy là hai việc khác nhau. Đủ giấy tờ mới chuyển `DA_NHAP_HOC` |
| POST `/campaigns/{id}/close-enrollment` | Giáo vụ, BGH | Sau hạn, đánh dấu hồ sơ chưa xác nhận `KHONG_NHAP_HOC`, ghi lý do; trả `{updated}` |
| PUT `/campaigns/{id}/applications/{applicationId}/choices` | Giáo vụ, BGH | `{firstChoice,secondChoice,specializationCode}`, trả hồ sơ |
| PUT `/campaigns/{id}/applications/{applicationId}/placement-constraints` | Giáo vụ, BGH | `{fixedClassName,togetherGroup,notes}`. Ràng buộc bất khả thi trả lỗi cụ thể |
| GET `/campaigns/{id}/placement` | Giáo vụ, BGH | Bản xếp lớp hiện tại cùng trạng thái duyệt, có thể rỗng |
| POST `/campaigns/{id}/placement/preview` | Giáo vụ, BGH | Sinh bản nháp từ nguyện vọng, chỉ tiêu, điểm và ràng buộc; trả `{version,status,classes,unassigned}` |
| PUT `/campaigns/{id}/placement` | Giáo vụ, BGH | `{version,moves:[{applicationId,className}],homerooms:[{className,teacherId}]}`; sửa cả nhóm trong một lần giao dịch |
| POST `/campaigns/{id}/placement/approve` | BGH | `{version}`. Duyệt phiên bản sau khi kiểm đủ HS, tổ hợp, chỉ tiêu, chênh sĩ số ≤ 2 và tối đa 45 học sinh/lớp |
| POST `/campaigns/{id}/complete` | Giáo vụ, BGH | `{version}`. Trả `{createdStudents,createdEnrollments,guardianInvites}`. Tạo lớp/Hồ sơ/tài khoản/ghi danh/lựa chọn môn và thư mời đăng ký PH theo luồng hiện có. Gửi lại đúng phiên bản trả kết quả lần trước |
| GET `/campaigns/{id}/classes/export?format=xlsx` | Giáo vụ, BGH | Danh sách sau hoàn tất (.xlsx hoặc HTML in với `format=print`; `format=cards` cho thẻ HS) |
| GET `/my-classes` | GVCN | Lớp đã công bố của chính GVCN kèm danh sách HS tối thiểu |

Đợt: `id,academicYearId,intakeYear,quota,plannedClasses,enrollmentDeadline,choiceDeadline,demo,status,offers,counts`. Trạng thái đợt `OPEN,PLACEMENT,APPROVED,COMPLETED`. Hồ sơ: `id,applicationCode,examNumber,fullName,birthDate,gender,ethnicity,middleSchool,mathScore,literatureScore,languageScore,totalScore,winningPreference,guardianPhone,guardianEmail,status,reason,checklist,confirmedAt,firstChoice,secondChoice,specializationCode,assignedCombination,className,studentId`. Trạng thái hồ sơ `TRUNG_TUYEN,DA_NHAP_HOC,KHONG_NHAP_HOC`. Trạng thái bản xếp lớp `DRAFT,APPROVED,COMPLETED`; `classes[]` gồm `className,combinationCode,teacherId,size,maleCount,femaleCount,averageScore,applicationIds`; `unassigned[]` gồm `applicationId,reason`.

Quy tắc xét tổ hợp mặc định: điểm tổng giảm dần, hòa điểm theo mã hồ sơ, xét NV1 rồi NV2. Tổ hợp hết chỗ ở cả hai NV xuất hiện trong danh sách cần xử lý, giáo vụ trao đổi và cập nhật lựa chọn trước duyệt. Mỗi lớp chỉ có một tổ hợp, sĩ số chênh tối đa 2 khi duyệt, phân bổ giới tính và điểm làm mục tiêu cân bằng. Các thay đổi hồ sơ/ưu tiên sau khi sinh nháp làm bản nháp cũ hết hiệu lực. Điều chỉnh và duyệt dùng phiên bản để báo `STALE_VERSION`. Quy tắc điểm, cân bằng và hạn theo thông lệ, cần trường xác nhận.

Excel gồm hàng tiêu đề `Mã hồ sơ | SBD | Họ tên | Ngày sinh | Giới tính | Dân tộc | Trường THCS | Toán | Văn | Ngoại ngữ | Tổng điểm | Nguyện vọng | SĐT PH | Email PH`. Ô ngày là ngày Excel hoặc `yyyy-MM-dd` / `dd/MM/yyyy`. M7 quy định SHA-256 gắn nội dung và đợt, trả `PREVIEW_MISMATCH` 400 và `IMPORT_VALIDATION_FAILED` 422. File trùng mã/SBD trong cùng tệp hoặc xung đột dữ liệu bị báo theo dòng. Đồng bộ lặp lại cùng hồ sơ đếm `duplicates`, không tạo thêm. File và API qua cùng bộ chuẩn hóa.

## Xác nhận công khai và K1/K2

| Method và đường dẫn | Request / data trả về |
|---|---|
| POST `/public/admission/lookup` | `{lookupCode}`. Chỉ trả `{status,confirmed,canConfirm,canChoose,enrollmentDeadline,choiceDeadline,offers}`, không họ tên/SBD |
| POST `/public/admission/confirm` | `{lookupCode}`; ghi nhận ý định nhập học; trả cùng trạng thái công khai |
| POST `/public/admission/choices` | `{lookupCode,firstChoice,secondChoice,specializationCode}`; trả cùng trạng thái công khai |
| GET `/public/admission/news?year=2026&type=CUTOFF` | `[{id,type,year,title,summary,sourceName,sourceUrl,publishedAt,fetchedAt}]`; cả hai bộ lọc tùy chọn; loại `ANNOUNCEMENT,SCHEDULE,QUOTA,CUTOFF` |
| POST `/admission/news/sync` | Giáo vụ/BGH. Kích hoạt cùng bộ làm mới định kỳ, trả kết quả theo nguồn |

CSRF lấy bằng `GET /auth/csrf`. Mã sai → 404, hết hạn → 409; giới hạn thử mã và không đưa mã vào URL. K1 dùng các mục công bố chung của Sở, cache DB và giữ bản lưu khi nguồn lỗi. K2 cấu hình `ADMISSION_SOURCE_URL` / `ADMISSION_SOURCE_KEY`. Bỏ trống địa chỉ thì tắt. Khi bật `ADMISSION_MOCK_ENABLED=true`, máy chủ loopback chỉ cung cấp đợt 2027 với dữ liệu giả lập giống Excel mẫu. Hợp đồng máy chủ giả lập: GET `/admissions?intakeYear=2027`, Bearer nếu nguồn có khóa, trả `{applications:[{applicationCode,examNumber,fullName,birthDate,gender,ethnicity,middleSchool,mathScore,literatureScore,languageScore,totalScore,winningPreference,guardianPhone,guardianEmail}]}`. Đây là định dạng adapter demo. Tích hợp API thật phụ thuộc tài liệu Sở. Endpoint cấu hình nhận URL HTTPS đầy đủ đến tài nguyên danh sách, không kèm query. Khi bật mock, kết nối dùng cổng loopback tự chọn.

## Kết chuyển năm học

Đường dẫn trong bảng tính từ `/rollover`.

| Method và đường dẫn | Quyền | Request / data trả về |
|---|---|---|
| GET `/runs?sourceYearId=...` | Giáo vụ, BGH | Lịch sử, lọc năm nguồn tùy chọn |
| GET `/runs/{id}` | Giáo vụ, BGH | Chi tiết kết chuyển và hạn hoàn tác |
| POST `/preview` | Giáo vụ, BGH | `{sourceYearId,targetYearName,startDate,endDate,terms:[{name,startDate,endDate},{name,startDate,endDate}]}`. Trả `{previewToken,canConfirm,blockers,classes,counts,assignmentCount}`. Không đổi dữ liệu năm học |
| POST `/confirm` | BGH | Cùng payload + `previewToken`. Kiểm lại sổ điểm, học bạ, tổng kết và dữ liệu nguồn trong giao dịch; tạo năm, hai HK, lớp, ghi danh, tổ hợp, GVCN và phân công; đóng năm cũ |
| POST `/runs/{id}/undo` | BGH | `{reason}`; chỉ trong ngày thực hiện theo giờ Việt Nam, từ chối nếu năm đích đã phát sinh dữ liệu nghiệp vụ ảnh hưởng hoàn tác |

`classes[]` gồm `{className,gradeLevel,combinationCode,promoted,retained,teacherId}`; `counts` gồm `{promoted,retained,graduated}`; `blockers[]` gồm `{code,message,count}`. Chi tiết lần thực thi có `id,sourceYearId,targetYearId,status,counts,confirmedAt,undoDeadline,undoneAt,undoReason`, trạng thái `CONFIRMED,UNDONE`. Khóa năm cũ dùng trạng thái hiện có và cơ chế ghi chặn tại DB cho các bảng học vụ liên quan. Phân công ở năm mới tiếp tục dùng giao diện học vụ hiện có. HS lớp 12 chỉ ra trường khi đủ điều kiện theo dữ liệu tổng kết/tốt nghiệp đã có; chỗ nối kết quả tốt nghiệp chính thức cần M11.

## Nghiệm thu

TS-01 Excel đúng/sai · TS-02 mã/hạn/checklist · TS-03 chỉ tiêu/NV2 · TS-04 cân bằng/tổ hợp/chỉnh tay · TS-05 tạo hồ sơ/tài khoản lặp an toàn · TS-06 mời/liên kết PH · TS-07 khớp ghi danh/lựa chọn · TS-08 vai trò và phạm vi · TS-09 tin cache · TS-10 API/file giả lập cùng kết quả, chống trùng.

KC-01 xem trước và điều kiện khóa · KC-02 lên lớp, ở lại, tốt nghiệp · KC-03 mở hai HK, sao phân công và đóng năm cũ · KC-04 hoàn tác trong ngày, bảo toàn dữ liệu phát sinh · KC-05 quyền và chống xác nhận cũ/lặp.

## Điều chỉnh sau duyệt ngày 28/11/2026

- API trả kèm statusLabel tiếng Việt cho đợt, hồ sơ, bản xếp lớp và lần kết chuyển. Placement có thêm blockers (mảng chuỗi). Chênh sĩ số tối đa 2 và không quá 45 học sinh/lớp. Thiếu chỗ hoặc nhóm xếp chung bất khả thi xuất hiện trong blockers/unassigned.
- Mã tra cứu phát qua hàng đợi mail mã hóa, chỉ lưu băm trong hồ sơ. Mã tra cứu không nằm trong URL, API nội bộ hoặc file xuất. Mỗi IP tối đa 10 lượt/10 phút, mã nhập sai lặp lại tối đa 5 lượt/10 phút. IP lấy từ ClientIpResolver theo cấu hình proxy hiện có. Ba POST công khai vẫn yêu cầu CSRF.
- File Excel có thêm cột tùy chọn Mã định danh. Danh sách thẻ chỉ gồm mã HS, họ tên, lớp. Khi hoàn tất, PH có thư mời chứa liên kết đặt mật khẩu HS một lần và ID hồ sơ để dùng luồng POST /api/v1/guardians/link-requests, sau đó giáo vụ xác minh. Hộp thư mới chỉ dùng các địa chỉ mô phỏng ở đợt demo.
- Đợt M10-2027 sử dụng năm mô phỏng riêng không hiện hành, có sẵn tổ hợp và tệp mẫu 180 dòng (sample=true). Sau khi hoàn tất, dữ liệu học vụ phát sinh của đợt được giữ lại.
- K1 dùng bộ đọc định kỳ trong admission và giữ cache khi lỗi nguồn. Dữ liệu điểm chuẩn theo từng năm hiện liên kết tới bảng công bố chính thức. Phần nối trợ lý AI do Claude/AGY-BE xử lý sau. Bộ đọc chỉ đọc các trang danh mục công bố công khai của trường và đơn vị thuộc Sở.
- PUT /api/v1/rollover/years/{sourceYearId}/graduation-decisions dành cho BGH. JSON {decisions:[{studentId,graduated,decisionReference}]}, trả {recorded}. Dùng kết quả công nhận của lớp 12; LEN_LOP trong tổng kết không thay thế quyết định tốt nghiệp. M11 có thể ghi qua cùng quan hệ. Trường hợp hoàn thành chương trình lớp 12 nhưng chưa tốt nghiệp cần xử lý theo M11 trước khi kết chuyển.
- Lịch sử seed 2024→2025→2026 chỉ là dữ liệu minh họa. Preview năm 2026–2027 có thể trả blocker do ngày kết thúc, sổ điểm hoặc học bạ. Confirm chỉ thực hiện trên năm hiện hành.
- Tạo đợt và đọc chi tiết có thêm choicePriority (tùy chọn). SCORE_APP_CODE mặc định và SCORE_EXAM_NUMBER đều xét tổng điểm giảm dần rồi phân xử bằng mã hồ sơ hoặc SBD. Khi hòa điểm ở tổ hợp đã hết chỗ, xử lý nguyện vọng tiếp theo như trên.
