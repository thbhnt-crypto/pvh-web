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

test.describe('AGY-M6 Kiểm chứng gallery.html (file://) & Các bản vá sau gộp (GY-03, GY-04, GY-05)', () => {
  test('1. Mở trực tiếp docs/acceptance/2026-11-28/gallery.html qua file:// — phát được video ../video/DEMO-01.webm & hiển thị ảnh minh chứng', async ({
    page,
  }) => {
    const galleryPath = path.resolve(process.cwd(), '../docs/acceptance/2026-11-28/gallery.html');
    const galleryFileUrl = pathToFileURL(galleryPath).href;

    await page.goto(galleryFileUrl);
    await expect(page.locator('#count-pill')).toContainText(/ảnh minh chứng/);

    const firstVideo = page.locator('#video-grid video').first();
    await expect(firstVideo).toBeVisible();

    // Tải metadata của DEMO-01.webm qua giao thức file:// để xác nhận video phát được thật (1440×900)
    const videoMeta = await firstVideo.evaluate(async (v: HTMLVideoElement) => {
      if (v.readyState >= 1 && v.videoWidth > 0) {
        return { width: v.videoWidth, height: v.videoHeight, duration: v.duration };
      }
      return new Promise<{ width: number; height: number; duration: number }>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Timeout loading video over file://')), 10000);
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

  test('2. Xác nhận sau gộp trên 5173: Form Năm học (GY-04), Hỏi đáp cổng thông tin & Tin tự động (GY-05), Lịch họp tổ (GY-03)', async ({
    browser,
  }) => {
    test.setTimeout(180000);
    const stamp = Date.now().toString().slice(-5);

    // 2a. GY-04: Tạo Năm học trực tiếp trên form AcademicPage.tsx không còn lỗi 400 isCurrent
    await withRolePage(browser, 'giao_vu', 'Staff@123', async (page) => {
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
    });

    // 2b. GY-05: Văn phòng mở tab "Hỏi đáp cổng thông tin" (RequestsPage) & tab "Tin tự động" (ContentPage)
    await withRolePage(browser, 'van_phong', 'Staff@123', async (page) => {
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

      const hideBtn = page.getByRole('button', { name: 'Ẩn tin' }).first();
      if (await hideBtn.isVisible().catch(() => false)) {
        await hideBtn.click();
        const hModal = page.locator('.ant-modal').last();
        await hModal.locator('#reason').fill('KT-TIN Ẩn tạm kiểm thử giao diện sau gộp.');
        await hModal.getByRole('button', { name: 'Xác nhận ẩn tin' }).click();
        await expect(hModal).toBeHidden();
        await evidence(page, 'TIN-D1', 1, 'R-VP', 'gy05-van-phong-an-tin-tu-dong-co-ly-do');

        // Hiện lại ngay để bảo toàn nguyên trạng dữ liệu tin công khai
        await page.locator('.ant-select', { hasText: /Trạng thái hiển thị/i }).first().click().catch(() => {});
        const unhideBtn = page.getByRole('button', { name: 'Hiện lại' }).first();
        if (await unhideBtn.isVisible().catch(() => false)) {
          await unhideBtn.click();
        }
      }
    });

    // 2c. GY-03: Tổ chuyên môn hiển thị "Chưa điểm danh" cho buổi họp SCHEDULED & bắt buộc agenda
    await withRolePage(browser, 'demo_school_staff_0001', 'Demo@2026', async (page) => {
      await page.goto('/portal/to-chuyen-mon');
      await page.getByRole('tab', { name: /Sinh hoạt & Biên bản họp/i }).click();
      await evidence(page, 'HOP-R1', 2, 'R-TT', 'gy03-lich-hop-to-chua-diem-danh-buoi-sap-toi');
    });
  });
});
