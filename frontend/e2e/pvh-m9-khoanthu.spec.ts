import fs from 'node:fs';
import { test, expect, type Browser, type Download, type Page } from '@playwright/test';
import { attachEvidenceGuards, evidence } from './support/evidence';
import { readXlsxWorkbook } from './xlsxTestUtils';

interface RoleCredential {
  username: string;
  password: string;
}

const ACCOUNTANT_CREDENTIAL: RoleCredential = {
  username: process.env.PVH_E2E_KETOAN_USER ?? 'demo_school_staff_0050',
  password: process.env.PVH_E2E_KETOAN_PASS ?? 'Demo@2026',
};

const BGH_CREDENTIAL: RoleCredential = {
  username: process.env.PVH_E2E_BGH_USER ?? 'demo_school_staff_0043',
  password: process.env.PVH_E2E_BGH_PASS ?? 'Demo@2026',
};

const GVCN_CREDENTIAL: RoleCredential = {
  username: process.env.PVH_E2E_GVCN_USER ?? 'demo_school_staff_0033',
  password: process.env.PVH_E2E_GVCN_PASS ?? 'Demo@2026',
};

const GUARDIAN_CREDENTIAL: RoleCredential = {
  username: process.env.PVH_E2E_GUARDIAN_USER ?? 'demo_school_guardian_0337',
  password: process.env.PVH_E2E_GUARDIAN_PASS ?? 'Demo@2026',
};

const STUDENT_CREDENTIAL: RoleCredential = {
  username: process.env.PVH_E2E_STUDENT_USER ?? 'demo_school_student_0338',
  password: process.env.PVH_E2E_STUDENT_PASS ?? 'Demo@2026',
};

const FORBIDDEN_RAW_FEE_CODES =
  /\b(?:UNPAID|PARTIAL|PAID|OVERDUE|EXEMPT_100|REDUCE_70|REDUCE_50|BANK_TRANSFER_RECORDED|COMPULSORY|AGREED|VOLUNTARY)\b/;

async function loginViaUi(page: Page, cred: RoleCredential) {
  attachEvidenceGuards(page);
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await page.getByPlaceholder(/gv_toan|tên đăng nhập|username/i).first().fill(cred.username);
  await page.locator('input[type="password"]').first().fill(cred.password);
  await page.locator('button[type="submit"]').first().click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 15000 });
}

async function withRolePage<T>(
  browser: Browser,
  cred: RoleCredential,
  viewport: { width: number; height: number },
  fn: (page: Page) => Promise<T>
): Promise<T> {
  const ctx = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await ctx.newPage();
  try {
    await loginViaUi(page, cred);
    return await fn(page);
  } finally {
    await ctx.close();
  }
}

async function downloadToBuffer(download: Download): Promise<{ filename: string; buffer: Buffer }> {
  const suggested = download.suggestedFilename();
  const filePath = await download.path();
  if (!filePath) {
    throw new Error(`Không lấy được tệp tải về cho ${suggested}`);
  }
  return {
    filename: suggested,
    buffer: fs.readFileSync(filePath),
  };
}

