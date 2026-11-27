# CODEX-M3 · Hợp đồng điểm, kết quả và học bạ

Prefix `/api/v1`, cần phiên đăng nhập. JSON thành công có `{success:true,data}`. Lỗi `ProblemDetail`. Dữ liệu định lượng dùng number, ngày `YYYY-MM-DD`, mốc thời gian ISO 8601. `null` là chưa có dữ liệu. Mọi thao tác thay đổi cần CSRF. Sai phạm vi trả 403, không tìm thấy trong phạm vi trả 404, xung đột version hoặc trạng thái trả 409, dữ liệu không hợp lệ trả 400.

## 1. Sổ điểm lớp–môn–kỳ

| Method và path | Quyền | Ý nghĩa |
|---|---|---|
| `GET /grading/gradebooks/{classId}/{subjectId}?termId=…` | GVBM được phân công, GVCN đúng lớp, giáo vụ, BGH | Lấy môn, cột, học sinh, điểm từng lần, kết quả kỳ, trạng thái và quyền |
| `POST /grading/gradebooks/{classId}/{subjectId}/initialize` | GVBM đúng lớp/môn/kỳ hoặc giáo vụ | Body `{termId}`. Tạo cột và sổ nếu thiếu, an toàn khi gọi lại. Trả shape sổ |
| `PUT /grading/gradebooks/{classId}/{subjectId}/scores` | GVBM đúng lớp/môn/kỳ khi sổ OPEN | Lưu lô nguyên tử. Trả sổ mới |
| `PUT /grading/gradebooks/{classId}/{subjectId}/status` | Giáo vụ GLOBAL | Body `{termId,version,action,reason?}`. Trả sổ mới |
| `GET /grading/students/{studentId}/results?academicYearId=…` | BGH/giáo vụ, GVCN lớp đó, GV được phân công trong năm, HS chính mình, PH VERIFIED | Kết quả học kỳ/năm. GVBM chỉ thấy môn được phân công. HS/PH chỉ thấy dữ liệu công bố |

Sổ dùng dạng sau.

```json
{
  "classId": 12, "className": "12A1", "termId": 4, "subjectId": "TOAN", "subjectName": "Toán",
  "evaluationMode": "SCORE", "periodsPerYear": 105, "txCount": 4,
  "status": "OPEN", "version": 3, "lockedAt": null, "publishedAt": null,
  "columns": [
    {"assessmentId": 101, "key": "TX1", "kind": "TX", "ordinal": 1, "title": "TX1", "scheduledDate": null, "maxAttempts": 1},
    {"assessmentId": 105, "key": "GK", "kind": "MIDTERM", "ordinal": 1, "title": "Giữa kỳ", "scheduledDate": "2026-11-02", "maxAttempts": 2}
  ],
  "students": [
    {"studentId": 31, "studentCode": "DS-HS-0337", "fullName": "Học sinh mẫu",
     "scores": [
       {"scoreId": 250, "assessmentId": 105, "attempt": 1, "value": null, "absenceType": "EXCUSED", "absenceReason": "Nghỉ có phép", "commentValue": null, "version": 0},
       {"scoreId": 251, "assessmentId": 105, "attempt": 2, "value": 8.0, "absenceType": "NONE", "absenceReason": null, "commentValue": null, "version": 0}
     ],
     "result": {"average": null, "commentValue": null, "complete": false}}
  ],
  "permissions": {"canInitialize": false, "canEditScores": true, "canLock": false, "canReopen": false, "canPublish": false}
}
```

- `evaluationMode` là `SCORE` hoặc `COMMENT`. Môn điểm có 2, 3 hoặc 4 cột TX ứng với tối đa 35, 36–70 hoặc trên 70 tiết/năm. Môn nhận xét có 2 cột TX và hai kỳ đánh giá định kỳ, dùng `DAT` hoặc `CHUA_DAT`, `value=null`. GK/CK mỗi cột có hai lần. UI xác định ô từ `assessmentId + attempt`, ô chưa nhập vắng khỏi mảng.
- `status` là `UNINITIALIZED`, `OPEN`, `LOCKED` hoặc `PUBLISHED`. Trước initialize, `version=0`, `assessmentId=null` ở các cột chưa có trên DB. UI chỉ cho nhập ô có ID và `canEditScores=true`.
- Ghi điểm với body `{termId,version,scores:[{studentId,assessmentId,attempt,value,absenceType,absenceReason,commentValue,version}]}`. Giới hạn 500 ô/lô. `version` ở dòng là bản hiện tại của ô, bỏ hoặc null khi tạo. Kiểm học sinh thuộc lớp/kỳ, loại môn, thang điểm 0–10 đến một chữ số thập phân, tối đa một mục cho một ô. Nhập vắng có phép/không phép dùng `EXCUSED/UNEXCUSED` kèm lý do. Có lần 2 hợp lệ thì lấy lần 2. Vắng không phép chưa thi bù tính 0 với môn điểm hoặc Chưa đạt với môn nhận xét. Vắng có phép chưa thi bù hoặc chưa nhập thì kết quả chưa đủ. Kết quả trung bình làm tròn một chữ số thập phân.
- `action` là `LOCK`, `REOPEN`, `PUBLISH`. `LOCK` chốt kết quả môn, từ chối sổ thiếu dữ liệu. `PUBLISH` chỉ từ `LOCKED`. `REOPEN` cần lý do và ghi audit. Điểm và kết quả công bố là phần HS/PH được xem.
- Các endpoint điểm cũ `/assessments`, `/scores/class/{classId}/subject/{subjectId}`, `/scores/batch-save` và `/scores/my-grades` giữ shape cũ trong thời gian chuyển giao diện. Sau khóa, dùng yêu cầu sửa điểm có minh chứng thay vì lưu ô trực tiếp. Kiểm khóa cũng áp dụng cho client cũ.

