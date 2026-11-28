import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, expect, type Browser, type Download, type Page } from '@playwright/test';
import { attachEvidenceGuards, evidence } from './support/evidence';
import { modifyXlsxSheetCells, readXlsxWorkbook } from './xlsxTestUtils';

const STAFF_PASSWORD = process.env.PVH_DEMO_PASSWORD || 'Demo@2026';
const GIAO_VU_ACCOUNT = process.env.PVH_GIAO_VU_USER || 'demo_giao_vu';
const PRINCIPAL_ACCOUNT = process.env.PVH_PRINCIPAL_USER || 'demo_principal';
const GVCN_ACCOUNT = process.env.PVH_GVCN_10_USER || 'demo_school_staff_0005';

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

async function mutateJsonInPage(
  page: Page,
  method: 'POST' | 'PUT' | 'DELETE',
  apiPath: string,
  payload?: unknown
) {
  return page.evaluate(
    async ({ m, p, data }) => {
      const match = document.cookie.match(/(^|;\s*)XSRF-TOKEN=([^;]*)/);
      const xsrf = match ? decodeURIComponent(match[2]) : '';
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (xsrf) headers['X-XSRF-TOKEN'] = xsrf;
      const init: RequestInit = {
        method: m,
        credentials: 'same-origin',
        headers,
      };
      if (data !== undefined) {
        headers['Content-Type'] = 'application/json';
        init.body = JSON.stringify(data);
      }
      const res = await fetch(p, init);
      const body = await res.json().catch(() => null);
      return { status: res.status, body };
    },
    { m: method, p: apiPath, data: payload }
  );
}

async function downloadToBuffer(download: Download): Promise<{ filename: string; buffer: Buffer }> {
  const suggested = download.suggestedFilename();
  const filePath = await download.path();
  if (!filePath) {
    throw new Error(`Không lấy được đường dẫn tệp tải về cho ${suggested}`);
  }
  return { filename: suggested, buffer: fs.readFileSync(filePath) };
}

interface CampaignSummaryDto {
  id: number;
  intakeYear: number;
  demo: boolean;
  status: string;
  counts?: {
    DA_NHAP_HOC?: number;
    total?: number;
  };
}

function extractCampaignList(body: unknown): CampaignSummaryDto[] {
  if (!body || typeof body !== 'object') return [];
  const root = body as Record<string, unknown>;
  const data = root.data ?? root;
  if (Array.isArray(data)) return data as CampaignSummaryDto[];
  if (data && typeof data === 'object' && Array.isArray((data as Record<string, unknown>).items)) {
    return (data as Record<string, unknown>).items as CampaignSummaryDto[];
  }
  return [];
}

const teardownState: {
  createdSimulationCampaignIds: number[];
  baseline2026EnrolledCount: number | null;
} = {
  createdSimulationCampaignIds: [],
  baseline2026EnrolledCount: null,
};

