import { test, expect, type Browser, type Page } from '@playwright/test';
import { attachEvidenceGuards, evidence } from './support/evidence';

const SIMULATED_NOTE_TEXT =
  'Kênh SMS / Zalo OA đang chạy ở chế độ giả lập nội bộ có hàng đợi & nhật ký gửi đầy đủ (chưa đấu nối nhà mạng viễn thông thật).';

const RAW_ENUM_PATTERNS = [
  /\bIN_APP\b/,
  /\bSMS_SIMULATED\b/,
  /\bZALO_SIMULATED\b/,
  /\bGRADES_PUBLISHED\b/,
  /\bGRADE_PUBLISHED\b/,
  /\bSTUDENT_ABSENT\b/,
  /\bABSENCE_ALERT\b/,
  /\bLIBRARY_OVERDUE\b/,
  /\bFEE_DUE\b/,
  /\bHEALTH_VISIT\b/,
  /\bMEDICAL_VISIT\b/,
  /\bGENERAL_ANNOUNCEMENT\b/,
  /\bDELIVERED_SIMULATED\b/,
  /\bSKIPPED_OPT_OUT\b/,
  /\bQUEUED\b/,
  /\bDEDUPED\b/,
];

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

async function mutateJsonInPage(
  page: Page,
  method: 'POST' | 'PUT' | 'DELETE',
  apiPath: string,
  payload?: unknown
) {
  return page.evaluate(
    async ({ m, p, data }) => {
      await fetch('/api/v1/auth/csrf', { credentials: 'same-origin' }).catch(() => null);
      const match = document.cookie.match(/(^|;\s*)XSRF-TOKEN=([^;]*)/);
      const xsrf = match ? decodeURIComponent(match[2]) : '';
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (xsrf) headers['X-XSRF-TOKEN'] = xsrf;
      if (data !== undefined) headers['Content-Type'] = 'application/json';
      const init: RequestInit = {
        method: m,
        credentials: 'same-origin',
        headers,
      };
      if (data !== undefined) {
        init.body = JSON.stringify(data);
      }
      const res = await fetch(p, init);
      const body = await res.json().catch(() => null);
      return { status: res.status, body };
    },
    { m: method, p: apiPath, data: payload }
  );
}

function assertNoRawEnumLeaks(bodyText: string, contextLabel: string) {
  for (const pattern of RAW_ENUM_PATTERNS) {
    expect(bodyText, `Lọt mã thô ${pattern} trên ${contextLabel}`).not.toMatch(pattern);
  }
}

const teardownState: {
  originalGuardianPreferences: Record<string, unknown> | null;
} = {
  originalGuardianPreferences: null,
};

