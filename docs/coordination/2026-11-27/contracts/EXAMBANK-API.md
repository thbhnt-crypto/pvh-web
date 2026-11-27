# Hợp đồng API Ngân hàng đề ôn tập & Thi trực tuyến (`EXAMBANK-API`) — Đợt 5 (`AGY-BE-M5` / `AGY-M5`)

Cập nhật: 2026-11-28 · Phụ trách backend: `AGY-BE` · Phụ trách giao diện: `AGY`
Áp dụng cho: `V35` (`qb_questions`, `qb_options`, `qb_exams`, `qb_exam_questions`, `qb_exam_assignments`, `qb_attempts`, `qb_attempt_answers`), nguồn dữ liệu **VNHSGE** (`arXiv:2305.12199`), tiêu chí `NHD-01..06`, `CAU`, `DEO`, `NH-07`, `NH-08`, `NV-06`.

---

## 1. Quy ước chung & Phân quyền

- **Tiền tố đường dẫn:** `/api/v1/exambank` (yêu cầu đăng nhập phiên Spring `SESSIONID`; các thao tác `POST`/`PUT`/`DELETE` gửi kèm `X-XSRF-TOKEN`).
- **Bao gói phản hồi:** mọi API JSON trả `ApiResponse<T>` chuẩn của cổng nội bộ (`{ "success": true, "data": ..., "meta": ... }`); lỗi trả `ProblemDetail` RFC 7807 (`400`, `401`, `403`, `404`, `409`, `422`).
- **Khóa lạc quan (`version`):** `qb_questions` và `qb_exams` có trường `version` (`0, 1, ...`); khi `PUT` truyền sai `version` hệ thống trả `409 Conflict` (`DATA_CONFLICT` — phục vụ ca `CAU-U2`, `DEO-U2`).
- **Tách biệt tuyệt đối với sổ điểm chính thức (`NHD-06`):** toàn bộ điểm làm đề ôn tập chỉ lưu tại `qb_attempts` / `qb_attempt_answers`, **không bao giờ** ghi sang `gradebooks`, `assessments` hay `scores`.
- **Ma trận phân quyền:**
  - `teacher`, `to_truong`, `to_pho`, `giao_vu`, `hieu_truong`, `pho_hieu_truong`, `principal`:
    - Xem câu hỏi `VNHSGE`, câu hỏi `APPROVED`/`SHARED` trong tổ (BGH & `giao_vu` xem toàn trường) và câu hỏi `DRAFT` của chính mình.
    - Tạo/sửa/xóa mềm câu hỏi & đề của mình; nhập câu hỏi từ file Excel (`.xlsx`/`.csv`), `GIFT`, `Moodle XML`; tải mẫu nhập file.
    - Giao đề cho lớp mình dạy (`teaching_assignments` hoặc GVCN; `giao_vu`/BGH giao được mọi lớp); chấm tự luận và xem thống kê đề/lớp.
  - `to_truong`, `to_pho`: duyệt (`APPROVE` / `REJECT`) câu hỏi và đề `SHARED` **chỉ trong chính tổ chuyên môn của mình** (`PQ-03`, `NHD-03`; gọi sang tổ khác trả `403`). BGH duyệt được cấp trường.
  - `student`: chỉ thấy đề được giao cho lớp đang học (`STUDYING`) tại `/student/assignments`; làm bài trực tuyến có đếm giờ phía server (`NH-07` hết giờ tự nộp); **tuyệt đối không nhận được `answerKey`, `isCorrect`, `explanation` khi lượt làm đang `IN_PROGRESS`** (`NH-08`); xem tiến độ ôn tập cá nhân.
  - `parent` (phụ huynh `VERIFIED`): xem tiến độ ôn tập của con mình tại `/stats/students/{studentId}`.
  - `admin` (quản trị kỹ thuật): bị chặn `403` khi truy cập bài làm/điểm ôn tập học sinh (`PQ-04`).

---

## 2. Ngân hàng câu hỏi (`/api/v1/exambank/questions`)

