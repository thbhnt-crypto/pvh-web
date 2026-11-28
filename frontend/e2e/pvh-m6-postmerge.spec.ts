import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect, type Browser, type Page } from '@playwright/test';
import { attachEvidenceGuards, evidence } from './support/evidence';

async function loginViaUi(page: Page, username: string, password: string) {
  attachEvidenceGuards(page);
  await page.goto('/login');
  await page.getByPlaceholder(/gv_toan/i).fill(username);
  await page.locator('input[type="password"]').fill(password);
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/portal$/);
}

async function withRolePage<T>(
  browser: Browser,
  username: string,
  password: string,
  fn: (page: Page) => Promise<T>,
): Promise<T> {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  try {
    await loginViaUi(page, username, password);
    return await fn(page);
  } finally {
    await ctx.close();
  }
}

async function fetchJson(page: Page, apiPath: string) {
  return page.evaluate(async (p) => {
    const res = await fetch(p, { credentials: 'same-origin' });
    const body = await res.json().catch(() => null);
    return { status: res.status, body };
  }, apiPath);
}

async function mutateJson(
  page: Page,
  method: 'POST' | 'PUT' | 'DELETE',
  apiPath: string,
  payload?: unknown,
) {
  return page.evaluate(
    async ({ m, p, data }) => {
      const match = document.cookie.match(/(^|;\s*)XSRF-TOKEN=([^;]*)/);
      const xsrf = match ? decodeURIComponent(match[2]) : '';
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (xsrf) headers['X-XSRF-TOKEN'] = xsrf;
      if (data !== undefined) headers['Content-Type'] = 'application/json';
      const res = await fetch(p, {
        method: m,
        credentials: 'same-origin',
        headers,
        body: data !== undefined ? JSON.stringify(data) : undefined,
      });
      const body = await res.json().catch(() => null);
      return { status: res.status, body };
    },
    { m: method, p: apiPath, data: payload },
  );
}

