import { test, expect, type Browser, type Page } from '@playwright/test';
import { attachEvidenceGuards, evidence } from './support/evidence';

const ROLLOVER_PATH = '/portal/ket-chuyen';
const TARGET_TEST_YEAR_REGEX = /2027\s*[-–]\s*2028/;
const RAW_ENUM_LEAK_REGEX =
  /\b(CONFIRMED|UNDONE|PROMOTED|RETAINED|GRADUATED|DRY_RUN|ROLLED_BACK|OPEN_GRADEBOOKS|UNFINALIZED_SUMMARY|GRADEBOOKS_LOCKED|YEAR_SUMMARY_FINALIZED|TRANSCRIPTS_SIGNED)\b/;

const DEMO_PASSWORD = process.env.PVH_DEMO_PASSWORD || 'Demo@2026';
const PRINCIPAL_USER = process.env.PVH_PRINCIPAL_USER || 'demo_school_staff_0043';
const GIAO_VU_USER = process.env.PVH_GIAO_VU_USER || 'demo_school_staff_0046';
const GVBM_USER = process.env.PVH_GVBM_USER || 'demo_school_staff_0001';
const STUDENT_USER = process.env.PVH_STUDENT_USER || 'demo_school_student_0338';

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
      let match = document.cookie.match(/(^|;\s*)XSRF-TOKEN=([^;]*)/);
      if (!match) {
        await fetch('/api/v1/auth/csrf', { credentials: 'same-origin' }).catch(() => null);
        match = document.cookie.match(/(^|;\s*)XSRF-TOKEN=([^;]*)/);
      }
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

function extractList<T>(body: unknown): T[] {
  if (Array.isArray(body)) return body as T[];
  if (body && typeof body === 'object') {
    const rec = body as Record<string, unknown>;
    if (Array.isArray(rec.data)) return rec.data as T[];
    if (rec.data && typeof rec.data === 'object') {
      const inner = rec.data as Record<string, unknown>;
      if (Array.isArray(inner.items)) return inner.items as T[];
      if (Array.isArray(inner.data)) return inner.data as T[];
    }
    if (Array.isArray(rec.items)) return rec.items as T[];
  }
  return [];
}

const teardownState: {
  committedRolloverIds: Set<number>;
} = {
  committedRolloverIds: new Set<number>(),
};

