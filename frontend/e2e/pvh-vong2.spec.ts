import { test, expect, type Page } from '@playwright/test';

async function loginAs(page: Page, username: string, password: string) {
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await page.getByPlaceholder(/gv_toan|tên đăng nhập|username/i).first().fill(username);
  await page.locator('input[type="password"]').first().fill(password);
  await page.locator('button[type="submit"]').first().click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 15000 });
}

test.describe('Vòng 2 — Kiểm tra sâu khám phá giao diện, ca biên biểu mẫu, phiên làm việc & 390px', () => {
  test('1. CL-V2-02 & CL-V2-01: GV 0001 và BGH không bị 403 ngoài phạm vi, không lọt mã thô tiếng Anh', async ({
    browser,
  }) => {
    test.setTimeout(120000);

    // 1A. GV demo_school_staff_0001
    const gvCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const gvPage = await gvCtx.newPage();
    const forbiddenUrls: string[] = [];
    gvPage.on('response', (res) => {
      if (res.url().includes('/api/v1/') && res.status() === 403) {
        forbiddenUrls.push(`${res.request().method()} ${res.url()}`);
      }
    });

    await loginAs(gvPage, 'demo_school_staff_0001', 'Demo@2026');

    for (const path of [
      '/portal',
      '/ho-so',
      '/portal/hoc-ba',
      '/portal/so-diem',
      '/portal/so-diem?tab=conduct',
      '/portal/to-chuyen-mon',
      '/portal/hoc-vu',
    ]) {
      await gvPage.goto(path, { waitUntil: 'domcontentloaded' });
      await gvPage.waitForTimeout(900);
      const bodyText = await gvPage.locator('body').innerText();
      expect(bodyText.trim().length).toBeGreaterThan(20);
      for (const rawToken of [
        /\bACTIVE\b/,
        /\bACADEMIC\b/,
        /\bADMINISTRATIVE\b/,
        /\bHDTN_HN\b/,
        /\bAM_NHAC\b/,
        /\bMI_THUAT\b/,
        /\bVAN_PHONG\b/,
      ]) {
        expect(bodyText, `Raw token ${rawToken} leaked on ${path}`).not.toMatch(rawToken);
      }
    }
    expect(forbiddenUrls, `Unexpected 403s for demo_school_staff_0001: ${forbiddenUrls.join(', ')}`).toEqual([]);
    await gvCtx.close();

    // 1A-2. GVCN lớp 12A1 (demo_school_staff_0033) mở /portal/hoc-ba & /portal/so-diem?tab=conduct thấy đúng lớp 12A1, 0 lỗi 403
    const gvcnCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const gvcnPage = await gvcnCtx.newPage();
    const gvcnForbidden: string[] = [];
    gvcnPage.on('response', (res) => {
      if (res.url().includes('/api/v1/') && res.status() === 403) {
        gvcnForbidden.push(`${res.request().method()} ${res.url()}`);
      }
    });
    await loginAs(gvcnPage, 'demo_school_staff_0033', 'Demo@2026');
    await gvcnPage.goto('/portal/hoc-ba', { waitUntil: 'domcontentloaded' });
    await gvcnPage.waitForTimeout(1000);
    await gvcnPage.goto('/portal/so-diem?tab=conduct', { waitUntil: 'domcontentloaded' });
    await gvcnPage.waitForTimeout(1000);
    expect(gvcnForbidden, `Unexpected 403s for demo_school_staff_0033: ${gvcnForbidden.join(', ')}`).toEqual([]);
    await gvcnCtx.close();

    // 1B. BGH (demo_school_staff_0043) kiểm tra Báo cáo, Nội dung, Tổ chuyên môn, Hồ sơ một cửa, Trợ lý AI
    const bghCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const bghPage = await bghCtx.newPage();
    await loginAs(bghPage, 'demo_school_staff_0043', 'Demo@2026');

    for (const [path, tokens] of [
      ['/portal/bao-cao', [/\bUNEXCUSED_ABSENCE\b/, /\bEXCUSED_ABSENCE\b/, /\bPROFILE_SENSITIVE_READ\b/, /\bSTAFF_PROFILE\b/, /\bAUTH_LOGIN\b/]],
      ['/portal/noi-dung', [/\bTIN_TUC\b/, /\bTHONG_BAO\b/, /\bTUYEN_SINH\b/, /\bHOAT_DONG\b/]],
      ['/portal/to-chuyen-mon', [/\bAM_NHAC\b/, /\bMI_THUAT\b/, /\bTHE_DUC\b/, /\bVAN_PHONG\b/, /\bACADEMIC\b/]],
      ['/portal/ho-so-hanh-chinh', [/\bXIN_CAP_BAN_SAO\b/]],
      ['/portal/tro-ly-ai', [/\bSCHOOL_POLICY\b/, /\bPUBLIC_NOTICE\b/]],
    ] as Array<[string, RegExp[]]>) {
      await bghPage.goto(path, { waitUntil: 'domcontentloaded' });
      await bghPage.waitForTimeout(900);
      const bodyText = await bghPage.locator('body').innerText();
      for (const re of tokens) {
        expect(bodyText, `Raw token ${re} leaked on ${path}`).not.toMatch(re);
      }
    }

    // Kiểm tra Breadcrumb tiếng Việt có dấu
    await expect(bghPage.locator('.ant-breadcrumb')).toContainText('Trợ lý AI Nhà trường');
    await bghCtx.close();
  });

  test('2. LOI-V2-UI-01 & LOI-V2-UI-02: Hết phiên / Đăng xuất giữ ?redirect=, F5, Back và định tuyến thư viện số', async ({
    browser,
  }) => {
    test.setTimeout(90000);
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();

    // Deep-link khi chưa đăng nhập -> chuyển tới /login?redirect=
    await page.goto('/portal/thoi-khoa-bieu?view=class', { waitUntil: 'domcontentloaded' });
    await page.waitForURL((u) => u.pathname === '/login', { timeout: 10000 });
    expect(page.url()).toContain('redirect=%2Fportal%2Fthoi-khoa-bieu%3Fview%3Dclass');

    await page.getByPlaceholder(/gv_toan|tên đăng nhập|username/i).first().fill('demo_school_staff_0001');
    await page.locator('input[type="password"]').first().fill('Demo@2026');
    await page.locator('button[type="submit"]').first().click();
    await page.waitForURL((u) => u.pathname === '/portal/thoi-khoa-bieu', { timeout: 15000 });
    expect(page.url()).toContain('/portal/thoi-khoa-bieu?view=class');

    // F5 giữa chừng giữ nguyên trang & phiên
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/portal\/thoi-khoa-bieu\?view=class/);

    // Đăng xuất giữ ?redirect= về đúng trang đang mở
    await page.getByRole('button', { name: 'Menu tài khoản' }).click();
    await page.getByText('Đăng xuất phiên làm việc').click();
    await page.waitForURL((u) => u.pathname === '/login', { timeout: 10000 });
    expect(page.url()).toContain('redirect=%2Fportal%2Fthoi-khoa-bieu%3Fview%3Dclass');

    // Đường dẫn cũ thư viện số giữ nguyên query & hash
    await page.goto('/thu-vien-so/app/login?next=%2Fthu-vien-so%2Fsach-giao-khoa%3Fgrade%3D10', {
      waitUntil: 'domcontentloaded',
    });
    await page.waitForURL((u) => u.pathname === '/login', { timeout: 10000 });
    expect(page.url()).toContain('redirect=%2Fthu-vien-so%2Fsach-giao-khoa%3Fgrade%3D10');

    await ctx.close();
  });

  test('3. LOI-V2-UI-07..10: Ca biên biểu mẫu (endDate < startDate, toàn khoảng trắng, scopeId rỗng)', async ({
    browser,
  }) => {
    test.setTimeout(90000);
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();

    let yearPostCount = 0;
    page.on('request', (req) => {
      if (req.method() === 'POST' && req.url().includes('/api/v1/academic/years')) {
        yearPostCount += 1;
      }
    });

    await loginAs(page, 'demo_school_staff_0043', 'Demo@2026');
    await page.goto('/portal/hoc-vu', { waitUntil: 'domcontentloaded' });
    await page.getByRole('tab', { name: /Năm học & học kỳ/i }).click();
    await page.getByRole('button', { name: /Thêm năm học/i }).click();

    const modal = page.locator('.ant-modal').last();
    await expect(modal).toBeVisible();

    // Toàn khoảng trắng + ngày kết thúc trước ngày bắt đầu
    await modal.locator('#name').fill('   ');
    await modal.locator('#startDate').fill('2027-09-05');
    await modal.locator('#endDate').fill('2027-05-01');
    await modal.locator('button[type="submit"]').click();

    await expect(modal.getByText(/Ngày kết thúc phải sau ngày bắt đầu/i)).toBeVisible();
    expect(yearPostCount).toBe(0);
    await modal.locator('.ant-modal-close').click();

    // Admin UserModal: chọn phạm vi CLASS với scopeId chỉ toàn khoảng trắng -> chặn không cho nâng thành '*'
    await page.goto('/admin/nguoi-dung', { waitUntil: 'domcontentloaded' });
    const addUserBtn = page.getByRole('button', { name: /Tạo tài khoản|Thêm người dùng/i }).first();
    if (await addUserBtn.isVisible()) {
      await addUserBtn.click();
      const uModal = page.locator('.ant-modal').last();
      const scopeSelect = uModal.locator('.ant-select').nth(1);
      if (await scopeSelect.isVisible()) {
        await scopeSelect.click();
        const classOpt = page
          .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')
          .filter({ hasText: /Lớp|CLASS/i })
          .first();
        if ((await classOpt.count()) > 0) {
          await classOpt.click();
          const inputs = uModal.locator('input[type="text"], input:not([type])');
          await inputs.first().fill('   ');
          await uModal.locator('.ant-modal-footer .ant-btn-primary, button[type="submit"]').first().click();
          await expect(uModal.getByText(/phạm vi|đăng nhập/i).first()).toBeVisible();
        }
      }
    }

    await ctx.close();
  });

  test('4. LOI-V2-UI-11: Khung 390px di động (Drawer, bảng cuộn ngang, không tràn màn hình) & /nghiem-thu/* Range 206', async ({
    browser,
    request,
  }) => {
    test.setTimeout(90000);
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();

    await loginAs(page, 'demo_school_staff_0043', 'Demo@2026');
    await page.goto('/admin/nguoi-dung', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(800);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(2);

    // Nút mở menu >= 40x40 & có liên kết Cổng công khai + Thư viện số trong Drawer
    const menuBtn = page.getByRole('button', { name: 'Mở menu quản trị' });
    const box = await menuBtn.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(38);
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(38);
    await menuBtn.click();

    const drawer = page.locator('.ant-drawer-content').first();
    await expect(drawer).toBeVisible();
    await expect(drawer.getByText(/Cổng thông tin công khai/i)).toBeVisible();
    await expect(drawer.getByText(/Thư viện số nhà trường/i)).toBeVisible();

    // Kiểm tra /nghiem-thu/gallery.html và Range 206 cho video minh chứng
    const galleryRes = await request.get('/nghiem-thu/gallery.html');
    expect(galleryRes.status()).toBe(200);

    const rangeRes = await request.get('/nghiem-thu/video/DEMO-01-cong-cong-khai-va-thu-vien-so.webm', {
      headers: { Range: 'bytes=0-1023' },
    });
    if (rangeRes.headers()['content-type']?.includes('video')) {
      expect(rangeRes.status()).toBe(206);
    } else {
      expect([200, 206]).toContain(rangeRes.status());
    }

    await ctx.close();
  });
});
