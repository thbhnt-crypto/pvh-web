# CODEX-M3 · Hợp đồng thời khóa biểu

Mọi đường dẫn dưới `/api/v1/timetable` và cần phiên đăng nhập. JSON `{success:true,data}`, lỗi `ProblemDetail`. `termId`, `classId`, `teacherId`, `roomId`, `versionId`, `entryId` là number. Ngày trong tuần `1=thứ Hai` đến `6=thứ Bảy`, buổi `MORNING/AFTERNOON` và tiết `1..5`. Giờ `HH:mm` theo giờ Việt Nam. Thao tác thay đổi cần CSRF. `403` thiếu quyền, `404` tài nguyên không tồn tại trong phạm vi, `400` dữ liệu không hợp lệ, `409` xung đột hoặc bản đã đổi.

## 1. Nguồn đầu vào

| Method và path | Quyền | Request và response |
|---|---|---|
| `GET /config?termId=…` | Giáo vụ, BGH | `{termId,periods,classes,teachers,rooms,requirements,unavailability,constraints}` |
| `POST /requirements/refresh` | Giáo vụ | `{termId}`. Đồng bộ từ phân công của kỳ và số tiết CT 2018, giữ tùy chọn còn hợp lệ. Trả `Requirement[]` |
| `PUT /requirements` | Giáo vụ | `{termId,items:[{classId,subjectId,teacherId,periodsPerWeek,preferDouble,roomType}]}`. Thay cài đặt yêu cầu cho các dòng gửi, xác minh phân công. Trả `Requirement[]` |
| `PUT /unavailability/{teacherId}` | Giáo vụ | `{termId,slots:[{dayOfWeek,session,periodNo,reason}]}`. Thay danh sách bận của GV trong kỳ, trả `Unavailability[]` |
| `PUT /constraints` | Giáo vụ | `{termId,items:[{key,weight,params}]}`. Điều chỉnh các ràng buộc mềm đã có, trả `Constraint[]` |

```json
{
 "termId": 5,
 "periods": [{"session":"MORNING","periodNo":1,"startTime":"07:00","endTime":"07:45"}],
 "classes": [{"id":12,"name":"12A1","grade":12,"session":"MORNING","roomId":1}],
 "teachers": [{"id":44,"name":"Giáo viên mẫu"}],
 "rooms":[{"id":1,"code":"P101","name":"Phòng 101","type":"CLASSROOM","capacity":45}],
 "requirements":[{"classId":12,"subjectId":"TOAN","teacherId":44,"periodsPerWeek":3,"preferDouble":true,"roomType":"CLASSROOM"}],
 "unavailability":[{"teacherId":44,"dayOfWeek":2,"session":"MORNING","periodNo":1,"reason":"Công tác"}],
 "constraints":[{"key":"TEACHER_GAP","isHard":false,"weight":2,"params":{}}]
}
```

- `roomType` là `CLASSROOM/LAB/GYM/LIBRARY`. Có thể để null nếu môn dùng phòng mặc định của lớp. Khung tiết, lớp và phòng lấy từ catalog. Vi phạm phân công khác kỳ/lớp/môn trả 400.
- `classId`, `teacherId`, `roomId` đều dùng ID từ API. Hard rules gồm trùng lớp, trùng GV, trùng phòng, GV bận, lớp sai buổi/max 5 tiết, chào cờ đầu thứ Hai, sinh hoạt lớp cuối thứ Bảy và thiếu tiết theo yêu cầu.

## 2. Phiên bản và thuật toán

