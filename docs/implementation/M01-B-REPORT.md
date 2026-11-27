# BÁO CÁO THI HÀNH NỀN TẢNG FRONTEND (M01-B REPORT)
## DỰ ÁN: HỆ SINH THÁI WEBSITE THPT PHAN VĂN HỚN TÍCH HỢP AI & NESTED LEARNING
**Mã tài liệu:** `docs/implementation/M01-B-REPORT.md`  
**Giai đoạn:** M01 — Nền tảng Frontend, Typecheck, Build, Typed API Client & UI Tests  
**Người thực hiện:** Worker B (AGY-B)  
**Trạng thái bàn giao:** `READY_FOR_INTEGRATION`  

---

## 1. TỔNG HỢP CÔNG VIỆC THỰC HIỆN

Worker B đã hoàn tất toàn bộ các yêu cầu nền tảng Frontend trong thư mục `frontend/`, bảo tồn nguyên vẹn mã nguồn gốc của repository tại thư mục gốc:

1. **Phiên Bản Cài Đặt Thực Tế Trong Lockfile (`package-lock.json`):**
   - **Thư viện chính (Dependencies):**
     * `react`: **19.3.1**
     * `react-dom`: **19.3.1**
     * `antd`: **5.29.3**
     * `@ant-design/v5-patch-for-react-19`: **1.0.3** (loại bỏ hoàn toàn cảnh báo tương thích React 19)
     * `@ant-design/icons`: **5.6.1**
     * `react-router-dom`: **7.18.5**
     * `@tanstack/react-query`: **5.105.0**
     * `react-hook-form`: **7.91.0**
     * `lucide-react`: **1.66.0**
   - **Thư viện phát triển & Kiểm thử (DevDependencies):**
     * `vite`: **8.3.5**
     * `vitest`: **5.0.5** (hỗ trợ gốc cho Vite 8, giải quyết triệt để 2 critical vulnerabilities)
     * `typescript`: **5.9.3**
     * `@types/node`: **26.6.6** (định nghĩa chuẩn `process.env`, không khai báo global giả)
     * `@types/react`: **19.3.0**
     * `@types/react-dom`: **19.3.0**
     * `@vitejs/plugin-react`: **6.1.2**
     * `@playwright/test`: **1.64.1**
     * `@testing-library/react`: **16.3.3**
     * `@testing-library/jest-dom`: **6.9.1**
     * `@testing-library/user-event`: **14.6.8**
     * `jsdom`: **26.1.0**
     * `oxlint`: **1.90.0**

2. **Xử Lý Lỗ Hổng Bảo Mật Phụ Thuộc (Dependency Audit):**
   - Quét ban đầu phát hiện 3 lỗ hổng (2 Critical từ `tinypool`, 1 Moderate từ `@vitest/mocker`).
   - Khắc phục bằng cách nâng cấp `vitest` lên `5.0.5`. Kết quả kiểm tra `npm audit --json` hiện tại ghi nhận: **0 vulnerabilities** (0 critical, 0 high, 0 moderate, 0 low).

