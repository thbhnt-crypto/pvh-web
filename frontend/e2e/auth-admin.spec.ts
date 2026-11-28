import { test, expect } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

/**
 * M02 Authentication, RBAC & Organization Headless Acceptance Suite
 * Transport Fixtures: Strictly Mocked Transport Fixture - Not Java Integration
 */

const LOCAL_DIR = path.resolve(process.cwd(), 'test-results/screenshots');

async function captureScreenshot(page: any, name: string, fullPage = false) {
  fs.mkdirSync(LOCAL_DIR, { recursive: true });
  const localPath = path.join(LOCAL_DIR, `${name}.png`);
  await page.screenshot({ path: localPath, fullPage });
}

test.describe('M02 Identity, Auth & Admin Acceptance [Mocked Transport Fixture - Not Java Integration]', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/v1/**', route => route.fulfill({ status: 503, json: { detail: 'Endpoint not supplied by this transport fixture' } }));
    // Default CSRF token route
    await page.route('**/api/v1/auth/csrf', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            token: 'mock-csrf-token-12345',
            headerName: 'X-XSRF-TOKEN',
          },
        }),
      });
    });
  });

  test('unauthenticated access to /portal redirects to /login', async ({ page }) => {
    // Mock /auth/me returns 401 unauthenticated
    await page.route('**/api/v1/auth/me', async (route) => {
      await route.fulfill({
        status: 401,
        contentType: 'application/problem+json',
        body: JSON.stringify({
          status: 401,
          title: 'Unauthorized',
          detail: 'Phiên làm việc chưa được xác thực.',
        }),
      });
    });

    await page.goto('/portal');
    await page.waitForURL('**/login');
    await expect(page.locator('h2')).toContainText('Đăng nhập Hệ thống Nội bộ');
    await captureScreenshot(page, 'auth-login-page-desktop');
  });

  test('login form shows validation on empty fields and error alert on invalid credentials', async ({ page }) => {
    await page.route('**/api/v1/auth/me', async (route) => {
      await route.fulfill({
        status: 401,
        contentType: 'application/problem+json',
        body: JSON.stringify({ status: 401, title: 'Unauthorized', detail: 'Chưa đăng nhập' }),
      });
    });

    await page.route('**/api/v1/auth/login', async (route) => {
      await route.fulfill({
        status: 401,
        contentType: 'application/problem+json',
        body: JSON.stringify({
          status: 401,
          title: 'Tài khoản không hợp lệ',
          detail: 'Tên đăng nhập hoặc mật khẩu không chính xác.',
        }),
      });
    });

    await page.goto('/login');

    // Click submit empty
    await page.locator('button[type="submit"]').click();

    await expect(page.locator('text=Vui lòng nhập tên đăng nhập')).toBeVisible();
    await expect(page.locator('text=Vui lòng nhập mật khẩu')).toBeVisible();

    // Fill wrong credentials
    await page.getByPlaceholder(/gv_toan/i).fill('wrong_user');
    await page.locator('input[type="password"]').fill('WrongPassword123');
    await page.locator('button[type="submit"]').click();

    // Expect error alert
    await expect(page.locator('.ant-alert-error')).toBeVisible();
    await expect(page.locator('text=Tên đăng nhập hoặc mật khẩu không chính xác')).toBeVisible();
    await captureScreenshot(page, 'auth-login-error-desktop');
  });

  test('successful login navigates to portal dashboard displaying grants and user status', async ({ page }) => {
    const mockPrincipal = {
      id: 1,
      username: 'admin',
      email: 'admin@thptphanvanhon.edu.vn',
      fullName: 'Quản trị viên Hệ thống',
      status: 'ACTIVE',
      mustChangePassword: false,
      grants: [
        { roleId: 'admin', scopeType: 'GLOBAL', scopeId: '*' },
        { roleId: 'principal', scopeType: 'GLOBAL', scopeId: '*' },
      ],
      permissions: ['USER_READ', 'USER_WRITE', 'ROLE_ASSIGN', 'DEPARTMENT_WRITE'],
    };

    let sessionActive = false;

    await page.route('**/api/v1/auth/me', async (route) => {
      if (sessionActive) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, data: mockPrincipal }),
        });
      } else {
        await route.fulfill({
          status: 401,
          contentType: 'application/problem+json',
          body: JSON.stringify({ status: 401, title: 'Unauthorized' }),
        });
      }
    });

    await page.route('**/api/v1/auth/login', async (route) => {
      sessionActive = true;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: mockPrincipal }),
      });
    });

    await page.goto('/login');
    await page.getByPlaceholder(/gv_toan/i).fill('admin');
    await page.locator('input[type="password"]').fill('Admin@123456');
    await page.locator('button[type="submit"]').click();

    // Should redirect to /portal
    await page.waitForURL('**/portal');
    await expect(page.locator('h1')).toContainText('Xin chào, Quản trị viên Hệ thống!');
    await expect(page.locator('text=admin@thptphanvanhon.edu.vn')).toBeVisible();

    // Check grants table
    await expect(page.getByText(/Danh sách Vai trò & Phạm vi thẩm quyền đã cấp/i)).toBeVisible();
    await expect(page.getByText(/Toàn trường/i).first()).toBeVisible();

    await captureScreenshot(page, 'portal-dashboard-desktop');
  });

  test('admin users page displays paginated table, filters and user management controls', async ({ page }) => {
    const mockAdminUser = {
      id: 1,
      username: 'admin',
      email: 'admin@thptphanvanhon.edu.vn',
      fullName: 'Quản trị viên Hệ thống',
      status: 'ACTIVE',
      mustChangePassword: false,
      grants: [{ roleId: 'admin', scopeType: 'GLOBAL', scopeId: '*' }],
      permissions: ['USER_READ', 'USER_WRITE', 'ROLE_ASSIGN', 'DEPARTMENT_WRITE'],
    };

    await page.route('**/api/v1/auth/me', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: mockAdminUser }),
      });
    });

    await page.route('**/api/v1/admin/users*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: [
            mockAdminUser,
            {
              id: 2,
              username: 'gv_toan',
              email: 'toan@thptphanvanhon.edu.vn',
              fullName: 'Thầy Nguyễn Văn Toán',
              status: 'ACTIVE',
              mustChangePassword: false,
              grants: [{ roleId: 'teacher', scopeType: 'DEPARTMENT', scopeId: 'TOAN' }],
              permissions: ['LESSON_VIEW'],
            },
            {
              id: 3,
              username: 'ph_nguyenvanb',
              email: 'b@gmail.com',
              fullName: 'Nguyễn Văn B (Phụ huynh)',
              status: 'PENDING_VERIFICATION',
              mustChangePassword: false,
              grants: [{ roleId: 'guardian', scopeType: 'STUDENT', scopeId: '1029' }],
              permissions: [],
            },
          ],
          meta: {
            page: 1,
            size: 20,
            totalElements: 3,
            totalPages: 1,
          },
        }),
      });
    });

    await page.goto('/admin/nguoi-dung');
    await expect(page.locator('h1')).toContainText('Quản trị Người dùng & Phân quyền');
    await expect(page.locator('text=Thầy Nguyễn Văn Toán')).toBeVisible();
    await expect(page.locator('text=Chờ xác thực')).toBeVisible();

    await captureScreenshot(page, 'admin-users-table-desktop');
  });

  test('admin departments page displays department table and leadership information', async ({ page }) => {
    const mockAdminUser = {
      id: 1,
      username: 'admin',
      email: 'admin@thptphanvanhon.edu.vn',
      fullName: 'Quản trị viên Hệ thống',
      status: 'ACTIVE',
      mustChangePassword: false,
      grants: [{ roleId: 'admin', scopeType: 'GLOBAL', scopeId: '*' }],
      permissions: ['USER_READ', 'USER_WRITE', 'ROLE_ASSIGN', 'DEPARTMENT_WRITE'],
    };

    await page.route('**/api/v1/auth/me', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: mockAdminUser }),
      });
    });

    await page.route('**/api/v1/departments', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: [
            {
              id: 'dept-bgh',
              code: 'BGH',
              name: 'Ban Giám hiệu Trường THPT Phan Văn Hớn',
              type: 'ADMINISTRATIVE',
              leaderId: 1,
              contactEmail: 'bgh@thptphanvanhon.edu.vn',
              contactPhone: '(028) 3712 5555',
              description: 'Chỉ đạo và điều hành toàn diện hoạt động của nhà trường',
            },
            {
              id: 'dept-toan',
              code: 'TOAN',
              name: 'Tổ Toán - Tin học',
              type: 'ACADEMIC',
              leaderId: 2,
              contactEmail: 'toan@thptphanvanhon.edu.vn',
              description: 'Chịu trách nhiệm giảng dạy chuyên môn Toán học và Tin học',
            },
          ],
        }),
      });
    });

    await page.goto('/admin/phong-ban');
    await expect(page.locator('h1')).toContainText('Phòng ban & Tổ chuyên môn');
    await expect(page.locator('text=Tổ Toán - Tin học')).toBeVisible();
    await expect(page.locator('text=Ban Giám hiệu')).toBeVisible();

    await captureScreenshot(page, 'admin-departments-table-desktop');
  });

  test('teacher academic page renders the implemented M03 workspace', async ({ page }) => {
    const mockPrincipal = {
      id: 2,
      username: 'gv_toan',
      email: 'toan@thptphanvanhon.edu.vn',
      fullName: 'Nguyễn Văn Toán',
      status: 'ACTIVE',
      mustChangePassword: false,
      grants: [{ roleId: 'teacher', scopeType: 'DEPARTMENT', scopeId: 'TOAN' }],
      permissions: [],
    };

    await page.route('**/api/v1/auth/me', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: mockPrincipal }),
      });
    });

    await page.goto('/portal/hoc-vu');
    await expect(page.getByRole('heading', { name: 'Học vụ & Lớp học', exact: true })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Học sinh', exact: true })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Phân công', exact: true })).toBeVisible();

    await captureScreenshot(page, 'portal-future-module-desktop');
  });

  test('public guardian registration submits with 202 acceptance feedback', async ({ page }) => {
    await page.route('**/api/v1/auth/register', async (route) => {
      await route.fulfill({
        status: 202,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          message: 'Tiếp nhận yêu cầu đăng ký tài khoản Phụ huynh.',
        }),
      });
    });

    await page.goto('/dang-ky-phu-huynh');
    await page.getByPlaceholder('Ví dụ: ph_tranthib', { exact: true }).fill('ph_lethic');
    await page.getByPlaceholder('phuhuynh@gmail.com', { exact: true }).fill('lethic@demo.invalid');
    await page.getByPlaceholder('Ví dụ: Trần Văn Nam', { exact: true }).fill('DEMO Phụ huynh');
    await page.getByPlaceholder(/Tối thiểu 8 ký tự/i).fill('SecurePass123!');
    await page.getByPlaceholder(/Nhập lại mật khẩu/i).fill('SecurePass123!');

    await page.getByRole('button', { name: 'Xác nhận Đăng ký', exact: true }).click();

    await expect(page.locator('text=Tiếp nhận đăng ký tài khoản Phụ huynh')).toBeVisible();
    await expect(page.getByText(/Chờ xác thực/i)).toBeVisible();
  });
});
