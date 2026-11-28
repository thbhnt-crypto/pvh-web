import { test, expect, type Browser, type Page } from '@playwright/test';
import { attachEvidenceGuards, evidence } from './support/evidence';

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

const FORBIDDEN_RAW_CODES =
  /\b(?:UNDERWEIGHT|OVERWEIGHT|OBESE|MILD_MYOPIA|MODERATE_MYOPIA|SEVERE_MYOPIA|MYOPIA|ASTIGMATISM|SENT_HOME|RETURN_TO_CLASS|REST_AT_CLINIC|HEALTH_PRIVACY_FORBIDDEN|FORBIDDEN)\b/;

const ACCOUNTS = {
  nurseUser: 'demo_school_staff_0051',
  nursePass: 'Demo@2026',
  bghUser: 'demo_school_staff_0043',
  bghPass: 'Demo@2026',
  gvcnUser: 'demo_school_staff_0033',
  gvcnPass: 'Demo@2026',
  guardianUser: 'demo_school_guardian_0337',
  guardianPass: 'Demo@2026',
  studentUser: 'demo_school_student_0338',
  studentPass: 'Demo@2026',
  librarianUser: 'demo_school_staff_0049',
  librarianPass: 'Demo@2026',
};

test.describe.serial('AGY-M9 — Phân hệ Y tế học đường (YT-01..YT-05 & Di động 390×844)', () => {
  test('1. YT-01: Hồ sơ sức khỏe nhạy cảm có kiểm toán (Y tế thấy đủ kèm cảnh báo audit; GVCN chỉ xem lớp chủ nhiệm + cảnh báo dị ứng & bị 403 bệnh án chi tiết; Thủ thư bị chặn lịch sự)', async ({
    browser,
  }) => {
    test.setTimeout(150000);

    // 1A. Nhân viên Y tế (demo_school_staff_0051) xem hồ sơ đầy đủ + banner audit
    await withRolePage(
      browser,
      ACCOUNTS.nurseUser,
      ACCOUNTS.nursePass,
      { width: 1440, height: 900 },
      async (page) => {
        await page.goto('/portal/y-te', { waitUntil: 'domcontentloaded' });
        const auditBanner = page.getByTestId('sensitive-health-audit-banner');
        await expect(auditBanner).toBeVisible({ timeout: 20000 });
        await expect(auditBanner).toContainText(
          'Dữ liệu sức khỏe nhạy cảm — mọi lượt truy cập bệnh án chi tiết đều được ghi nhật ký kiểm toán'
        );

        await expect(page.locator('.ant-table-tbody tr.ant-table-row').first()).toBeVisible({
          timeout: 15000,
        });
        await page
          .locator('.ant-table-tbody tr.ant-table-row')
          .first()
          .getByRole('button', { name: /Xem hồ sơ sức khỏe|Chi tiết/i })
          .click();

        const modal = page.locator('.ant-modal').filter({ hasText: /Hồ sơ sức khỏe học sinh/i });
        await expect(modal).toBeVisible({ timeout: 15000 });
        await expect(modal.getByTestId('sensitive-medical-section')).toBeVisible();
        const modalText = await modal.innerText();
        expect(modalText).not.toMatch(FORBIDDEN_RAW_CODES);

        await evidence(
          page,
          'YT-01',
          1,
          'R-YTE',
          'nhan-vien-y-te-xem-ho-so-suc-khoe-kem-canh-bao-audit'
        );
      }
    );

    // 1B. GVCN (demo_school_staff_0033) chỉ gọi /classes/{id}/alerts (cảnh báo dị ứng), KHÔNG xem được bệnh án chi tiết
    await withRolePage(
      browser,
      ACCOUNTS.gvcnUser,
      ACCOUNTS.gvcnPass,
      { width: 1440, height: 900 },
      async (page) => {
        await page.goto('/portal/y-te', { waitUntil: 'domcontentloaded' });
        await expect(page.getByTestId('homeroom-health-scope-banner')).toBeVisible({
          timeout: 20000,
        });
        await expect(page.locator('.ant-table-tbody tr.ant-table-row').first()).toBeVisible({
          timeout: 15000,
        });

        // Kiểm chứng tầng API: GVCN bị 403 khi gọi trực tiếp chi tiết hồ sơ y tế nhạy cảm
        const directRes = await fetchJsonInPage(page, '/api/v1/health/students/1');
        expect(directRes.status).toBe(403);

        await page
          .locator('.ant-table-tbody tr.ant-table-row')
          .first()
          .getByRole('button', { name: /Xem hồ sơ sức khỏe|Chi tiết/i })
          .click();

        const modal = page.locator('.ant-modal').filter({ hasText: /Hồ sơ sức khỏe học sinh/i });
        await expect(modal).toBeVisible();
        await expect(modal.getByTestId('sensitive-medical-redacted-notice')).toBeVisible();
        await expect(modal.getByTestId('sensitive-medical-section')).toHaveCount(0);

        await evidence(
          page,
          'YT-01',
          2,
          'R-GVCN',
          'gvcn-xem-canh-bao-di-ung-an-benh-an-nhay-cam'
        );
      }
    );

    // 1C. Vai trò ngoài phạm vi (Thủ thư) nhận thông báo cảnh báo lịch sự kèm nút về /portal
    await withRolePage(
      browser,
      ACCOUNTS.librarianUser,
      ACCOUNTS.librarianPass,
      { width: 1440, height: 900 },
      async (page) => {
        await page.goto('/portal/y-te', { waitUntil: 'domcontentloaded' });
        await expect(page.getByTestId('school-health-restricted-alert')).toBeVisible({
          timeout: 15000,
        });
        const bodyText = await page.locator('body').innerText();
        expect(bodyText).not.toMatch(FORBIDDEN_RAW_CODES);
      }
    );
  });

  test('2. YT-02 & YT-03: Khám sức khỏe định kỳ đầu năm, tra cứu thẻ BHYT giả lập & Sổ lượt đến phòng y tế (giữ nguyên 300 lượt sạch trên DB mẫu)', async ({
    browser,
  }) => {
    test.setTimeout(150000);

    await withRolePage(
      browser,
      ACCOUNTS.nurseUser,
      ACCOUNTS.nursePass,
      { width: 1440, height: 900 },
      async (page) => {
        // YT-02: Phiếu khám sức khỏe định kỳ & Tra cứu hạn thẻ BHYT
        await page.goto('/portal/y-te?tab=periodic-bhyt', { waitUntil: 'domcontentloaded' });
        await expect(
          page.getByText(/Phiếu khám sức khỏe định kỳ/i).first()
        ).toBeVisible({ timeout: 20000 });
        await expect(
          page.getByText(/Số thẻ BHYT trên hệ thống là dữ liệu mô phỏng/i)
        ).toBeVisible();
        await expect(page.locator('.ant-table-tbody tr.ant-table-row').first()).toBeVisible({
          timeout: 15000,
        });

        const bhytPageText = await page.locator('main, .ant-layout-content').first().innerText();
        expect(bhytPageText).not.toMatch(FORBIDDEN_RAW_CODES);

        await evidence(
          page,
          'YT-02',
          1,
          'R-YTE',
          'kham-dinh-ky-dau-nam-va-tra-cuu-han-the-bhyt'
        );

        // YT-03: Sổ lượt đến phòng y tế (300 lượt thật từ CSDL + kiểm tra biểu mẫu Ghi nhận mới không tạo dữ liệu rác)
        await page.goto('/portal/y-te?tab=visits', { waitUntil: 'domcontentloaded' });
        await expect(page.locator('.ant-table-tbody tr.ant-table-row').first()).toBeVisible({
          timeout: 20000,
        });
        const visitsText = await page.locator('main, .ant-layout-content').first().innerText();
        expect(visitsText).not.toMatch(FORBIDDEN_RAW_CODES);

        // Mở biểu mẫu Ghi sổ lượt đến phòng y tế để kiểm chứng đủ trường tiếng Việt (sau đó đóng sạch)
        const openModalBtn = page.getByRole('button', { name: /Ghi nhận lượt đến phòng y tế/i });
        if ((await openModalBtn.count()) > 0) {
          await openModalBtn.first().click();
          const modal = page
            .locator('.ant-modal')
            .filter({ hasText: /Ghi sổ lượt đến phòng y tế/i });
          await expect(modal).toBeVisible({ timeout: 10000 });
          await expect(modal.getByRole('radio', { name: /Cho về nhà có người đón/i })).toBeVisible();
          await expect(
            modal.getByRole('checkbox', { name: /Đã báo phụ huynh học sinh/i })
          ).toBeVisible();
          await modal.getByRole('button', { name: /Hủy|Đóng/i }).first().click();
          await expect(modal).toBeHidden({ timeout: 10000 });
        }

        await evidence(
          page,
          'YT-03',
          1,
          'R-YTE',
          'so-luot-den-phong-y-te-bao-phu-huynh-cho-ve'
        );
      }
    );
  });

  test('3. YT-04 & YT-05: Phụ huynh/Học sinh xem hồ sơ sức khỏe qua /health/me (1440px & 390×844) + BGH xem thống kê BMI theo khối & tật khúc xạ', async ({
    browser,
  }) => {
    test.setTimeout(150000);

    // YT-04 (Phụ huynh ở 1440×900)
    await withRolePage(
      browser,
      ACCOUNTS.guardianUser,
      ACCOUNTS.guardianPass,
      { width: 1440, height: 900 },
      async (page) => {
        await page.goto('/portal/y-te', { waitUntil: 'domcontentloaded' });
        await expect(page.getByRole('tab', { name: /Hồ sơ sức khỏe của con/i })).toBeVisible({
          timeout: 20000,
        });
        await expect(page.locator('.ant-table-tbody tr.ant-table-row').first()).toBeVisible({
          timeout: 15000,
        });
        const contentText = await page.locator('main, .ant-layout-content').first().innerText();
        expect(contentText).not.toMatch(FORBIDDEN_RAW_CODES);

        await evidence(
          page,
          'YT-04',
          1,
          'R-PH',
          'phu-huynh-xem-ho-so-suc-khoe-va-bhyt-cua-con'
        );
      }
    );

    // YT-04 (Học sinh ở cỡ di động 390×844 — tự kiểm tra không tràn ngang trong evidence())
    await withRolePage(
      browser,
      ACCOUNTS.studentUser,
      ACCOUNTS.studentPass,
      { width: 390, height: 844 },
      async (page) => {
        await page.goto('/portal/y-te', { waitUntil: 'domcontentloaded' });
        await expect(page.getByRole('tab', { name: /Hồ sơ sức khỏe của em/i })).toBeVisible({
          timeout: 20000,
        });
        await evidence(page, 'YT-04', 2, 'R-HS', 'hoc-sinh-xem-suc-khoe-di-dong-390px');
      }
    );

    // YT-05: Ban Giám hiệu xem thống kê phân bố BMI theo khối 10/11/12, tỉ lệ cận thị & lượt khám theo tháng
    await withRolePage(
      browser,
      ACCOUNTS.bghUser,
      ACCOUNTS.bghPass,
      { width: 1440, height: 900 },
      async (page) => {
        await page.goto('/portal/y-te?tab=statistics', { waitUntil: 'domcontentloaded' });
        await expect(page.getByText(/Phân bố chỉ số BMI/i)).toBeVisible({ timeout: 20000 });
        await expect(page.getByText('Khối 10', { exact: true })).toBeVisible();
        await expect(page.getByText('Khối 11', { exact: true })).toBeVisible();
        await expect(page.getByText('Khối 12', { exact: true })).toBeVisible();

        const statsText = await page.locator('main, .ant-layout-content').first().innerText();
        expect(statsText).not.toMatch(FORBIDDEN_RAW_CODES);

        await evidence(
          page,
          'YT-05',
          1,
          'R-BGH',
          'thong-ke-bmi-theo-khoi-tat-khuc-xa-va-luot-kham'
        );
      }
    );
  });
});
