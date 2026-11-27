import { test, expect } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

const LOCAL_DIR = path.resolve(process.cwd(), 'test-results/screenshots');

async function captureScreenshot(page: any, name: string, fullPage = false) {
  fs.mkdirSync(LOCAL_DIR, { recursive: true });
  const localPath = path.join(LOCAL_DIR, `${name}.png`);
  await page.screenshot({ path: localPath, fullPage });
}

test.describe('THPT Phan Van Hon Public Portal - Headless Acceptance Smoke Tests', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/v1/**', route => route.fulfill({ status: 503, json: { detail: 'Endpoint not supplied by this transport fixture' } }));
    await page.route('**/api/v1/auth/csrf', route => route.fulfill({ json: { success: true, data: { token: 'mock-csrf-token', headerName: 'X-XSRF-TOKEN' } } }));
  });
  test('homepage renders branded school shell, hero banner and footer (desktop 1440x900)', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    // Check title
    await expect(page).toHaveTitle(/THPT PHAN VĂN HỚN/i);

    // Check school branding
    const schoolTitle = page.locator('text=THPT Phan Văn Hớn').first();
    await expect(schoolTitle).toBeVisible();

    // Check hero heading
    const heroHeading = page.locator('h1', { hasText: 'Chào mừng đến với Cổng thông tin' });
    await expect(heroHeading).toBeVisible();

    // Check footer copyright
    const footer = page.locator('footer');
    await expect(footer).toBeVisible();
    await expect(footer).toContainText('TRƯỜNG THPT PHAN VĂN HỚN');

    // Capture desktop 1440x900 screenshots (viewport fold and full page)
    await captureScreenshot(page, 'homepage-desktop-1440x900', false);
    await captureScreenshot(page, 'homepage-desktop-fullpage', true);
  });

  test('navigation routes between pages correctly', async ({ page }) => {
    await page.goto('/');

    // Navigate to Giới thiệu
    await page.click('text=Giới thiệu');
    await expect(page).toHaveURL(/.*gioi-thieu/);
    await expect(page.locator('h1')).toContainText('Giới thiệu Trường THPT Phan Văn Hớn');

    // Navigate to Dịch vụ công Một cửa
    await page.click('text=Dịch vụ công Một cửa');
    await expect(page).toHaveURL(/.*dich-vu-cong/);
    await expect(page.locator('text=Nộp hồ sơ trực tuyến')).toBeVisible();

    // Navigate to Tuyển sinh 10
    await page.click('text=Tuyển sinh 10');
    await expect(page).toHaveURL(/.*tuyen-sinh/);
    await expect(page.locator('h1')).toContainText('Thông tin Tuyển sinh');
  });

  test('public procedures form renders validation messages on empty submit (mobile 390x844)', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/dich-vu-cong');

    // Capture mobile procedures form before submit
    await captureScreenshot(page, 'procedures-form-mobile-390x844', false);

    // Attempt to submit empty form
    const submitBtn = page.getByRole('button', { name: /Xác nhận nộp hồ sơ/i });
    await submitBtn.click();

    // Verify validation messages appear
    await expect(page.locator('text=Vui lòng nhập họ và tên')).toBeVisible();
    await expect(page.locator('text=Vui lòng nhập số điện thoại')).toBeVisible();

    // Capture mobile validation error state
    await captureScreenshot(page, 'procedures-form-validation-mobile-390x844', false);
  });

  test('mobile viewport 390x844: renders without horizontal overflow and supports drawer navigation', async ({ page }) => {
    // Set viewport to standard mobile width (390x844)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    // Assert page does not horizontally overflow
    const hasHorizontalOverflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > window.innerWidth;
    });
    expect(hasHorizontalOverflow).toBe(false);

    // Capture mobile homepage (viewport fold and full page)
    await captureScreenshot(page, 'homepage-mobile-390x844', false);
    await captureScreenshot(page, 'homepage-mobile-fullpage', true);

    // Assert mobile menu toggle button is visible
    const mobileMenuBtn = page.locator('.mobile-menu-btn');
    await expect(mobileMenuBtn).toBeVisible();

    // Open mobile navigation drawer
    await mobileMenuBtn.click();

    // Verify drawer body is opened and animation settled
    const drawerBody = page.locator('.ant-drawer-body');
    await expect(drawerBody).toBeVisible();
    await page.waitForTimeout(400);

    // Capture mobile drawer opened
    await captureScreenshot(page, 'homepage-mobile-drawer-390x844', false);

    // Navigate via mobile menu item
    await drawerBody.getByText('Giới thiệu').click();
    await expect(page).toHaveURL(/.*gioi-thieu/);
    await expect(page.locator('h1')).toContainText('Giới thiệu Trường THPT Phan Văn Hớn');
  });

  test('public procedures form handles network 500 failure honestly with error alert and no code (Mocked Transport Fixture - Not Java Integration)', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    // Intercept API call to simulate backend 500 RFC Problem Details failure
    await page.route('**/api/v1/public/admin-requests', async (route) => {
      await route.fulfill({
        status: 500,
        contentType: 'application/problem+json',
        body: JSON.stringify({
          status: 500,
          title: 'Lỗi máy chủ nội bộ',
          detail: 'Hệ thống cơ sở dữ liệu đang bảo trì đột xuất. Vui lòng thử lại sau.',
        }),
      });
    });

    await page.goto('/dich-vu-cong');

    // Fill valid form fields
    await page.getByPlaceholder(/Ví dụ: Nguyễn Văn An/i).fill('Trần Văn Nam');
    await page.getByPlaceholder(/Ví dụ: 0912345678/i).fill('0912345678');
    await page.getByPlaceholder(/Mô tả cụ thể mục đích xin cấp giấy tờ/i).fill('Đăng ký xin cấp lại bản sao học bạ tốt nghiệp năm 2025.');

    // Submit form
    const submitBtn = page.getByRole('button', { name: /Xác nhận nộp hồ sơ/i });
    await submitBtn.click();

    // Assert honest error alert is shown with server message
    const errorAlert = page.locator('text=Lỗi khi nộp hồ sơ');
    await expect(errorAlert).toBeVisible();
    await expect(page.locator('text=Hệ thống cơ sở dữ liệu đang bảo trì đột xuất')).toBeVisible();

    // Scroll to error alert to ensure it's fully visible in viewport screenshot
    await errorAlert.scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);

    // Capture mobile 500 error alert state
    await captureScreenshot(page, 'procedures-form-error500-mobile-390x844', false);

    // Assert no success receipt or code is displayed
    await expect(page.locator('text=Nộp hồ sơ thành công')).not.toBeVisible();
    await expect(page.locator('text=HS-')).not.toBeVisible();
  });
});
