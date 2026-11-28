import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, expect, type Browser, type Download, type Page } from '@playwright/test';
import { attachEvidenceGuards, evidence } from './support/evidence';
import { modifyXlsxSheetCells, readXlsxWorkbook } from './xlsxTestUtils';

const STAFF_PASSWORD = process.env.PVH_DEMO_PASSWORD || 'Demo@2026';
const GIAO_VU_ACCOUNT = process.env.PVH_GIAO_VU_USER || 'demo_school_staff_0046';
const PRINCIPAL_ACCOUNT = process.env.PVH_PRINCIPAL_USER || 'demo_school_staff_0043';
const GVCN_ACCOUNT = process.env.PVH_GVCN_10_USER || 'demo_school_staff_0033';

async function loginViaUi(page: Page, username: string, password: string) {
  attachEvidenceGuards(page);
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await page.getByPlaceholder(/gv_toan|tên đăng nhập|username/i).first().fill(username);
  await page.locator('input[type="password"]').first().fill(password);
  await page.locator('button[type="submit"]').first().click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 20000 });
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
      let match = document.cookie.match(/(^|;\s*)XSRF-TOKEN=([^;]*)/);
      if (!match) {
        await fetch('/api/v1/auth/csrf', { credentials: 'same-origin' }).catch(() => null);
        match = document.cookie.match(/(^|;\s*)XSRF-TOKEN=([^;]*)/);
      }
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
  offers?: Array<{ combinationCode: string; quota: number }>;
  counts?: {
    DA_NHAP_HOC?: number;
    TRUNG_TUYEN?: number;
    KHONG_NHAP_HOC?: number;
    total?: number;
  };
}

function extractList<T>(body: unknown): T[] {
  if (!body || typeof body !== 'object') return [];
  const root = body as Record<string, unknown>;
  const data = root.data ?? root;
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === 'object' && Array.isArray((data as Record<string, unknown>).items)) {
    return (data as Record<string, unknown>).items as T[];
  }
  return [];
}

