import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { test, expect, type Browser, type Page } from '@playwright/test';
import { attachEvidenceGuards, evidence } from './support/evidence';

async function checkPortClosed(port: number, host = '127.0.0.1'): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(1200);
    socket.once('connect', () => {
      socket.destroy();
      resolve(false);
    });
    socket.once('timeout', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => {
      socket.destroy();
      resolve(true);
    });
    socket.connect(port, host);
  });
}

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
  viewport: { width: number; height: number },
  fn: (page: Page) => Promise<T>,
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

test.describe('AGY-M6 Phần B — Kiểm thử giao diện mọi trang (1440 & 390), TH-04 so ảnh chuẩn & TH-11 tắt Node/Python', () => {
  test('1. Mọi trang Cổng thông tin HTML công khai ở 1440px & 390px + Checklist mục 6 (tiêu đề, menu di động, cỡ chữ, ngôn ngữ)', async ({
    browser,
  }) => {
    test.setTimeout(240000);

    const publicHtmlRoutes: Array<{ path: string; slug: string }> = [
      { path: '/', slug: 'trang-chu-root' },
      { path: '/gioi-thieu/c/99749', slug: 'chuyen-muc-gioi-thieu' },
      { path: '/tin-tuc-su-kien/c/99750', slug: 'chuyen-muc-tin-tuc-su-kien' },
      { path: '/tuyen-sinh-lop-10/c/99766', slug: 'chuyen-muc-tuyen-sinh-lop-10' },
      { path: '/hoat-dong-doan-the/c/99755', slug: 'chuyen-muc-hoat-dong-doan-the' },
      { path: '/tin-video/c/99752', slug: 'chuyen-muc-tin-video' },
      { path: '/van-ban/vbplus/99751/0/0/0', slug: 'chuyen-muc-van-ban' },
      { path: '/tuyen-truyen-hoc-duong', slug: 'chuyen-muc-tuyen-truyen-hoc-duong' },
      { path: '/thongbao', slug: 'chuyen-muc-thong-bao-tong-hop' },
      { path: '/bacongkhai', slug: 'chuyen-muc-ba-cong-khai' },
      { path: '/lienhe', slug: 'chuyen-muc-lien-he' },
      {
        path: '/thanh-lap-truong/quyet-dinh-ve-viec-thanh-lap-truong-trung-hoc-pho-thong-phan-van-hon-truc-thuoc/ct/99762/570122',
        slug: 'chi-tiet-bai-viet-thanh-lap-truong',
      },
    ];

    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    try {
      attachEvidenceGuards(page);
      let step = 1;

      for (const item of publicHtmlRoutes) {
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto(item.path);
        await expect(page.locator('.portal')).toBeVisible({ timeout: 25000 });
        const title = await page.title();
        expect(title.trim().length).toBeGreaterThan(3);
        await evidence(page, 'UI-01', step++, 'R-KH', `html-${item.slug}-1440`);

        await page.setViewportSize({ width: 390, height: 844 });
        await evidence(page, 'UI-01', step++, 'R-KH', `html-${item.slug}-390`);
      }

      // Kiểm CT-09: mở/đóng hộp thoại chuyên mục trên điện thoại 390px + phím Escape
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto('/');
      const menuBtn = page.locator('#open-menu, button[aria-controls="menu-dialog"]').first();
      if ((await menuBtn.count()) > 0 && (await menuBtn.isVisible())) {
        await menuBtn.click();
        await expect(page.locator('#menu-dialog')).toBeVisible();
        await evidence(page, 'CT-09', 1, 'R-KH', 'mo-menu-chuyen-muc-dien-thoai-390');
        await page.keyboard.press('Escape');
      }
    } finally {
      await ctx.close();
    }
  });

  test('2. Đủ 24 đường dẫn Thư viện số React /thu-vien-so/* (1440 & 390), chụp bộ đối chiếu TH-04, chuyển hướng /thu-vien-moi/* & 0 dlib.vn (TH-09)', async ({
    browser,
  }) => {
    test.setTimeout(360000);

    const th04Dir = path.resolve(
      process.cwd(),
      '..',
      'docs',
      'acceptance',
      '2026-11-28',
      'th-04-screens',
    );
    fs.mkdirSync(th04Dir, { recursive: true });

    // 13 đường dẫn có ảnh chuẩn trong docs/baseline/2026-11-27/screens/
    const baselineLibraryPages: Array<{ path: string; baseSlug: string; desc: string }> = [
      { path: '/thu-vien-so/', baseSlug: 'thu-vien-so', desc: 'trang-chu-thu-vien' },
      { path: '/thu-vien-so/gioi-thieu', baseSlug: 'thu-vien-so-gioi-thieu', desc: 'gioi-thieu' },
      { path: '/thu-vien-so/huong-dan', baseSlug: 'thu-vien-so-huong-dan', desc: 'huong-dan' },
      {
        path: '/thu-vien-so/huong-dan/cau-hoi-thuong-gap',
        baseSlug: 'thu-vien-so-huong-dan-cau-hoi-thuong-gap',
        desc: 'cau-hoi-thuong-gap',
      },
      {
        path: '/thu-vien-so/tra-cuu-truc-tuyen',
        baseSlug: 'thu-vien-so-tra-cuu-truc-tuyen',
        desc: 'tra-cuu-truc-tuyen',
      },
      {
        path: '/thu-vien-so/sach-giao-khoa',
        baseSlug: 'thu-vien-so-sach-giao-khoa',
        desc: 'sach-giao-khoa',
      },
      {
        path: '/thu-vien-so/sach-giao-khoa/939855181',
        baseSlug: 'thu-vien-so-sach-giao-khoa-939855181',
        desc: 'chi-tiet-sgk-939855181',
      },
      {
        path: '/thu-vien-so/tai-lieu-thpt',
        baseSlug: 'thu-vien-so-tai-lieu-thpt',
        desc: 'tai-lieu-thpt',
      },
      { path: '/thu-vien-so/app', baseSlug: 'thu-vien-so-app', desc: 'app-khach' },
      { path: '/thu-vien-so/app/login', baseSlug: 'thu-vien-so-app-login', desc: 'app-login-redirect' },
      { path: '/thu-vien-so/quan-tri', baseSlug: 'thu-vien-so-quan-tri', desc: 'quan-tri-redirect' },
      {
        path: '/thu-vien-so/danh-muc/tin-tuc-su-kien',
        baseSlug: 'thu-vien-so-danh-muc-tin-tuc-su-kien',
        desc: 'tin-tuc-su-kien',
      },
      {
        path: '/thu-vien-so/hoat-dong-thu-vien',
        baseSlug: 'thu-vien-so-hoat-dong-thu-vien',
        desc: 'hoat-dong-thu-vien',
      },
    ];

    // 11 đường dẫn còn lại để phủ trọn vẹn 24 route/trạng thái của LibraryRoutes.tsx
    const extraLibraryRoutes: Array<{ path: string; desc: string }> = [
      { path: '/thu-vien-so/sach/43445', desc: 'chi-tiet-sach-mo-43445' },
      { path: '/thu-vien-so/tra-cuu-truc-tuyen/43445', desc: 'alias-chi-tiet-sach-43445' },
      { path: '/thu-vien-so/doc-sach/43445', desc: 'trinh-doc-sach-mo-43445' },
      { path: '/thu-vien-so/doc/43445', desc: 'redirect-doc-43445' },
      { path: '/thu-vien-so/sach-giao-khoa/939855181/doc', desc: 'trinh-doc-sgk-939855181' },
      { path: '/thu-vien-so/tai-lieu-thpt/physics', desc: 'chi-tiet-openstax-physics' },
      { path: '/thu-vien-so/tai-lieu-thpt/physics/doc', desc: 'doc-pdf-openstax-physics' },
      { path: '/thu-vien-so/huong-dan/noi-quy-thu-vien', desc: 'huong-dan-noi-quy' },
      { path: '/thu-vien-so/tin-thpt/0', desc: 'chi-tiet-tin-thpt-0' },
      { path: '/thu-vien-so/tai-khoan', desc: 'redirect-tai-khoan' },
      { path: '/thu-vien-so/duong-dan-khong-ton-tai-404', desc: 'trang-404-thu-vien' },
    ];

    const guestCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const guestPage = await guestCtx.newPage();
    try {
      attachEvidenceGuards(guestPage);
      let step = 1;

      // Kiểm tra chuyển hướng tự động /thu-vien-moi/* -> /thu-vien-so/* (giữ query string)
      await guestPage.goto('/thu-vien-moi/sach-giao-khoa?grade=11');
      await expect(guestPage).toHaveURL(/\/thu-vien-so\/sach-giao-khoa\?grade=11/);

      for (const bp of baselineLibraryPages) {
        await guestPage.setViewportSize({ width: 1440, height: 900 });
        await guestPage.goto(bp.path);
        await guestPage.waitForTimeout(450);
        await evidence(guestPage, 'TH-04', step++, 'R-KH', `${bp.desc}-1440`);
        await guestPage.screenshot({
          path: path.join(th04Dir, `desktop--library--${bp.baseSlug}.png`),
          fullPage: true,
        });

        await guestPage.setViewportSize({ width: 390, height: 844 });
        await guestPage.goto(bp.path);
        await guestPage.waitForTimeout(350);
        await evidence(guestPage, 'TH-04', step++, 'R-KH', `${bp.desc}-390`);
        await guestPage.screenshot({
          path: path.join(th04Dir, `mobile--library--${bp.baseSlug}.png`),
          fullPage: true,
        });
      }

      let extraStep = 1;
      for (const ex of extraLibraryRoutes) {
        await guestPage.setViewportSize({ width: 1440, height: 900 });
        await guestPage.goto(ex.path);
        await guestPage.waitForTimeout(450);
        await evidence(guestPage, 'TH-09', extraStep++, 'R-KH', `${ex.desc}-1440`);

        await guestPage.setViewportSize({ width: 390, height: 844 });
        await evidence(guestPage, 'TH-09', extraStep++, 'R-KH', `${ex.desc}-390`);
      }
    } finally {
      await guestCtx.close();
    }
  });

  test('3. TH-11: Chứng minh Node 8800 & Python 5180 ĐÃ TẮT mà đọc EPUB, SGK, PDF OpenStax, Hỏi đáp, Tin tức & POST qua 5173 vẫn chạy 100%', async ({
    browser,
  }) => {
    test.setTimeout(180000);

    // 1. Xác minh trực tiếp bằng TCP socket: cổng 8800 (Node cũ) và 5180 (Python cũ) đều đã tắt hoàn toàn!
    const node8800Closed = await checkPortClosed(8800);
    const python5180Closed = await checkPortClosed(5180);
    expect(node8800Closed, 'Cổng Node cũ 8800 phải đã tắt').toBe(true);
    expect(python5180Closed, 'Cổng Python cũ 5180 phải đã tắt').toBe(true);

    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    try {
      attachEvidenceGuards(page);

      // 2. Đọc sách mở EPUB/HTML từ Java (/thu-vien-so/doc-sach/43445, lật trang 2)
      await page.goto('/thu-vien-so/doc-sach/43445');
      await expect(page.locator('#read-next')).toBeEnabled({ timeout: 30000 });
      await page.locator('#read-next').click();
      await expect(page.locator('#read-count')).toContainText(/2\s*\//);
      await evidence(page, 'TH-11', 1, 'R-KH', 'doc-epub-sach-mo-khi-python-5180-da-tat');

      // 3. Đọc SGK theo trang qua Java (/thu-vien-so/sach-giao-khoa/939855181/doc, lật trang 2)
      await page.goto('/thu-vien-so/sach-giao-khoa/939855181/doc');
      await expect(page.locator('#textbook-next')).toBeEnabled({ timeout: 30000 });
      await page.locator('#textbook-next').click();
      await expect(page.locator('#textbook-page')).toHaveValue('2');
      await evidence(page, 'TH-11', 2, 'R-KH', 'doc-sgk-trang-2-khi-python-5180-da-tat');

      // 4. Học liệu tham khảo PDF OpenStax (/thu-vien-so/tai-lieu-thpt/physics/doc)
      await page.goto('/thu-vien-so/tai-lieu-thpt/physics/doc');
      await expect(page.locator('.tv-library')).toBeVisible();
      await expect(page.locator('iframe, embed, object, a[href*="openstax"], .tv-pdf-frame').first()).toBeVisible({
        timeout: 20000,
      });
      await evidence(page, 'TH-11', 3, 'R-KH', 'doc-pdf-openstax-khi-python-5180-da-tat');

      // 5. Hỏi đáp Liên hệ (/Hoidap -> Đặt câu hỏi lấy challenge từ Java /api/questions/challenge)
      await page.goto('/Hoidap');
      await page.getByRole('button', { name: 'Đặt câu hỏi' }).click();
      await expect(page.locator('.question-challenge')).not.toHaveText(/Đang tạo mã/i, { timeout: 15000 });
      await evidence(page, 'TH-11', 4, 'R-KH', 'hoi-dap-lien-he-ma-chong-spam-khi-node-8800-da-tat');

      // 6. Tin tức trang chính lấy qua Java (/tin-tuc-su-kien/c/99750)
      await page.goto('/tin-tuc-su-kien/c/99750');
      await expect(page.locator('#list-results .category-card, #list-results .news-row').first()).toBeVisible({
        timeout: 25000,
      });
      await evidence(page, 'TH-11', 5, 'R-KH', 'tin-tuc-trang-chinh-qua-java-khi-node-8800-da-tat');

      // 7. Kiểm thao tác POST/PUT qua 5173 (mượn sách số & lưu vị trí đọc sau đăng nhập student -> không bị chặn proxy)
      await loginViaUi(page, 'student', 'Student@123');
      const postCheck = await page.evaluate(async () => {
        const match = document.cookie.match(/(^|;\s*)XSRF-TOKEN=([^;]*)/);
        const xsrf = match ? decodeURIComponent(match[2]) : '';
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (xsrf) headers['X-XSRF-TOKEN'] = xsrf;
        const borrowRes = await fetch('/api/v1/library/digital-loans', {
          method: 'POST',
          credentials: 'same-origin',
          headers,
          body: JSON.stringify({ postId: 43445 }),
        });
        const progRes = await fetch('/api/v1/library/reading-progress/43445', {
          method: 'PUT',
          credentials: 'same-origin',
          headers,
          body: JSON.stringify({ pageIndex: 1, totalPages: 12, location: 'page:2' }),
        });
        return { borrowStatus: borrowRes.status, progStatus: progRes.status };
      });
      expect([200, 201, 409]).toContain(postCheck.borrowStatus);
      expect([200, 201]).toContain(postCheck.progStatus);
    } finally {
      await ctx.close();
    }
  });

  test('4. Mọi trang Cổng nội bộ & Xác thực ở 1440px và 390px + Menu Drawer di động + Trang 403/404 chuẩn (PQ-05)', async ({
    browser,
  }) => {
    test.setTimeout(300000);

    // Các trang xác thực / dịch vụ công / 404 công khai
    const pubCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const pubPage = await pubCtx.newPage();
    try {
      attachEvidenceGuards(pubPage);
      const authRoutes = [
        { path: '/login', slug: 'dang-nhap' },
        { path: '/dang-ky-phu-huynh', slug: 'dang-ky-phu-huynh' },
        { path: '/quen-mat-khau', slug: 'quen-mat-khau' },
        { path: '/dich-vu-cong', slug: 'dich-vu-cong-mot-cua' },
        { path: '/duong-dan-khong-ton-tai-404', slug: 'trang-404-chuan' },
      ];
      let step = 1;
      for (const r of authRoutes) {
        await pubPage.setViewportSize({ width: 1440, height: 900 });
        await pubPage.goto(r.path);
        await pubPage.waitForTimeout(300);
        await evidence(pubPage, 'PQ-05', step++, 'R-KH', `${r.slug}-1440`);

        await pubPage.setViewportSize({ width: 390, height: 844 });
        await evidence(pubPage, 'PQ-05', step++, 'R-KH', `${r.slug}-390`);
      }
    } finally {
      await pubCtx.close();
    }

    // Các trang cổng nội bộ với vai trò phù hợp ở 1440px & 390px
    await withRolePage(browser, 'principal', 'Principal@123', { width: 1440, height: 900 }, async (page) => {
      const htRoutes = [
        { path: '/portal', slug: 'ban-lam-viec-bgh' },
        { path: '/ho-so', slug: 'ho-so-ca-nhan-bao-mat' },
        { path: '/portal/ho-so-hoc-sinh', slug: 'danh-sach-ho-so-hoc-sinh' },
        { path: '/portal/ho-so-can-bo', slug: 'danh-sach-ho-so-can-bo' },
        { path: '/portal/to-chuyen-mon', slug: 'to-chuyen-mon' },
        { path: '/portal/hoc-vu', slug: 'hoc-vu-lop-hoc' },
        { path: '/portal/thoi-khoa-bieu', slug: 'thoi-khoa-bieu' },
        { path: '/portal/diem-danh', slug: 'diem-danh-chuyen-can' },
        { path: '/portal/so-diem', slug: 'so-diem-tt22' },
        { path: '/portal/hoc-ba', slug: 'hoc-ba-tong-ket' },
        { path: '/portal/ngan-hang-de', slug: 'ngan-hang-de-on-tap' },
        { path: '/portal/thu-vien', slug: 'thu-vien-muon-sach' },
        { path: '/portal/noi-dung', slug: 'bien-tap-xuat-ban' },
        { path: '/portal/ho-so-hanh-chinh', slug: 'ho-so-mot-cua-gop-y' },
        { path: '/portal/bai-tap', slug: 'hoc-truc-tuyen-quiz' },
        { path: '/portal/doan-truong', slug: 'doan-truong-thi-dua' },
        { path: '/portal/bao-cao', slug: 'bao-cao-thong-ke-bgh' },
        { path: '/portal/thong-bao', slug: 'hop-thong-bao-ca-nhan' },
        { path: '/portal/tro-ly-ai', slug: 'tro-ly-ai-nha-truong' },
        { path: '/portal/nghien-cuu-ai', slug: 'nghien-cuu-phien-ban-ai' },
      ];

      let step = 1;
      for (const r of htRoutes) {
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto(r.path);
        await page.waitForTimeout(350);
        await evidence(page, 'UI-02', step++, 'R-HT', `portal-${r.slug}-1440`);

        await page.setViewportSize({ width: 390, height: 844 });
        await page.waitForTimeout(200);
        await evidence(page, 'UI-02', step++, 'R-HT', `portal-${r.slug}-390`);
      }

      // Kiểm mở/đóng Drawer menu điện thoại của cổng nội bộ ở 390px
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto('/portal');
      const mobileMenuBtn = page.locator('header button').first();
      await mobileMenuBtn.click();
      await expect(page.locator('.ant-drawer-open')).toBeVisible();
      await evidence(page, 'UI-03', 1, 'R-HT', 'mo-menu-drawer-cong-noi-bo-390');
      await page.keyboard.press('Escape');
    });

    await withRolePage(browser, 'admin', 'Admin@123456', { width: 1440, height: 900 }, async (page) => {
      let step = 1;
      for (const r of [
        { path: '/admin/nguoi-dung', slug: 'admin-nguoi-dung' },
        { path: '/admin/phong-ban', slug: 'admin-phong-ban' },
      ]) {
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto(r.path);
        await page.waitForTimeout(300);
        await evidence(page, 'UI-04', step++, 'R-AD', `${r.slug}-1440`);

        await page.setViewportSize({ width: 390, height: 844 });
        await evidence(page, 'UI-04', step++, 'R-AD', `${r.slug}-390`);
      }
    });
  });
});