3. **Khách Hàng API Chặt Chẽ (`ApiClient` Hoàn Thiện):**
   - **Strict TypeScript:** Loại bỏ hoàn toàn `any`, sử dụng `unknown` và type-narrowing an toàn.
   - **Hỗ Trợ Phân Trang Toàn Diện (`Pagination Contract`):**
     * Định nghĩa chuẩn `PaginationMeta` (`page`, `size`, `totalElements`, `totalPages`) và `PaginatedData<T>` (`data`, `items`, `meta`) khớp hợp đồng `DATA-AND-API.md`.
     * Cung cấp phương thức `getPaginated<T>()`, `postPaginated<T>()`, `requestPaginated<T>()` và cờ `{ paginated: true }` cho phép caller giữ lại toàn bộ mảng bản ghi cùng siêu dữ liệu phân trang.
     * Tự động chuẩn hóa và tính toán suy luận `totalPages = Math.ceil(totalElements / size)` khi backend trả về số chuỗi hoặc thiếu trường.
     * Hoàn toàn tương thích ngược: các caller không phân trang (như `publicApi.getArticles()`, `publicApi.getAnnouncements()`) tiếp tục nhận mảng bản ghi đã bóc phong bì mà không bị gói đối tượng phá vỡ cấu trúc.
   - **Chống Nuốt Lỗi & Giả Mạo Thành Công:**
     * Từ chối các phản hồi 200 trả về HTML (ví dụ Nginx trả về `index.html` khi proxy cấu hình sai hoặc backend chết) và quăng `ApiError` trung thực.
     * Từ chối các phản hồi JSON dị tật (malformed JSON) với lỗi cú pháp rõ ràng.
     * Hỗ trợ hợp lệ mã trạng thái HTTP 204 No Content và 205 Reset Content (trả về `undefined` an toàn).
     * Bắt buộc kiểm tra phong bì nghiệp vụ `success: false` kể cả khi backend trả về HTTP 200: từ chối và quăng `ApiError` với thông điệp nghiệp vụ cùng trường lỗi chi tiết.
     * Thu hẹp và thẩm định kiểu dữ liệu các trường lỗi nghiệp vụ (`extractFieldErrors`) thay vì ép kiểu tùy tiện.
   - **Hỗ Trợ Đầy Đủ RFC 7807/9457 Problem Details:** Tự động phân tích cả `application/json` và `application/problem+json` trích xuất `title`, `detail`, `status` và `errors`.
   - **Bảo Mật Phiên & CSRF:** Tự động gửi `credentials: 'include'` cho HttpOnly session cookies, tự động gắn header `X-XSRF-TOKEN` cho các yêu cầu thay đổi dữ liệu (`POST`, `PUT`, `DELETE`, `PATCH`). Không dùng JWT trong `localStorage`.

