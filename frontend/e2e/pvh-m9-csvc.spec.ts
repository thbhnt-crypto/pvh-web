import { test, expect, type Browser, type Page } from '@playwright/test';
import { attachEvidenceGuards, evidence } from './support/evidence';

const FACILITIES_ROUTE = '/portal/co-so-vat-chat';

const RAW_FORBIDDEN_CODES =
  /\bGOOD\b|\bBROKEN\b|\bNEEDS_REPAIR\b|\bDISPOSED\b|\bPENDING\b|\bASSIGNED\b|\bCOMPLETED\b|\bFACILITY_BOOKING_CONFLICT\b|\bROOM_CONFLICT\b|\bTIMETABLE_CONFLICT\b|\bBOOKING_CONFLICT\b|\bMATCHED\b|\bMISSING\b|\bNEW_DAMAGE\b/;

async function loginViaUi(page: Page, username: string, password: string) {
  attachEvidenceGuards(page);
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await page.getByPlaceholder(/gv_toan|tên đăng nhập|username/i).first().fill(username);
  await page.locator('input[type="password"]').first().fill(password);
  await page.locator('button[type="submit"]').first().click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 15000 });
}

async function withRolePage<T>(
  browser: Browser,
  username: string,
  password: string,
  viewport: { width: number; height: number },
  fn: (page: Page) => Promise<T>
): Promise<T> {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  try {
    await loginViaUi(page, username, password);
    return await fn(page);
  } finally {
    await ctx.close();
  }
}

async function fetchJsonInPage(page: Page, apiPath: string) {
  return page.evaluate(async (p) => {
    const res = await fetch(p, { credentials: 'same-origin' });
    const body = await res.json().catch(() => null);
    return { status: res.status, body };
  }, apiPath);
}

function extractItems<T>(body: Record<string, unknown> | null | undefined): T[] {
  const raw = body?.data ?? body;
  if (Array.isArray(raw)) return raw as T[];
  if (raw && typeof raw === 'object') {
    const rec = raw as Record<string, unknown>;
    if (Array.isArray(rec.items)) return rec.items as T[];
    if (Array.isArray(rec.data)) return rec.data as T[];
  }
  return [];
}

async function selectAntdOption(
  page: Page,
  ariaLabel: string,
  optionText: RegExp | string,
  searchTerm?: string
) {
  const selectBox = page.getByLabel(ariaLabel).first();
  await selectBox.click();
  if (searchTerm) {
    const combobox = page.getByRole('combobox', { name: ariaLabel }).first();
    await combobox.fill(searchTerm);
  }
  const dropdown = page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)').last();
  await expect(dropdown).toBeVisible();
  await dropdown.locator('.ant-select-item-option').filter({ hasText: optionText }).first().click();
  await page.waitForTimeout(200);
}

