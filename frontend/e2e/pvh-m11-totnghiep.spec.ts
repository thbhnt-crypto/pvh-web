import fs from 'node:fs';
import { test, expect, type Browser, type Download, type Page } from '@playwright/test';
import { attachEvidenceGuards, evidence } from './support/evidence';
import { readXlsxWorkbook } from './xlsxTestUtils';

/**
 * Kịch bản Playwright E2E thật cho AGY-M11 Phần B:
 * Phân hệ Xét tốt nghiệp & Đăng ký dự thi Tốt nghiệp THPT (TN-01..TN-05).
 *
 * Bảo đảm 0 ô nhiễm CSDL mẫu (chỉ đọc, lọc, chuyển kỳ thi 2027 ↔ 2026,
 * xuất tệp Excel thật nộp Sở & đọc lại bằng readXlsxWorkbook,
 * mở Giấy chứng nhận tạm thời A4 thật từ /certificate.html, kiểm chứng phân quyền & responsive 390×844).
 */

const ACCOUNTS = {
  giaoVuUser: 'demo_school_staff_0046',
  bghUser: 'demo_school_staff_0043',
  studentUser: 'demo_school_student_0338',
  gvbmUser: 'demo_school_staff_0001',
  password: 'Demo@2026',
};

const FORBIDDEN_RAW_CODES =
  /\b(?:NOT_REGISTERED|REGISTERED|VERIFIED|RESULT_RECORDED|DECIDED|REGISTRATION|RESULTS|FINALIZED|ELIGIBLE|INELIGIBLE|PENDING_REVIEW|GRADUATED|NOT_GRADUATED)\b/;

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
  const ctx = await browser.newContext({ viewport, acceptDownloads: true });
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

async function downloadToBuffer(download: Download): Promise<{ filename: string; buffer: Buffer }> {
  const filename = download.suggestedFilename();
  const filePath = await download.path();
  if (!filePath) {
    throw new Error(`Không lấy được đường dẫn tệp tải về cho ${filename}`);
  }
  return { filename, buffer: fs.readFileSync(filePath) };
}