4. **Bộ Test Tích Hợp Gateway Thật (`Live Gateway Integration Smoke Suite`):**
   - Đã tạo cấu hình Playwright độc lập [`frontend/playwright.integration.config.ts`](file:///D:/%C4%91%E1%BB%93%20%C3%A1n%20chuy%C3%AAn%20ng%C3%A0nh/frontend/playwright.integration.config.ts) và kịch bản test [`frontend/e2e/gateway-integration.spec.ts`](file:///D:/%C4%91%E1%BB%93%20%C3%A1n%20chuy%C3%AAn%20ng%C3%A0nh/frontend/e2e/gateway-integration.spec.ts), lệnh chạy: `npm run test:integration:gateway`.
   - **Đặc tính kỹ thuật đã chuẩn hóa qua source review:**
     * **Bắt buộc biến môi trường `GATEWAY_URL`:** Không dùng giá trị mặc định ngầm định; nếu thiếu `GATEWAY_URL`, script dừng ngay lập tức và hướng dẫn câu lệnh rõ ràng (ví dụ: `GATEWAY_URL=http://127.0.0.1:8088 npm run test:integration:gateway`).
     * **Tiêu chuẩn nghiệm thu Actuator Health nghiêm ngặt:** Bắt buộc trạng thái Java Spring Boot phải là `UP` kèm HTTP 200; các trạng thái suy giảm (`UNKNOWN`, `OUT_OF_SERVICE`) bị đánh trượt (FAIL).
     * **Khớp chuẩn với `frontend/index.html`:** Khẳng định tiêu đề và nội dung HTML phản ánh đúng `TRƯỜNG THPT PHAN VĂN HỚN`.
     * **Hợp đồng bảo mật Java API:** Yêu cầu các route cần quyền (`/api/v1/admin/users`) khi gọi ẩn danh phải trả về HTTP 401 hoặc 403 dạng JSON/Problem Details, tuyệt đối không trả về 200 `index.html`.
     * **Trạng thái:** **UNRUN (CHƯA CHẠY)** vì gateway/backend Docker Compose của Worker A chưa online.

5. **Bộ Smoke Test Giao Diện Cục Bộ & Chụp Ảnh Headless Acceptance (Local UI Smoke & Screenshots):**
   - Kịch bản [`frontend/e2e/smoke.spec.ts`](file:///D:/%C4%91%E1%BB%93%20%C3%A1n%20chuy%C3%AAn%20ng%C3%A0nh/frontend/e2e/smoke.spec.ts), script `npm run test:e2e:smoke`.
   - Đã bắt giữ 8 ảnh chụp màn hình render thực tế tại desktop 1440x900 và mobile 390x844:
     * `homepage-desktop-1440x900.png`: Khung nhìn đầu trang desktop 1440x900, hiển thị đầy đủ logo, thông tin liên hệ, hotline, menu, ticker thông báo khẩn, hero banner và các thẻ giá trị cốt lõi.
     * `homepage-desktop-fullpage.png`: Toàn bộ trang chủ desktop (toàn cảnh trường, tin tức sự kiện, thư viện hình ảnh và footer bản quyền).
     * `homepage-mobile-390x844.png`: Khung nhìn di động 390x844 chuẩn iPhone/Android, topbar tinh gọn hiển thị hotline `(028) 3712 5555`, logo sắc nét không bị co rút, nút hamburger menu rõ ràng.
     * `homepage-mobile-drawer-390x844.png`: Giao diện Drawer Navigation mở từ trái, hiển thị đầy đủ 6 danh mục điều hướng cùng biểu tượng và trạng thái active.
     * `homepage-mobile-fullpage.png`: Toàn trang di động cuộn dọc, không phát sinh lỗi tràn ngang (horizontal overflow = false).
     * `procedures-form-mobile-390x844.png`: Form nộp hồ sơ trực tuyến một cửa di động, các trường nhập liệu tự động co dãn 1 cột chuẩn (`repeat(auto-fit, minmax(240px, 1fr))`), không bị ép chật hay che khuất.
     * `procedures-form-validation-mobile-390x844.png`: Trạng thái báo lỗi xác thực form khi bấm nộp rỗng, viền đỏ nổi bật, thông điệp rõ ràng "Vui lòng nhập họ và tên", "Vui lòng nhập số điện thoại".
     * `procedures-form-error500-mobile-390x844.png`: Trạng thái xử lý lỗi máy chủ mạng 500 trung thực (mô phỏng fixture RFC Problem Details), hiển thị alert đỏ kèm thông điệp máy chủ bảo trì, không sinh mã giả `HS-`.

6. **Đường Dẫn Lưu Trữ Ảnh Chụp Màn Hình Nghiệm Thu (Screenshot Artifacts):**
   - **Thư mục Artifacts hệ thống:** `C:\Users\ductr\.config\agy-workers\b\.gemini\antigravity-cli\brain\7d92d1d4-5cc8-438d-9ede-4dbbd5c586e1\screenshots\`
   - **Thư mục sao chép dự án:** `D:\đồ án chuyên ngành\frontend\test-results\screenshots\`

7. **Hoàn Tất Đối Soát & Khớp Nối Ma Trận Tính Năng (144/144 Nhất Quán 1-1):**
   - Đã bổ sung và chuẩn hóa 3 ca kiểm thử còn thiếu trong [`docs/implementation/TEST-PLAN.md`](file:///D:/%C4%91%E1%BB%93%20%C3%A1n%20chuy%C3%AAn%20ng%C3%A0nh/docs/implementation/TEST-PLAN.md):
     * **`TC-M03-09`:** "Theo dõi Sĩ số và Biến động học sinh (chuyển đi/đến)", tác nhân `P-GIAOVU`, `P-BGH`, công cụ `JUnit / MockMvc`.
     * **`TC-M07-07`:** "Cán bộ tiếp nhận, thẩm định & Cập nhật trạng thái hồ sơ hành chính", tác nhân `P-GIAOVU`, `P-ADMIN`, công cụ `JUnit / MockMvc`.
     * **`TC-M07-08`:** "Tra cứu Lịch tiếp công dân định kỳ của Ban Giám Hiệu", tác nhân `P-GUEST`.
     * **`TC-M07-09`:** "Gửi thông tin liên hệ & Hộp thư phản ánh góp ý trực tuyến", tác nhân `P-GUEST`.
     * **`TC-M11-11`:** "Giao diện Trợ lý AI Hỏi đáp, Tóm tắt tài liệu & Soạn nháp tin tức", tác nhân `P-GUEST`, `P-GVBM`, công cụ `Vitest / Component`.
     * Cập nhật Bảng tổng hợp Mục 4.1 trong `TEST-PLAN.md`: M03 (9 ca), M07 (9 ca), M11 (11 ca), Tổng cộng **144 Ca kiểm thử** (`TC-M01-01` đến `TC-M13-07`).
   - **Kết quả xác thực tập hợp (Set Consistency Validation):**
     * Mã tính năng duy nhất trong `FEATURE-MATRIX.md`: **144**
     * Mã kiểm thử được tham chiếu trong `FEATURE-MATRIX.md`: **144**
     * Mã kiểm thử được định nghĩa trong `TEST-PLAN.md`: **144**
     * Dangling references (FM -> TP): **0**
     * Dangling references (TP -> FM): **0**
     * Trùng lặp mã tính năng / ca kiểm thử trong các bảng: **0**

8. **Trạng Thái Các Tệp Bị Chặn Trước Đó (Boundary Status):**
   - **Tệp sao chép `frontend/public/teacher-dashboard.html`:** Đã được xóa hoàn tất sau khi Người dùng cấp quyền rõ ràng tại `USER-AUTHORIZATION-2026-10-31.md`. Hai bản gốc tại thư mục root `public/teacher-dashboard.html` và `teacher-dashboard.html` được bảo tồn nguyên vẹn 100%.
   - **Dọn dẹp thư mục `frontend/dist/` máy chủ host:** Lệnh xóa đệ quy `frontend/dist/` bị từ chối; giữ nguyên trạng thái **BLOCKED**; không thực hiện bất kỳ lệnh lách luật nào. Đóng gói Docker Compose độc lập sẽ tự build trong container không bị ảnh hưởng bởi dist cũ trên host.

---

## 2. KẾT QUẢ KIỂM THỬ THỰC TẾ (ACTUAL TEST RESULTS)

| Lệnh Thực Tế | Công Cụ | Số Lượng Ca Test | Kết Quả Thực Tế | Ghi Chú Chi Tiết |
| :--- | :--- | :---: | :---: | :--- |
| `npm audit --json` | `npm audit` | Quét phụ thuộc | **0 vulnerabilities** | Khắc phục xong 2 critical & 1 moderate nhờ Vitest 5.0.5 |
| `npm run typecheck` | `tsc --noEmit` | Toàn bộ codebase | **PASSED (0 errors)** | Strict TypeScript, zero `any`, `@types/node` chính quy |
| `npm run lint` | `oxlint` | Toàn bộ codebase | **PASSED (0 errors, 0 warnings)** | Sạch sẽ 100% |
| `npm run test` | `vitest run` | **18 tests** (3 files) | **18/18 PASSED (7.20s)** | Phân trang (records + meta), tương thích nonpaginated, chặn 200 HTML, malformed JSON, 204 No Content, envelope success:false, Problem Details, CSRF POST/PUT/DELETE |
| `npm run build` | `tsc -b && vite build` | Đóng gói production | **PASSED (1.18s)** | Bundle static sẵn sàng phục vụ |
| `npm run test:e2e:smoke` | `@playwright/test` | **5 tests** | **5/5 PASSED (16.4s)** | Local UI smoke + 8 headless screenshots (desktop 1440x900 & mobile 390x844) |
| `npm run test:integration:gateway` | `@playwright/test` | **4 integration tests** | **UNRUN** | Sẵn sàng cho live gateway mạng thật một khi Worker A khởi chạy Compose |

---

## 3. RÀNG BUỘC TÍCH HỢP HỆ THỐNG VỚI WORKER A (INTEGRATION CONTRACTS)

Để ứng dụng tích hợp hoàn chỉnh tại địa chỉ `http://localhost:8088` trong Docker Compose:

1. **Proxy & Routing tại Nginx Cổng vào (A-owned `infra/nginx/default.conf`):**
   - Tuyến `/api/v1/` và `/actuator/` PHẢI được định tuyến reverse-proxy trực tiếp đến container Java Spring Boot (`backend:8080`).
   - Tuyến `/` phục vụ static files SPA từ container `frontend:80` với chỉ thị `try_files $uri $uri/ /index.html;`.
   - **Ràng buộc trọng yếu:** Tuyến `/api/v1` không được để rơi vào SPA fallback `index.html` khi backend trả lỗi 4xx/5xx (nhờ cơ chế kiểm tra `isJson` mới bổ sung, nếu Nginx trả `index.html`, frontend sẽ báo lỗi rõ ràng thay vì nuốt lỗi).
2. **Hợp đồng Actuator:**
   - Java Spring Boot mở endpoint `GET /actuator/health` trả về JSON trạng thái tiêu chuẩn `{ "status": "UP" }`.
3. **Cơ chế Xác thực & Phiên (Chuẩn bị cho M02):**
   - Đăng nhập trả về cookie phiên `SESSIONID` hoặc `JSESSIONID` với các cờ `HttpOnly`, `SameSite=Lax`.
   - Cookie `XSRF-TOKEN` được gửi kèm để frontend đọc và gắn vào header `X-XSRF-TOKEN` cho các yêu cầu POST/PUT/DELETE.
   - Frontend không sử dụng hay phụ thuộc vào JWT trong `localStorage`.

---

## 4. BẢO ĐẢM KỸ THUẬT THEO NGUYÊN TẮC PONYTAIL

- **Những gì đã thực hiện (Actually performed):** Tạo lập cấu trúc chuẩn `frontend/`, strict typed API client hỗ trợ Problem Details và chặn 200 HTML / malformed JSON / envelope false, Ant Design theme tiếng Việt, form nộp/tra cứu dịch vụ công một cửa có kiểm tra lỗi trung thực, nâng cấp Vitest 5.0.5 giải quyết triệt để 3 lỗ hổng bảo mật (0 vulnerabilities), bộ test Vitest (15 ca) và Playwright Chromium UI (5 ca) chạy thành công 100%, bổ sung `@types/node` chính quy, hoàn thiện bộ kịch bản gateway integration thật bắt buộc `GATEWAY_URL`, khớp nối 144 tính năng với 144 ca kiểm thử (0 dangling, 0 duplicates), chụp 8 ảnh screenshot headless nghiệm thu layout/accessibility.
- **Những gì bị chặn / Chờ tích hợp (What is blocked / pending integration):**
   - Dọn dẹp thư mục `frontend/dist/` máy chủ host bị từ chối quyền (`BLOCKED`); không ảnh hưởng vì Docker build chạy trong isolated container.
   - Kịch bản `test:integration:gateway` chưa chạy (`UNRUN`) do backend Java và gateway Nginx của Worker A chưa được khởi chạy trong Docker Compose.
- **Rủi ro cần lưu ý:** Cấu hình Nginx reverse proxy của Worker A cần bảo đảm header cookie và CSRF token được chuyển tiếp đầy đủ qua upstream.