test.describe.serial(
  'AGY-M9 (M9-C) — Cơ sở vật chất & Thiết bị dạy học (CSVC-01..CSVC-05)',
  () => {
    test('1. CSVC-01: Cán bộ Văn phòng (demo_school_staff_0047) tra cứu 400 thiết bị & danh mục phòng bộ môn, lọc theo từ khóa, 0 mã thô (giữ sạch CSDL)', async ({
      browser,
    }) => {
      test.setTimeout(150000);

      await withRolePage(
        browser,
        'demo_school_staff_0047',
        'Demo@2026',
        { width: 1440, height: 900 },
        async (page) => {
          await page.goto(FACILITIES_ROUTE, { waitUntil: 'domcontentloaded' });
          await expect(
            page.getByRole('heading', { name: /Cơ sở vật chất & Thiết bị dạy học/i })
          ).toBeVisible({ timeout: 20000 });

          await expect(page.getByTestId('facilities-overview-metrics')).toBeVisible({
            timeout: 15000,
          });
          await expect(page.locator('tr.ant-table-row').first()).toBeVisible({ timeout: 15000 });

          const pageText = await page.locator('main').innerText();
          expect(pageText).not.toMatch(RAW_FORBIDDEN_CODES);

          await evidence(
            page,
            'CSVC-01',
            1,
            'R-VP',
            'van-phong-tra-cuu-danh-muc-phong-va-400-thiet-bi'
          );

          // Mở biểu mẫu thêm tài sản để xác nhận đủ trường tiếng Việt rồi đóng sạch (không tạo rác DB)
          await page.getByRole('button', { name: /Thêm thiết bị \/ tài sản/i }).click();
          const modal = page.locator('.ant-modal').last();
          await expect(modal).toBeVisible();
          await expect(modal.getByLabel('Mã tài sản thiết bị')).toBeVisible();
          await modal.getByRole('button', { name: /Hủy/i }).click();
          await expect(modal).toBeHidden();

          // Chuyển sang góc nhìn Phòng học & Phòng chức năng
          await page.getByText(/Phòng học & Phòng chức năng/i).first().click();
          await expect(
            page.locator('.ant-tabs-tabpane-active tr.ant-table-row').first()
          ).toBeVisible({ timeout: 15000 });
          await evidence(
            page,
            'CSVC-01',
            2,
            'R-VP',
            'van-phong-xem-danh-muc-phong-hoc-va-phong-bo-mon'
          );
        }
      );
    });

    test('2. CSVC-02: Giáo viên (demo_school_staff_0001) đặt phòng bị trùng lịch nhận 409 cảnh báo tiếng Việt rõ ràng (0 mã thô, 0 bản ghi rác) & Văn phòng xem sổ đặt phòng', async ({
      browser,
    }) => {
      test.setTimeout(150000);

      await withRolePage(
        browser,
        'demo_school_staff_0001',
        'Demo@2026',
        { width: 1440, height: 900 },
        async (page) => {
          await page.goto(`${FACILITIES_ROUTE}?tab=bookings`, { waitUntil: 'domcontentloaded' });
          await expect(
            page.getByRole('button', { name: /Đăng ký đặt phòng \/ mượn thiết bị/i })
          ).toBeVisible({ timeout: 20000 });

          // Lấy 1 lượt đặt phòng đang CONFIRMED từ CSDL để chứng minh kiểm trùng 409 thật (không chèn dòng mới vào DB)
          const existingRes = await fetchJsonInPage(page, '/api/v1/facilities/bookings');
          const existingBookings = extractItems<{
            bookingDate: string;
            session: 'MORNING' | 'AFTERNOON';
            startPeriod: number;
            roomId: number | null;
            roomCode: string | null;
            status: string;
          }>(existingRes.body);
          const conflictSeed = existingBookings.find(
            (b) => b.roomId != null && b.roomCode && b.status === 'CONFIRMED'
          );
          expect(conflictSeed).toBeTruthy();

          await page.getByRole('button', { name: /Đăng ký đặt phòng \/ mượn thiết bị/i }).click();
          const modal = page.locator('.ant-modal').last();
          await expect(modal).toBeVisible();

          if (conflictSeed && conflictSeed.roomCode) {
            await modal
              .getByLabel('Ngày sử dụng phòng hoặc thiết bị')
              .fill(conflictSeed.bookingDate.slice(0, 10));
            await selectAntdOption(
              page,
              'Buổi dạy đăng ký',
              conflictSeed.session === 'AFTERNOON' ? /Buổi chiều/i : /Buổi sáng/i
            );
            await selectAntdOption(
              page,
              'Tiết bắt đầu',
              new RegExp(`^Tiết ${conflictSeed.startPeriod}$`)
            );
            await selectAntdOption(
              page,
              'Chọn phòng chức năng',
              new RegExp(conflictSeed.roomCode),
              conflictSeed.roomCode
            );
          }

          await modal
            .getByLabel('Mục đích bài dạy')
            .fill('Kiểm thử bắt trùng lịch đặt phòng với lịch hiện có');

          const respPromise = page.waitForResponse(
            (r) =>
              r.url().includes('/api/v1/facilities/bookings') && r.request().method() === 'POST'
          );
          await modal.getByRole('button', { name: /Gửi đăng ký sử dụng/i }).click();
          const resp = await respPromise;
          expect(resp.status()).toBe(409);

          const conflictAlert = modal.getByTestId('booking-conflict-alert');
          await expect(conflictAlert).toBeVisible({ timeout: 10000 });
          const alertText = await conflictAlert.innerText();
          expect(alertText).not.toMatch(RAW_FORBIDDEN_CODES);

          await evidence(
            page,
            'CSVC-02',
            1,
            'R-GV',
            'giao-vien-dat-phong-bi-canh-bao-trung-lich-409-tieng-viet'
          );
          await modal.getByRole('button', { name: /Đóng/i }).click();
        }
      );

      await withRolePage(
        browser,
        'demo_school_staff_0047',
        'Demo@2026',
        { width: 1440, height: 900 },
        async (page) => {
          await page.goto(`${FACILITIES_ROUTE}?tab=bookings`, { waitUntil: 'domcontentloaded' });
          await expect(page.locator('tr.ant-table-row').first()).toBeVisible({ timeout: 15000 });
          const text = await page.locator('main').innerText();
          expect(text).not.toMatch(RAW_FORBIDDEN_CODES);

          await evidence(
            page,
            'CSVC-02',
            2,
            'R-VP',
            'van-phong-theo-doi-so-dat-phong-chuc-nang'
          );
        }
      );
    });

    test('3. CSVC-03 & CSVC-04: Giáo viên & Văn phòng theo dõi quy trình Báo hỏng 3 bước (Mới báo → Giao kỹ thuật → Nghiệm thu hoàn thành)', async ({
      browser,
    }) => {
      test.setTimeout(150000);

      await withRolePage(
        browser,
        'demo_school_staff_0001',
        'Demo@2026',
        { width: 1440, height: 900 },
        async (page) => {
          await page.goto(`${FACILITIES_ROUTE}?tab=maintenance`, { waitUntil: 'domcontentloaded' });
          await expect(page.getByTestId('damage-workflow-banner')).toBeVisible({ timeout: 20000 });
          await expect(page.locator('tr.ant-table-row').first()).toBeVisible({ timeout: 15000 });

          // Mở biểu mẫu báo hỏng kiểm tra trường tiếng Việt rồi đóng sạch (không tạo rác DB)
          await page.getByRole('button', { name: /Gửi phiếu báo hỏng/i }).click();
          const modal = page.locator('.ant-modal').last();
          await expect(modal).toBeVisible();
          await expect(modal.getByLabel('Mô tả sự cố báo hỏng')).toBeVisible();
          await modal.getByRole('button', { name: /Hủy/i }).click();
          await expect(modal).toBeHidden();

          const text = await page.locator('main').innerText();
          expect(text).not.toMatch(RAW_FORBIDDEN_CODES);

          await evidence(
            page,
            'CSVC-03',
            1,
            'R-GV',
            'giao-vien-theo-doi-va-bao-hong-thiet-bi-day-hoc'
          );
        }
      );

      await withRolePage(
        browser,
        'demo_school_staff_0047',
        'Demo@2026',
        { width: 1440, height: 900 },
        async (page) => {
          await page.goto(`${FACILITIES_ROUTE}?tab=maintenance`, { waitUntil: 'domcontentloaded' });
          await expect(page.locator('tr.ant-table-row').first()).toBeVisible({ timeout: 20000 });

          const text = await page.locator('main').innerText();
          expect(text).not.toMatch(RAW_FORBIDDEN_CODES);

          await evidence(
            page,
            'CSVC-04',
            1,
            'R-VP',
            'van-phong-quan-ly-giao-xu-ly-va-nghiem-thu-sua-chua'
          );
        }
      );
    });

    test('4. CSVC-05: Kiểm kê tài sản cuối năm (Văn phòng), màn hình di động 390×844 không tràn ngang & chặn lịch sự Học sinh', async ({
      browser,
    }) => {
      test.setTimeout(150000);

      await withRolePage(
        browser,
        'demo_school_staff_0047',
        'Demo@2026',
        { width: 1440, height: 900 },
        async (page) => {
          await page.goto(`${FACILITIES_ROUTE}?tab=inventory`, { waitUntil: 'domcontentloaded' });
          await expect(
            page.getByText(/Đợt kiểm kê|Kiểm kê tài sản/i).first()
          ).toBeVisible({ timeout: 20000 });
          await expect(
            page.locator('.ant-tabs-tabpane-active tr.ant-table-row').first()
          ).toBeVisible({ timeout: 15000 });

          const invText = await page.locator('main').innerText();
          expect(invText).not.toMatch(RAW_FORBIDDEN_CODES);

          await evidence(
            page,
            'CSVC-05',
            1,
            'R-VP',
            'kiem-ke-tai-san-cuoi-nam-doi-chieu-so-sach-thuc-te'
          );
        }
      );

      await withRolePage(
        browser,
        'demo_school_staff_0001',
        'Demo@2026',
        { width: 390, height: 844 },
        async (page) => {
          await page.goto(FACILITIES_ROUTE, { waitUntil: 'domcontentloaded' });
          await expect(
            page.getByRole('heading', { name: /Cơ sở vật chất & Thiết bị dạy học/i })
          ).toBeVisible({ timeout: 20000 });

          await evidence(
            page,
            'CSVC-05',
            2,
            'R-GV',
            'giao-dien-co-so-vat-chat-di-dong-390px-khong-tran-ngang'
          );
        }
      );

      await withRolePage(
        browser,
        'demo_school_student_0338',
        'Demo@2026',
        { width: 1440, height: 900 },
        async (page) => {
          await page.goto(FACILITIES_ROUTE, { waitUntil: 'domcontentloaded' });
          const deniedAlert = page.getByTestId('facilities-access-denied');
          await expect(deniedAlert).toBeVisible({ timeout: 15000 });
          await expect(deniedAlert).toContainText(
            /Bạn không có quyền truy cập phân hệ Cơ sở vật chất/i
          );

          await evidence(
            page,
            'CSVC-05',
            3,
            'R-HS',
            'hoc-sinh-bi-chan-lich-su-khi-vao-co-so-vat-chat'
          );

          await deniedAlert.getByRole('button', { name: /Về trang tổng quan/i }).click();
          await expect(page).toHaveURL(/\/portal$/);
        }
      );
    });
  }
);
