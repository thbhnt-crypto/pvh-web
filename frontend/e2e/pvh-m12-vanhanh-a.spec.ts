import { test, expect, type Browser, type Page } from '@playwright/test';
import { attachEvidenceGuards, evidence } from './support/evidence';

/**
 * Playwright E2E thật cho AGY-M12 Phần A (4 phân hệ):
 * - TD-01..03: Thi đua nề nếp lớp & Xếp hạng tuần liên kết Sổ đầu bài M8 (/portal/thi-dua)
 * - VT-01..03: Văn thư (công văn đi/đến, cờ quá hạn) & Lịch công tác tuần (/portal/van-thu)
 * - NP-01..03: Nghỉ phép giáo viên & Bố trí dạy thay (/portal/nghi-phep)
 * - HP-01..03: Họp phụ huynh (lịch họp, RSVP, biên bản) (/portal/hop-phu-huynh)
 *
 * 0 ô nhiễm CSDL mẫu (chỉ đọc, lọc, mở Drawer chi tiết, kiểm 403 phân quyền & responsive 390×844).
 */

const ACCOUNTS = {
  bgh: 'demo_school_staff_0043',
  giaoVu: 'demo_school_staff_0046',
  vanPhong: 'demo_school_staff_0047',
  giamThi: 'demo_school_staff_0052',
  toTruong: 'demo_school_staff_0001',
  gvcn: 'demo_school_staff_0033',
  guardian: 'demo_school_guardian_0337',
  student: 'demo_school_student_0338',
  librarian: 'demo_school_staff_0049',
  password: 'Demo@2026',
};

const FORBIDDEN_RAW_CODES =
  /\b(?:LATE_ARRIVAL|UNIFORM_VIOLATION|HYGIENE_ISSUE|DISORDER|GOOD_DEED|CLEAN_CLASS|ACTIVITY_BONUS|WHOLE_SCHOOL|IN_PROGRESS|OFFICIAL_DUTY|ALL_DAY|START_OF_YEAR|MID_TERM_1|NOT_ATTENDING)\b/;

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

