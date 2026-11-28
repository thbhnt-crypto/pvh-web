import { test, expect, type Browser, type Page } from '@playwright/test';
import { attachEvidenceGuards, evidence } from './support/evidence';

/**
 * Kịch bản Playwright E2E thật cho AGY-M11 Phần A:
 * Phân hệ Kiểm tra lại & Rèn luyện trong hè (Điều 13–14 Thông tư 22/2021/TT-BGDĐT).
 *
 * Bảo đảm 0 ô nhiễm CSDL mẫu (chỉ đọc, lọc, chuyển năm học, mở Drawer lịch sử Revision,
 * kiểm chứng phân quyền API & responsive 390×844).
 */

const ACCOUNTS = {
  bghUser: 'demo_school_staff_0043',
  giaoVuUser: 'demo_school_staff_0046',
  gvcnUser: 'demo_school_staff_0033',
  gvbmUser: 'demo_school_staff_0005',
  studentUser: 'demo_school_student_0338',
  guardianUser: 'demo_school_guardian_0337',
  librarianUser: 'demo_school_staff_0049',
  password: 'Demo@2026',
};

const FORBIDDEN_RAW_CODES =
  /\b(?:FINALIZED|PENDING|LEN_LOP|O_LAI_LOP|HOAN_THANH_CT|CHUA_HOAN_THANH_CT|RE_EXAM_AND_TRAINING|RE_EXAM_ONLY|SUMMER_TRAINING_ONLY|RETEST_FORBIDDEN|CHUA_DAT)\b/;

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

async function selectAntdOption(page: Page, ariaLabel: string, optionText: RegExp | string) {
  const trigger = page.getByLabel(ariaLabel).first();
  await trigger.click();
  const dropdown = page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)').last();
  await expect(dropdown).toBeVisible({ timeout: 10000 });
  await dropdown.locator('.ant-select-item-option').filter({ hasText: optionText }).first().click();
  await page.waitForTimeout(350);
}