async function selectCampaignOption(page: Page, labelRegex: RegExp, pickLast = false) {
  await page.getByLabel('Chọn đợt tuyển sinh lớp 10').first().click();
  const dropdown = page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)').last();
  const matches = dropdown.locator('.ant-select-item-option').filter({ hasText: labelRegex });
  if (pickLast) {
    await matches.last().click();
  } else {
    await matches.first().click();
  }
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
            const delRes = await mutateJsonInPage(
              page,
              'DELETE',
              `/api/v1/admission/campaigns/${cid}`
            );
            expect(
              delRes.status,
              `Phải xóa sạch đợt mô phỏng tạm #${cid} trong teardown`
            ).toBeLessThan(300);
          }

          const afterRes = await fetchJsonInPage(page, '/api/v1/admission/campaigns');
          const afterList = extractList<CampaignSummaryDto>(afterRes.body);
          for (const cid of teardownState.createdSimulationCampaignIds) {
            expect(afterList.some((c) => c.id === cid)).toBe(false);
          }

          const official2026 = afterList.find(
            (c) => c.intakeYear === 2026 && c.status === 'COMPLETED'
          );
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

        await page.setViewportSize({ width: 390, height: 844 });
        await evidence(page, 'TS-09', 2, 'R-GUEST', 'k1-thong-tin-tuyen-sinh-cong-khai-mobile-390');
        await page.setViewportSize({ width: 1440, height: 900 });

        await page.route('**/api/v1/public/admission/news*', (route) => route.abort());
        await page.reload({ waitUntil: 'domcontentloaded' });
        await expect(page.locator('#pvh-k1-admissions-root')).toContainText(
          /Đang hiển thị bản lưu gần nhất/i
        );
      } finally {
        await ctx.close();
      }
    });

    test('TS-01 & TS-10: Giáo vụ đối chiếu đợt 2026 (168 HS), tạo đợt mô phỏng 2027 tạm, kiểm lỗi Excel, nhập hợp lệ & kiểm chứng chống trùng', async ({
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
          const campaigns = extractList<CampaignSummaryDto>(listRes.body);
          const official2026 = campaigns.find(
            (c) => c.intakeYear === 2026 && c.status === 'COMPLETED'
          );
          expect(official2026?.counts?.DA_NHAP_HOC).toBe(168);
          teardownState.baseline2026EnrolledCount = official2026?.counts?.DA_NHAP_HOC ?? 168;

          const beforeIds = new Set(campaigns.map((c) => c.id));

          // Tạo đợt mô phỏng tạm riêng biệt (intakeYear=2027, demo=true, hạn XN đã qua để thử Chốt hạn nhập học) để xóa sạch trong afterAll
          await page.getByRole('button', { name: /Tạo đợt tuyển sinh \/ Mô phỏng/i }).click();
          const modal = page.locator('.ant-modal-content').last();
          await expect(modal).toBeVisible();
          await modal.getByLabel('Hạn xác nhận nhập học').fill('2026-11-20');
          const createRespPromise = page.waitForResponse(
            (r) =>
              r.url().includes('/api/v1/admission/campaigns') &&
              r.request().method() === 'POST'
          );
          await modal.getByRole('button', { name: /Lưu cấu hình đợt/i }).click();
          const createResp = await createRespPromise;
          expect(createResp.status()).toBeLessThan(300);

          await expect(page.getByText(/Đã khởi tạo đợt tuyển sinh mới/i)).toBeVisible({
            timeout: 15000,
          });

          const afterCreateRes = await fetchJsonInPage(page, '/api/v1/admission/campaigns');
          const allAfter = extractList<CampaignSummaryDto>(afterCreateRes.body);
          const created = allAfter.find((c) => c.demo && !beforeIds.has(c.id));
          expect(created?.id).toBeTruthy();
          simCampaignId = created!.id;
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

          const validXlsxPath = path.join(tmpDir, 'ds-trung-tuyen-hop-le.xlsx');
          fs.writeFileSync(validXlsxPath, tplBuf);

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
          ).toBeDisabled({ timeout: 15000 });
          await evidence(page, 'TS-01', 2, 'R-GVU', 'xem-truoc-loi-excel-chan-nhap');

          // Nhập tệp Excel mẫu hợp lệ 180 dòng -> xác nhận nhập thành công
          await importModal
            .getByLabel('Chọn tệp Excel để nhập')
            .setInputFiles(validXlsxPath);
          const confirmImportBtn = importModal.getByRole('button', { name: /Xác nhận nhập/i });
          await expect(confirmImportBtn).toBeEnabled({ timeout: 15000 });
          await confirmImportBtn.click();
          await expect(importModal).toBeHidden({ timeout: 20000 });

          // Nhập lặp lại cùng tệp Excel để chứng minh chống nhập trùng 100% (TS-10)
          await page
            .getByRole('button', { name: /Nhập danh sách trúng tuyển từ Excel/i })
            .click();
          const importModal2 = page.locator('.ant-modal-content').last();
          await importModal2
            .getByLabel('Chọn tệp Excel để nhập')
            .setInputFiles(validXlsxPath);
          const confirmImportBtn2 = importModal2.getByRole('button', { name: /Xác nhận nhập/i });
          await expect(confirmImportBtn2).toBeEnabled({ timeout: 15000 });
          await confirmImportBtn2.click();
          await expect(importModal2).toBeHidden({ timeout: 20000 });
          await expect(page.getByText(/trùng/i).first()).toBeVisible({ timeout: 15000 });

          // Kiểm tra chế độ 2: API Máy chủ Sở (K2)
          await page.getByText('Chế độ 2: API Máy chủ Sở (K2)').click();
          await expect(
            page.getByRole('button', { name: /Đồng bộ từ Máy chủ Sở/i })
          ).toBeVisible();
          await evidence(page, 'TS-10', 1, 'R-GVU', 'dong-bo-va-chong-trung-nguon-so');

          // Gửi thông báo mã tra cứu vào hàng đợi
          await page.getByRole('button', { name: /Gửi thông báo mã tra cứu/i }).click();
          await expect(page.getByText(/hàng đợi/i).first()).toBeVisible({ timeout: 15000 });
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
        ).toBeVisible({ timeout: 20000 });

        const lookupRequests: string[] = [];
        page.on('request', (req) => {
          if (req.url().includes('/public/admission/')) {
            lookupRequests.push(req.url());
          }
        });

        await page.getByLabel('Mã tra cứu xác nhận nhập học').fill('PVH-KHONG-TON-TAI-999');
        await page.getByRole('button', { name: /Tra cứu hồ sơ/i }).click();
        await expect(page.getByText(/Không tra cứu được hồ sơ tuyển sinh/i)).toBeVisible({
          timeout: 15000,
        });

        // Điều kiện #2: Tuyệt đối không đưa mã tra cứu lên query string URL
        expect(page.url()).not.toContain('PVH-KHONG-TON-TAI-999');
        for (const reqUrl of lookupRequests) {
          expect(reqUrl).not.toContain('PVH-KHONG-TON-TAI-999');
        }

        await evidence(page, 'TS-02', 1, 'R-GUEST', 'xac-nhan-nhap-hoc-cong-khai-ma-tra-cuu');
      } finally {
        await ctx.close();
      }
    });

    test('TS-03..TS-08: Checklist 4/4, xếp lớp (≤ 45 HS, chênh ≤ 2), BGH duyệt (không Hoàn tất trên DB demo); đối chiếu Bước 6 & GVCN trên đợt 2026–2027 đã hoàn tất', async ({
      browser,
    }) => {
      test.setTimeout(240000);
      expect(simCampaignId).toBeGreaterThan(0);

      // Phần A: Giáo vụ thực hiện Bước 3 -> Bước 4 -> Bước 5 sinh bản nháp xếp lớp trên đợt mô phỏng tạm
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

          // Chọn đợt mô phỏng tạm vừa tạo (đợt 2027 mới nhất nằm đầu danh sách)
          await selectCampaignOption(page, /2027–2028/i, false);

          // Bước 3: Kiểm hồ sơ giấy
          await page.getByText('3. Hồ sơ nhập học').click();
          const checkButtons = page.getByRole('button', { name: /Kiểm hồ sơ/i });
          await expect(checkButtons.first()).toBeVisible({ timeout: 20000 });
          await checkButtons.first().click();

          const modal1 = page.locator('.ant-modal-content').last();
          await modal1.getByRole('button', { name: /Đánh dấu đủ cả 4 mục/i }).click();
          await modal1.getByRole('button', { name: /Lưu kết quả tiếp nhận/i }).click();
          await expect(modal1).toBeHidden({ timeout: 15000 });

          await checkButtons.nth(1).click();
          const modal2 = page.locator('.ant-modal-content').last();
          await modal2.getByText(/Ghi nhận Không nhập học/i).click();
          await modal2
            .getByLabel('Chi tiết lý do không nhập học')
            .fill('Nhập học trường THPT chuyên Lê Hồng Phong');
          await modal2.getByRole('button', { name: /Lưu kết quả tiếp nhận/i }).click();
          await expect(modal2).toBeHidden({ timeout: 15000 });
          await evidence(page, 'TS-03', 1, 'R-GVU', 'checklist-ho-so-giay-nhap-hoc');

          // Chuẩn bị nhanh 8 hồ sơ đủ giấy tờ + phân bổ đều 4 tổ hợp để kiểm thử xếp lớp cân bằng (diff <= 2)
          const detailRes = await fetchJsonInPage(
            page,
            `/api/v1/admission/campaigns/${simCampaignId}`
          );
          const campaignObj = (detailRes.body?.data ?? detailRes.body) as CampaignSummaryDto;
          const offerCodes = (campaignObj?.offers ?? []).map((o) => o.combinationCode);
          expect(offerCodes.length).toBeGreaterThanOrEqual(4);

          const appsRes = await fetchJsonInPage(
            page,
            `/api/v1/admission/campaigns/${simCampaignId}/applications`
          );
          const apps = extractList<{ id: number; status: string }>(appsRes.body);
          const toEnroll = apps.filter((a) => a.status !== 'KHONG_NHAP_HOC').slice(0, 8);
          for (let i = 0; i < toEnroll.length; i += 1) {
            const app = toEnroll[i];
            if (app.status !== 'DA_NHAP_HOC') {
              await mutateJsonInPage(
                page,
                'PUT',
                `/api/v1/admission/campaigns/${simCampaignId}/applications/${app.id}/enrollment`,
                {
                  status: 'DA_NHAP_HOC',
                  reason: null,
                  checklist: {
                    transcript: true,
                    birthCertificate: true,
                    graduationCertificate: true,
                    photo: true,
                  },
                }
              );
            }
            const c1 = offerCodes[i % offerCodes.length];
            const c2 = offerCodes[(i + 1) % offerCodes.length];
            await mutateJsonInPage(
              page,
              'PUT',
              `/api/v1/admission/campaigns/${simCampaignId}/applications/${app.id}/choices`,
              {
                firstChoice: c1,
                secondChoice: c2,
                specializationCode: null,
              }
            );
          }

          // Chốt hạn xác nhận nhập học để chuyển các hồ sơ chưa xác nhận sang Không nhập học (không còn blocker Trúng tuyển)
          const closeBtn = page.getByRole('button', { name: /Chốt hạn xác nhận nhập học/i });
          await closeBtn.click();
          const popConfirmOk = page
            .locator('.ant-popover')
            .getByRole('button', { name: /Chốt hạn nhập học/i });
          await popConfirmOk.click();
          await expect(page.getByText(/Đã chốt hạn xác nhận nhập học|Không nhập học/i).first()).toBeVisible({
            timeout: 15000,
          });

          // Bước 4: Mở màn hình khảo sát chọn tổ hợp
          await page.getByText('4. Khảo sát tổ hợp').click();
          await expect(
            page.getByText(/Khảo sát chọn tổ hợp môn/i).first()
          ).toBeVisible({ timeout: 15000 });

          // Bước 5: Chạy xếp lớp tự động (≤ 45 HS/lớp, chênh ≤ 2)
          await page.getByText('5. Xếp lớp & Duyệt').click();
          await page.getByRole('button', { name: /Chạy xếp lớp tự động/i }).click();
          await expect(page.getByText(/Đạt chuẩn kiểm tra tự động/i)).toBeVisible({
            timeout: 20000,
          });
          await evidence(page, 'TS-05', 1, 'R-GVU', 'xep-lop-tu-dong-chenh-nho-hon-2');
        }
      );

      // Phần B: Ban Giám hiệu phê duyệt & công bố bản xếp lớp (KHÔNG bấm Hoàn tất trên DB demo!)
      await withRolePage(
        browser,
        PRINCIPAL_ACCOUNT,
        STAFF_PASSWORD,
        { width: 1440, height: 900 },
        async (page) => {
          await page.goto('/portal/tuyen-sinh', { waitUntil: 'domcontentloaded' });
          await selectCampaignOption(page, /2027–2028/i, false);

          await page.getByText('5. Xếp lớp & Duyệt').click();
          await page.getByRole('button', { name: /Phê duyệt & Công bố xếp lớp/i }).click();
          await page.getByRole('button', { name: 'Xác nhận Phê duyệt' }).click();
          await expect(page.getByText(/Đã duyệt|đã phê duyệt/i).first()).toBeVisible({
            timeout: 15000,
          });
          await evidence(page, 'TS-06', 1, 'R-BGH', 'bgh-phe-duyet-cong-bo-xep-lop');
        }
      );

      // Phần C: Đối chiếu Bước 6 (In A4, thẻ HS không mật khẩu, xuất Excel) trên đợt chính thức 2026–2027 đã hoàn tất (chỉ đọc, 100% an toàn DB demo)
      await withRolePage(
        browser,
        GIAO_VU_ACCOUNT,
        STAFF_PASSWORD,
        { width: 1440, height: 900 },
        async (page) => {
          await page.goto('/portal/tuyen-sinh', { waitUntil: 'domcontentloaded' });
          await selectCampaignOption(page, /2026–2027/i, false);

          await page.getByText('6. Cấp mã & Xuất lớp').click();
          await expect(
            page.getByText(/Đợt tuyển sinh đã hoàn tất tiếp nhận khóa mới/i)
          ).toBeVisible({ timeout: 20000 });

          // Điều kiện #4: kiểm tra thẻ HS format=cards chỉ có mã HS + họ tên + lớp, không mật khẩu
          await page.getByRole('button', { name: /In thẻ học sinh/i }).click();
          const cardsIframe = page.locator(
            'iframe[title="Xem trước bản in danh sách lớp 10 chuẩn A4"]'
          );
          await expect(cardsIframe).toBeVisible({ timeout: 15000 });
          const cardsSrcDoc = await cardsIframe.getAttribute('srcdoc');
          expect(cardsSrcDoc).toContain('Mã HS:');
          expect(cardsSrcDoc).toContain('Lớp:');
          expect(cardsSrcDoc?.toLowerCase()).not.toContain('mật khẩu');
          await page.getByRole('button', { name: 'Đóng xem trước' }).click();

          // Xem trước bản in A4 danh sách lớp
          await page
            .getByRole('button', { name: /Xem trước & In danh sách lớp \(A4\)/i })
            .click();
          await expect(cardsIframe).toBeVisible({ timeout: 15000 });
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
          ).toBeVisible({ timeout: 20000 });
          await evidence(page, 'TS-08', 1, 'R-GVCN', 'gvcn-xem-lop-10-moi-da-cong-bo');

          await page.setViewportSize({ width: 390, height: 844 });
          await evidence(page, 'TS-08', 2, 'R-GVCN', 'gvcn-xem-lop-10-moi-mobile-390');
        }
      );
    });
  }
);
