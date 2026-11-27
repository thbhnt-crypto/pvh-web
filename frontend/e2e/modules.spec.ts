import { test, expect } from '@playwright/test';

// Exercise lazy module mounts and honest outage states. This suite never calls Java or an LLM.
const principal = { id: 2, username: 'principal', email: 'principal@demo.invalid', fullName: 'DEMO BGH', status: 'ACTIVE', mustChangePassword: false, grants: [{ roleId: 'principal', scopeType: 'GLOBAL', scopeId: '*' }], permissions: [] };
test.beforeEach(async ({ page }) => {
  await page.route('**/api/v1/**', route => route.fulfill({ status: 503, json: { detail: 'Dịch vụ kiểm thử đang ngừng hoạt động' } }));
  await page.route('**/api/v1/auth/csrf', route => route.fulfill({ json: { success: true, data: { token: 'fixture', headerName: 'X-XSRF-TOKEN' } } }));
  await page.route('**/api/v1/auth/me', route => route.fulfill({ json: { success: true, data: principal } }));
});

for (const [url, title] of [
  ['/portal/hoc-vu', 'Học vụ & Lớp học'],
  ['/portal/diem-danh', 'Điểm danh & Chuyên cần'],
  ['/portal/so-diem', 'Sổ điểm & Kế hoạch'],
  ['/portal/noi-dung', 'Biên tập & xuất bản'],
  ['/portal/thu-vien', 'Thư viện số & Mượn sách'],
  ['/portal/ho-so-hanh-chinh', 'Tiếp nhận hồ sơ & Góp ý'],
  ['/portal/bai-tap', 'Học trực tuyến & Quiz'],
  ['/portal/doan-truong', 'Đoàn trường · Thi đua · Bảng vàng'],
  ['/portal/bao-cao', 'Báo cáo & Giám sát'],
  ['/portal/thong-bao', 'Hộp thông báo cá nhân'],
  ['/portal/nghien-cuu-ai', 'Nghiên cứu định tuyến đa nhịp'],
]) {
  test(`${url} mounts and reports unavailable data (transport fixture)`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(url);
    const main = page.locator('main');
    await expect(main.getByText(title, { exact: true }).first()).toBeVisible();
    await expect(main.getByText('Dịch vụ kiểm thử đang ngừng hoạt động', { exact: true }).first()).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test('AI failure displays no invented answer or citations (transport fixture)', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/portal/tro-ly-ai');
  await page.getByLabel('Câu hỏi / yêu cầu', { exact: true }).fill('Quy trình mượn sách của trường?');
  await page.getByRole('button', { name: 'Gửi yêu cầu', exact: true }).click();
  await expect(page.getByText('AI chưa trả được câu trả lời', { exact: true })).toBeVisible();
  await expect(page.getByText('Có nguồn tham khảo', { exact: true })).not.toBeVisible();
  expect(errors).toEqual([]);
});