test.describe.serial(
  'AGY-M11 Phần A — Kiểm tra lại & Rèn luyện trong hè (KTL-01..KTL-04, Phân quyền & Di động 390×844)',
  () => {
    test('1. KTL-01..KTL-04: BGH xem danh sách diện 2025–2026 (11 HS) & 2024–2025 (13 HS), kiểm tra các tab điểm/rèn luyện hè & mở Drawer Lịch sử Revision Học bạ', async ({
      browser,
    }) => {
      test.setTimeout(150000);

      await withRolePage(
        browser,
        ACCOUNTS.bghUser,
        ACCOUNTS.password,
        { width: 1440, height: 900 },
        async (page) => {
          await page.goto('/portal/kiem-tra-lai', { waitUntil: 'domcontentloaded' });
          await expect(
            page.getByRole('heading', { name: /Kiểm tra lại & Rèn luyện trong hè/i })
          ).toBeVisible({ timeout: 20000 });

          // Kiểm tra trích dẫn pháp lý Điều 13 & Điều 14 Thông tư 22/2021/TT-BGDĐT
          const legalBanner = page.getByTestId('retest-legal-banner');
          await expect(legalBanner).toBeVisible();
          await expect(legalBanner).toContainText(/Điều 13/i);
          await expect(legalBanner).toContainText(/Điều 14/i);

          await expect(page.getByTestId('retest-summary-metrics')).toBeVisible();
          await expect(
            page.locator('.ant-tabs-tabpane-active .ant-table-tbody tr.ant-table-row').first()
          ).toBeVisible({ timeout: 20000 });

          // Đối chiếu API năm học 2025–2026 (11 hồ sơ) & 2024–2025 (13 hồ sơ)
          const yearsRes = await fetchJsonInPage(page, '/api/v1/academic-years');
          expect(yearsRes.status).toBe(200);
          const years: Array<{ id: number; name: string }> = yearsRes.body?.data ?? [];
          const y2025 = years.find((y) => /2025\s*[-–]\s*2026/.test(y.name));
          const y2024 = years.find((y) => /2024\s*[-–]\s*2025/.test(y.name));
          expect(y2025).toBeTruthy();
          expect(y2024).toBeTruthy();

          const cases2025Res = await fetchJsonInPage(page, `/api/v1/retest/years/${y2025!.id}/cases`);
          expect(cases2025Res.status).toBe(200);
          const cases2025 = cases2025Res.body?.data ?? [];
          expect(cases2025.length).toBeGreaterThanOrEqual(11);

          const cases2024Res = await fetchJsonInPage(page, `/api/v1/retest/years/${y2024!.id}/cases`);
          expect(cases2024Res.status).toBe(200);
          const cases2024 = cases2024Res.body?.data ?? [];
          expect(cases2024.length).toBeGreaterThanOrEqual(13);

          const bodyText2025 = await page.locator('body').innerText();
          expect(bodyText2025).not.toMatch(FORBIDDEN_RAW_CODES);

          await evidence(
            page,
            'KTL-01',
            1,
            'R-BGH',
            'bgh-danh-sach-dien-kiem-tra-lai-2025-2026'
          );

          // Chuyển năm học sang 2024–2025 (13 hồ sơ)
          await selectAntdOption(page, 'Chọn năm học kiểm tra lại', /2024\s*[-–]\s*2025/);
          await expect(
            page.locator('.ant-tabs-tabpane-active .ant-table-tbody tr.ant-table-row').first()
          ).toBeVisible({ timeout: 15000 });
          await evidence(
            page,
            'KTL-01',
            2,
            'R-BGH',
            'bgh-chuyen-nam-hoc-2024-2025-13-ho-so'
          );

          // Quay lại năm học 2025–2026 để kiểm tra các tab nghiệp vụ
          await selectAntdOption(page, 'Chọn năm học kiểm tra lại', /2025\s*[-–]\s*2026/);
          await expect(
            page.locator('.ant-tabs-tabpane-active .ant-table-tbody tr.ant-table-row').first()
          ).toBeVisible({ timeout: 15000 });

          // KTL-02: Tab Nhập điểm kiểm tra lại (Điều 14)
          await page.getByRole('tab', { name: /Nhập điểm kiểm tra lại/i }).click();
          await expect(
            page.locator('.ant-tabs-tabpane-active .ant-table-tbody tr.ant-table-row').first()
          ).toBeVisible({ timeout: 15000 });
          expect(await page.locator('body').innerText()).not.toMatch(FORBIDDEN_RAW_CODES);
          await evidence(page, 'KTL-02', 1, 'R-BGH', 'bgh-tab-nhap-diem-kiem-tra-lai-dieu-14');

          // KTL-03: Tab Đánh giá rèn luyện hè (Điều 13)
          await page.getByRole('tab', { name: /Đánh giá rèn luyện hè/i }).click();
          await expect(page.locator('.ant-tabs-tabpane-active').first()).toContainText(
            /Rèn luyện trong kỳ nghỉ hè|Điều 13/i
          );
          expect(await page.locator('body').innerText()).not.toMatch(FORBIDDEN_RAW_CODES);
          await evidence(page, 'KTL-03', 1, 'R-BGH', 'bgh-tab-ren-luyen-he-dieu-13');

          // KTL-04: Tab Xét lại lên lớp & Mở Drawer Lịch sử Revision Học bạ
          await page.getByRole('tab', { name: /Xét lại lên lớp & Revision Học bạ/i }).click();
          await expect(
            page.locator('.ant-tabs-tabpane-active .ant-table-tbody tr.ant-table-row').first()
          ).toBeVisible({ timeout: 15000 });

          await page
            .locator('.ant-tabs-tabpane-active')
            .getByRole('button', { name: /Xem lịch sử xét lại|Lịch sử Revision/i })
            .first()
            .click();

          const drawer = page.locator('.ant-drawer-content').filter({
            hasText: /Lịch sử Revision Học bạ/i,
          });
          await expect(drawer).toBeVisible({ timeout: 15000 });
          await expect(drawer.locator('.ant-table-tbody tr.ant-table-row').first()).toBeVisible({
            timeout: 15000,
          });
          const drawerText = await drawer.innerText();
          expect(drawerText).toMatch(/Bản\s*2|Minh họa:/i);
          expect(drawerText).not.toMatch(FORBIDDEN_RAW_CODES);

          await evidence(
            page,
            'KTL-04',
            1,
            'R-BGH',
            'bgh-drawer-lich-su-revision-hoc-ba-snapshot'
          );
        }
      );
    });

    test('2. KTL-02 & KTL-03: Phân quyền theo vai trò Giáo vụ, GVCN và GVBM (/schedule không bị 403, chặn trực tiếp /cases)', async ({
      browser,
    }) => {
      test.setTimeout(150000);

      // 2A. Giáo vụ (demo_school_staff_0046)
      await withRolePage(
        browser,
        ACCOUNTS.giaoVuUser,
        ACCOUNTS.password,
        { width: 1440, height: 900 },
        async (page) => {
          const unexpected403: string[] = [];
          page.on('response', (res) => {
            if (res.url().includes('/api/v1/retest') && res.status() === 403) {
              unexpected403.push(res.url());
            }
          });

          await page.goto('/portal/kiem-tra-lai', { waitUntil: 'domcontentloaded' });
          await expect(
            page.locator('.ant-tabs-tabpane-active .ant-table-tbody tr.ant-table-row').first()
          ).toBeVisible({ timeout: 20000 });
          expect(unexpected403).toEqual([]);
          await evidence(page, 'KTL-02', 2, 'R-GVU', 'giao-vu-quan-ly-danh-sach-va-lich-kiem-tra-lai');
        }
      );

      // 2B. GVCN (demo_school_staff_0033)
      await withRolePage(
        browser,
        ACCOUNTS.gvcnUser,
        ACCOUNTS.password,
        { width: 1440, height: 900 },
        async (page) => {
          const unexpected403: string[] = [];
          page.on('response', (res) => {
            if (res.url().includes('/api/v1/retest') && res.status() === 403) {
              unexpected403.push(res.url());
            }
          });

          await page.goto('/portal/kiem-tra-lai', { waitUntil: 'domcontentloaded' });
          await expect(page.getByTestId('retest-legal-banner')).toBeVisible({ timeout: 20000 });
          await page.getByRole('tab', { name: /Đánh giá rèn luyện hè/i }).click();
          await expect(page.locator('.ant-tabs-tabpane-active').first()).toContainText(
            /Rèn luyện trong kỳ nghỉ hè|Điều 13/i
          );
          expect(unexpected403).toEqual([]);
          await evidence(page, 'KTL-03', 2, 'R-GVCN', 'gvcn-xem-danh-gia-ren-luyen-he');
        }
      );

      // 2C. GVBM thuần (demo_school_staff_0005): chỉ gọi /schedule (0 lỗi 403 khi mở trang), bị chặn 403 nếu gọi trực tiếp /cases
      await withRolePage(
        browser,
        ACCOUNTS.gvbmUser,
        ACCOUNTS.password,
        { width: 1440, height: 900 },
        async (page) => {
          const ui403: string[] = [];
          page.on('response', (res) => {
            if (res.url().includes('/api/v1/retest') && res.status() === 403) {
              ui403.push(res.url());
            }
          });

          await page.goto('/portal/kiem-tra-lai', { waitUntil: 'domcontentloaded' });
          await expect(page.getByTestId('retest-legal-banner')).toBeVisible({ timeout: 20000 });
          await expect(
            page.getByRole('tab', { name: /Nhập điểm kiểm tra lại/i })
          ).toBeVisible();
          expect(ui403).toEqual([]);

          const yearsRes = await fetchJsonInPage(page, '/api/v1/academic-years');
          const y2025 = (yearsRes.body?.data ?? []).find((y: { name: string }) =>
            /2025\s*[-–]\s*2026/.test(y.name)
          );
          expect(y2025).toBeTruthy();

          const scheduleRes = await fetchJsonInPage(
            page,
            `/api/v1/retest/years/${y2025.id}/schedule`
          );
          expect(scheduleRes.status).toBe(200);

          const meRes = await fetchJsonInPage(page, '/api/v1/auth/me');
          const grants: Array<{ roleId: string }> = meRes.body?.data?.grants ?? [];
          const hasHomeroom = grants.some((g) => g.roleId === 'gv_chunhiem');
          const directCasesRes = await fetchJsonInPage(
            page,
            `/api/v1/retest/years/${y2025.id}/cases`
          );
          if (!hasHomeroom) {
            expect(directCasesRes.status).toBe(403);
          }

          await evidence(page, 'KTL-02', 3, 'R-GVBM', 'gvbm-nhap-diem-theo-lich-phan-cong');
        }
      );
    });

    test('3. Học sinh (di động 390×844), Phụ huynh tra cứu cá nhân & Thủ thư bị chặn 403', async ({
      browser,
    }) => {
      test.setTimeout(150000);

      // 3A. Học sinh trên màn hình di động 390×844 — không tràn ngang
      await withRolePage(
        browser,
        ACCOUNTS.studentUser,
        ACCOUNTS.password,
        { width: 390, height: 844 },
        async (page) => {
          await page.goto('/portal/kiem-tra-lai', { waitUntil: 'domcontentloaded' });
          await expect(page.getByTestId('retest-legal-banner')).toBeVisible({ timeout: 20000 });
          await expect(
            page.getByText(/Không thuộc diện kiểm tra lại|Thông tin kiểm tra lại/i).first()
          ).toBeVisible({ timeout: 15000 });

          const bodyText = await page.locator('body').innerText();
          expect(bodyText).not.toMatch(FORBIDDEN_RAW_CODES);

          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth
          );
          expect(overflow).toBeLessThanOrEqual(1);

          await evidence(
            page,
            'KTL-04',
            2,
            'R-HS',
            'hoc-sinh-tra-cuu-kiem-tra-lai-mobile-390'
          );
        }
      );

      // 3B. Phụ huynh tra cứu kết quả kiểm tra lại của con
      await withRolePage(
        browser,
        ACCOUNTS.guardianUser,
        ACCOUNTS.password,
        { width: 1440, height: 900 },
        async (page) => {
          await page.goto('/portal/kiem-tra-lai', { waitUntil: 'domcontentloaded' });
          await expect(page.getByTestId('retest-legal-banner')).toBeVisible({ timeout: 20000 });
          await expect(
            page.getByText(/Không thuộc diện kiểm tra lại|Thông tin kiểm tra lại/i).first()
          ).toBeVisible({ timeout: 15000 });

          await evidence(page, 'KTL-04', 3, 'R-PH', 'phu-huynh-tra-cuu-kiem-tra-lai-con');
        }
      );

      // 3C. Thủ thư (demo_school_staff_0049) bị chặn 403 gọn gàng cả trên UI lẫn API /cases
      await withRolePage(
        browser,
        ACCOUNTS.librarianUser,
        ACCOUNTS.password,
        { width: 1440, height: 900 },
        async (page) => {
          await page.goto('/portal/kiem-tra-lai', { waitUntil: 'domcontentloaded' });
          await expect(page.getByTestId('retest-access-denied')).toBeVisible({ timeout: 15000 });
          const yearsRes = await fetchJsonInPage(page, '/api/v1/academic-years');
          const y2025 = (yearsRes.body?.data ?? []).find((y: { name: string }) =>
            /2025\s*[-–]\s*2026/.test(y.name)
          );
          if (y2025) {
            const directRes = await fetchJsonInPage(page, `/api/v1/retest/years/${y2025.id}/cases`);
            expect(directRes.status).toBe(403);
          }
          await evidence(page, 'KTL-04', 4, 'R-TT', 'thu-thu-bi-chan-403-kiem-tra-lai');
        }
      );
    });
  }
);