### 2.1 Danh sách endpoint câu hỏi
| Method & Path | Quyền | Mô tả |
|---|---|---|
| `GET /exambank/questions` | GV, TT/TP, GVU, BGH | Tìm kiếm & phân trang câu hỏi (`subjectId`, `grade`, `topic`, `type`, `difficulty`, `source`, `status`, `departmentId`, `ownerOnly`, `q`, `page`, `size`) |
| `GET /exambank/questions/sources-summary` | GV, TT/TP, GVU, BGH | Thống kê số lượng câu hỏi theo `subjectId` × `source` (`VNHSGE` / `TEACHER` / `IMPORT`) kèm thông tin trích dẫn nguồn (`NHD-01`) |
| `GET /exambank/questions/{id}` | GV, TT/TP, GVU, BGH | Chi tiết 1 câu hỏi đầy đủ `options`, `answerKey`, `explanation`, `media` |
| `GET /exambank/questions/{id}/media/{slot}` | GV/BGH hoặc HS đang làm đề có câu `{id}` | Luồng ảnh minh họa câu hỏi (`slot = "question"` hoặc `"answer"` hoặc chỉ số `0..n`; với HS đang `IN_PROGRESS` thì chặn `slot = "answer"` trả `403`) |
| `POST /exambank/questions` | GV, TT/TP, GVU, BGH | Tạo câu hỏi mới (`MCQ`, `TRUE_FALSE_4`, `SHORT_ANSWER`, `ESSAY`) |
| `PUT /exambank/questions/{id}` | Tác giả (hoặc TT cùng tổ / BGH) | Cập nhật câu hỏi (kiểm tra `version`, sai trả `409`) |
| `DELETE /exambank/questions/{id}` | Tác giả (hoặc TT cùng tổ / BGH) | Xóa mềm câu hỏi (`deleted_at = now()`, giữ lịch sử các đề cũ đã gắn câu hỏi) |
| `POST /exambank/questions/{id}/share` | Tác giả | Chia sẻ câu hỏi vào tổ chuyên môn (`DRAFT → SHARED`) |
| `POST /exambank/questions/{id}/review` | `to_truong`/`to_pho` đúng tổ, BGH | Duyệt câu hỏi (`{ "action": "APPROVE" \| "REJECT", "reviewNotes": "..." }`) → `APPROVED` hoặc trả về `DRAFT` |
| `POST /exambank/questions/import` | GV, TT/TP, GVU, BGH | `multipart/form-data` (`file`, `format`: `XLSX` \| `CSV` \| `GIFT` \| `MOODLE_XML`, `subjectId`, `grade`, `topic`) nhập hàng loạt câu hỏi |
| `GET /exambank/questions/import-template?format=` | GV, TT/TP, GVU, BGH | Tải file mẫu nhập câu hỏi (`XLSX`, `CSV`, `GIFT`, `MOODLE_XML`) |

### 2.2 Kiểu câu hỏi & cấu trúc `QuestionDto`
- `type`:
  - `MCQ`: trắc nghiệm 4 lựa chọn `A, B, C, D` (1 đáp án đúng; `answerKey = "A"`).
  - `TRUE_FALSE_4`: trắc nghiệm Đúng/Sai 4 mệnh đề `a, b, c, d` theo cấu trúc đề tốt nghiệp THPT mới (`options` gồm 4 ý `label = "a" | "b" | "c" | "d"`, `isCorrect = true/false`; `answerKey = "a:T,b:F,c:T,d:F"`).
  - `SHORT_ANSWER`: trả lời ngắn (`answerKey` lưu đáp án chuẩn, hỗ trợ nhiều cách viết phân tách bởi `|`, ví dụ `"2,5|2.5"`).
  - `ESSAY`: tự luận (`answerKey` lưu hướng dẫn chấm / thang điểm gợi ý).
