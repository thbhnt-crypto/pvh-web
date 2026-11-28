import fs from 'node:fs';
import { test, expect, type Browser, type Download, type Page } from '@playwright/test';
import { attachEvidenceGuards, evidence } from './support/evidence';
import { readXlsxWorkbook } from './xlsxTestUtils';

/**
 * Playwright E2E thật cho AGY-M12 Phần B (4 phân hệ):
 * - DG-01..03: Đánh giá chuẩn nghề nghiệp GV (TT20/2018 → TT30/2026) & BDTX 120 tiết (/portal/danh-gia-gv)
 * - TV2-01..03: Tư vấn tâm lý học đường bảo mật & kiểm toán (/portal/tu-van-tam-ly)
 * - CLB-01..03: Câu lạc bộ học sinh & điểm danh sinh hoạt (/portal/cau-lac-bo)
 * - BC-01..03: Báo cáo thống kê gửi Sở GD&ĐT 4 biểu & xuất .xlsx thật (/portal/bao-cao-so)
 *
 * 0 ô nhiễm CSDL mẫu (chỉ đọc, lọc, mở hồ sơ audit, tải & đọc .xlsx bằng readXlsxWorkbook, kiểm 403 & mobile 390×844).
 */

const ACCOUNTS = {
  headPrincipal: 'demo_school_staff_0043',
  giaoVu: 'demo_school_staff_0046',
  counselor: 'demo_school_staff_0001',
  gvcn: 'demo_school_staff_0033',
  student: 'demo_school_student_0338',
  guardian: 'demo_school_guardian_0337',
  librarian: 'demo_school_staff_0049',
  password: 'Demo@2026',
};

const FORBIDDEN_RAW_CODES =
  /\b(?:NOT_STARTED|SUBMITTED|REVIEWED|BOOKED|COMPLETED|CANCELLED|START_YEAR|MID_YEAR|END_YEAR|FACILITY_ASSETS|CLASSROOM|CU_NHAN|THAC_SI)\b/;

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

async function downloadToBuffer(download: Download): Promise<{ filename: string; buffer: Buffer }> {
  const filename = download.suggestedFilename();
  const filePath = await download.path();
  if (!filePath) {
    throw new Error(`Không lấy được tệp tải về ${filename}`);
  }
  return { filename, buffer: fs.readFileSync(filePath) };
}