## 2. Sửa điểm đã khóa

| Method và path | Quyền |
|---|---|
| `POST /score-change-requests` | GVBM đúng lớp/môn/kỳ |
| `GET /score-change-requests?status=&page=1&size=20` | GVBM thấy yêu cầu của họ. Giáo vụ/BGH thấy theo quyền duyệt |
| `PUT /score-change-requests/{id}/resolve` | Giáo vụ/BGH có quyền duyệt, khác người gửi |

Giữ payload cũ. `POST` nhận `{scoreId,version,newValue,reason,evidenceFileId}`. Với học bạ/sổ TT22 mới, minh chứng là UUID tệp đã tải lên theo luồng hiện có. `PUT` nhận `{version,status:"APPROVED"|"REJECTED",reviewNotes}`. Response giữ `id,scoreId,studentId,studentName,subjectName,assessmentTitle,oldValue,newValue,reason,requesterId,evidenceFileId,status,reviewerId,reviewNotes,reviewedAt,version`. Trạng thái đọc có `PENDING`. Mỗi ô tối đa một yêu cầu đang chờ. Duyệt xác minh version ô, cập nhật kết quả và audit. Lượt sửa sau ký làm học bạ cần ký lại ở revision kế tiếp. Với môn COMMENT, hợp đồng mở rộng bằng `newCommentValue` và `oldCommentValue` tùy chọn. `newValue` để null khi dùng nhận xét.

## 3. Rèn luyện, kết quả và học bạ

| Method và path | Body hoặc ý nghĩa | Quyền |
|---|---|---|
| `GET /grading/classes/{classId}/results?termId=…` | Học sinh lớp, kết quả kỳ và `version` từng dòng | GVCN đúng lớp, giáo vụ, BGH |
| `PUT /grading/classes/{classId}/conduct/{studentId}` | `{termId,version,conductResult,homeroomComment}`. Trả bản mới | GVCN đúng lớp |
| `GET /grading/students/{studentId}/transcript` | Học bạ theo tối đa ba năm học đã có | Giáo vụ/BGH, GVCN năm được giao, HS/PH trong phạm vi công bố |
| `POST /grading/students/{studentId}/transcript/{academicYearId}/sign` | `{revision}`. Ký duyệt nội bộ revision hiện tại khi kết quả năm đã chốt, trả mục năm | Hiệu trưởng GLOBAL, principal cũ có quyền duyệt tương ứng |
| `GET /grading/students/{studentId}/transcript/export?academicYearId=…` | Trang in UTF-8 `text/html`, bố cục A4. Bỏ năm để in tối đa ba năm. Dùng hộp thoại in của trình duyệt để lưu PDF | Phạm vi như học bạ |

Học bạ trả `{student:{id,studentCode,moetStudentId,fullName,dateOfBirth}, years:[Year]}`. Kết quả `/results` trả một `Year`. Ngày, mức và thống kê chưa có có thể là null.

```json
{
  "academicYearId": 3, "academicYearName": "2026–2027",
  "classId": 12, "className": "12A1", "grade": 12,
  "subjects": [
    {"subjectId": "TOAN", "subjectName": "Toán", "evaluationMode": "SCORE",
     "terms": [{"termId": 5, "termNumber": 1, "average": 8.1, "commentValue": null, "complete": true, "published": true}],
     "year": {"average": null, "commentValue": null, "complete": false}}
  ],
  "terms": [
    {"termId": 5, "termNumber": 1, "learningResult": "TOT", "conductResult": "TOT", "title": null,
     "excusedAbsences": 1, "unexcusedAbsences": 0, "homeroomComment": "Tiến bộ", "version": 2, "lockedAt": null}
  ],
  "annual": {"learningResult": null, "conductResult": null, "title": null, "promotionStatus": null,
    "excusedAbsences": null, "unexcusedAbsences": null, "homeroomComment": null, "lockedAt": null},
  "signoff": {"revision": 1, "status": "UNSIGNED", "signedBy": null, "signedByName": null, "signedAt": null},
  "permissions": {"canSign": false, "canExport": true}
}
```