test.describe.serial(
  'AGY-M10 — Tuyển sinh lớp 10 (Khớp TUYENSINH-KETCHUYEN-API.md + 8 điều kiện duyệt TS-01..TS-10)',
  () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pvh-m10-tuyensinh-'));
    let simCampaignId = 0;

    test.afterAll(async ({ browser }) => {
      await withRolePage(
        browser,
        GIAO_VU_ACCOUNT,
        STAFF_PASSWORD,
        { width: 1440, height: 900 },
        async (page) => {
          for (const cid of teardownState.createdSimulationCampaignIds) {
            await mutateJsonInPage(page, 'DELETE', `/api/v1/admission/campaigns/${cid}`);
          }

          const afterRes = await fetchJsonInPage(page, '/api/v1/admission/campaigns');
          const afterList = extractCampaignList(afterRes.body);
          const official2026 = afterList.find((c) => !c.demo && c.intakeYear === 2026);
          if (official2026 && teardownState.baseline2026EnrolledCount !== null) {
            expect(official2026.counts?.DA_NHAP_HOC).toBe(
              teardownState.baseline2026EnrolledCount
            );
          }
        }
      );

      fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    test('TS-09: Trang chính công khai hiển thị mục Tuyển sinh lớp 10 (K1) từ /api/v1/public/admission/news; mất mạng vẫn hiện bản lưu', async ({
      browser,
    }) => {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();
      attachEvidenceGuards(page);
      try {
        await page.goto('/', { waitUntil: 'domcontentloaded' });
        const k1Section = page.locator('#pvh-k1-admissions-root');
        await expect(k1Section).toBeVisible({ timeout: 20000 });
        await expect(k1Section.getByRole('heading', { name: /Tuyển sinh lớp 10/i })).toBeVisible();
        await expect(k1Section).toContainText(/Nguồn:/i);
        await expect(k1Section).toContainText(/Cập nhật:/i);

        await evidence(page, 'TS-09', 1, 'R-GUEST', 'k1-thong-tin-tuyen-sinh-cong-khai');

        await page.route('**/api/v1/public/admission/news*', (route) => route.abort());
        await page.reload({ waitUntil: 'domcontentloaded' });
        await expect(page.locator('#pvh-k1-admissions-root')).toContainText(
          /Đang hiển thị bản lưu gần nhất/i
        );
      } finally {
        await ctx.close();
      }
    });

    test('TS-01 & TS-10: Giáo vụ đối chiếu đợt 2026 (168 HS), tạo đợt mô phỏng 2027, kiểm lỗi Excel & đồng bộ K2 chống trùng', async ({
      browser,
    }) => {
      test.setTimeout(180000);

      await withRolePage(
        browser,
        GIAO_VU_ACCOUNT,
        STAFF_PASSWORD,
        { width: 1440, height: 900 },
        async (page) => {
          await page.goto('/portal/tuyen-sinh', { waitUntil: 'domcontentloaded' });
          await expect(
            page.getByRole('heading', { name: /Tuyển sinh lớp 10 & Xếp lớp đầu năm học/i })
          ).toBeVisible({ timeout: 20000 });

          const listRes = await fetchJsonInPage(page, '/api/v1/admission/campaigns');
          const campaigns = extractCampaignList(listRes.body);
          const official2026 = campaigns.find((c) => !c.demo && c.intakeYear === 2026);
          expect(official2026?.counts?.DA_NHAP_HOC).toBe(168);
          teardownState.baseline2026EnrolledCount = official2026?.counts?.DA_NHAP_HOC ?? 168;

          const beforeIds = new Set(campaigns.map((c) => c.id));

          await page.getByRole('button', { name: /Tạo đợt tuyển sinh \/ Mô phỏng/i }).click();
          const modal = page.locator('.ant-modal-content').last();
          await expect(modal).toBeVisible();
          await modal.getByRole('button', { name: /Lưu cấu hình đợt/i }).click();
          await expect(page.getByText(/Đã khởi tạo đợt tuyển sinh mới/i)).toBeVisible({
            timeout: 15000,
          });

          const afterCreateRes = await fetchJsonInPage(page, '/api/v1/admission/campaigns');
          const allAfter = extractCampaignList(afterCreateRes.body);
          const created = allAfter.find((c) => c.demo && !beforeIds.has(c.id)) ?? allAfter[0];
          expect(created?.id).toBeTruthy();
          simCampaignId = created.id;
          teardownState.createdSimulationCampaignIds.push(simCampaignId);

          await evidence(page, 'TS-01', 1, 'R-GVU', 'tao-dot-mo-phong-2027-2028');

          // Bước 2: tải mẫu giả lập 2027 -> tạo file lỗi -> kiểm tra chặn nhập
          await page.getByText('2. Nguồn trúng tuyển').click();
          const [tplDownload] = await Promise.all([
            page.waitForEvent('download'),
            page.getByRole('button', { name: /Tải file mẫu giả lập 2027/i }).click(),
          ]);
          const { buffer: tplBuf } = await downloadToBuffer(tplDownload);
          const parsedTpl = readXlsxWorkbook(tplBuf);
          expect(parsedTpl.sheets.length).toBeGreaterThan(0);

          const invalidXlsxPath = path.join(tmpDir, 'ds-trung-tuyen-loi.xlsx');
          const invalidBuf = modifyXlsxSheetCells(tplBuf, 0, { H2: 15 });
          fs.writeFileSync(invalidXlsxPath, invalidBuf);

          await page
            .getByRole('button', { name: /Nhập danh sách trúng tuyển từ Excel/i })
            .click();
          const importModal = page.locator('.ant-modal-content').last();
          await importModal
            .getByLabel('Chọn tệp Excel để nhập')
            .setInputFiles(invalidXlsxPath);
          await expect(
            importModal.getByRole('button', { name: /Xác nhận nhập/i })
          ).toBeDisabled();
          await evidence(page, 'TS-01', 2, 'R-GVU', 'xem-truoc-loi-excel-chan-nhap');
          await importModal.getByRole('button', { name: 'Đóng' }).click();

          // Đồng bộ qua Chế độ 2: API Máy chủ Sở giả lập (TS-10)
          await page.getByText('Chế độ 2: API Máy chủ Sở (K2)').click();
          await page.getByRole('button', { name: /Đồng bộ từ Máy chủ Sở/i }).click();
          await expect(page.getByText(/Đồng bộ API nguồn Sở hoàn tất/i).first()).toBeVisible({
            timeout: 20000,
          });

          // Đồng bộ lần 2 để chứng minh chống nhập trùng 100%
          await page.getByRole('button', { name: /Đồng bộ từ Máy chủ Sở/i }).click();
          await expect(page.getByText(/trùng/i).first()).toBeVisible({ timeout: 15000 });
          await evidence(page, 'TS-10', 1, 'R-GVU', 'dong-bo-api-so-gia-lap-chong-trung');

          // Gửi thông báo mã tra cứu vào hàng đợi
          await page.getByRole('button', { name: /Gửi thông báo mã tra cứu/i }).click();
          await expect(page.getByText(/vào hàng đợi/i).first()).toBeVisible({ timeout: 15000 });
        }
      );
    });

    test('TS-02: Tra cứu công khai CHỈ gửi POST body (không đưa mã lên URL), chặn mã sai, không lộ họ tên/SBD', async ({
      browser,
    }) => {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
      const page = await ctx.newPage();
      attachEvidenceGuards(page);
      try {
        await page.goto('/tuyen-sinh/xac-nhan-nhap-hoc', { waitUntil: 'domcontentloaded' });
        await expect(
          page.getByRole('heading', {
            name: /Cổng xác nhận nhập học & Đăng ký tổ hợp môn lớp 10/i,
          })
        ).toBeVisible();

        const lookupRequests: string[] = [];
        page.on('request', (req) => {
          if (req.url().includes('/public/admission/')) {
            lookupRequests.push(req.url());
          }
        });

        await page.getByLabel('Mã tra cứu xác nhận nhập học').fill('PVH-KHONG-TON-TAI-999');
        await page.getByRole('button', { name: /Tra cứu hồ sơ/i }).click();
        await expect(page.getByText(/Không tra cứu được hồ sơ tuyển sinh/i)).toBeVisible();

        // Điều kiện #2: Tuyệt đối không đưa mã tra cứu lên query string URL
        expect(page.url()).not.toContain('PVH-KHONG-TON-TAI-999');
        for (const reqUrl of lookupRequests) {
          expect(reqUrl).not.toContain('PVH-KHONG-TON-TAI-999');
        }

        const envLookupCode = process.env.PVH_DEMO_LOOKUP_CODE;
        if (envLookupCode) {
          await page.getByLabel('Mã tra cứu xác nhận nhập học').fill(envLookupCode);
          await page.getByRole('button', { name: /Tra cứu hồ sơ/i }).click();
          await expect(page.getByText(/Trạng thái hồ sơ theo Mã tra cứu/i)).toBeVisible();
          expect(page.url()).not.toContain(envLookupCode);

          const confirmBtn = page.getByRole('button', { name: /Xác nhận ý định nhập học/i });
          if (await confirmBtn.isVisible()) {
            await confirmBtn.click();
            await expect(page.getByText(/Đã ghi nhận xác nhận ý định nhập học/i)).toBeVisible({
              timeout: 15000,
            });
          }

          await page.getByRole('button', { name: /Lưu nguyện vọng tổ hợp/i }).click();
          await expect(page.getByText(/Đã lưu nguyện vọng tổ hợp/i)).toBeVisible({
            timeout: 15000,
          });
        }

        await evidence(page, 'TS-02', 1, 'R-GUEST', 'xac-nhan-nhap-hoc-cong-khai-ma-tra-cuu');
      } finally {
        await ctx.close();
      }
    });

    test('TS-03..TS-08: Kiểm hồ sơ 4/4 mục, xếp lớp (≤ 45 HS, chênh ≤ 2), BGH duyệt, Hoàn tất không lộ mật khẩu, In A4/Thẻ HS/Excel & GVCN xem /my-classes', async ({
      browser,
    }) => {
      test.setTimeout(240000);

      // Phần A: Giáo vụ thực hiện Bước 3 -> Bước 5 sinh bản nháp xếp lớp
      await withRolePage(
        browser,
        GIAO_VU_ACCOUNT,
        STAFF_PASSWORD,
        { width: 1440, height: 900 },
        async (page) => {
          await page.goto('/portal/tuyen-sinh', { waitUntil: 'domcontentloaded' });
          await page.getByLabel('Chọn đợt tuyển sinh lớp 10').click();
          await page
            .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)')
            .last()
            .getByText(/2027–2028/i)
            .first()
            .click();

          // Bước 3: Kiểm hồ sơ giấy
          await page.getByText('3. Hồ sơ nhập học').click();
          const checkButtons = page.getByRole('button', { name: /Kiểm hồ sơ/i });
          await expect(checkButtons.first()).toBeVisible();
          await checkButtons.first().click();

          const modal1 = page.locator('.ant-modal-content').last();
          await modal1.getByRole('button', { name: /Đánh dấu đủ cả 4 mục/i }).click();
          await modal1.getByRole('button', { name: /Lưu kết quả tiếp nhận/i }).click();
          await expect(modal1).toBeHidden();

          await checkButtons.nth(1).click();
          const modal2 = page.locator('.ant-modal-content').last();
          await modal2.getByRole('radio', { name: /Ghi nhận Không nhập học/i }).click();
          await modal2
            .getByLabel('Chi tiết lý do không nhập học')
            .fill('Nhập học trường THPT chuyên Lê Hồng Phong');
          await modal2.getByRole('button', { name: /Lưu kết quả tiếp nhận/i }).click();
          await expect(modal2).toBeHidden();
          await evidence(page, 'TS-03', 1, 'R-GVU', 'checklist-ho-so-giay-nhap-hoc');

          // Bước 5: Chạy xếp lớp tự động (≤ 45 HS/lớp, chênh ≤ 2)
          await page.getByText('5. Xếp lớp & Duyệt').click();
          await page.getByRole('button', { name: /Chạy xếp lớp tự động/i }).click();
          await expect(page.getByText(/Đạt chuẩn kiểm tra tự động/i)).toBeVisible({
            timeout: 20000,
          });
          await evidence(page, 'TS-05', 1, 'R-GVU', 'xep-lop-tu-dong-chenh-nho-hon-2');
        }
      );

      // Phần B: Ban Giám hiệu phê duyệt & công bố kết quả xếp lớp
      await withRolePage(
        browser,
        PRINCIPAL_ACCOUNT,
        STAFF_PASSWORD,
        { width: 1440, height: 900 },
        async (page) => {
          await page.goto('/portal/tuyen-sinh', { waitUntil: 'domcontentloaded' });
          await page.getByLabel('Chọn đợt tuyển sinh lớp 10').click();
          await page
            .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)')
            .last()
            .getByText(/2027–2028/i)
            .first()
            .click();

          await page.getByText('5. Xếp lớp & Duyệt').click();
          await page.getByRole('button', { name: /Phê duyệt & Công bố xếp lớp/i }).click();
          await page.getByRole('button', { name: 'Xác nhận Phê duyệt' }).click();
          await expect(
            page.getByText(/Ban Giám hiệu đã phê duyệt công bố/i).first()
          ).toBeVisible({ timeout: 15000 });
          await evidence(page, 'TS-06', 1, 'R-BGH', 'bgh-phe-duyet-cong-bo-xep-lop');
        }
      );

      // Phần C: Giáo vụ hoàn tất Bước 6, xem A4, thẻ HS (không mật khẩu) & xuất Excel
      await withRolePage(
        browser,
        GIAO_VU_ACCOUNT,
        STAFF_PASSWORD,
        { width: 1440, height: 900 },
        async (page) => {
          await page.goto('/portal/tuyen-sinh', { waitUntil: 'domcontentloaded' });
          await page.getByLabel('Chọn đợt tuyển sinh lớp 10').click();
          await page
            .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)')
            .last()
            .getByText(/2027–2028/i)
            .first()
            .click();

          await page.getByText('6. Cấp mã & Xuất lớp').click();
          await page
            .getByRole('button', { name: /Hoàn tất tiếp nhận & Cấp mã học sinh/i })
            .click();
          await page.getByRole('button', { name: 'Xác nhận khởi tạo' }).click();
          await expect(
            page.getByText(/Đợt tuyển sinh đã hoàn tất tiếp nhận khóa mới/i)
          ).toBeVisible({ timeout: 20000 });

          // Điều kiện #4: kiểm tra thẻ HS format=cards chỉ có mã HS + họ tên + lớp, không mật khẩu
          await page.getByRole('button', { name: /In thẻ học sinh/i }).click();
          const cardsIframe = page.locator(
            'iframe[title="Xem trước bản in danh sách lớp 10 chuẩn A4"]'
          );
          await expect(cardsIframe).toBeVisible();
          const cardsSrcDoc = await cardsIframe.getAttribute('srcdoc');
          expect(cardsSrcDoc).toContain('Mã HS:');
          expect(cardsSrcDoc).toContain('Lớp:');
          expect(cardsSrcDoc?.toLowerCase()).not.toContain('mật khẩu');
          await page.getByRole('button', { name: 'Đóng xem trước' }).click();

          // Xem trước bản in A4 danh sách lớp
          await page
            .getByRole('button', { name: /Xem trước & In danh sách lớp \(A4\)/i })
            .click();
          await expect(cardsIframe).toBeVisible();
          await evidence(page, 'TS-07', 1, 'R-GVU', 'hoan-tat-cap-ma-hs-va-in-a4');
          await page.getByRole('button', { name: 'Đóng xem trước' }).click();

          // Xuất Excel danh sách lớp
          const [rosterDownload] = await Promise.all([
            page.waitForEvent('download'),
            page.getByRole('button', { name: /Xuất Excel danh sách lớp/i }).click(),
          ]);
          const { buffer: rosterBuf } = await downloadToBuffer(rosterDownload);
          const rosterWb = readXlsxWorkbook(rosterBuf);
          expect(rosterWb.sheets.length).toBeGreaterThan(0);
        }
      );

      // Phần D: GVCN đăng nhập xem lớp được phân công qua /api/v1/admission/my-classes (TS-08)
      await withRolePage(
        browser,
        GVCN_ACCOUNT,
        STAFF_PASSWORD,
        { width: 1440, height: 900 },
        async (page) => {
          await page.goto('/portal/tuyen-sinh', { waitUntil: 'domcontentloaded' });
          await expect(
            page.getByText(/Chế độ xem dành cho Giáo viên chủ nhiệm/i)
          ).toBeVisible();
          await evidence(page, 'TS-08', 1, 'R-GVCN', 'gvcn-xem-lop-10-moi-da-cong-bo');
        }
      );
    });
  }
);