test.describe('AGY-M6 Kiểm chứng gallery.html (file://) & Các bản vá sau gộp (GY-03, GY-04, GY-05, dữ liệu trường thật)', () => {
  test('1. Mở trực tiếp docs/acceptance/2026-11-28/gallery.html qua file:// — phát được video ../video/DEMO-01.webm & hiển thị ảnh minh chứng', async ({
    page,
  }) => {
    const galleryPath = path.resolve(process.cwd(), '../docs/acceptance/2026-11-28/gallery.html');
    const galleryFileUrl = pathToFileURL(galleryPath).href;

    await page.goto(galleryFileUrl);
    await expect(page.locator('#count-pill')).toContainText(/ảnh minh chứng/);

    const firstVideo = page.locator('#video-grid video').first();
    await expect(firstVideo).toBeVisible();

    const videoMeta = await firstVideo.evaluate(async (v: HTMLVideoElement) => {
      if (v.readyState >= 1 && v.videoWidth > 0) {
        return { width: v.videoWidth, height: v.videoHeight, duration: v.duration };
      }
      return new Promise<{ width: number; height: number; duration: number }>((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error('Timeout loading video over file://')),
          10000,
        );
        v.addEventListener(
          'loadedmetadata',
          () => {
            clearTimeout(timer);
            resolve({ width: v.videoWidth, height: v.videoHeight, duration: v.duration });
          },
          { once: true },
        );
        v.addEventListener(
          'error',
          () => {
            clearTimeout(timer);
            reject(new Error(`Video load error on ${v.src}`));
          },
          { once: true },
        );
        v.load();
      });
    });

    expect(videoMeta.width).toBe(1440);
    expect(videoMeta.height).toBe(900);
    expect(videoMeta.duration).toBeGreaterThan(1);

    const firstImgWidth = await page
      .locator('#gallery-grid img')
      .first()
      .evaluate(async (img: HTMLImageElement) => {
        if (img.complete && img.naturalWidth > 0) return img.naturalWidth;
        await img.decode();
        return img.naturalWidth;
      });
    expect(firstImgWidth).toBeGreaterThan(300);
  });

  test('2. Xác nhận sau gộp trên 5173: Form Năm học (GY-04), Hỏi đáp cổng thông tin & Tin tự động (GY-05), Lịch họp tổ (GY-03), Sổ điểm & Hồ sơ trường thật (kèm dọn dữ liệu thử)', async ({
    browser,
  }) => {
    test.setTimeout(240000);
    const stamp = Date.now().toString().slice(-5);

    // 2a. GY-04: Tạo Năm học trực tiếp trên form AcademicPage.tsx không còn lỗi 400 isCurrent + HSO-U1/U2 trên HS trường thật (khôi phục nguyên trạng!)
    await withRolePage(browser, 'demo_school_staff_0046', 'Demo@2026', async (page) => {
      const ktYear = `KT-NAM-GY04-${stamp}`;
      await page.goto('/portal/hoc-vu');
      await page.getByRole('tab', { name: 'Năm học & học kỳ' }).click();
      await page.getByRole('button', { name: 'Thêm năm học' }).click();
      const modal = page.locator('.ant-modal').last();
      await modal.locator('#name').fill(ktYear);
      await modal.locator('#startDate').fill('2092-09-01');
      await modal.locator('#endDate').fill('2093-05-31');
      await modal.getByRole('button', { name: 'Lưu' }).click();
      await expect(modal).toBeHidden();
      await expect(page.locator('tr.ant-table-row', { hasText: ktYear })).toBeVisible();
      await evidence(page, 'NAM-C1', 4, 'R-GVU', 'gy04-them-nam-hoc-tren-ui-thanh-cong-201');

      // Dọn ngay năm học kiểm thử KT-NAM-GY04
      const yrsRes = await fetchJson(page, '/api/v1/academic-years');
      for (const y of yrsRes.body?.data ?? []) {
        if (String(y.name || '').startsWith('KT-')) {
          await mutateJson(page, 'DELETE', `/api/v1/academic-years/${y.id}`);
        }
      }

      // Chụp lại TKB-R1 sau khi sửa nhãn HDTN_HN sang màu gold & thêm TEACHER_MAX_PER_DAY
      await page.goto('/portal/thoi-khoa-bieu');
      await expect(page.getByRole('heading', { name: /Thời khóa biểu nhà trường/i })).toBeVisible();
      await expect(page.locator('.ant-table, table').first()).toBeVisible({ timeout: 15000 });
      await evidence(page, 'TKB-R1', 1, 'R-GVU', 'danh-sach-phien-ban-va-luoi-tkb');

      // Chụp bổ sung HSO-U1 & HSO-U2 (nút "Chỉnh sửa liên lạc") rồi trả lại đúng địa chỉ gốc để bảo toàn DL-02/DL-12
      const stuRes = await fetchJson(page, '/api/v1/profiles/students?q=DS-HS-0338&size=5');
      const targetStu = stuRes.body?.data?.items?.[0] ?? stuRes.body?.data?.[0];
      if (targetStu?.id) {
        const detailBefore = await fetchJson(page, `/api/v1/profiles/students/${targetStu.id}`);
        const origContact = detailBefore.body?.data?.contact ?? {};

        const ctxB = await browser.newContext({ viewport: { width: 1440, height: 900 } });
        const pageB = await ctxB.newPage();
        try {
          await loginViaUi(pageB, 'demo_school_staff_0046', 'Demo@2026');
          await page.goto(`/portal/ho-so-hoc-sinh/${targetStu.id}`);
          await pageB.goto(`/portal/ho-so-hoc-sinh/${targetStu.id}`);
          await page.getByRole('tab', { name: /Liên lạc/i }).click();
          await pageB.getByRole('tab', { name: /Liên lạc/i }).click();

          const btnA = page.getByRole('button', { name: /Chỉnh sửa liên lạc/i });
          const btnB = pageB.getByRole('button', { name: /Chỉnh sửa liên lạc/i });
          await expect(btnA).toBeVisible();
          await expect(btnB).toBeVisible();

          await btnA.click();
          await btnB.click();

          const modA = page.locator('.ant-modal').last();
          await modA
            .locator('input, textarea')
            .first()
            .fill(origContact.permanentAddress || 'Xã Bà Điểm, TP.HCM');
          await modA.locator('.ant-modal-footer .ant-btn-primary, button[type="submit"]').last().click();
          await expect(modA).toBeHidden();
          await evidence(page, 'HSO-U1', 1, 'R-GVU', 'cap-nhat-lien-lac-ho-so-hoc-sinh-tang-version');

          const modB = pageB.locator('.ant-modal').last();
          await modB.locator('input, textarea').first().fill('Địa chỉ xung đột Tab 2');
          await modB.locator('.ant-modal-footer .ant-btn-primary, button[type="submit"]').last().click();
          await expect(pageB.locator('.ant-alert-error, .ant-message').first()).toBeVisible();
          await evidence(pageB, 'HSO-U2', 1, 'R-GVU', 'xung-dot-2-tab-cung-sua-ho-so-409');
        } finally {
          await ctxB.close();
        }
      }
    });

    // 2b. GY-05: Văn phòng mở tab "Hỏi đáp cổng thông tin" (RequestsPage) & tab "Tin tự động" (ContentPage)
    await withRolePage(browser, 'demo_school_staff_0047', 'Demo@2026', async (page) => {
      await page.goto('/portal/ho-so-hanh-chinh');
      const qaTab = page.getByRole('tab', { name: 'Hỏi đáp cổng thông tin' });
      await expect(qaTab).toBeVisible();
      await qaTab.click();
      await expect(page.getByPlaceholder(/Tìm tiêu đề, người gửi/i)).toBeVisible();
      await evidence(page, 'HDA-R1', 2, 'R-VP', 'gy05-van-phong-tab-hoi-dap-cong-thong-tin');

      const replyBtn = page.getByRole('button', { name: /Trả lời/i }).first();
      if (await replyBtn.isVisible().catch(() => false)) {
        await replyBtn.click();
        const rModal = page.locator('.ant-modal').last();
        await rModal
          .locator('#answer')
          .fill('Văn phòng nhà trường đã tiếp nhận và hướng dẫn chi tiết theo quy chế tuyển sinh.');
        await rModal.getByRole('button', { name: 'Đăng câu trả lời' }).click();
        await expect(rModal).toBeHidden();
        await evidence(page, 'HDA-U1', 1, 'R-VP', 'gy05-van-phong-tra-loi-hoi-dap-thanh-cong');
      }

      await page.goto('/portal/noi-dung');
      const extTab = page.getByRole('tab', { name: 'Tin tự động' });
      await expect(extTab).toBeVisible();
      await extTab.click();
      await expect(page.getByPlaceholder(/Tìm tiêu đề tin tự động/i)).toBeVisible();
      await evidence(page, 'TIN-R1', 2, 'R-VP', 'gy05-van-phong-quan-ly-tin-tu-dong');

      const extListBefore = await fetchJson(page, '/api/v1/admin/external-news?page=1&size=10');
      const firstExtId =
        extListBefore.body?.data?.items?.[0]?.id ?? extListBefore.body?.data?.[0]?.id;

      const hideBtn = page.getByRole('button', { name: 'Ẩn tin' }).first();
      if (await hideBtn.isVisible().catch(() => false)) {
        await hideBtn.click();
        const hModal = page.locator('.ant-modal').last();
        await hModal.locator('#reason').fill('Ẩn tạm minh họa chức năng kiểm duyệt tin tự động.');
        await hModal.getByRole('button', { name: 'Xác nhận ẩn tin' }).click();
        await expect(hModal).toBeHidden();
        await evidence(page, 'TIN-D1', 2, 'R-VP', 'gy05-van-phong-an-tin-tu-dong-co-ly-do');

        // Hiện lại ngay qua API để không còn bản tin nào bị ẩn sau kiểm thử
        if (firstExtId) {
          await mutateJson(page, 'PUT', `/api/v1/admin/external-news/${firstExtId}/visibility`, {
            hidden: false,
            reason: null,
          });
        }
      }
    });

    // 2c. GY-03 + Sổ điểm trường thật (COT-R1 & DT-05): Tổ trưởng Toán 0001 & GVCN 12A1 0033
    await withRolePage(browser, 'demo_school_staff_0001', 'Demo@2026', async (page) => {
      await page.goto('/portal/to-chuyen-mon');
      await page.getByRole('tab', { name: /Lịch họp, Biên bản & Điểm danh/i }).click();
      await expect(page.getByText('Chưa điểm danh').first()).toBeVisible({ timeout: 15000 });
      await evidence(page, 'HOP-R1', 1, 'R-TT', 'danh-sach-lich-hop-to-chuyen-mon');

      await page.goto('/portal/so-diem');
      await expect(page.locator('tr.ant-table-row code').first()).toBeVisible({ timeout: 15000 });
      await evidence(page, 'COT-R1', 1, 'R-GVBM', 'bang-so-diem-tt22-theo-lop-mon');
    });

    await withRolePage(browser, 'demo_school_staff_0033', 'Demo@2026', async (page) => {
      await page.goto('/portal/so-diem?tab=conduct');
      await expect(page.getByRole('button', { name: /Chốt rèn luyện/i }).first()).toBeVisible({
        timeout: 15000,
      });
      await evidence(page, 'DT-05', 1, 'R-GVCN', 'gvcn-chot-ren-luyen-nhan-xet-danh-hieu');
    });

    // 2d. Chụp lại MUO-U1 sau bản vá LOI-BE-15 (4 ô thống kê đầu trang hiển thị 880/1000, 102, 10, 30)
    await withRolePage(browser, 'demo_school_staff_0049', 'Demo@2026', async (page) => {
      await page.goto('/portal/thu-vien?tab=desk');
      await expect(page.getByText(/Quầy Giao sách mượn/i)).toBeVisible({ timeout: 15000 });
      await expect(page.getByText(/\/ 1[.,]?000/)).toBeVisible({ timeout: 15000 });
      await evidence(page, 'MUO-U1', 1, 'R-THU', 'quay-thu-thu-xu-ly-muon-tra');
    });
  });
});