- `difficulty`: `"NB"` (Nhận biết) | `"TH"` (Thông hiểu) | `"VD"` (Vận dụng) | `"VDC"` (Vận dụng cao) | `null` (câu hỏi nhập từ `VNHSGE` không có nhãn mức độ trong nguồn gốc nên giữ `null`, không tự gán giả).
- `source`: `"VNHSGE"` | `"TEACHER"` | `"IMPORT"`.

```json
{
  "id": 1001,
  "version": 0,
  "subjectId": "TOAN",
  "subjectName": "Toán",
  "grade": 12,
  "topic": "Khối đa diện",
  "type": "MCQ",
  "content": "Câu 1) Thể tích của khối lập phương cạnh 2a bằng:",
  "options": [
    { "id": 4001, "label": "A", "content": "8a^3.", "isCorrect": true },
    { "id": 4002, "label": "B", "content": "2a^3.", "isCorrect": false },
    { "id": 4003, "label": "C", "content": "a^3.", "isCorrect": false },
    { "id": 4004, "label": "D", "content": "6a^3.", "isCorrect": false }
  ],
  "answerKey": "A",
  "explanation": "Thể tích của khối lập phương có cạnh bằng 2a là: V=(2a)^3=8a^3.",
  "difficulty": null,
  "source": "VNHSGE",
  "sourceRef": "eval/Mathematics/MET_Math_IE_2019#MET_Math_IE_2019_1",
  "sourceCitation": "VNHSGE (Dao et al., arXiv:2305.12199)",
  "hasQuestionImage": false,
  "questionImageUrl": null,
  "hasAnswerImage": false,
  "answerImageUrl": null,
  "mediaFileIds": [],
  "ownerId": null,
  "ownerName": "Nguồn học thuật VNHSGE",
  "departmentId": "TO_TOAN",
  "status": "APPROVED",
  "reviewNotes": null,
  "createdAt": "2026-11-28T06:00:00Z",
  "updatedAt": "2026-11-28T06:00:00Z"
}
```

### 2.3 Body tạo/sửa câu hỏi (`POST` / `PUT /exambank/questions`)
```json
{
  "version": 0,
  "subjectId": "LY",
  "grade": 12,
  "topic": "Dao động cơ",
  "type": "TRUE_FALSE_4",
  "difficulty": "TH",
  "content": "Một vật dao động điều hòa với phương trình x = 4cos(2πt) (cm). Xét tính đúng/sai của các phát biểu sau:",
  "options": [
    { "label": "a", "content": "Biên độ dao động của vật là 4 cm.", "isCorrect": true },
    { "label": "b", "content": "Chu kỳ dao động của vật là 2 giây.", "isCorrect": false },
    { "label": "c", "content": "Tần số góc của dao động là 2π rad/s.", "isCorrect": true },
    { "label": "d", "content": "Tại t = 0 vật ở vị trí cân bằng.", "isCorrect": false }
  ],
  "answerKey": "a:T,b:F,c:T,d:F",
  "explanation": "Chu kỳ T = 2π/ω = 1s; tại t=0 vật ở biên dương x = +4 cm.",
  "mediaFileIds": []
}
```

---

## 3. Đề ôn tập, Ma trận đề, Chia sẻ tổ & Giao đề (`/api/v1/exambank/exams`)

