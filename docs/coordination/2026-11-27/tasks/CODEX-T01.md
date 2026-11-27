# CODEX-T01 — Hợp đồng API trang chính + chuyển phần lấy tin sang Java (chưa cần DB)

Bên làm: **Codex** · Thư mục: `D:\Đồ án chuyên ngành\agents\codex` · Nhánh: `codex/work`
Kế hoạch liên quan: Kế hoạch 1 mục 4.0 (bước 2), Kế hoạch 2 mục V24.

## Bối cảnh
Trang chính của trường (`phan-van-hon-local/web-chinh`) là HTML/JS thuần, backend là mã kiểu Worker chạy bằng Node:
- `phan-van-hon-local/web-chinh/worker/index.js` — router và 9 API: `/api/home`, `/api/category`, `/api/article`, `/api/search`, `/api/service`, `/api/source-photo`, `/api/document`, `/api/questions`, `/api/questions/challenge`.
- `phan-van-hon-local/web-chinh/worker/official-updates.js` — 14 nguồn tin (`officialSources`), 10 chuyên mục (`updateFeeds`, `supplementedSections`), bộ lọc (`relevantEducation`, `awarenessTopic`…), làm mới mỗi 3 phút, lỗi nguồn thì dùng bản lưu (`cached:true`).
- Bản đang chạy để đối chiếu: `http://127.0.0.1:8800` (do Claude giữ chạy; đừng dừng).

Mục tiêu cuối (các việc sau): backend Java trả **đúng JSON** như bản Node, giao diện HTML không phải sửa. Việc này là nền móng, **chưa nối DB, chưa mở endpoint thật**.

## Việc cần làm
1. **Hợp đồng API** → viết `D:\Đồ án chuyên ngành\pvh-web\docs\coordination\2026-11-27\contracts\PORTAL-API.md`:
   - Với từng API trong 9 API: method, tham số (kiểu, giới hạn, giá trị hợp lệ — ví dụ `categoryPattern`, `linkPattern`), cấu trúc JSON trả về (đủ từng trường, kiểu, trường nào có thể null), mã lỗi, khi nào `cached:true`, bộ nhớ đệm bao lâu.
   - Danh sách 14 nguồn: khóa, tên, URL, loại (RSS/HTML), cách đọc, bộ lọc áp dụng.
   - 10 chuyên mục: đường dẫn → khóa → các nguồn → bộ lọc → cách gộp với tin của trường.
   - Lấy ví dụ JSON thật bằng cách gọi `http://127.0.0.1:8800/api/...` (lưu mẫu vào `evidence/CODEX-T01/samples/`).
   - Ghi rõ những trường **phụ thuộc thời gian** (ví dụ `checkedAt`) để khi so sánh bỏ qua.
2. **Mã Java phần lấy tin** (chưa dùng DB) trong package mới `vn.edu.thptphanvanhon.backend.modules.portal`:
   - `NewsSourceRegistry`: 14 nguồn + 10 chuyên mục, đúng như bản JS.
   - Bộ đọc RSS và bộ đọc HTML cho từng kiểu nguồn, cho ra cùng các trường như bản JS (tiêu đề, link, ngày, ảnh bìa, loại văn bản, số văn bản, chủ đề…).
   - Bộ lọc và gộp chuyên mục (`relevantEducation`, `awarenessTopic`, lọc tuyển sinh, `officialDocumentFields`, `joinOfficialArticles`…).
   - HTTP client: timeout, **không tự theo redirect** (bản JS dùng `redirect:"manual"`), giới hạn dung lượng tải, chỉ cho phép đúng các host trong danh sách nguồn.
   - Dùng thư viện đã có trong `pom.xml`. Nếu cần thêm thư viện (ví dụ jsoup để đọc HTML) → **hỏi trước** bằng `questions/CODEX-T01-Q1.md`, chưa tự sửa `pom.xml`.
3. **Test** (JUnit, không gọi mạng):
   - Tải mẫu HTML/RSS thật của từng nguồn **một lần** vào `backend/src/test/resources/portal-fixtures/` (ghi nguồn và ngày tải trong `README.md` của thư mục đó).
   - Test từng bộ đọc: số tin, tiêu đề, link, ngày, ảnh bìa khớp với kết quả bản JS trên cùng mẫu (chạy bản JS trên mẫu để lấy kết quả chuẩn nếu cần).
   - Test bộ lọc/gộp chuyên mục.

## Không được làm
- Không tạo migration, không sửa `SecurityConfig`, `application*.yml`, `pom.xml`, frontend, `phan-van-hon-local/**`.
- Không mở endpoint `/api/...` thật (để CODEX-T02, sau khi Claude có V24 và bản chuẩn).
- Không gọi mạng trong test.

## Chạy và kiểm tra
```powershell
cd 'D:\Đồ án chuyên ngành\agents\codex'
git merge master
. .\infra\scripts\native-env.ps1; Import-NativeEnv (Resolve-Path .\.env).Path
$env:MAVEN_ARGS='-Dmaven.compiler.proc=full'
cd backend; .\mvnw.cmd test
```
(Test dùng DB riêng `thptphanvanhon_codex_test` qua `.env`.)

## Tiêu chí xong
- [ ] `contracts/PORTAL-API.md` đủ 9 API, 14 nguồn, 10 chuyên mục, có mẫu JSON thật.
- [ ] Package `modules/portal` biên dịch được; test bộ đọc + bộ lọc qua.
- [ ] `.\mvnw.cmd test` toàn bộ backend qua (không làm hỏng test cũ).
- [ ] Commit trên `codex/work`; báo cáo `reports/CODEX-T01-REPORT.md` theo mẫu, kèm số test chạy thật.