| Method và path | Quyền | Request và response |
|---|---|---|
| `GET /versions?termId=…` | Giáo vụ, BGH | `Version[]`, mới nhất trước |
| `POST /generate` | Giáo vụ, quyền `TIMETABLE_GENERATE` GLOBAL | `{termId,name,seed,baseVersionId?}` → `201 {versionId,version,violations}` |
| `GET /versions/{versionId}?classId=&teacherId=&roomId=` | Giáo vụ, BGH đọc mọi phiên bản. GV chỉ truy cập phiên bản công bố của mình. HS/PH dùng /me | `{version,periods,entries,violations}`. Có thể lọc theo ID |
| `PUT /versions/{versionId}/entries/{entryId}` | Giáo vụ, phiên bản DRAFT | `{version,dayOfWeek,session,periodNo,roomId,isLocked}`. Trả `{version,entry,violations}` |
| `POST /versions/{versionId}/submit` | Giáo vụ | `{version}`. DRAFT → SUBMITTED |
| `POST /versions/{versionId}/approve` | PHT GLOBAL kèm mảng CHUYEN_MON, Hiệu trưởng hoặc BGH được phân công | `{version}`. SUBMITTED → APPROVED |
| `POST /versions/{versionId}/publish` | Giáo vụ, quyền `TIMETABLE_PUBLISH` GLOBAL | `{version}`. APPROVED → PUBLISHED, lưu trữ bản công bố trước của kỳ |
| `GET /me?termId=…&studentId=…` | HS, PH VERIFIED, GV | `{version,periods,entries}` của bản công bố, `version=null` và `entries=[]` khi chưa có. PH truyền mã số liên kết khi có nhiều con |

```json
{
 "version":{
   "id":81,"termId":5,"name":"TKB HK1","status":"DRAFT","version":2,
   "seed":742,"violationCount":1,"generatedAt":"2026-11-28T02:00:00+07:00",
   "submittedAt":null,"approvedBy":null,"approvedAt":null,"publishedAt":null,
   "permissions":{"canEdit":true,"canSubmit":true,"canApprove":false,"canPublish":false}
 },
 "periods":[{"session":"MORNING","periodNo":1,"startTime":"07:00","endTime":"07:45"}],
 "entries":[{"id":480,"classId":12,"className":"12A1","subjectId":"TOAN","subjectName":"Toán",
   "teacherId":44,"teacherName":"Giáo viên mẫu","roomId":1,"roomName":"Phòng 101","kind":"LESSON",
   "dayOfWeek":1,"session":"MORNING","periodNo":3,"isLocked":false}],
 "violations":[{"constraintKey":"TEACHER_GAP","severity":"SOFT","message":"GV có một tiết trống","details":{"teacherId":44,"dayOfWeek":1,"session":"MORNING"}}]
}
```

- `seed` là số nguyên 32 bit được lưu trong bản. Cùng đầu vào, seed và khóa cho kết quả ổn định. Tạo phiên bản mới khi xếp lại. `baseVersionId` cùng kỳ và mang các tiết khóa của phiên bản gốc. Loại tiết `LESSON/SALUTE/HOMEROOM`. Tiết chào cờ và sinh hoạt là vị trí cố định.
- `Version.status` dùng `DRAFT/SUBMITTED/APPROVED/PUBLISHED/ARCHIVED`. `Version.version` là optimistic lock. Sửa tay trả 409 ngay khi trùng lớp, GV, phòng, sai khung, sai buổi hoặc đụng tiết cố định. Sửa tay thường gửi `isLocked:true`. Để bỏ khóa, gửi lại cùng ô với `isLocked:false`. Vi phạm còn lại có `severity:HARD|SOFT` và dữ liệu liên quan trong `details`.
- Thuật toán không tạo hai bản ghi trùng một ô. Nếu không đủ chỗ để xếp toàn bộ hoặc ràng buộc đầu vào xung đột, vẫn trả bản nháp và báo tiết thiếu/vi phạm. Bảng vi phạm không tự chặn thao tác công bố của người có quyền.
- Lọc `/me` theo quan hệ / phân công phía server, không dựa vào ID do client gửi để mở rộng quyền. Truyền `studentId` cho PH chỉ chấp nhận học sinh đã xác minh. Theo mặc định dùng kỳ hiện tại.
