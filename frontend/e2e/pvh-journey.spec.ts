import { test, expect, type Page } from '@playwright/test';
import { LIBRARY_BASE, libraryPath, libraryUrlRegex } from '../src/features/thu-vien/constants';
import { attachEvidenceGuards, evidence } from './support/evidence';

async function loginViaUi(page: Page, username: string, password: string, loginUrl = '/login') {
  attachEvidenceGuards(page);
  await page.goto(loginUrl);
  await page.getByPlaceholder(/gv_toan/i).fill(username);
  await page.locator('input[type="password"]').fill(password);
  await page.locator('button[type="submit"]').click();
}

test.describe('PVH End-to-End Cross-Stack Journey (với hàm chụp evidence() chuẩn KH4)', () => {
  test('1. Trang chính / tải được, có nút Đăng nhập; chuyên mục Tin tức mở được', async ({ page }) => {
    attachEvidenceGuards(page);
    await page.goto('/');
    await expect(page.locator('.portal')).toBeVisible();

    const loginBtn = page.locator('.top-login');
    await expect(loginBtn).toBeVisible();
    await expect(loginBtn).toContainText('Đăng nhập · Cổng nội bộ');
    await expect(loginBtn).toHaveAttribute('href', '/login');
    await evidence(page, 'CT-01', 1, 'R-KH', 'trang-chu-chua-dang-nhap');

    await page.goto('/tin-tuc-su-kien/c/99750');
    await expect(page.locator('#browser-content')).toBeVisible();
    await expect(page.locator('#listing-title')).toContainText(/Tin tức/i);
    await expect(page.locator('#list-results .category-card, #list-results .news-row').first()).toBeVisible({
      timeout: 25000,
    });
    await evidence(page, 'CT-02', 2, 'R-KH', 'chuyen-muc-tin-tuc-su-kien');
  });

  test(`2. ${LIBRARY_BASE}/ → tra cứu → chi tiết sách → đọc sách (trang 2) → SGK đọc trang 2`, async ({ page }) => {
    attachEvidenceGuards(page);
    await page.goto(libraryPath('/'));
    await expect(page.locator('.tv-library')).toBeVisible();

    await page.getByRole('link', { name: 'Tra cứu trực tuyến' }).first().click();
    await expect(page).toHaveURL(libraryUrlRegex('tra-cuu-truc-tuyen'));

    const firstBookLink = page.locator('.tv-book-title a').first();
    await expect(firstBookLink).toBeVisible({ timeout: 25000 });
    await firstBookLink.click();

    await expect(page).toHaveURL(libraryUrlRegex('sach\\/\\d+'));
    await expect(page.locator('.tv-detail-title')).toBeVisible();

    await page.getByRole('link', { name: /Đọc trực tuyến/i }).click();
    await expect(page).toHaveURL(libraryUrlRegex('doc-sach\\/\\d+'));

    const readNext = page.locator('#read-next');
    await expect(readNext).toBeEnabled({ timeout: 30000 });
    await readNext.click();
    await expect(page.locator('#read-page')).toHaveValue('1');
    await expect(page.locator('#read-count')).toContainText(/2\s*\//);
    await evidence(page, 'TV-07', 1, 'R-KH', 'doc-sach-mo-trang-2');

    await page.goto(libraryPath('sach-giao-khoa'));
    const firstTextbook = page.locator('.textbook-card').first();
    await expect(firstTextbook).toBeVisible({ timeout: 25000 });
    await firstTextbook.click();

    await expect(page).toHaveURL(libraryUrlRegex('sach-giao-khoa\\/\\d+'));
    await page.getByRole('link', { name: 'Đọc sách', exact: true }).click();
    await expect(page).toHaveURL(libraryUrlRegex('sach-giao-khoa\\/\\d+\\/doc'));

    const textbookNext = page.locator('#textbook-next');
    await expect(textbookNext).toBeEnabled({ timeout: 30000 });
    await textbookNext.click();
    await expect(page.locator('#textbook-page')).toHaveValue('2');
    await evidence(page, 'TV-08', 2, 'R-KH', 'doc-sgk-trang-2');
  });

  test('3. Đăng nhập student từ nút trong thư viện → quay lại đúng trang thư viện, hiện tên → về / thấy "Xin chào" → vào /portal', async ({
    page,
  }) => {
    attachEvidenceGuards(page);
    const introPath = libraryPath('gioi-thieu');
    await page.goto(introPath);
    const libraryLoginLink = page.locator('.tv-nav-cta');
    await expect(libraryLoginLink).toContainText('Đăng nhập');
    await libraryLoginLink.click();

    await expect(page).toHaveURL(
      new RegExp(`\\/login\\?redirect=${encodeURIComponent(introPath).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`)
    );
    await page.getByPlaceholder(/gv_toan/i).fill('student');
    await page.locator('input[type="password"]').fill('Student@123');
    await page.locator('button[type="submit"]').click();

    await expect(page).toHaveURL(libraryUrlRegex('gioi-thieu'));
    await expect(page.locator('.tv-nav-cta')).toContainText(/student/i);
    await evidence(page, 'TK-06', 1, 'R-HS', 'quay-lai-thu-vien-sau-dang-nhap');

    await page.goto('/');
    const topLogin = page.locator('.top-login');
    await expect(topLogin).toContainText('Xin chào,', { timeout: 15000 });
    await expect(topLogin).toHaveAttribute('href', '/portal');
    await evidence(page, 'TH-12', 2, 'R-HS', 'trang-chinh-xin-chao-hoc-sinh');

    await topLogin.click();
    await expect(page).toHaveURL(/\/portal$/);
    await expect(page.locator('h1')).toContainText('Xin chào,');
  });

  test('4. Năm vai trò chính (principal, gv_chunhiem, student, guardian, thu_thu) hiển thị đúng menu và tab theo ma trận quyền', async ({
    browser,
  }) => {
    const cases: Array<{
      username: string;
      password: string;
      roleCode: string;
      mustSee: string[];
      mustNotSee: string[];
      extraCheck?: (page: Page) => Promise<void>;
    }> = [
      {
        username: 'principal',
        password: 'Principal@123',
        roleCode: 'R-HT',
        mustSee: [
          'Quản lý Người dùng & Quyền',
          'Phòng ban & Tổ chuyên môn',
          'Tổ chuyên môn & Sinh hoạt',
          'Hồ sơ học sinh',
          'Hồ sơ cán bộ',
          'Học vụ & Lớp học',
          'Thời khóa biểu',
          'Điểm danh & Chuyên cần',
          'Sổ điểm & Kế hoạch',
          'Học bạ & Tổng kết',
          'Báo cáo & Thống kê BGH',
        ],
        mustNotSee: [],
      },
      {
        username: 'gv_chunhiem',
        password: 'Teacher@123',
        roleCode: 'R-GVCN',
        mustSee: [
          'Tổ chuyên môn & Sinh hoạt',
          'Hồ sơ học sinh',
          'Hồ sơ cán bộ',
          'Học vụ & Lớp học',
          'Thời khóa biểu',
          'Điểm danh & Chuyên cần',
          'Sổ điểm & Kế hoạch',
          'Học bạ & Tổng kết',
          'Đoàn trường & Thi đua',
        ],
        mustNotSee: ['Quản lý Người dùng & Quyền', 'Báo cáo & Thống kê BGH', 'Hồ sơ một cửa & Góp ý'],
      },
      {
        username: 'student',
        password: 'Student@123',
        roleCode: 'R-HS',
        mustSee: [
          'Hồ sơ học sinh',
          'Thư viện & Mượn sách',
          'Học vụ & Lớp học',
          'Thời khóa biểu',
          'Điểm danh & Chuyên cần',
          'Sổ điểm & Kế hoạch',
          'Học bạ & Tổng kết',
        ],
        mustNotSee: [
          'Tổ chuyên môn & Sinh hoạt',
          'Báo cáo & Thống kê BGH',
          'Hồ sơ cán bộ',
          'Quản lý Người dùng & Quyền',
          'Biên tập & xuất bản',
        ],
        extraCheck: async page => {
          await page.goto('/portal/hoc-vu');
          await expect(page.getByRole('tab', { name: 'Học sinh', exact: true })).toBeVisible();
          await expect(page.getByRole('tab', { name: 'Lớp học', exact: true })).toHaveCount(0);
          await expect(page.getByRole('tab', { name: 'Phân công', exact: true })).toHaveCount(0);

          await page.goto('/portal/so-diem');
          await expect(page.getByRole('tab', { name: /Điểm của tôi|Điểm của bạn/i })).toBeVisible();
          await expect(page.getByRole('tab', { name: 'Báo giảng', exact: true })).toHaveCount(0);
          await expect(page.getByRole('tab', { name: 'Giáo án', exact: true })).toHaveCount(0);
          await expect(page.getByRole('tab', { name: 'Coi thi', exact: true })).toHaveCount(0);
        },
      },
      {
        username: 'guardian',
        password: 'Guardian@123',
        roleCode: 'R-PH',
        mustSee: [
          'Hồ sơ học sinh',
          'Thư viện & Mượn sách',
          'Học vụ & Lớp học',
          'Thời khóa biểu',
          'Điểm danh & Chuyên cần',
          'Sổ điểm & Kế hoạch',
          'Học bạ & Tổng kết',
        ],
        mustNotSee: [
          'Tổ chuyên môn & Sinh hoạt',
          'Báo cáo & Thống kê BGH',
          'Hồ sơ cán bộ',
          'Quản lý Người dùng & Quyền',
        ],
        extraCheck: async page => {
          await page.goto('/portal/hoc-vu');
          await expect(page.getByRole('tab', { name: 'Học sinh', exact: true })).toBeVisible();
          await expect(page.getByRole('tab', { name: 'Phụ huynh', exact: true })).toBeVisible();
          await expect(page.getByRole('tab', { name: 'Lớp học', exact: true })).toHaveCount(0);
          await expect(page.getByRole('tab', { name: 'Phân công', exact: true })).toHaveCount(0);

          await page.goto('/portal/so-diem');
          await expect(page.getByRole('tab', { name: /Điểm của tôi|Điểm của bạn/i })).toBeVisible();
          await expect(page.getByRole('tab', { name: 'Báo giảng', exact: true })).toHaveCount(0);
          await expect(page.getByRole('tab', { name: 'Giáo án', exact: true })).toHaveCount(0);
          await expect(page.getByRole('tab', { name: 'Coi thi', exact: true })).toHaveCount(0);
        },
      },
      {
        username: 'thu_thu',
        password: 'Staff@123',
        roleCode: 'R-THU',
        mustSee: ['Thư viện & Mượn sách', 'Trợ lý AI Nhà trường'],
        mustNotSee: [
          'Tổ chuyên môn & Sinh hoạt',
          'Học vụ & Lớp học',
          'Thời khóa biểu',
          'Điểm danh & Chuyên cần',
          'Sổ điểm & Kế hoạch',
          'Học bạ & Tổng kết',
          'Báo cáo & Thống kê BGH',
          'Hồ sơ học sinh',
          'Hồ sơ cán bộ',
        ],
      },
    ];

    let stepIndex = 1;
    for (const roleCase of cases) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      try {
        await loginViaUi(page, roleCase.username, roleCase.password);
        await expect(page).toHaveURL(/\/portal$/);
        const sider = page.locator('.desktop-sider');
        await expect(sider).toBeVisible();

        for (const label of roleCase.mustSee) {
          await expect(sider.getByText(label, { exact: true })).toBeVisible();
        }
        for (const hiddenLabel of roleCase.mustNotSee) {
          await expect(sider.getByText(hiddenLabel, { exact: true })).toHaveCount(0);
        }
        await evidence(page, 'PQ-01', stepIndex++, roleCase.roleCode, `menu-${roleCase.username}`);

        if (roleCase.extraCheck) {
          await roleCase.extraCheck(page);
        }
      } finally {
        await context.close();
      }
    }
  });

  test('5. Hồ sơ: HS chỉ mở được hồ sơ của mình; GVCN mở được HS lớp mình', async ({ browser }) => {
    const studentCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const studentPage = await studentCtx.newPage();
    try {
      await loginViaUi(studentPage, 'student', 'Student@123');
      await expect(studentPage).toHaveURL(/\/portal$/);

      await studentPage.goto('/portal/ho-so-hoc-sinh');
      const openOwnBtn = studentPage.getByRole('link', { name: /Xem hồ sơ|Mở hồ sơ/i }).first();
      await expect(openOwnBtn).toBeVisible();
      await openOwnBtn.click();

      await expect(studentPage).toHaveURL(/\/portal\/ho-so-hoc-sinh\/\d+/);
      await expect(studentPage.getByRole('tab', { name: /Lý lịch/i })).toBeVisible();
      await expect(studentPage.getByRole('tab', { name: /Liên lạc/i })).toBeVisible();
      await expect(studentPage.getByRole('tab', { name: /Gia đình/i })).toBeVisible();
      await expect(studentPage.getByRole('tab', { name: /Quá trình học/i })).toBeVisible();
      await expect(studentPage.getByText(/Bảo hiểm y tế \(Nhạy cảm\)|Thông tin chính sách/i)).toHaveCount(0);
      await evidence(studentPage, 'HS-01', 1, 'R-HS', 'hoc-sinh-xem-ho-so-chinh-minh');

      await studentPage.goto('/portal/ho-so-hoc-sinh/99999');
      await expect(studentPage.locator('.ant-alert-error')).toBeVisible();
    } finally {
      await studentCtx.close();
    }

    const gvcnCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const gvcnPage = await gvcnCtx.newPage();
    try {
      await loginViaUi(gvcnPage, 'gv_chunhiem', 'Teacher@123');
      await expect(gvcnPage).toHaveURL(/\/portal$/);

      await gvcnPage.goto('/portal/ho-so-hoc-sinh');
      const firstHomeroomStudent = gvcnPage.getByRole('link', { name: /Xem hồ sơ/i }).first();
      await expect(firstHomeroomStudent).toBeVisible();
      await firstHomeroomStudent.click();

      await expect(gvcnPage).toHaveURL(/\/portal\/ho-so-hoc-sinh\/\d+/);
      await expect(gvcnPage.getByRole('tab', { name: /Lý lịch/i })).toBeVisible();
      await expect(gvcnPage.getByRole('tab', { name: /Gia đình/i })).toBeVisible();
      await evidence(gvcnPage, 'HS-04', 2, 'R-GVCN', 'gvcn-xem-ho-so-hoc-sinh-lop-chu-nhiem');
    } finally {
      await gvcnCtx.close();
    }
  });
});