### 3.1 Danh sách endpoint đề & giao đề
| Method & Path | Quyền | Mô tả |
|---|---|---|
| `GET /exambank/exams` | GV, TT/TP, GVU, BGH | Danh sách đề (`subjectId`, `grade`, `termId`, `examType`, `status`, `visibility`, `departmentId`, `ownerOnly`, `q`, `page`, `size`) |
| `GET /exambank/exams/{examId}` | GV, TT/TP, GVU, BGH | Chi tiết đề kèm danh sách câu hỏi `questions[]` và các lớp đã giao `assignments[]` |
| `POST /exambank/exams` | GV, TT/TP, GVU, BGH | Tạo đề chọn câu hỏi thủ công hoặc đính kèm file đề (`fileId` PDF/DOCX từ `/api/v1/files`) |
| `POST /exambank/exams/generate` | GV, TT/TP, GVU, BGH | **Sinh đề tự động theo ma trận** (`subjectId`, `grade`, `matrix[]`, `seed`) |
| `PUT /exambank/exams/{examId}` | Tác giả (hoặc TT cùng tổ / BGH) | Sửa thông tin đề & danh sách câu hỏi (kiểm tra `version`, sai trả `409`) |
| `DELETE /exambank/exams/{examId}` | Tác giả (hoặc TT cùng tổ / BGH) | Xóa mềm đề (`deleted_at = now()`) |
| `POST /exambank/exams/{examId}/share` | Tác giả | Chia sẻ đề trong tổ chuyên môn (`visibility = "DEPARTMENT"`, `status = "SHARED"`) |
| `POST /exambank/exams/{examId}/review` | `to_truong`/`to_pho` đúng tổ, BGH | Tổ trưởng duyệt đề chia sẻ (`{ "action": "APPROVE" \| "REJECT", "reviewNotes": "..." }`) → cập nhật `sharedExamsCount` trong `GET /api/v1/departments/{deptId}/report` |
| `GET /exambank/exams/{examId}/assignments` | GV, TT/TP, GVU, BGH | Xem danh sách lớp được giao đề |
| `POST /exambank/exams/{examId}/assignments` | Tác giả / GV dạy lớp / GVU / BGH | Giao đề cho một hoặc nhiều lớp (`classIds[]`, `openAt`, `closeAt`, `maxAttempts`, `shuffleQuestions`, `shuffleOptions`) |
| `DELETE /exambank/assignments/{assignmentId}` | Người giao / TT cùng tổ / GVU / BGH | Thu hồi giao đề cho lớp |

### 3.2 Body sinh đề tự động theo ma trận (`POST /exambank/exams/generate`)
- Các giá trị `examType`: `"QUIZ15"` | `"MIDTERM"` | `"FINAL"` | `"MOCK"` | `"PRACTICE"`.
- Trong mỗi dòng `matrix[]`, `difficulty` nhận `"NB"` | `"TH"` | `"VD"` | `"VDC"` | `"ANY"` (nếu `"ANY"` thì lấy cả câu hỏi `VNHSGE` có `difficulty = null`).
```json
{
  "title": "Đề thi thử Tốt nghiệp THPT môn Toán — Đợt 1",
  "subjectId": "TOAN",
  "grade": 12,
  "termId": 5,
  "examType": "MOCK",
  "durationMin": 90,
  "totalPoints": 10.0,
  "seed": 20261128,
  "matrix": [
    { "type": "MCQ", "difficulty": "NB", "topic": null, "count": 12, "pointsEach": 0.25 },
    { "type": "MCQ", "difficulty": "TH", "topic": null, "count": 8, "pointsEach": 0.25 },
    { "type": "MCQ", "difficulty": "ANY", "topic": null, "count": 12, "pointsEach": 0.25 },
    { "type": "TRUE_FALSE_4", "difficulty": "ANY", "topic": null, "count": 2, "pointsEach": 1.0 }
  ]
}
```

### 3.3 Body giao đề cho lớp (`POST /exambank/exams/{examId}/assignments`)
```json
{
  "classIds": [29, 30],
  "openAt": "2026-11-20T00:00:00Z",
  "closeAt": "2026-12-20T23:59:59Z",
  "maxAttempts": 2,
  "shuffleQuestions": true,
  "shuffleOptions": true
}
```

---

## 4. Học sinh làm bài trực tuyến & Chấm điểm (`/student/assignments`, `/attempts`)

