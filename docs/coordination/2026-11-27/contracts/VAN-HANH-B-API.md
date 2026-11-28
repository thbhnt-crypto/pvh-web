# API vận hành trường · Phần B (CODEX-M12B)

Ứng dụng quản lý THPT Phan Văn Hớn · Hợp đồng backend cho AGY · 28/11/2026.

## Quy ước chung

- Tiền tố `/api/v1`. JSON thành công dùng `ApiResponse`, trường `success` và `data`. Danh sách có `data: {items: [...], summary: {...}}` và `meta: {page,size,totalItems,totalPages}`. `page` bắt đầu từ 1, `size` mặc định 20 và tối đa 100. `summary` tính trên toàn tập sau phân quyền và lọc, trước phân trang.
- Dữ liệu thời gian ISO 8601, theo `Asia/Ho_Chi_Minh` khi xác định ngày nghiệp vụ. Trường enum đi kèm nhãn tiếng Việt `...Label`. Lỗi dùng ProblemDetail và `code`. Thay đổi trạng thái có `version`, sai trả 409 `STALE_VERSION`. Ghi dữ liệu phải có phiên và CSRF.
- Quyền được kiểm trong service theo vai trò và phạm vi. Admin kỹ thuật không tự có quyền nghiệp vụ. Danh sách người dùng từ các endpoint nghiệp vụ chỉ trả trường cần thiết.

## 3.1 Đánh giá GV và BDTX — `/staff-evaluations`

GV chỉ thấy phiếu và nhật ký của mình. HT có quyền toàn trường và là người chốt đánh giá. Dữ liệu 2025–2026 dùng TT20/2018, Điều 4–8 và 10, theo chuyển tiếp tại khoản 2 Điều 20 TT30/2026. Từ 2026–2027, tiêu chuẩn nghề nghiệp THPT theo TT30/2026, Điều 5 và 13–15, kiểm tiếp nội dung sửa đổi liên quan. Bộ tiêu chí theo hạng trả theo năm. Nhãn đánh giá nội bộ sau chuyển tiếp không được coi là quyết định bổ nhiệm hoặc xếp hạng nhà giáo. BDTX tính tiết thực nhận, tổng chuẩn 120 tiết/năm theo Mục IV TT17/2019. Quy chế TT19/2019 đã được sửa bởi TT17/2022. Đủ tiết là chỉ báo tiến độ, không suy ra kết quả công nhận hoàn thành BDTX.

| Method và đường dẫn | Dữ liệu / quyền |
|---|---|
| GET `/staff-evaluations?yearId=&status=&page=&size=` | GV thấy bản thân, HT thấy toàn trường. Hàng gồm `yearId,teacherId,teacherName,departmentName,framework,frameworkLabel,rank,rankLabel,status,statusLabel,level,levelLabel,trainingPeriods,targetPeriods,version`. Summary `teachers,submitted,reviewed,onTrainingTarget`. |
| GET `/staff-evaluations/years/{yearId}/teachers/{teacherId}` | Chi tiết gồm `criteria:[{code,label,group,groupLabel,selfLevel,reviewLevel}]`, `selfNote,reviewNote` và `training:[{id,program,programLabel,title,completedOn,periods,evidenceName}]`. Phiếu chưa tạo có phiên bản 0. |
| PUT `/staff-evaluations/years/{yearId}/teachers/{teacherId}/self-review` | GV tự gửi `{version,ratings:[{criterionCode,level}],note}`; đủ tiêu chí, trả hàng đã gửi. |
| PUT `/staff-evaluations/years/{yearId}/teachers/{teacherId}/principal-review` | HT, sau bản tự đánh giá. Payload tương tự, `note` dùng ghi ý kiến tổ/minh chứng. Xếp mức tự động. Không tự chốt phiếu của mình. |
| POST `/staff-evaluations/years/{yearId}/teachers/{teacherId}/training` | GV tự ghi, HT hỗ trợ. `{program,title,completedOn,periods,evidenceName}`, chương trình `P1,P2,P3`, chỉ lưu tên minh chứng. |