- `learningResult/conductResult` dùng `TOT/KHA/DAT/CHUA_DAT`. `title` dùng `HS_XUAT_SAC/HS_GIOI` hoặc null. `promotionStatus` dùng `LEN_LOP/REN_LUYEN_HE/KIEM_TRA_LAI/O_LAI` hoặc null. `signoff.status` dùng `UNSIGNED/SIGNED/NEEDS_RESIGN`. `rankInClass` nếu được trả là null trong mốc này.
- Mức học tập, danh hiệu, quyết định tổng hợp dựa trên `grading_rules`, chọn phiên bản hiệu lực theo kỳ/năm. Ngưỡng demo cần thầy cô đối chiếu trước nghiệm thu nghiệp vụ. Chức năng ký trong mốc này là phê duyệt nội bộ có phiên bản và audit. [Thông tư 22/2021/TT-BGDĐT](https://vanban.chinhphu.vn/?docid=203926&pageid=27160) · [Thông tư 89/2026/TT-BGDĐT](https://vanban.chinhphu.vn/?docid=220070&orggroupid=4&pageid=27160).

### Bổ sung 2026-11-28 (Claude duyệt, tương thích ngược)
- Trong `subjects[].terms[]` của `/grading/students/{studentId}/results` và `/transcript`, backend **trả thêm** điểm thành phần **đã công bố**: `txScores: (number|null)[]`, `gkScore: number|null`, `ckScore: number|null` (lấy lần thi hợp lệ: L2 nếu L1 vắng có thi bù, ngược lại L1). Môn nhận xét: `txScores` là mảng rỗng, ba trường điểm là null, kết quả ở `result` `DAT/CHUA_DAT`. Điểm chưa công bố → không trả (null) với HS/PH; nếu đang học giữa kỳ (sổ `OPEN` nhưng GV đã công bố một số cột TX/GK), HS/PH thấy đúng các ô đã công bố còn `ckScore` và `average` là `null`.
- Lý do: bố cục học bạ người dùng gửi có đủ cột TX/GK/CK/TBmHK/TBmCN (KH3 DT-04). Trang in `/transcript/export` cũng hiện các cột này.

### Bổ sung Phần H — Đối chiếu nguyên văn Thông tư 22/2021/TT-BGDĐT (2026-11-28, Claude duyệt tại `AGY-BE-M4-Q1`)
1. **Số lần ĐGtx môn nhận xét (giữ nguyên 02 lần/học kì):** Theo nguyên văn **Điều 6 khoản 2 điểm a** Thông tư 22/2021/TT-BGDĐT (*"Đối với môn học đánh giá bằng nhận xét (không bao gồm cụm chuyên đề học tập): mỗi học kì chọn 02 (hai) lần"*), các môn `THE_DUC` (70 tiết), `HDTN_HN` (105 tiết), `GD_DIA_PHUONG` (35 tiết) đều có cố định **02 cột TX mỗi học kì**; quy tắc 2/3/4 theo số tiết ở **Điều 6 khoản 2 điểm b** chỉ áp dụng cho môn đánh giá bằng nhận xét kết hợp điểm số.
2. **Cụm chuyên đề học tập (`CHUYEN_DE`):** Theo nguyên văn **Điều 6 khoản 3** (*"Kết quả đánh giá của cụm chuyên đề học tập của môn học được tính là kết quả của 01 (một) lần đánh giá thường xuyên của môn học đó và ghi vào Sổ theo dõi và đánh giá học sinh"*) và **Điều 7 khoản 1** (*"Đánh giá định kì (không thực hiện đối với cụm chuyên đề học tập)"*):
   - **Không có sổ điểm riêng, không có ĐTB riêng và không có dòng riêng `CHUYEN_DE` trên kết quả/học bạ** (gọi `/grading/gradebooks/{classId}/CHUYEN_DE` trả `400`; TKB vẫn giữ 3 tiết `CHUYEN_DE`/tuần).
   - Với lớp có tổ hợp môn (`classes.combination_id`), 3 môn có cụm chuyên đề của tổ hợp được cộng thêm **01 cột ĐĐGtx chuyên đề** ở các học kỳ quy định trong `grading_rules` (`rule_key = 'chuyen_de_tx_terms'`, mặc định `[1, 2]`; có thể đổi sang `[2]` qua cấu hình mà không sửa code).
   - Trên `columns[]` của sổ điểm, cột này có `key: "CD"`, `kind: "TX"`, `ordinal: baseTxCount + 1`, `title: "CĐ"`, `maxAttempts: 1`, `studyTopic: true` (các cột khác có `studyTopic: false`) để giao diện hiển thị nhãn **"CĐ"**.