test.describe.serial(
  'AGY-M9 — Phân hệ Thông báo phụ huynh đa kênh (TBPH-01..TBPH-04 & Di động 390px)',
  () => {
    test.afterAll(async ({ browser }) => {
      // Khôi phục nguyên trạng 100% cài đặt kênh nhận của Phụ huynh demo_school_guardian_0337
      if (teardownState.originalGuardianPreferences) {
        await withRolePage(
          browser,
          'demo_school_guardian_0337',
          'Demo@2026',
          { width: 1440, height: 900 },
          async (page) => {
            await mutateJsonInPage(
              page,
              'PUT',
              '/api/v1/notifications/preferences',
              teardownState.originalGuardianPreferences
            );
          }
        );
      }
    });

    test('1. TBPH-01 & TBPH-02: Phụ huynh xem hộp thông báo & chuông; kiểm tra công tắc Hộp thư trong hệ thống luôn bật và bị khóa; đổi & lưu bền vững kênh SMS giả lập', async ({
      browser,
    }) => {
      test.setTimeout(150000);

      await withRolePage(
        browser,
        'demo_school_guardian_0337',
        'Demo@2026',
        { width: 1440, height: 900 },
        async (page) => {
          // Chụp snapshot gốc từ API thật để hoàn trả nguyên trạng trong afterAll
          const initialPrefsRes = await fetchJsonInPage(
            page,
            '/api/v1/notifications/preferences'
          );
          if (initialPrefsRes.status === 200 && initialPrefsRes.body) {
            const rawData = initialPrefsRes.body.data ?? initialPrefsRes.body;
            if (rawData && typeof rawData === 'object') {
              const p = rawData as Record<string, unknown>;
              teardownState.originalGuardianPreferences = {
                inAppEnabled: true,
                emailEnabled: Boolean(p.emailEnabled),
                smsEnabled: Boolean(p.smsEnabled),
                zaloEnabled: Boolean(p.zaloEnabled),
                notifyGrades: Boolean(p.notifyGrades),
                notifyAttendance: Boolean(p.notifyAttendance),
                notifyLibrary: Boolean(p.notifyLibrary),
                notifyFees: Boolean(p.notifyFees),
                notifyHealth: Boolean(p.notifyHealth),
                phoneForSms: p.phoneForSms ?? null,
                zaloContact: p.zaloContact ?? null,
              };
            }
          }

          // TBPH-01: Chuông thông báo & Hộp thông báo cá nhân
          await page.goto('/portal', { waitUntil: 'domcontentloaded' });
          const bellBtn = page.getByRole('button', { name: /Mở thông báo|Thông báo/i }).first();
          await expect(bellBtn).toBeVisible({ timeout: 15000 });
          await bellBtn.click();
          await expect(page.getByRole('link', { name: 'Xem toàn bộ thông báo' })).toBeVisible();

          await page.goto('/portal/thong-bao', { waitUntil: 'domcontentloaded' });
          await expect(page.getByText('Hộp thông báo cá nhân')).toBeVisible({ timeout: 15000 });
          await expect(page.getByLabel('Lọc loại sự kiện thông báo').first()).toBeVisible();

          const inboxBodyText = await page.locator('body').innerText();
          assertNoRawEnumLeaks(inboxBodyText, '/portal/thong-bao (R-PH)');

          await evidence(
            page,
            'TBPH-01',
            1,
            'R-PH',
            'phu-huynh-xem-hop-thong-bao-da-su-kien-tieng-viet'
          );

          // TBPH-02: Tab Cài đặt kênh nhận thông báo -> kiểm tra IN_APP luôn bật + khóa, toggle SMS giả lập & lưu bền vững
          await page.getByRole('tab', { name: 'Cài đặt kênh nhận thông báo' }).click();
          await expect(
            page.getByText('Cài đặt kênh nhận thông báo của Phụ huynh')
          ).toBeVisible({ timeout: 15000 });
          await expect(page.getByTestId('guardian-simulated-disclaimer')).toContainText(
            SIMULATED_NOTE_TEXT
          );

          const inAppLockedSwitch = page.getByRole('switch', {
            name: /Hộp thư trong hệ thống/i,
          });
          await expect(inAppLockedSwitch).toBeVisible({ timeout: 15000 });
          await expect(inAppLockedSwitch).toHaveAttribute('aria-checked', 'true');
          await expect(inAppLockedSwitch).toBeDisabled();

          const smsMasterSwitch = page.getByRole('switch', {
            name: 'Bật toàn bộ kênh SMS giả lập',
          });
          await expect(smsMasterSwitch).toBeVisible();
          const prevChecked = (await smsMasterSwitch.getAttribute('aria-checked')) === 'true';
          const nextCheckedStr = prevChecked ? 'false' : 'true';

          await smsMasterSwitch.click();
          await expect(smsMasterSwitch).toHaveAttribute('aria-checked', nextCheckedStr);

          const saveRespPromise = page.waitForResponse(
            (r) =>
              r.url().includes('/api/v1/notifications/preferences') &&
              r.request().method() === 'PUT'
          );
          await page.getByRole('button', { name: 'Lưu cài đặt kênh nhận' }).click();
          const saveResp = await saveRespPromise;
          expect(saveResp.status()).toBe(200);

          // Tải lại trang để chứng minh lưu bền vững trong PostgreSQL
          await page.reload({ waitUntil: 'domcontentloaded' });
          await expect(
            page.getByRole('switch', { name: 'Bật toàn bộ kênh SMS giả lập' })
          ).toHaveAttribute('aria-checked', nextCheckedStr, { timeout: 15000 });

          const prefBodyText = await page.locator('body').innerText();
          assertNoRawEnumLeaks(prefBodyText, '/portal/thong-bao?tab=preferences (R-PH)');

          await evidence(
            page,
            'TBPH-02',
            1,
            'R-PH',
            'phu-huynh-cai-dat-kenh-nhan-email-sms-zalo-gia-lap'
          );
        }
      );
    });

    test('2. TBPH-03: GVCN (demo_school_staff_0033) theo dõi hàng đợi & nhật ký gửi đa kênh kèm ghi chú giả lập minh bạch (0 mã thô, 0 tạo rác DB)', async ({
      browser,
    }) => {
      test.setTimeout(150000);

      await withRolePage(
        browser,
        'demo_school_staff_0033',
        'Demo@2026',
        { width: 1440, height: 900 },
        async (page) => {
          await page.goto('/portal/thong-bao?tab=deliveries', { waitUntil: 'domcontentloaded' });
          await expect(page.getByText('Gửi thông báo tới Phụ huynh học sinh')).toBeVisible({
            timeout: 15000,
          });
          await expect(page.getByTestId('delivery-simulated-disclaimer')).toContainText(
            SIMULATED_NOTE_TEXT
          );
          await expect(page.getByText('Hàng đợi & Nhật ký gửi đa kênh')).toBeVisible();
          await expect(page.locator('.ant-table-tbody tr.ant-table-row').first()).toBeVisible({
            timeout: 15000,
          });

          const deliveryBodyText = await page.locator('body').innerText();
          assertNoRawEnumLeaks(deliveryBodyText, '/portal/thong-bao?tab=deliveries (R-GVCN)');

          await evidence(
            page,
            'TBPH-03',
            1,
            'R-GVCN',
            'gvcn-theo-doi-hang-doi-va-nhat-ky-da-kenh'
          );
        }
      );
    });

    test('3. TBPH-04: BGH xem thống kê tỉ lệ đã gửi / phụ huynh đã đọc; Học sinh đúng phân quyền; Di động 390×844 không tràn ngang', async ({
      browser,
    }) => {
      test.setTimeout(150000);

      await withRolePage(
        browser,
        'demo_school_staff_0043',
        'Demo@2026',
        { width: 1440, height: 900 },
        async (page) => {
          await page.goto('/portal/thong-bao?tab=stats', { waitUntil: 'domcontentloaded' });
          await expect(
            page.getByText(/Tổng quan gửi & đọc thông báo phụ huynh/i)
          ).toBeVisible({ timeout: 15000 });
          await expect(
            page.getByText('Tỉ lệ đã gửi & đã đọc theo từng kênh liên lạc')
          ).toBeVisible();
          await expect(
            page.getByText('Tỉ lệ phụ huynh đã đọc theo loại sự kiện tự động')
          ).toBeVisible();

          const statsText = await page.locator('body').innerText();
          assertNoRawEnumLeaks(statsText, '/portal/thong-bao?tab=stats (R-BGH)');

          await evidence(
            page,
            'TBPH-04',
            1,
            'R-BGH',
            'bgh-thong-ke-ti-le-da-gui-va-phu-huynh-da-doc'
          );
        }
      );

      await withRolePage(
        browser,
        'demo_school_student_0338',
        'Demo@2026',
        { width: 1440, height: 900 },
        async (page) => {
          await page.goto('/portal/thong-bao', { waitUntil: 'domcontentloaded' });
          await expect(page.getByText('Hộp thông báo cá nhân')).toBeVisible({ timeout: 15000 });
          await expect(
            page.getByRole('tab', { name: 'Cài đặt kênh nhận thông báo' })
          ).toHaveCount(0);
          await expect(
            page.getByRole('tab', { name: 'Gửi thông báo & Nhật ký đa kênh' })
          ).toHaveCount(0);
          await expect(
            page.getByRole('tab', { name: 'Thống kê đã gửi / đã đọc' })
          ).toHaveCount(0);
        }
      );

      await withRolePage(
        browser,
        'demo_school_guardian_0337',
        'Demo@2026',
        { width: 390, height: 844 },
        async (page) => {
          await page.goto('/portal/thong-bao?tab=preferences', {
            waitUntil: 'domcontentloaded',
          });
          await expect(
            page.getByText('Cài đặt kênh nhận thông báo của Phụ huynh')
          ).toBeVisible({ timeout: 15000 });

          await evidence(
            page,
            'TBPH-04',
            2,
            'R-PH',
            'cai-dat-kenh-thong-bao-phu-huynh-di-dong-390px'
          );
        }
      );
    });
  }
);