test.describe.serial(
  'AGY-M11 Phần B — Xét tốt nghiệp & Đăng ký dự thi Tốt nghiệp THPT (TN-01..TN-05 & Di động 390×844)',
  () => {
    test('1. TN-01: Giáo vụ rà soát kỳ thi 2027 (168 HS, độc lập trạng thái Xác nhận hồ sơ vs Điều kiện học vụ chờ khóa tổng kết) & responsive 390×844', async ({
      browser,
    }) => {
      test.setTimeout(150000);

      await withRolePage(
        browser,
        ACCOUNTS.giaoVuUser,
        ACCOUNTS.password,
        { width: 1440, height: 900 },
        async (page) => {
          await page.goto('/portal/tot-nghiep?tab=eligibility', { waitUntil: 'domcontentloaded' });
          await expect(
            page.getByRole('heading', { name: /Xét tốt nghiệp & Đăng ký dự thi Tốt nghiệp THPT/i })
          ).toBeVisible({ timeout: 20000 });

          // Đối chiếu danh sách 2 kỳ thi thật trên máy chủ (2026 & 2027)
          const examsRes = await fetchJsonInPage(page, '/api/v1/graduation/exams');
          expect(examsRes.status).toBe(200);
          const exams: Array<{ id: number; name: string; status: string }> = examsRes.body?.data ?? [];
          expect(exams.length).toBeGreaterThanOrEqual(2);
          expect(exams.some((e) => /2027/.test(e.name))).toBe(true);
          expect(exams.some((e) => /2026/.test(e.name))).toBe(true);

          // Chọn kỳ thi 2027 (trạng thái Đang đăng ký môn thi)
          await selectAntdOption(page, 'Chọn kỳ thi tốt nghiệp', /2027/);
          await expect(
            page.locator('.ant-tabs-tabpane-active .ant-table-tbody tr.ant-table-row').first()
          ).toBeVisible({ timeout: 20000 });

          // Kiểm tra độc lập 2 trạng thái: hồ sơ (Đã đăng ký / Đã xác nhận hồ sơ) và điều kiện học vụ (Chờ hoàn tất khóa tổng kết)
          const activePane = page.locator('.ant-tabs-tabpane-active').first();
          await expect(activePane).toContainText('168');
          await expect(activePane).toContainText(/Chờ hoàn tất khóa tổng kết/i);

          const bodyText = await page.locator('body').innerText();
          expect(bodyText).not.toMatch(FORBIDDEN_RAW_CODES);

          await evidence(
            page,
            'TN-01',
            1,
            'R-GVU',
            'giao-vu-ra-soat-dieu-kien-ky-thi-2027-doc-lap-1440'
          );

          // Responsive 390×844 không tràn ngang
          await page.setViewportSize({ width: 390, height: 844 });
          await page.waitForTimeout(300);
          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth
          );
          expect(overflow).toBeLessThanOrEqual(1);
          await evidence(page, 'TN-01', 2, 'R-GVU', 'giao-vu-tot-nghiep-mobile-390');
        }
      );
    });

    test('2. TN-02 & TN-03: Giáo vụ đối chiếu học bạ 3 năm kỳ thi 2026 (nhãn nguồn minh họa) & Xuất tệp Excel nộp Sở (.xlsx thật, >= 168 thí sinh)', async ({
      browser,
    }) => {
      test.setTimeout(150000);

      await withRolePage(
        browser,
        ACCOUNTS.giaoVuUser,
        ACCOUNTS.password,
        { width: 1440, height: 900 },
        async (page) => {
          await page.goto('/portal/tot-nghiep?tab=eligibility', { waitUntil: 'domcontentloaded' });
          await expect(
            page.getByRole('heading', { name: /Xét tốt nghiệp & Đăng ký dự thi Tốt nghiệp THPT/i })
          ).toBeVisible({ timeout: 20000 });

          // Chọn kỳ thi 2026 (Đã hoàn tất — 168 thí sinh đủ điều kiện + quyết định)
          await selectAntdOption(page, 'Chọn kỳ thi tốt nghiệp', /2026/);
          await expect(
            page.locator('.ant-tabs-tabpane-active .ant-table-tbody tr.ant-table-row').first()
          ).toBeVisible({ timeout: 20000 });

          const tab1Text = await page.locator('.ant-tabs-tabpane-active').first().innerText();
          expect(tab1Text).toMatch(/Minh họa — dữ liệu trước năm seed/i);
          expect(tab1Text).toMatch(/Đủ điều kiện học vụ dự thi/i);
          expect(tab1Text).not.toMatch(FORBIDDEN_RAW_CODES);

          await evidence(
            page,
            'TN-02',
            1,
            'R-GVU',
            'giao-vu-hoc-ba-3-nam-ky-thi-2026-minh-hoa'
          );

          // Chuyển sang Tab 2: Đăng ký môn thi & Xuất nộp Sở
          await page.getByRole('tab', { name: /Đăng ký môn thi & Xuất nộp Sở/i }).click();
          await expect(
            page.locator('.ant-tabs-tabpane-active .ant-table-tbody tr.ant-table-row').first()
          ).toBeVisible({ timeout: 15000 });
          expect(await page.locator('body').innerText()).not.toMatch(FORBIDDEN_RAW_CODES);

          // Xuất Excel nộp Sở thật & đọc kiểm chứng workbook bằng readXlsxWorkbook
          const [download] = await Promise.all([
            page.waitForEvent('download', { timeout: 30000 }),
            page.getByTestId('export-graduation-xlsx-btn').click(),
          ]);
          const { filename, buffer } = await downloadToBuffer(download);
          expect(filename.toLowerCase()).toMatch(/\.xlsx$/);
          expect(buffer.length).toBeGreaterThan(2000);

          const wb = readXlsxWorkbook(buffer);
          expect(wb.sheets.length).toBeGreaterThanOrEqual(1);
          const firstSheet = wb.sheets[0];
          expect(firstSheet.rows.length).toBeGreaterThanOrEqual(168);

          await evidence(
            page,
            'TN-03',
            1,
            'R-GVU',
            'giao-vu-dang-ky-mon-thi-va-xuat-excel-nop-so'
          );
        }
      );
    });

    test('3. TN-04 & TN-05: BGH xem Điểm thi, ĐXTN, Quyết định công nhận kỳ thi 2026 & Mở Giấy chứng nhận tạm thời A4 có nhãn BẢN MÔ PHỎNG', async ({
      browser,
    }) => {
      test.setTimeout(150000);

      await withRolePage(
        browser,
        ACCOUNTS.bghUser,
        ACCOUNTS.password,
        { width: 1440, height: 900 },
        async (page) => {
          await page.goto('/portal/tot-nghiep?tab=recognition', { waitUntil: 'domcontentloaded' });
          await expect(
            page.getByRole('heading', { name: /Xét tốt nghiệp & Đăng ký dự thi Tốt nghiệp THPT/i })
          ).toBeVisible({ timeout: 20000 });

          await selectAntdOption(page, 'Chọn kỳ thi tốt nghiệp', /2026/);
          await expect(page.getByTestId('graduation-simulation-banner')).toBeVisible({
            timeout: 15000,
          });
          await expect(
            page.locator('.ant-tabs-tabpane-active .ant-table-tbody tr.ant-table-row').first()
          ).toBeVisible({ timeout: 20000 });

          const tab3Text = await page.locator('.ant-tabs-tabpane-active').first().innerText();
          expect(tab3Text).toMatch(/Đã công nhận tốt nghiệp/i);
          expect(tab3Text).not.toMatch(FORBIDDEN_RAW_CODES);

          await evidence(
            page,
            'TN-04',
            1,
            'R-BGH',
            'bgh-diem-thi-dxtn-va-quyet-dinh-tot-nghiep-2026'
          );

          // Mở Giấy chứng nhận tốt nghiệp THPT tạm thời thật từ GET /certificate.html
          await page
            .locator('.ant-tabs-tabpane-active')
            .getByRole('button', { name: /In giấy chứng nhận/i })
            .first()
            .click();

          const iframe = page.getByTestId('graduation-certificate-iframe');
          await expect(iframe).toBeVisible({ timeout: 15000 });
          const srcDoc = (await iframe.getAttribute('srcdoc')) ?? '';
          expect(srcDoc).toContain('BẢN MÔ PHỎNG');
          expect(srcDoc).toContain('KHÔNG CÓ GIÁ TRỊ PHÁP LÝ');

          await evidence(
            page,
            'TN-05',
            1,
            'R-BGH',
            'bgh-xem-truoc-giay-chung-nhan-tam-thoi-a4'
          );
        }
      );
    });

    test('4. Phân quyền: Học sinh tra cứu phiếu cá nhân (di động 390×844) & GVBM ngoài phạm vi bị chặn', async ({
      browser,
    }) => {
      test.setTimeout(150000);

      // 4A. Học sinh (di động 390×844) gọi /graduation/my-registrations (200 OK, 0 tràn ngang)
      await withRolePage(
        browser,
        ACCOUNTS.studentUser,
        ACCOUNTS.password,
        { width: 390, height: 844 },
        async (page) => {
          const myRegsRes = await fetchJsonInPage(page, '/api/v1/graduation/my-registrations');
          expect(myRegsRes.status).toBe(200);

          await page.goto('/portal/tot-nghiep', { waitUntil: 'domcontentloaded' });
          await expect(
            page.getByRole('heading', { name: /Xét tốt nghiệp & Đăng ký dự thi Tốt nghiệp THPT/i })
          ).toBeVisible({ timeout: 20000 });
          await expect(
            page.getByText(/Chưa có phiếu đăng ký dự thi|Đăng ký dự thi Tốt nghiệp THPT/i).first()
          ).toBeVisible({ timeout: 15000 });

          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth
          );
          expect(overflow).toBeLessThanOrEqual(1);

          await evidence(page, 'TN-02', 2, 'R-HS', 'hoc-sinh-tra-cuu-tot-nghiep-mobile-390');
        }
      );

      // 4B. GVBM ngoài phạm vi bị chặn trên UI & bị 403 trên API /graduation/exams
      await withRolePage(
        browser,
        ACCOUNTS.gvbmUser,
        ACCOUNTS.password,
        { width: 1440, height: 900 },
        async (page) => {
          await page.goto('/portal/tot-nghiep', { waitUntil: 'domcontentloaded' });
          await expect(page.getByTestId('graduation-access-denied')).toBeVisible({
            timeout: 15000,
          });
          const directExamsRes = await fetchJsonInPage(page, '/api/v1/graduation/exams');
          expect(directExamsRes.status).toBe(403);

          await evidence(page, 'TN-01', 3, 'R-GVBM', 'gvbm-ngoai-pham-vi-tot-nghiep');
        }
      );
    });
  }
);