### 4.1 Danh sách endpoint làm bài & chấm bài
| Method & Path | Quyền | Mô tả |
|---|---|---|
| `GET /exambank/student/assignments?subjectId=` | `student` | Danh sách đề được giao cho lớp hiện tại của HS (`windowStatus`: `UPCOMING` \| `OPEN` \| `CLOSED`, `attemptsUsed`, `maxAttempts`, `activeAttemptId`, `bestScore`, `fileId` nếu có file PDF/DOCX tải về) |
| `POST /exambank/assignments/{assignmentId}/attempts` | `student` (đúng lớp, trong giờ `openAt..closeAt`, chưa vượt `maxAttempts`) | Bắt đầu lượt làm mới (hoặc trả lại lượt `IN_PROGRESS` đang còn hạn); xáo câu/đáp án theo `attemptId`; trả đề **không chứa đáp án** (`NH-08`) |
| `GET /exambank/attempts/{attemptId}` | `student` (chính mình) hoặc GV/TT/GVU/BGH | Tải trạng thái lượt làm: nếu quá hạn `expiresAt` hệ thống **tự động thu bài & chấm ngay** (`NH-07`); chỉ trả `answerKey`/`explanation` sau khi đã nộp (`SUBMITTED`/`GRADED`) |
| `PUT /exambank/attempts/{attemptId}/answers` | `student` (chính mình) | Lưu tạm bài làm (`{ "answers": [{ "questionId": 1001, "answer": "A" }] }`); nếu đã hết giờ server tự động chốt nộp bài với các câu đã lưu |
| `POST /exambank/attempts/{attemptId}/submit` | `student` (chính mình) | Nộp bài (cho phép gửi kèm `answers[]` lần cuối trong body) và chấm tự động ngay lập tức |
| `GET /exambank/exams/{examId}/attempts?classId=&status=` | GV, TT/TP, GVU, BGH | Danh sách lượt làm của HS theo đề/lớp (lọc `status = SUBMITTED` để chấm tự luận) |
| `POST /exambank/attempts/{attemptId}/grade` | GV dạy môn/lớp, tác giả đề, TT cùng tổ, BGH | Chấm điểm & nhận xét các câu tự luận (`ESSAY`), tự cộng `finalScore = autoScore + manualScore` và chuyển `status = "GRADED"` |

### 4.2 Quy tắc chấm điểm tự động (`NHD-04`)
1. **`MCQ`:** chọn đúng `label` (`"A"`/`"B"`/`"C"`/`"D"`) đạt `100%` điểm câu (`points`), sai hoặc bỏ trống `0` điểm.
2. **`TRUE_FALSE_4` (chuẩn đề thi tốt nghiệp THPT từ 2025):** HS gửi `answer` dạng `"a:T,b:F,c:T,d:F"` (hoặc JSON chuỗi `{"a":true,"b":false,"c":true,"d":false}`):
   - Đúng **1/4** ý → **`10%`** số điểm của câu (`0.10 × points`, tức `0,10` điểm trên câu `1,0` điểm).
   - Đúng **2/4** ý → **`25%`** số điểm của câu (`0.25 × points`, tức `0,25` điểm).
   - Đúng **3/4** ý → **`50%`** số điểm của câu (`0.50 × points`, tức `0,50` điểm).
   - Đúng **4/4** ý → **`100%`** số điểm của câu (`1.00 × points`, tức `1,00` điểm).
   - Đúng **0/4** ý hoặc bỏ trống → `0` điểm.
3. **`SHORT_ANSWER`:** chuẩn hóa chuỗi (cắt khoảng trắng thừa, không phân biệt hoa/thường, quy đổi dấu thập phân `,` ↔ `.`, khớp một trong các đáp án chuẩn cách nhau bởi `|`) → đúng đạt `100%` `points`, sai `0` điểm.
4. **`ESSAY`:** giữ `score = null`, lượt làm ở trạng thái `"SUBMITTED"` (`pendingManualCount > 0`) chờ GV chấm qua `POST /attempts/{attemptId}/grade`:
   ```json
   {
     "grades": [
       { "questionId": 2050, "score": 1.75, "teacherComment": "Lập luận chặt chẽ, dẫn chứng phù hợp; cần diễn đạt gọn hơn ở phần mở bài." }
     ]
   }
   ```
   Nếu đề không có câu `ESSAY` nào, ngay khi nộp trạng thái chuyển thẳng sang `"GRADED"` với `finalScore = autoScore`.