test.describe.serial('AGY-M12 Phần A — Thi đua · Văn thư · Nghỉ phép · Họp phụ huynh', () => {
  test('1. TD-01..03: Thi đua nề nếp lớp (Giám thị xem xếp hạng tuần liên kết SĐB M8 + Sổ phiếu + Tiêu chí; Học sinh xem lớp mình ở di động 390×844)', async ({
    browser,
  }) => {
    test.setTimeout(150000);

    await withRolePage(
      browser,
      ACCOUNTS.giamThi,
      ACCOUNTS.password,
      { width: 1440, height: 900 },
      async (page) => {
        await page.goto('/portal/thi-dua', { waitUntil: 'domcontentloaded' });
        await expect(
          page.getByRole('heading', { name: /Thi đua nề nếp lớp/i })
        ).toBeVisible({ timeout: 20000 });
        await expect(
          page.locator('.ant-tabs-tabpane-active .ant-table-tbody tr.ant-table-row').first()
        ).toBeVisible({ timeout: 20000 });

        const rankRes = await fetchJsonInPage(page, '/api/v1/emulation/weekly-ranking?weekNumber=12');
        expect(rankRes.status).toBe(200);
        expect((rankRes.body?.data?.items ?? []).length).toBeGreaterThanOrEqual(10);

        expect(await page.locator('body').innerText()).not.toMatch(FORBIDDEN_RAW_CODES);
        await evidence(page, 'TD-01', 1, 'R-GT', 'giam-thi-xep-hang-thi-dua-tuan-lien-ket-sdb');

        await page.getByRole('tab', { name: /Sổ phiếu chấm điểm/i }).click();
        await expect(
          page.locator('.ant-tabs-tabpane-active .ant-table-tbody tr.ant-table-row').first()
        ).toBeVisible({ timeout: 15000 });
        expect(await page.locator('body').innerText()).not.toMatch(FORBIDDEN_RAW_CODES);
        await evidence(page, 'TD-02', 1, 'R-GT', 'giam-thi-so-phieu-cham-diem-thi-dua');
      }
    );

    await withRolePage(
      browser,
      ACCOUNTS.student,
      ACCOUNTS.password,
      { width: 390, height: 844 },
      async (page) => {
        await page.goto('/portal/thi-dua', { waitUntil: 'domcontentloaded' });
        await expect(
          page.getByRole('heading', { name: /Thi đua nề nếp lớp/i })
        ).toBeVisible({ timeout: 20000 });
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth
        );
        expect(overflow).toBeLessThanOrEqual(1);
        await evidence(page, 'TD-03', 1, 'R-HS', 'hoc-sinh-xem-thi-dua-lop-minh-mobile-390');
      }
    );
  });

  test('2. VT-01..03: Văn thư & Lịch công tác tuần (Văn phòng 0047 xem sổ 170 công văn + cờ quá hạn + lịch tuần; Học sinh bị chặn 403)', async ({
    browser,
  }) => {
    test.setTimeout(150000);

    await withRolePage(
      browser,
      ACCOUNTS.vanPhong,
      ACCOUNTS.password,
      { width: 1440, height: 900 },
      async (page) => {
        await page.goto('/portal/van-thu', { waitUntil: 'domcontentloaded' });
        await expect(
          page.getByRole('heading', { name: /Văn thư.*Lịch công tác tuần/i })
        ).toBeVisible({ timeout: 20000 });
        await expect(
          page.locator('.ant-tabs-tabpane-active .ant-table-tbody tr.ant-table-row').first()
        ).toBeVisible({ timeout: 20000 });

        const docsRes = await fetchJsonInPage(page, '/api/v1/correspondence?page=1&size=20');
        expect(docsRes.status).toBe(200);
        expect(docsRes.body?.data?.summary?.total ?? 0).toBeGreaterThanOrEqual(100);

        expect(await page.locator('body').innerText()).not.toMatch(FORBIDDEN_RAW_CODES);
        await evidence(page, 'VT-01', 1, 'R-VP', 'van-phong-so-cong-van-di-den-va-qua-han');

        await page.getByRole('tab', { name: /Lịch công tác tuần/i }).click();
        await expect(
          page.locator('.ant-tabs-tabpane-active .ant-table-tbody tr.ant-table-row').first()
        ).toBeVisible({ timeout: 15000 });
        await evidence(page, 'VT-02', 1, 'R-VP', 'van-phong-lich-cong-tac-tuan');

        await page.setViewportSize({ width: 390, height: 844 });
        await evidence(page, 'VT-02', 2, 'R-VP', 'van-phong-van-thu-lich-tuan-mobile-390');
      }
    );

    await withRolePage(
      browser,
      ACCOUNTS.student,
      ACCOUNTS.password,
      { width: 1440, height: 900 },
      async (page) => {
        await page.goto('/portal/van-thu', { waitUntil: 'domcontentloaded' });
        await expect(page.getByTestId('correspondence-access-denied')).toBeVisible({
          timeout: 15000,
        });
        const directRes = await fetchJsonInPage(page, '/api/v1/correspondence');
        expect(directRes.status).toBe(403);
        await evidence(page, 'VT-03', 1, 'R-HS', 'hoc-sinh-bi-chan-403-van-thu');
      }
    );
  });

  test('3. NP-01..03: Nghỉ phép GV & Dạy thay (BGH 0043 xem đơn + Drawer dạy thay & gợi ý không trùng TKB; Tổ trưởng 0001 chỉ xem tổ mình & không duyệt được)', async ({
    browser,
  }) => {
    test.setTimeout(150000);

    await withRolePage(
      browser,
      ACCOUNTS.bgh,
      ACCOUNTS.password,
      { width: 1440, height: 900 },
      async (page) => {
        await page.goto('/portal/nghi-phep', { waitUntil: 'domcontentloaded' });
        await expect(
          page.getByRole('heading', { name: /Nghỉ phép giáo viên & Bố trí dạy thay/i })
        ).toBeVisible({ timeout: 20000 });
        await expect(page.locator('.ant-table-tbody tr.ant-table-row').first()).toBeVisible({
          timeout: 20000,
        });

        expect(await page.locator('body').innerText()).not.toMatch(FORBIDDEN_RAW_CODES);
        await evidence(page, 'NP-01', 1, 'R-BGH', 'bgh-danh-sach-nghi-phep-va-day-thay');

        // Mở Drawer chi tiết 1 đơn đã duyệt
        await page
          .getByRole('button', { name: /Chi tiết đơn nghỉ phép|Chi tiết \/ Dạy thay/i })
          .first()
          .click();
        await expect(
          page.locator('.ant-drawer-content').filter({ hasText: /Chi tiết nghỉ phép/i })
        ).toBeVisible({ timeout: 15000 });
        await evidence(page, 'NP-02', 1, 'R-BGH', 'bgh-drawer-chi-tiet-day-thay-va-goi-y-tkb');
      }
    );

    await withRolePage(
      browser,
      ACCOUNTS.toTruong,
      ACCOUNTS.password,
      { width: 1440, height: 900 },
      async (page) => {
        await page.goto('/portal/nghi-phep', { waitUntil: 'domcontentloaded' });
        await expect(page.getByTestId('staff-leave-dept-readonly-banner')).toBeVisible({
          timeout: 20000,
        });
        expect(await page.getByRole('button', { name: /^Duyệt$/ }).count()).toBe(0);
        await evidence(page, 'NP-03', 1, 'R-TTCM', 'to-truong-chi-xem-don-nghi-phep-to');

        await page.setViewportSize({ width: 390, height: 844 });
        await evidence(page, 'NP-03', 2, 'R-TTCM', 'to-truong-nghi-phep-to-mobile-390');
      }
    );
  });

  test('4. HP-01..03: Họp phụ huynh (GVCN 0033 xem buổi họp + biên bản; Phụ huynh 0337 xem lịch & RSVP di động 390×844; Thủ thư bị chặn)', async ({
    browser,
  }) => {
    test.setTimeout(150000);

    await withRolePage(
      browser,
      ACCOUNTS.gvcn,
      ACCOUNTS.password,
      { width: 1440, height: 900 },
      async (page) => {
        await page.goto('/portal/hop-phu-huynh', { waitUntil: 'domcontentloaded' });
        await expect(
          page.getByRole('heading', { name: /Họp phụ huynh lớp/i })
        ).toBeVisible({ timeout: 20000 });
        await expect(page.locator('.ant-table-tbody tr.ant-table-row').first()).toBeVisible({
          timeout: 20000,
        });
        expect(await page.locator('body').innerText()).not.toMatch(FORBIDDEN_RAW_CODES);
        await evidence(page, 'HP-01', 1, 'R-GVCN', 'gvcn-quan-ly-lich-hop-phu-huynh');

        await page
          .getByRole('button', { name: /Chi tiết buổi họp|Chi tiết \/ Biên bản/i })
          .first()
          .click();
        await expect(
          page.locator('.ant-drawer-content').filter({ hasText: /Biên bản họp/i })
        ).toBeVisible({ timeout: 15000 });
        await evidence(page, 'HP-02', 1, 'R-GVCN', 'gvcn-drawer-bien-ban-va-diem-danh-hop-ph');
      }
    );

    await withRolePage(
      browser,
      ACCOUNTS.guardian,
      ACCOUNTS.password,
      { width: 390, height: 844 },
      async (page) => {
        await page.goto('/portal/hop-phu-huynh', { waitUntil: 'domcontentloaded' });
        await expect(
          page.getByRole('heading', { name: /Họp phụ huynh lớp/i })
        ).toBeVisible({ timeout: 20000 });
        await expect(page.locator('.ant-table-tbody tr.ant-table-row').first()).toBeVisible({
          timeout: 15000,
        });
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth
        );
        expect(overflow).toBeLessThanOrEqual(1);
        await evidence(page, 'HP-03', 1, 'R-PH', 'phu-huynh-xem-lich-hop-va-rsvp-mobile-390');
      }
    );

    await withRolePage(
      browser,
      ACCOUNTS.librarian,
      ACCOUNTS.password,
      { width: 1440, height: 900 },
      async (page) => {
        await page.goto('/portal/hop-phu-huynh', { waitUntil: 'domcontentloaded' });
        await expect(page.getByTestId('parent-meeting-access-denied')).toBeVisible({
          timeout: 15000,
        });
      }
    );
  });
});
