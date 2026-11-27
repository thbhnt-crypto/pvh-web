# CODEX-M1 — MỐC LỚN: chuyển toàn bộ backend trang chính sang Java (khớp bản chuẩn)

Bên làm: **Codex** · Thư mục: `D:\Đồ án chuyên ngành\agents\codex` · Nhánh: `codex/work`
Gộp và thay thế: CODEX-T01 (đang làm — giữ nguyên phần đã xong), CODEX-T02, CODEX-T03 dự kiến.
Kế hoạch: Kế hoạch 1 mục 4.0 bước 2 · Kế hoạch 2 mục V24 · Kế hoạch 3 tiêu chí TH-03, TH-05, TH-08.

**Cách làm theo mốc:** tự làm trọn các phần A → E theo thứ tự, commit từng phần trên `codex/work`. **Không cần báo từng phần.** Chỉ nhắn hộp thư khi bị chặn (thiếu quyền sửa file dùng chung, cần thêm thư viện, mâu thuẫn dữ liệu). Báo cáo **một lần** khi xong cả mốc.

## Điều kiện Claude chuẩn bị (lấy bằng `git merge master`)
- **V24** (`news_sources`, `news_sections`, `news_section_paths`, `news_section_sources`, `external_news_items`, `news_sync_runs`, `public_questions`, `public_question_challenges`) đã có dữ liệu danh mục 14 nguồn trang chính + 3 nguồn thư viện, 11 chuyên mục, ánh xạ đường dẫn. Claude sẽ nhắn hộp thư khi đã gộp vào `master`.
- `SecurityConfig`: `GET /api/v1/portal/**` và `POST /api/v1/portal/questions` được mở công khai; POST hỏi đáp được miễn CSRF (bảo vệ bằng mã chống spam + giới hạn tần suất). Claude làm cùng lúc với V24.
- `application.yml`: thuộc tính `app.portal.news-sync.enabled` (mặc định `true`; `false` trong profile test). Dùng nó để bật/tắt tác vụ định kỳ.
- Bản chuẩn: `D:\Đồ án chuyên ngành\pvh-web\docs\baseline\2026-11-27\api\portal--*.json` (34 lời gọi, có `shape` và `body`).

## Phần A — Hợp đồng + bộ đọc tin (chính là CODEX-T01)
Như phiếu `tasks/CODEX-T01.md`: `contracts/PORTAL-API.md`, package `modules/portal`, bộ đọc RSS/HTML 14 nguồn, bộ lọc/gộp chuyên mục, test bằng mẫu đã lưu.

## Phần B — Lưu tin vào DB + tác vụ định kỳ
- Mỗi nguồn `enabled` chạy theo `refresh_seconds` (180 giây trang chính, 600 giây thư viện); có khóa để một nguồn không chạy chồng.
- Ghi `external_news_items`: **trùng `external_url` thì cập nhật** (tiêu đề, ảnh, ngày, `last_seen_at`), không tạo mới. Ghi `news_sync_runs` mỗi lần chạy; cập nhật `news_sources.last_*`, `failure_count`.
- Nguồn lỗi: **giữ tin cũ**, đánh dấu để API trả `cached:true` giống bản Node.
- Tin `hidden = true` không xuất hiện ở API công khai.

## Phần C — 9 endpoint trang chính + tin thư viện, **đúng JSON bản Node**
Đường dẫn Java (giao diện HTML sẽ được Claude chuyển sang các đường dẫn này khi khớp):