Trạng thái `NOT_STARTED,SUBMITTED,REVIEWED`. Mức `CHUA_DAT,DAT,KHA,TOT`. Khoản 2 Điều 10 TT20 áp cho phiếu lịch sử, với ngưỡng 2/3 và yêu cầu nhóm Điều 5.

## 3.2 Tư vấn tâm lý — `/counseling`

Vai trò tư vấn `tu_van_tam_ly` và phạm vi phân công từng buổi. HT truy cập hồ sơ toàn trường. GVCN chỉ giới thiệu hoặc xem lịch tối thiểu cho lớp mình. HS chỉ thấy lịch cá nhân. Dữ liệu chi tiết buổi tư vấn trả ở endpoint riêng. Mọi lượt đọc nội dung thành công ghi audit `COUNSELING_RECORD_READ` gồm người đọc, ID buổi, thời điểm và kết quả, không ghi nội dung.

| Method và đường dẫn | Dữ liệu / quyền |
|---|---|
| GET `/counseling/appointments?yearId=&status=&page=&size=` | Danh sách gồm `id,yearId,studentId,studentName,classId,className,counselorId,counselorName,startsAt,endsAt,location,status,statusLabel,version`. Summary `total,booked,completed,cancelled`. Không trả lý do, ghi chú hay văn bản hồ sơ. |
| GET `/counseling/counselors` | HS, GVCN, HT và người tư vấn có thể chọn người tư vấn đang hoạt động. Trả `id,fullName`. |
| GET `/counseling/appointments/{id}` | Lịch tối thiểu theo quyền như danh sách. |
| POST `/counseling/appointments` | HS tự đặt hoặc GVCN giới thiệu đúng lớp, HT hỗ trợ. `{yearId,studentId,counselorId,startsAt,endsAt,location}`. Không nhận nội dung nhạy cảm ở bước đặt lịch. Từ chối trùng giờ HS hoặc người tư vấn. |
| PUT `/counseling/appointments/{id}/record` | Người được phân công hoặc HT. `{version,notes,followUp}`. Lưu hồ sơ và chuyển sang `COMPLETED`. Chỉ trả lịch và trạng thái. |
| GET `/counseling/appointments/{id}/record` | Chỉ người được phân công hoặc HT. `{appointmentId,notes,followUp,recordedAt,recordedBy}` kèm kiểm toán. |
| POST `/counseling/appointments/{id}/cancel` | HS của lịch, người đặt còn đúng phạm vi, tư vấn được phân công hoặc HT. `{version}`. |