test.describe.serial(
  'AGY-M10 (Part B) — Kết chuyển năm học mới (KC-01..KC-05) trên DB demo thptphanvanhon_demo',
  () => {
    test.afterAll(async ({ browser }) => {
      // Bảo vệ DB demo: nếu test chạy trên môi trường cho phép confirm, hoàn tác sạch mọi phiên sang 2027–2028
      if (teardownState.committedRolloverIds.size === 0) return;

      await withRolePage(
        browser,
        PRINCIPAL_USER,
        DEMO_PASSWORD,
        { width: 1440, height: 900 },
        async (page) => {
          const [yearsRes, runsRes] = await Promise.all([
            fetchJsonInPage(page, '/api/v1/academic-years'),
            fetchJsonInPage(page, '/api/v1/rollover/runs'),
          ]);
          const years = extractList<{ id: number; name: string }>(yearsRes.body);
          const yearNameById = new Map(years.map((y) => [y.id, y.name]));
          const entries = extractList<{
            id: number;
            targetYearId?: number | null;
            targetYearName?: string | null;
            status?: string;
          }>(runsRes.body);

          const candidateIds = new Set<number>(teardownState.committedRolloverIds);
          for (const item of entries) {
            const targetName =
              item.targetYearName ??
              (item.targetYearId ? yearNameById.get(item.targetYearId) ?? '' : '');
            const st = String(item.status ?? '').toUpperCase();
            if (TARGET_TEST_YEAR_REGEX.test(targetName) && st !== 'UNDONE') {
              candidateIds.add(item.id);
            }
          }

          for (const id of candidateIds) {
            await mutateJsonInPage(
              page,
              'POST',
              `/api/v1/rollover/runs/${encodeURIComponent(String(id))}/undo`,
              {
                reason:
                  'Hoàn tác tự động sau kiểm thử E2E AGY-M10 để khôi phục năm hiện hành 2026–2027 sạch 100%.',
              }
            );
          }
        }
      );
    });

    test('KC-01: Phân quyền Kết chuyển năm học (chặn Học sinh, GVBM; cho phép Giáo vụ & BGH; chuẩn di động 390×844)', async ({
      browser,
    }) => {
      test.setTimeout(120000);

      // 1. Học sinh bị chặn lịch sự 403
      await withRolePage(
        browser,
        STUDENT_USER,
        DEMO_PASSWORD,
        { width: 1440, height: 900 },
        async (page) => {
          await page.goto(ROLLOVER_PATH, { waitUntil: 'domcontentloaded' });
          await expect(page.getByText(/403 —/i)).toBeVisible({ timeout: 15000 });
          await expect(
            page.getByRole('button', { name: /Chạy thử \(Không ghi dữ liệu thật\)/i })
          ).toHaveCount(0);
          await evidence(page, 'KC-01', 1, 'R-HS', 'chan-hoc-sinh-vao-ket-chuyen-nam-hoc');
        }
      );

      // 2. GV bộ môn bị chặn lịch sự 403
      await withRolePage(
        browser,
        GVBM_USER,
        DEMO_PASSWORD,
        { width: 1440, height: 900 },
        async (page) => {
          await page.goto(ROLLOVER_PATH, { waitUntil: 'domcontentloaded' });
          await expect(page.getByText(/403 —/i)).toBeVisible({ timeout: 15000 });
          await expect(
            page.getByRole('button', { name: /Chạy thử \(Không ghi dữ liệu thật\)/i })
          ).toHaveCount(0);
        }
      );

      // 3. Giáo vụ truy cập hợp lệ ở 1440×900 và 390×844 (chỉ preview, không có quyền confirm)
      await withRolePage(
        browser,
        GIAO_VU_USER,
        DEMO_PASSWORD,
        { width: 1440, height: 900 },
        async (page) => {
          await page.goto(ROLLOVER_PATH, { waitUntil: 'domcontentloaded' });
          await expect(
            page.getByRole('heading', { name: /Kết chuyển năm học mới/i })
          ).toBeVisible({ timeout: 15000 });
          await expect(
            page.getByText(/Bước 1 — Kiểm tra điều kiện tiên quyết cuối năm học/i)
          ).toBeVisible();
          await evidence(page, 'KC-01', 2, 'R-GVU', 'giao-vu-mo-ket-chuyen-nam-hoc-1440');

          await page.setViewportSize({ width: 390, height: 844 });
          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth
          );
          expect(overflow).toBeLessThanOrEqual(2);
          await evidence(page, 'KC-01', 3, 'R-GVU', 'giao-vu-ket-chuyen-nam-hoc-di-dong-390');
        }
      );
    });

    test('KC-02 & KC-03: Kiểm chứng blockers tiếng Việt trên DB demo 2026–2027 & Chạy thử xem trước sĩ số lớp mới không ghi DB', async ({
      browser,
    }) => {
      test.setTimeout(150000);

      await withRolePage(
        browser,
        GIAO_VU_USER,
        DEMO_PASSWORD,
        { width: 1440, height: 900 },
        async (page) => {
          const yearsBeforeRes = await fetchJsonInPage(page, '/api/v1/academic-years');
          const yearsBefore = extractList<{ id: number; name: string; isCurrent?: boolean }>(
            yearsBeforeRes.body
          );
          const had2027Before = yearsBefore.some((y) => TARGET_TEST_YEAR_REGEX.test(y.name));

          const previewApiPromise = page.waitForResponse(
            (r) =>
              r.url().includes('/api/v1/rollover/preview') &&
              r.request().method() === 'POST'
          );

          await page.goto(ROLLOVER_PATH, { waitUntil: 'domcontentloaded' });
          await expect(
            page.getByText(/Bước 1 — Kiểm tra điều kiện tiên quyết cuối năm học/i)
          ).toBeVisible({ timeout: 15000 });

          const initialPreviewRes = await previewApiPromise;
          expect(initialPreviewRes.status()).toBe(200);
          const initialPreviewJson = await initialPreviewRes.json().catch(() => null);
          const initialData = initialPreviewJson?.data ?? initialPreviewJson;

          // Điều kiện 6: trên DB demo thptphanvanhon_demo, sổ điểm 2026–2027 còn mở nên canConfirm = false và có blockers tiếng Việt
          if (initialData && initialData.canConfirm === false) {
            expect(Array.isArray(initialData.blockers)).toBe(true);
            expect(initialData.blockers.length).toBeGreaterThan(0);
            for (const blocker of initialData.blockers as Array<{ message?: string }>) {
              expect(String(blocker.message ?? '').trim().length).toBeGreaterThan(0);
              await expect(page.getByText(String(blocker.message)).first()).toBeVisible();
            }
            await expect(page.getByText(/Chưa đạt \(\d+ hạng mục chặn\)/i)).toBeVisible();
          }

          await evidence(page, 'KC-02', 1, 'R-GVU', 'kiem-tra-dieu-kien-tien-quyet-ket-chuyen');

          // Bước 2: Chạy thử xem trước POST /api/v1/rollover/preview (Không ghi DB)
          const dryRunBtn = page.getByRole('button', {
            name: /Chạy thử \(Không ghi dữ liệu thật\)/i,
          });
          await expect(dryRunBtn).toBeEnabled();
          const dryRunRespPromise = page.waitForResponse(
            (r) =>
              r.url().includes('/api/v1/rollover/preview') &&
              r.request().method() === 'POST'
          );
          await dryRunBtn.click();
          const dryRunResp = await dryRunRespPromise;
          expect(dryRunResp.status()).toBe(200);

          await expect(
            page.getByText(/Bản xem trước chạy thử:.*Không ghi dữ liệu thật/i)
          ).toBeVisible({ timeout: 20000 });
          await expect(page.getByText(/HS lên lớp thẳng/i)).toBeVisible();
          await expect(page.getByText(/HS ở lại lớp/i)).toBeVisible();
          await expect(page.getByText('Đã tốt nghiệp ra trường').first()).toBeVisible();

          // Đảm bảo 0 mã kỹ thuật thô lọt ra giao diện
          const bodyText = await page.locator('body').innerText();
          expect(bodyText).not.toMatch(RAW_ENUM_LEAK_REGEX);

          // Đối chiếu API /academic-years: chạy thử tuyệt đối không tạo năm 2027–2028 thật trong DB
          const yearsAfterDryRunRes = await fetchJsonInPage(page, '/api/v1/academic-years');
          const yearsAfterDryRun = extractList<{ id: number; name: string }>(
            yearsAfterDryRunRes.body
          );
          const has2027AfterDryRun = yearsAfterDryRun.some((y) =>
            TARGET_TEST_YEAR_REGEX.test(y.name)
          );
          expect(has2027AfterDryRun).toBe(had2027Before);

          await evidence(
            page,
            'KC-03',
            1,
            'R-GVU',
            'chay-thu-xem-truoc-si-so-lop-moi-va-tot-nghiep'
          );
        }
      );
    });

    test('KC-04 & KC-05: Ban Giám hiệu đối chiếu lịch sử 2024→2025→2026 trong seed, xem chi tiết /runs/{id} & xác nhận confirm bị chặn an toàn trên DB demo', async ({
      browser,
    }) => {
      test.setTimeout(180000);

      await withRolePage(
        browser,
        PRINCIPAL_USER,
        DEMO_PASSWORD,
        { width: 1440, height: 900 },
        async (page) => {
          const runsPromise = page.waitForResponse(
            (r) =>
              r.url().includes('/api/v1/rollover/runs') &&
              !r.url().includes('/undo') &&
              r.request().method() === 'GET'
          );

          await page.goto(ROLLOVER_PATH, { waitUntil: 'domcontentloaded' });
          await expect(
            page.getByText(/Bước 4 — Nhật ký lịch sử kết chuyển các năm/i)
          ).toBeVisible({ timeout: 15000 });

          const runsResp = await runsPromise;
          expect(runsResp.status()).toBe(200);

          // Kiểm tra nhật ký lịch sử các năm trước đã seed (2024–2025 -> 2025–2026 -> 2026–2027)
          await expect(page.getByText(/2024[-–]2025\s*→\s*2025[-–]2026/).first()).toBeVisible();
          await expect(page.getByText(/2025[-–]2026\s*→\s*2026[-–]2027/).first()).toBeVisible();

          // Kiểm chứng endpoint GET /api/v1/rollover/runs/{id} qua nút Chi tiết
          const detailBtn = page.getByRole('button', { name: /Chi tiết/i }).first();
          await expect(detailBtn).toBeVisible();
          const detailRespPromise = page.waitForResponse(
            (r) =>
              /\/api\/v1\/rollover\/runs\/\d+$/.test(new URL(r.url()).pathname) &&
              r.request().method() === 'GET'
          );
          await detailBtn.click();
          const detailResp = await detailRespPromise;
          expect(detailResp.status()).toBe(200);
          await expect(page.getByText('Chi tiết phiên kết chuyển năm học')).toBeVisible();
          await page.getByRole('button', { name: /Đóng/i }).click();

          // Chạy thử xem trước
          const previewRespPromise = page.waitForResponse(
            (r) =>
              r.url().includes('/api/v1/rollover/preview') &&
              r.request().method() === 'POST'
          );
          await page
            .getByRole('button', { name: /Chạy thử \(Không ghi dữ liệu thật\)/i })
            .click();
          const previewResp = await previewRespPromise;
          const previewJson = await previewResp.json().catch(() => null);
          const previewData = previewJson?.data ?? previewJson;

          await expect(
            page.getByText(/Bản xem trước chạy thử:.*Không ghi dữ liệu thật/i)
          ).toBeVisible({ timeout: 20000 });

          const openConfirmBtn = page.getByRole('button', {
            name: /Xác nhận kết chuyển chính thức/i,
          });

          if (await openConfirmBtn.isEnabled()) {
            // Chỉ chạy nhánh này trên DB test đã khóa đủ sổ điểm 100%
            const targetYearValue = await page
              .getByLabel('Năm học đích kết chuyển')
              .inputValue();

            await openConfirmBtn.click();
            const confirmModal = page
              .locator('.ant-modal')
              .filter({ hasText: /Bước 3 — Xác nhận 2 lớp kết chuyển năm học chính thức/i });
            await expect(confirmModal).toBeVisible();

            const commitBtn = confirmModal.getByRole('button', {
              name: /Thực hiện kết chuyển chính thức/i,
            });
            await expect(commitBtn).toBeDisabled();

            await confirmModal
              .getByRole('checkbox', {
                name: /Tôi đã kiểm tra kỹ bảng chạy thử sĩ số từng lớp/i,
              })
              .check();
            await confirmModal
              .getByRole('checkbox', {
                name: /Tôi đồng ý đóng năm học.*sang chế độ chỉ đọc/i,
              })
              .check();
            await confirmModal
              .getByLabel('Nhập lại năm học đích để xác nhận')
              .fill(targetYearValue);
            await expect(commitBtn).toBeEnabled();

            const confirmRespPromise = page.waitForResponse(
              (r) =>
                r.url().includes('/api/v1/rollover/confirm') &&
                r.request().method() === 'POST'
            );
            await commitBtn.click();
            const confirmResp = await confirmRespPromise;
            expect(confirmResp.status()).toBeLessThan(300);
            const confirmBody = await confirmResp.json().catch(() => null);
            const createdId = Number(confirmBody?.data?.id ?? confirmBody?.id ?? 0);
            if (createdId > 0) {
              teardownState.committedRolloverIds.add(createdId);
            }

            await expect(confirmModal).toBeHidden({ timeout: 20000 });

            const rollbackBtn = page
              .getByRole('button', { name: /Hoàn tác kết chuyển trong ngày/i })
              .first();
            await expect(rollbackBtn).toBeVisible({ timeout: 15000 });

            await rollbackBtn.click();
            const rbModal = page
              .locator('.ant-modal')
              .filter({ hasText: /Xác nhận hoàn tác kết chuyển trong ngày/i });
            await expect(rbModal).toBeVisible();

            await rbModal
              .getByLabel('Lý do hoàn tác kết chuyển')
              .fill(
                'Hoàn tác kiểm thử nghiệm thu KC-05 trong ngày để khôi phục năm học hiện hành 2026–2027.'
              );
            const undoRespPromise = page.waitForResponse(
              (r) =>
                /\/api\/v1\/rollover\/runs\/\d+\/undo$/.test(new URL(r.url()).pathname) &&
                r.request().method() === 'POST'
            );
            await rbModal.getByRole('button', { name: 'Xác nhận hoàn tác' }).click();
            const undoResp = await undoRespPromise;
            expect(undoResp.status()).toBeLessThan(300);
            await expect(rbModal).toBeHidden({ timeout: 20000 });

            if (createdId > 0) {
              teardownState.committedRolloverIds.delete(createdId);
            }
          } else {
            // Điều kiện 6: trên DB demo thptphanvanhon_demo, sổ điểm 2026–2027 còn mở nên confirm bị chặn tự nhiên & an toàn
            await expect(openConfirmBtn).toBeDisabled();

            // Kiểm chứng API POST /api/v1/rollover/confirm cũng từ chối an toàn (4xx) khi còn blockers
            const yearsRes = await fetchJsonInPage(page, '/api/v1/academic-years');
            const years = extractList<{ id: number; name: string; isCurrent?: boolean }>(
              yearsRes.body
            );
            const currentYear = years.find((y) => y.isCurrent);
            if (currentYear && previewData?.previewToken) {
              const directConfirmRes = await mutateJsonInPage(
                page,
                'POST',
                '/api/v1/rollover/confirm',
                {
                  sourceYearId: currentYear.id,
                  targetYearName: '2027–2028',
                  startDate: '2027-09-01',
                  endDate: '2028-05-31',
                  terms: [
                    { name: 'Học kỳ 1', startDate: '2027-09-01', endDate: '2028-01-15' },
                    { name: 'Học kỳ 2', startDate: '2028-01-16', endDate: '2028-05-31' },
                  ],
                  previewToken: previewData.previewToken,
                }
              );
              expect(directConfirmRes.status).toBeGreaterThanOrEqual(400);
            }

            await evidence(
              page,
              'KC-02',
              2,
              'R-HT',
              'chan-xac-nhan-ket-chuyen-khi-dieu-kien-chua-dat'
            );
          }

          // Xác nhận năm hiện hành của DB demo vẫn là 2026–2027, không bị hư hại
          const yearsFinalRes = await fetchJsonInPage(page, '/api/v1/academic-years');
          const yearsFinal = extractList<{ name: string; isCurrent?: boolean }>(
            yearsFinalRes.body
          );
          const activeYear = yearsFinal.find((y) => y.isCurrent);
          expect(activeYear?.name).toMatch(/2026\s*[-–]\s*2027/);

          const bodyFinal = await page.locator('body').innerText();
          expect(bodyFinal).not.toMatch(RAW_ENUM_LEAK_REGEX);

          await evidence(
            page,
            'KC-04',
            1,
            'R-HT',
            'lich-su-ket-chuyen-va-khoa-an-toan-db-demo'
          );
        }
      );
    });
  }
);