---

## 5. Thống kê kết quả & Tiến độ ôn tập (`NHD-05`)

| Method & Path | Quyền | Mô tả |
|---|---|---|
| `GET /exambank/exams/{examId}/statistics?classId=` | GV, TT/TP, GVU, BGH | Phổ điểm 10 khoảng (`[0,1), [1,2), ..., [9,10]`), điểm TB/trung vị/cao nhất/thấp nhất, số bài chờ chấm tự luận, và bảng tỉ lệ đúng từng câu (`questionStats[]`) |
| `GET /exambank/student/progress?subjectId=` | `student` | Tiến độ ôn tập của chính HS đang đăng nhập |
| `GET /exambank/stats/students/{studentId}?subjectId=` | HS chính mình, PH `VERIFIED`, GVCN lớp, GVBM, GVU, BGH | Tiến độ ôn tập của 1 HS: số đề được giao, số đề đã hoàn thành, điểm TB quy thang 10 theo môn (`bySubject[]`), danh sách chủ đề cần củng cố (`weakTopics[]` có tỉ lệ đúng `< 60%`) và lịch sử lượt làm gần nhất |

### Hình dạng `GET /exambank/exams/{examId}/statistics`
```json
{
  "examId": 12,
  "examTitle": "Đề thi thử Tốt nghiệp THPT môn Toán — Đợt 1",
  "totalPoints": 10.0,
  "classId": 29,
  "totalSubmittedOrGraded": 42,
  "gradedCount": 42,
  "pendingManualCount": 0,
  "averageScore": 7.15,
  "medianScore": 7.25,
  "minScore": 3.5,
  "maxScore": 9.75,
  "passRatePercent": 90.5,
  "spectrum": [
    { "bucket": "0-1", "min": 0.0, "max": 1.0, "count": 0 },
    { "bucket": "7-8", "min": 7.0, "max": 8.0, "count": 14 },
    { "bucket": "9-10", "min": 9.0, "max": 10.0, "count": 4 }
  ],
  "questionStats": [
    {
      "questionId": 1001,
      "ordinal": 1,
      "type": "MCQ",
      "difficulty": null,
      "topic": "Khối đa diện",
      "points": 0.25,
      "answeredCount": 42,
      "fullCreditCount": 36,
      "correctRatePercent": 85.7,
      "averageEarnedPoints": 0.21
    }
  ]
}
```

---

## 6. Cập nhật cấu hình 3 môn Cụm chuyên đề học tập theo Tổ hợp (QC đợt 4)

- Thay vì chọn 3 môn chuyên đề theo thứ tự chữ cái `subject_id`, `V35` bổ sung bảng cấu hình `subject_combination_study_topics(combination_id, subject_id, ordinal)` lưu tường minh **3 môn có cụm chuyên đề học tập** của từng tổ hợp môn (cho phép bao gồm cả môn bắt buộc Toán/Ngữ văn/Lịch sử theo đúng Kế hoạch giáo dục nhà trường CT 2018):
  - `DS-KHTN-1` (Lí – Hóa – Sinh – Tin): **`TOAN`, `LY`, `HOA`**
  - `DS-KHTN-2` (Lí – Hóa – Tin – Công nghệ): **`TOAN`, `LY`, `HOA`**
  - `DS-KHXH-1` (Địa – GDKT&PL – Tin – Công nghệ): **`VAN`, `DIA`, `GDCD`**
  - `DS-KHXH-2` (Lí – Địa – GDKT&PL – Sinh): **`VAN`, `SU`, `DIA`**
- `GET /api/v1/academic/subject-combinations` bổ sung trường `studyTopicSubjects: ["TOAN", "LY", "HOA"]` (tương thích ngược hoàn toàn), và `POST /api/v1/academic/subject-combinations` nhận tùy chọn `studyTopicSubjectIds` (nếu bỏ trống hệ thống mới fallback sang 3 môn tính điểm đầu tiên).