Trạng thái `BOOKED,COMPLETED,CANCELLED`. Công tác tư vấn tham chiếu [TT18/2025](https://vanban.chinhphu.vn/?docid=215348&pageid=27160&typegroupid=6). Dữ liệu minh họa không chứa hồ sơ thật. Không gửi nội dung qua email, SMS, Zalo, hoặc AI.

## 3.3 Câu lạc bộ — `/clubs`

HS có ghi danh đang học trong năm có thể tham gia. Tài khoản phụ trách được giới hạn theo CLB. Nhân sự quản lý toàn trường (BGH hoặc Đoàn trường có phạm vi toàn trường) được tạo và quản lý. Danh sách dùng cho HS không công bố danh tính thành viên khác.

| Method và đường dẫn | Dữ liệu / quyền |
|---|---|
| GET `/clubs?yearId=&status=&q=&page=&size=` | Danh sách `id,yearId,name,description,leaderId,leaderName,scheduleText,status,statusLabel,capacity,memberCount,joined,version`. Summary `clubs,open,activeMemberships,meetings`. |
| POST `/clubs`, PUT `/clubs/{id}` | Tạo (BGH/Đoàn); chỉnh (BGH/Đoàn hoặc người phụ trách trong CLB). `{yearId,name,description,leaderId,scheduleText,capacity,status,version}`. |
| GET `/clubs/{id}` | Chi tiết, danh sách buổi và tình trạng cá nhân. |
| PUT `/clubs/{id}/membership` | HS tự đăng ký/rời với `{joined}`. Kiểm sức chứa và giữ lịch sử tham gia. |
| POST `/clubs/{id}/meetings` | Người phụ trách/BGH/Đoàn. `{title,startsAt,endsAt,location}` → `{id,title,startsAt,endsAt,location,version}`. |
| GET `/clubs/{id}/meetings/{meetingId}/attendance` | Người phụ trách/BGH/Đoàn. Trả danh sách hợp lệ, gồm `studentId,studentName,status,statusLabel`. |
| PUT `/clubs/{id}/meetings/{meetingId}/attendance` | Cùng phạm vi. `{version,items:[{studentId,status}]}`, cập nhật nguyên lô. Không điểm danh người ngoài danh sách của buổi. |

Trạng thái CLB `OPEN,CLOSED`. Điểm danh `PRESENT,ABSENT,EXCUSED`. Quy chế hoạt động nội bộ, cần nhà trường xác nhận.

## 3.4 Báo cáo thống kê — `/sdo-reports`

BGH và giáo vụ được xem và xuất số liệu. BGH có quyền khóa kỳ. Bốn biểu tổng hợp theo dữ liệu đã ghi nhận, không xuất danh tính. Loại các lớp demo gốc `DEMO-12A1/12A2` vì đây là fixture kiểm thử, không thuộc bộ lớp trường mô phỏng. M9 nếu đã có adapter được kết nối tại lúc gộp thì thêm thống kê thiết bị vào biểu CSVC. Nếu chưa có, trả phần phòng học và mã nguồn dữ liệu để UI hiển thị rõ.

| Method và đường dẫn | Dữ liệu / quyền |
|---|---|
| GET `/sdo-reports/periods?yearId=&status=&page=&size=` | Hàng `id,yearId,academicYearName,title,kind,kindLabel,asOfDate,status,statusLabel,version,lockedAt`. Summary `periods,open,locked,forms`. |
| POST `/sdo-reports/periods` | BGH/giáo vụ mở kỳ `{yearId,title,kind,asOfDate}`. Kind `START_YEAR,MID_YEAR,END_YEAR`. |
| GET `/sdo-reports/periods/{id}` | Chi tiết và bốn biểu `reports:[{code,label,columns:[{key,label}],rows:[{...}],notes:[...]}]`. |
| GET `/sdo-reports/periods/{id}/export.xlsx?report=` | XLSX dùng ExcelStyleKit. Có thể xuất cả bốn sheet hoặc một biểu. |
| POST `/sdo-reports/periods/{id}/lock` | BGH, `{version}`. Ghi nguyên snapshot bốn biểu trong một giao dịch. Mọi đọc/xuất sau khóa dùng snapshot. |

Biểu `ENROLLMENT,LEARNING_CONDUCT,STAFF_QUALIFICATIONS,FACILITIES`. Trạng thái kỳ `OPEN,LOCKED`. Đối chiếu [TT03/2024](https://vanban.chinhphu.vn/?docid=209939&pageid=27160) và [TT25/2024](https://chinhphu.vn/?docid=212539&pageid=27160). Bốn biểu là mẫu tổng hợp nội bộ để rà soát số liệu trước khi gửi.

## Kiểm thử và dữ liệu

DG-01..03, TV2-01..03, CLB-01..03, BC-01..03 có ca đúng quyền, sai quyền, quy tắc nghiệp vụ. Seed tách riêng. Kỳ đánh giá 2025–2026 có đủ GV, BDTX 2026–2027 có tiến độ, khoảng 30 buổi tư vấn, 8 CLB và khoảng 250 lượt tham gia, 2 kỳ báo cáo mở/khóa.

## Chốt tích hợp ngày 28/11/2026

- Migration Phần B mang số V47 và V48 theo thư Claude lúc 18:39. CSVC đọc trực tiếp cả rooms và facility_assets của M9.
- Phiếu Hiệu trưởng có externalReviewRequired và reviewAuthorityLabel, dừng ở bản tự đánh giá. Danh sách đánh giá và lịch tư vấn dùng meta.totalItems thống nhất.
- GET /clubs/classes/{classId}/memberships dành cho GVCN đúng lớp. Trả studentId, studentName, clubNames; không trả nội dung tư vấn hoặc dữ liệu sinh hoạt riêng.
- Mỗi biểu báo cáo có asOfDate và source. Các trường mã trong dòng báo cáo có thêm trường Label tương ứng để hiển thị tiếng Việt.