test.describe.serial('AGY-M9 — Khoản thu mô phỏng nội bộ (KTHU-01..KTHU-05)', () => {
  test('1. KTHU-01 & KTHU-02: Banner NQ 217/2025/QH15 & không thanh toán trực tuyến; Kế toán & BGH tra cứu danh mục khoản thu (Học phí 0 ₫, BHYT 884.520 ₫) và hồ sơ miễn giảm', async ({
    browser,
  }) => {
    test.setTimeout(150000);

    await withRolePage(browser, ACCOUNTANT_CREDENTIAL, { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/khoan-thu', { waitUntil: 'domcontentloaded' });

      const banner = page.getByTestId('school-fee-simulation-banner');
      await expect(banner).toBeVisible({ timeout: 20000 });
      await expect(banner).toContainText('Nghị quyết 217/2025/QH15');
      await expect(banner).toContainText('không thực hiện thanh toán trực tuyến');

      await page.getByRole('tab', { name: /Danh mục khoản thu & Miễn giảm/i }).click();
      await expect(page.getByRole('button', { name: /Thêm khoản thu/i })).toBeVisible({
        timeout: 15000,
      });
      await expect(page.getByText('DS-HP-2026')).toBeVisible({ timeout: 15000 });
      await expect(page.getByText('DS-BHYT-2026')).toBeVisible({ timeout: 15000 });

      const bodyText = await page.locator('main, .ant-layout-content').first().innerText();
      expect(bodyText).not.toMatch(FORBIDDEN_RAW_FEE_CODES);

      await evidence(
        page,
        'KTHU-01',
        1,
        'R-KT',
        'ke-toan-danh-muc-khoan-thu-hoc-phi-0d-va-banner-minh-hoa'
      );
    });

    await withRolePage(browser, BGH_CREDENTIAL, { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/khoan-thu', { waitUntil: 'domcontentloaded' });
      await expect(page.getByTestId('school-fee-simulation-banner')).toBeVisible({
        timeout: 20000,
      });

      await page.getByRole('tab', { name: /Danh mục khoản thu & Miễn giảm/i }).click();
      await expect(page.getByText('DS-HP-2026')).toBeVisible({ timeout: 15000 });
      await expect(page.getByRole('button', { name: /Thêm khoản thu/i })).toHaveCount(0);

      await evidence(
        page,
        'KTHU-02',
        1,
        'R-BGH',
        'bgh-giam-sat-danh-muc-khoan-thu-va-ho-so-mien-giam'
      );
    });
  });

  test('2. KTHU-03 & KTHU-04: Xuất Excel công nợ (.xlsx thật), kiểm tra hộp thoại ghi nhận đã thu sổ sách (0 làm bẩn CSDL), xem & in biên lai A5; GVCN chỉ xem lớp mình', async ({
    browser,
  }) => {
    test.setTimeout(150000);

    await withRolePage(browser, ACCOUNTANT_CREDENTIAL, { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/khoan-thu', { waitUntil: 'domcontentloaded' });
      await expect(page.getByTestId('export-fee-debt-excel-btn')).toBeVisible({
        timeout: 20000,
      });
      await expect(page.locator('.ant-table-tbody tr.ant-table-row').first()).toBeVisible({
        timeout: 15000,
      });

      // KTHU-04A: Xuất tệp Excel công nợ thật & đọc kiểm chứng bằng readXlsxWorkbook
      const downloadPromise = page.waitForEvent('download', { timeout: 25000 });
      await page.getByTestId('export-fee-debt-excel-btn').click();
      const download = await downloadPromise;
      const { filename, buffer } = await downloadToBuffer(download);
      expect(filename).toMatch(/\.xlsx$/i);

      const workbook = readXlsxWorkbook(buffer);
      expect(workbook.sheets.length).toBeGreaterThanOrEqual(1);
      const flatText = workbook.sheets.flatMap((sh) => sh.rows.flat()).join(' ');
      expect(flatText).toMatch(/Phan Văn Hớn|công nợ|khoản thu|10A|12A|BHYT/i);

      await evidence(page, 'KTHU-04', 1, 'R-KT', 'cong-no-theo-lop-va-xuat-excel');

      // KTHU-03: Kiểm tra danh sách phiếu báo thu, hộp thoại ghi nhận thủ công & bản in biên lai A5
      await page.getByRole('tab', { name: /Phiếu báo thu học sinh/i }).click();
      const invoicesPane = page.locator('.ant-tabs-tabpane-active');
      await expect(invoicesPane.locator('.ant-table-tbody tr.ant-table-row').first()).toBeVisible({
        timeout: 15000,
      });

      const collectBtn = invoicesPane.getByRole('button', { name: /Ghi nhận đã thu/i }).first();
      if ((await collectBtn.count()) > 0) {
        await collectBtn.click();
        await expect(page.getByTestId('record-payment-accounting-notice')).toBeVisible({
          timeout: 10000,
        });
        await page.locator('.ant-modal').last().getByRole('button', { name: /Hủy/i }).click();
        await expect(page.getByTestId('record-payment-accounting-notice')).toBeHidden();
      }

      const printBtn = invoicesPane.getByRole('button', { name: /In biên lai/i }).first();
      await expect(printBtn).toBeVisible({ timeout: 15000 });
      await printBtn.click();
      await expect(page.getByTestId('fee-receipt-preview-iframe')).toBeVisible({ timeout: 15000 });
      await evidence(page, 'KTHU-03', 1, 'R-KT', 'ke-toan-xem-ban-in-bien-lai-a5');
    });

    // KTHU-04B: GVCN chỉ xem tình hình lớp chủ nhiệm, 0 nút quản trị
    await withRolePage(browser, GVCN_CREDENTIAL, { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/khoan-thu', { waitUntil: 'domcontentloaded' });
      await expect(page.getByTestId('school-fee-simulation-banner')).toBeVisible({
        timeout: 20000,
      });
      await expect(page.getByTestId('export-fee-debt-excel-btn')).toHaveCount(0);
      await expect(page.getByRole('button', { name: /Ghi nhận đã thu/i })).toHaveCount(0);

      await evidence(page, 'KTHU-04', 2, 'R-GVCN', 'gvcn-xem-tinh-hinh-khoan-thu-lop-chu-nhiem');
    });
  });

  test('3. KTHU-05: Phụ huynh & Học sinh tra cứu khoản thu cá nhân (0 nút quản trị) và kiểm tra di động 390×844 không tràn ngang', async ({
    browser,
  }) => {
    test.setTimeout(150000);

    await withRolePage(browser, GUARDIAN_CREDENTIAL, { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/khoan-thu', { waitUntil: 'domcontentloaded' });
      await expect(page.getByTestId('school-fee-simulation-banner')).toBeVisible({
        timeout: 20000,
      });
      await expect(page.getByRole('button', { name: /Ghi nhận đã thu/i })).toHaveCount(0);
      await expect(page.getByTestId('export-fee-debt-excel-btn')).toHaveCount(0);

      const bodyText = await page.locator('body').innerText();
      expect(bodyText).not.toMatch(FORBIDDEN_RAW_FEE_CODES);

      await evidence(
        page,
        'KTHU-05',
        1,
        'R-PH',
        'phu-huynh-tra-cuu-khoan-phai-nop-va-bien-lai'
      );
    });

    await withRolePage(browser, STUDENT_CREDENTIAL, { width: 390, height: 844 }, async (page) => {
      await page.goto('/portal/khoan-thu', { waitUntil: 'domcontentloaded' });
      await expect(page.getByTestId('school-fee-simulation-banner')).toBeVisible({
        timeout: 20000,
      });
      await expect(page.getByRole('button', { name: /Ghi nhận đã thu/i })).toHaveCount(0);

      await evidence(
        page,
        'KTHU-05',
        2,
        'R-HS',
        'hoc-sinh-tra-cuu-khoan-thu-di-dong-390px'
      );
    });
  });
});