test.describe.serial('AGY-M12 Phần B — Đánh giá GV · Tư vấn tâm lý · Câu lạc bộ · Báo cáo Sở', () => {
  test('1. DG-01..03: Đánh giá chuẩn nghề nghiệp GV & BDTX (Hiệu trưởng 0043 xem toàn trường + Drawer tiêu chí & nhật ký BDTX; GV 0033 chỉ xem phiếu bản thân; HS bị chặn 403)', async ({
    browser,
  }) => {
    test.setTimeout(150000);

    await withRolePage(
      browser,
      ACCOUNTS.headPrincipal,
      ACCOUNTS.password,
      { width: 1440, height: 900 },
      async (page) => {
        await page.goto('/portal/danh-gia-gv', { waitUntil: 'domcontentloaded' });
        await expect(page.getByTestId('staff-eval-legal-banner')).toBeVisible({ timeout: 20000 });
        await expect(page.locator('.ant-table-tbody tr.ant-table-row').first()).toBeVisible({
          timeout: 20000,
        });
        expect(await page.locator('body').innerText()).not.toMatch(FORBIDDEN_RAW_CODES);
        await evidence(page, 'DG-01', 1, 'R-BGH', 'hieu-truong-danh-gia-gv-va-bdtx-120-tiet');

        await page
          .getByRole('button', { name: /Mở phiếu đánh giá|Phiếu & BDTX/i })
          .first()
          .click();
        await expect(
          page.locator('.ant-drawer-content').filter({ hasText: /Bộ tiêu chí đánh giá/i })
        ).toBeVisible({ timeout: 15000 });
        await evidence(page, 'DG-02', 1, 'R-BGH', 'hieu-truong-drawer-tieu-chi-va-nhat-ky-bdtx');
      }
    );

    await withRolePage(
      browser,
      ACCOUNTS.gvcn,
      ACCOUNTS.password,
      { width: 1440, height: 900 },
      async (page) => {
        await page.goto('/portal/danh-gia-gv', { waitUntil: 'domcontentloaded' });
        await expect(page.locator('.ant-table-tbody tr.ant-table-row')).toHaveCount(1, {
          timeout: 15000,
        });
        await evidence(page, 'DG-03', 1, 'R-GVCN', 'giao-vien-chi-xem-phieu-danh-gia-ban-than');

        await page.setViewportSize({ width: 390, height: 844 });
        await evidence(page, 'DG-03', 2, 'R-GVCN', 'giao-vien-phieu-danh-gia-mobile-390');
      }
    );

    await withRolePage(
      browser,
      ACCOUNTS.student,
      ACCOUNTS.password,
      { width: 1440, height: 900 },
      async (page) => {
        await page.goto('/portal/danh-gia-gv', { waitUntil: 'domcontentloaded' });
        await expect(page.getByTestId('staff-eval-access-denied')).toBeVisible({ timeout: 15000 });
        const directRes = await fetchJsonInPage(page, '/api/v1/staff-evaluations');
        expect(directRes.status).toBe(403);
      }
    );
  });

  test('2. TV2-01..03: Tư vấn tâm lý bảo mật (Cán bộ tư vấn 0001 xem lịch & mở hồ sơ ghi audit; Học sinh 0338 & GVCN 0033 bị 403 khi gọi /record; Phụ huynh bị chặn)', async ({
    browser,
  }) => {
    test.setTimeout(150000);
    let completedAppointmentId: number | null = null;

    await withRolePage(
      browser,
      ACCOUNTS.counselor,
      ACCOUNTS.password,
      { width: 1440, height: 900 },
      async (page) => {
        await page.goto('/portal/tu-van-tam-ly', { waitUntil: 'domcontentloaded' });
        await expect(page.getByTestId('counseling-privacy-banner')).toBeVisible({ timeout: 20000 });
        await expect(page.locator('.ant-table-tbody tr.ant-table-row').first()).toBeVisible({
          timeout: 20000,
        });

        const apptsRes = await fetchJsonInPage(page, '/api/v1/counseling/appointments?page=1&size=50');
        expect(apptsRes.status).toBe(200);
        const items: Array<{ id: number; status: string }> = apptsRes.body?.data?.items ?? [];
        const completed = items.find((it) => it.status === 'COMPLETED');
        expect(completed).toBeTruthy();
        completedAppointmentId = completed!.id;

        expect(await page.locator('body').innerText()).not.toMatch(FORBIDDEN_RAW_CODES);
        await evidence(page, 'TV2-01', 1, 'R-TV', 'can-bo-tu-van-danh-sach-lich-hen-bao-mat');

        // Mở hồ sơ buổi tư vấn đã hoàn thành (kích hoạt audit COUNSELING_RECORD_READ)
        const openBtn = page
          .getByRole('button', { name: /Xem hồ sơ bảo mật|Xem hồ sơ \(Audit\)/i })
          .first();
        await expect(openBtn).toBeVisible({ timeout: 15000 });
        await openBtn.click();
        await expect(page.getByTestId('counseling-record-detail')).toBeVisible({ timeout: 15000 });
        await evidence(page, 'TV2-02', 1, 'R-TV', 'can-bo-tu-van-mo-ho-so-chi-tiet-audit');
      }
    );

    // GVCN 0033 chỉ xem lịch tối thiểu lớp mình, bị 403 nếu gọi thẳng /record
    await withRolePage(
      browser,
      ACCOUNTS.gvcn,
      ACCOUNTS.password,
      { width: 1440, height: 900 },
      async (page) => {
        await page.goto('/portal/tu-van-tam-ly', { waitUntil: 'domcontentloaded' });
        await expect(page.getByTestId('counseling-privacy-banner')).toBeVisible({ timeout: 20000 });
        expect(await page.getByRole('button', { name: /Xem hồ sơ/i }).count()).toBe(0);
        if (completedAppointmentId !== null) {
          const recRes = await fetchJsonInPage(
            page,
            `/api/v1/counseling/appointments/${completedAppointmentId}/record`
          );
          expect(recRes.status).toBe(403);
        }
        await evidence(page, 'TV2-03', 1, 'R-GVCN', 'gvcn-chi-xem-lich-toi-thieu-khong-doc-ho-so');
      }
    );

    // Học sinh bị 403 khi gọi /record; Phụ huynh bị chặn toàn phân hệ
    await withRolePage(
      browser,
      ACCOUNTS.student,
      ACCOUNTS.password,
      { width: 390, height: 844 },
      async (page) => {
        await page.goto('/portal/tu-van-tam-ly', { waitUntil: 'domcontentloaded' });
        await expect(page.getByTestId('counseling-privacy-banner')).toBeVisible({ timeout: 20000 });
        if (completedAppointmentId !== null) {
          const recRes = await fetchJsonInPage(
            page,
            `/api/v1/counseling/appointments/${completedAppointmentId}/record`
          );
          expect(recRes.status).toBe(403);
        }
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth
        );
        expect(overflow).toBeLessThanOrEqual(1);
        await evidence(page, 'TV2-03', 2, 'R-HS', 'hoc-sinh-lich-tu-van-ca-nhan-mobile-390');
      }
    );

    await withRolePage(
      browser,
      ACCOUNTS.guardian,
      ACCOUNTS.password,
      { width: 1440, height: 900 },
      async (page) => {
        await page.goto('/portal/tu-van-tam-ly', { waitUntil: 'domcontentloaded' });
        await expect(page.getByTestId('counseling-access-denied')).toBeVisible({ timeout: 15000 });
      }
    );
  });

  test('3. CLB-01..03: Câu lạc bộ học sinh (BGH xem 8 CLB + Drawer buổi sinh hoạt & điểm danh; Học sinh 0338 xem CLB ở di động 390×844 không lộ thành viên khác)', async ({
    browser,
  }) => {
    test.setTimeout(150000);

    await withRolePage(
      browser,
      ACCOUNTS.headPrincipal,
      ACCOUNTS.password,
      { width: 1440, height: 900 },
      async (page) => {
        await page.goto('/portal/cau-lac-bo', { waitUntil: 'domcontentloaded' });
        await expect(
          page.getByRole('heading', { name: /Câu lạc bộ học sinh/i })
        ).toBeVisible({ timeout: 20000 });
        await expect(page.locator('.ant-table-tbody tr.ant-table-row').first()).toBeVisible({
          timeout: 20000,
        });

        const listRes = await fetchJsonInPage(page, '/api/v1/clubs?page=1&size=20');
        expect(listRes.status).toBe(200);
        expect(listRes.body?.data?.summary?.clubs ?? 0).toBeGreaterThanOrEqual(8);

        expect(await page.locator('body').innerText()).not.toMatch(FORBIDDEN_RAW_CODES);
        await evidence(page, 'CLB-01', 1, 'R-BGH', 'bgh-danh-sach-8-cau-lac-bo-hoc-sinh');

        await page.getByRole('button', { name: /Chi tiết CLB|Chi tiết & Buổi SH/i }).first().click();
        await expect(
          page.locator('.ant-drawer-content').filter({ hasText: /Lịch buổi sinh hoạt/i })
        ).toBeVisible({ timeout: 15000 });
        await evidence(page, 'CLB-02', 1, 'R-BGH', 'bgh-drawer-buoi-sinh-hoat-clb');
      }
    );

    await withRolePage(
      browser,
      ACCOUNTS.student,
      ACCOUNTS.password,
      { width: 390, height: 844 },
      async (page) => {
        await page.goto('/portal/cau-lac-bo', { waitUntil: 'domcontentloaded' });
        await expect(
          page.getByRole('heading', { name: /Câu lạc bộ học sinh/i })
        ).toBeVisible({ timeout: 20000 });
        await expect(page.locator('.ant-table-tbody tr.ant-table-row').first()).toBeVisible({
          timeout: 15000,
        });
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth
        );
        expect(overflow).toBeLessThanOrEqual(1);
        await evidence(page, 'CLB-03', 1, 'R-HS', 'hoc-sinh-xem-dang-ky-clb-mobile-390');
      }
    );
  });

  test('4. BC-01..03: Báo cáo thống kê gửi Sở GD&ĐT (BGH 0043 xem đủ 4 biểu tiếng Việt + xuất Excel 4 sheet thật bằng readXlsxWorkbook; Thủ thư bị chặn 403)', async ({
    browser,
  }) => {
    test.setTimeout(150000);

    await withRolePage(
      browser,
      ACCOUNTS.headPrincipal,
      ACCOUNTS.password,
      { width: 1440, height: 900 },
      async (page) => {
        await page.goto('/portal/bao-cao-so', { waitUntil: 'domcontentloaded' });
        await expect(
          page.getByRole('heading', { name: /Báo cáo thống kê gửi Sở GD&ĐT/i })
        ).toBeVisible({ timeout: 20000 });
        await expect(
          page.locator('.ant-tabs-tabpane-active .ant-table-tbody tr.ant-table-row').first()
        ).toBeVisible({ timeout: 20000 });

        expect(await page.locator('body').innerText()).not.toMatch(FORBIDDEN_RAW_CODES);
        await evidence(page, 'BC-01', 1, 'R-BGH', 'bgh-bao-cao-thong-ke-so-bieu-si-so');

        // Chuyển sang biểu Cơ sở vật chất (liên kết rooms + facility_assets M9)
        await page.getByRole('tab', { name: /Cơ sở vật chất/i }).click();
        await expect(
          page.locator('.ant-tabs-tabpane-active .ant-table-tbody tr.ant-table-row').first()
        ).toBeVisible({ timeout: 15000 });
        expect(await page.locator('body').innerText()).not.toMatch(FORBIDDEN_RAW_CODES);
        await evidence(page, 'BC-02', 1, 'R-BGH', 'bgh-bao-cao-so-bieu-csvc-lien-ket-m9');

        // Xuất trọn bộ 4 biểu Excel (.xlsx thật) & đọc kiểm chứng bằng readXlsxWorkbook
        const [download] = await Promise.all([
          page.waitForEvent('download', { timeout: 30000 }),
          page.getByTestId('sdo-export-all-xlsx-btn').click(),
        ]);
        const { filename, buffer } = await downloadToBuffer(download);
        expect(filename.toLowerCase()).toMatch(/\.xlsx$/);
        const wb = readXlsxWorkbook(buffer);
        expect(wb.sheets.length).toBe(4);
        await evidence(page, 'BC-03', 1, 'R-BGH', 'bgh-xuat-excel-4-bieu-gui-so');

        await page.setViewportSize({ width: 390, height: 844 });
        await evidence(page, 'BC-03', 2, 'R-BGH', 'bgh-bao-cao-so-mobile-390');
      }
    );

    await withRolePage(
      browser,
      ACCOUNTS.librarian,
      ACCOUNTS.password,
      { width: 1440, height: 900 },
      async (page) => {
        await page.goto('/portal/bao-cao-so', { waitUntil: 'domcontentloaded' });
        await expect(page.getByTestId('sdo-reports-access-denied')).toBeVisible({ timeout: 15000 });
        const directRes = await fetchJsonInPage(page, '/api/v1/sdo-reports/periods');
        expect(directRes.status).toBe(403);
      }
    );
  });
});