| Bản Node | Java |
|---|---|
| `GET /api/home` | `GET /api/v1/portal/home` |
| `GET /api/category?url=&key=&sx=` | `GET /api/v1/portal/category` |
| `GET /api/article?url=` | `GET /api/v1/portal/article` |
| `GET /api/search?q=` | `GET /api/v1/portal/search` |
| `GET /api/service?path=&…` | `GET /api/v1/portal/service` |
| `GET /api/document?article=&index=` | `GET /api/v1/portal/document` (trả tệp, giữ header như bản Node) |
| `GET /api/source-photo?article=&index=` | `GET /api/v1/portal/source-photo` (trả ảnh) |
| `GET /api/questions/challenge` | `GET /api/v1/portal/questions/challenge` |
| `POST /api/questions` | `POST /api/v1/portal/questions` (lưu `public_questions`, kiểm `public_question_challenges`, giới hạn tần suất bằng cơ chế `PublicRateLimiter`/`public_rate_limits` có sẵn) |
| `GET /thu-vien-so/api/news` | `GET /api/v1/portal/library-news` (3 nguồn LIBRARY) |

- Tham số, kiểm tra đầu vào, mã lỗi (400/404/405), thông báo lỗi, `cached`, `checkedAt`, thứ tự bài: **giống bản Node**. Các API `category/article/search/service/document/source-photo` hiện đang đọc trực tiếp trang `thptphanvanhon.hcm.edu.vn` — chuyển nguyên logic đó sang Java (chỉ cho phép đúng host/đường dẫn như `categoryPattern`, `linkPattern`, `publicServices` của bản Node), có bộ nhớ đệm như bản Node.
- Không đổi trang HTML của trang chính.

## Phần D — Đối chiếu tự động với bản Node
- Công cụ so sánh trong thư mục mới `tools/parity/` (thư mục của Codex): với **mỗi** đường dẫn trong `docs/baseline/2026-11-27/index.json` nhóm `portal`, gọi cùng lúc bản Node (`http://127.0.0.1:8800/api/...`) và bản Java (`http://127.0.0.1:8180/api/v1/portal/...`), so **mã trạng thái + cấu trúc + giá trị** (bỏ qua `timeVaryingFields`; tin tức so theo tập link/tiêu đề của cùng thời điểm, cho phép lệch do nguồn vừa đổi).
- Xuất bảng kết quả `evidence/CODEX-M1/parity.md` + JSON chi tiết. Mục tiêu: **34/34 khớp** (chỗ lệch có chủ đích phải giải thích).

## Phần E — Test
- JUnit: bộ đọc, bộ lọc, gộp chuyên mục, upsert theo `external_url`, nguồn lỗi giữ tin cũ, ẩn tin, hỏi đáp (mã đúng/sai/hết hạn/dùng lại, quá tần suất), kiểm tra đầu vào từng endpoint. Không gọi mạng trong test.
- `.\mvnw.cmd test` toàn bộ backend qua.

## Không được làm
- Không tạo/sửa migration (cần bảng/cột mới → nhắn Claude). Không sửa `SecurityConfig`, `application*.yml`, `pom.xml`, frontend, `infra/**`, `phan-van-hon-local/**`.
- Không dừng/khởi động lại bản chính (5173/8080/8800/5180). Backend của bạn chạy ở 8180 với DB `thptphanvanhon_codex`.

## Chạy
```powershell
cd 'D:\Đồ án chuyên ngành\agents\codex'
git merge master
. .\infra\scripts\native-env.ps1; Import-NativeEnv (Resolve-Path .\.env).Path
$env:MAVEN_ARGS='-Dmaven.compiler.proc=full'; $env:SPRING_PROFILES_ACTIVE='demo'; $env:SERVER_ADDRESS='127.0.0.1'
cd backend
.\mvnw.cmd test                 # DB test riêng thptphanvanhon_codex_test
.\mvnw.cmd spring-boot:run      # backend 8180 cho Phần D
```

## Tiêu chí xong mốc
- [ ] Phần A–E xong, commit trên `codex/work`.
- [ ] `evidence/CODEX-M1/parity.md`: 34/34 lời gọi trang chính khớp (hoặc lệch có giải thích) + tin thư viện khớp cấu trúc.
- [ ] `.\mvnw.cmd test` qua toàn bộ (ghi số test thật).
- [ ] Báo cáo `reports/CODEX-M1-REPORT.md` theo mẫu.
