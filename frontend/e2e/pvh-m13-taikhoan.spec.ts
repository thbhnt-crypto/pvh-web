import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { attachEvidenceGuards, evidence } from './support/evidence';
import { readXlsxWorkbook } from './xlsxTestUtils';

const BASE_URL = process.env.E2E_BASE_URL || 'http://127.0.0.1:5173';
const DEMO_PW = 'Demo@2026';
const SAMPLE_XLSX = path.resolve(
  process.cwd(),
  '..',
  'infra',
  'scripts',
  'seed-demo-school',
  'mau-nhap-hoc-sinh-gia-dinh.xlsx'
);

async function logoutIfNeeded(page: Page): Promise<void> {
  try {
    await page.evaluate(async () => {
      const m = document.cookie.match(/(^|;\s*)XSRF-TOKEN=([^;]*)/);
      const token = m ? decodeURIComponent(m[2]) : '';
      await fetch('/api/v1/auth/logout', {
        method: 'POST',
        credentials: 'include',
        headers: token ? { 'X-XSRF-TOKEN': token } : {},
      });
    });
  } catch {
    // ignore if page is not on app origin yet
  }
}

async function loginAs(page: Page, identifier: string, password = DEMO_PW): Promise<void> {
  await page.goto(`${BASE_URL}/login`, { waitUntil: 'domcontentloaded' });
  await logoutIfNeeded(page);
  await page.goto(`${BASE_URL}/login`, { waitUntil: 'domcontentloaded' });
  await page.getByPlaceholder(/DS-HS-0350|tên đăng nhập|gv_toan/i).fill(identifier);
  await page.getByPlaceholder(/Nhập mật khẩu/i).fill(password);
  await page.getByRole('button', { name: /Đăng nhập/i }).click();
  await expect(page).toHaveURL(/\/portal/, { timeout: 15000 });
}

test.describe.serial('M13 — Tài khoản Học sinh & Phụ huynh theo mô hình trường THPT thực tế', () => {
  test('TK-M13-01: Đăng nhập 1 ô bằng Mã HS, SĐT PH (cả có dấu cách), bí danh cũ & chống dò tài khoản', async ({
    page,
  }) => {
    attachEvidenceGuards(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${BASE_URL}/login`, { waitUntil: 'domcontentloaded' });

    await expect(page.getByText(/Mã học sinh \/ Số điện thoại \/ Tên đăng nhập/i)).toBeVisible();
    await expect(page.getByRole('link', { name: /Kích hoạt tài khoản lần đầu/i })).toBeVisible();
    await evidence(page, 'TK-M13-01', 1, 'R-KH', 'dang-nhap-mot-o-ma-hs-sdt-ph');

    // Chống dò tài khoản: sai mật khẩu, không tồn tại và chưa kích hoạt trả cùng 1 thông báo 401
    for (const badUser of ['DS-HS-999999', 'DS-HS-0835', 'DS-HS-0350']) {
      const resp = await page.evaluate(
        async ({ u }) => {
          await fetch('/api/v1/auth/csrf', { credentials: 'include' });
          const m = document.cookie.match(/(^|;\s*)XSRF-TOKEN=([^;]*)/);
          const csrf = m ? decodeURIComponent(m[2]) : '';
          const r = await fetch('/api/v1/auth/login', {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              ...(csrf ? { 'X-XSRF-TOKEN': csrf } : {}),
            },
            body: JSON.stringify({ username: u, password: 'SaiMatKhau@123' }),
          });
          return { status: r.status, body: await r.json() };
        },
        { u: badUser }
      );
      expect(resp.status).toBe(401);
      expect(resp.body.detail || resp.body.message).toContain(
        'Tên đăng nhập hoặc mật khẩu không chính xác'
      );
    }

    // 1. Đăng nhập học sinh bằng Mã HS (DS-HS-0350)
    await loginAs(page, 'DS-HS-0350', DEMO_PW);
    await expect(page.getByText(/DS-HS-0350/i).first()).toBeVisible({ timeout: 10000 });
    await evidence(page, 'TK-M13-01', 2, 'R-HS', 'hoc-sinh-dang-nhap-bang-ma-hs');

    // 2. Đăng nhập tương thích ngược bằng bí danh cũ (demo_school_student_0338)
    await loginAs(page, 'demo_school_student_0338', DEMO_PW);
    await expect(page).toHaveURL(/\/portal/);

    // 3. Đăng nhập phụ huynh bằng SĐT có khoảng trắng (0900 033 901 -> 0900033901)
    await loginAs(page, '0900 033 901', DEMO_PW);
    await expect(page.getByText(/Cổng theo dõi Con tôi/i)).toBeVisible({ timeout: 15000 });

    // 4. Trang kích hoạt tài khoản công khai đọc sẵn ?code=KH-M13S-0835 (chỉ đọc activation-info, không làm bẩn DB)
    await logoutIfNeeded(page);
    await page.goto(`${BASE_URL}/kich-hoat-tai-khoan?code=KH-M13S-0835`, {
      waitUntil: 'domcontentloaded',
    });
    await expect(page.getByRole('heading', { name: /Kích hoạt tài khoản lần đầu/i })).toBeVisible();
    await expect(page.getByText('DS-HS-0835')).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('Học sinh')).toBeVisible();
    await evidence(page, 'TK-M13-01', 3, 'R-KH', 'trang-kich-hoat-tai-khoan-lan-dau');

    await page.setViewportSize({ width: 390, height: 844 });
    await evidence(page, 'TK-M13-01', 4, 'R-KH', 'kich-hoat-tai-khoan-di-dong-390');
  });

  test('TK-M13-02: Cổng "Con tôi" phụ huynh 2 con (0900033901), chuyển đổi Chọn con, gửi & hủy đơn xin nghỉ, chặn 403 con người khác', async ({
    page,
  }) => {
    attachEvidenceGuards(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await loginAs(page, '0900033901', DEMO_PW);

    await page.goto(`${BASE_URL}/portal/con-toi`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByText(/2 con đã liên kết/i)).toBeVisible({ timeout: 15000 });
    await expect(page.locator('.ant-tag', { hasText: 'DS-HS-0339' }).first()).toBeVisible();
    await evidence(page, 'TK-M13-02', 1, 'R-PH', 'cong-con-toi-phu-huynh-2-con-12a1');

    // Chuyển sang con thứ 2 (DS-HS-0674 - lớp 10A1)
    const childSelect = page.locator('.ant-select').filter({ hasText: /DS-HS-0339/i }).first();
    await childSelect.click();
    await page.locator('.ant-select-item-option').filter({ hasText: /DS-HS-0674/i }).click();
    await expect(page.locator('.ant-tag', { hasText: 'DS-HS-0674' }).first()).toBeVisible({
      timeout: 10000,
    });
    await evidence(page, 'TK-M13-02', 2, 'R-PH', 'chuyen-chon-con-thu-2-lop-10a1');

    // Kiểm tra các tab điểm đã công bố & chuyên cần
    await page.getByRole('tab', { name: /Điểm đã công bố/i }).click();
    await expect(page.getByText(/Thông tư 22\/2021\/TT-BGDĐT/i)).toBeVisible();
    await page.getByRole('tab', { name: /Đơn xin nghỉ phép/i }).click();

    // Gửi đơn xin nghỉ phép rồi hủy ngay để không để rác DB
    const testReason = `[M13-E2E] Xin nghỉ khám sức khỏe kiểm thử ${Date.now()}`;
    await page.getByRole('button', { name: /Gửi đơn xin nghỉ học/i }).click();
    const modal = page.locator('.ant-modal-content').last();
    await expect(modal).toBeVisible();
    await modal.getByPlaceholder(/Em bị sốt/i).fill(testReason);
    await modal.getByRole('button', { name: /Gửi đơn cho GVCN/i }).click();
    await expect(page.getByText(testReason)).toBeVisible({ timeout: 10000 });
    await evidence(page, 'TK-M13-02', 3, 'R-PH', 'phu-huynh-gui-don-xin-nghi-cho-con');

    // Teardown ngay: Hủy đơn vừa gửi
    const row = page.locator('tr', { hasText: testReason });
    await row.getByRole('button', { name: /Hủy đơn/i }).click();
    await page.locator('.ant-popover').getByRole('button', { name: /Hủy đơn/i }).click();
    await expect(page.getByText(testReason)).toHaveCount(0, { timeout: 10000 });

    // Kiểm tra chặn 403 khi cố gọi API tổng hợp của học sinh không phải con mình
    const forbiddenStatus = await page.evaluate(async () => {
      const r = await fetch('/api/v1/guardians/children/999999/overview', {
        credentials: 'include',
      });
      return r.status;
    });
    expect([403, 404]).toContain(forbiddenStatus);

    // Kiểm tra di động 390px không tràn ngang
    await page.setViewportSize({ width: 390, height: 844 });
    await evidence(page, 'TK-M13-02', 4, 'R-PH', 'cong-con-toi-di-dong-390');
  });

  test('TK-M13-03: Tự đăng ký phụ huynh 2 bước OTP (bỏ ID học sinh nội bộ) & GVCN xác nhận liên kết + xuất bàn giao 0 mật khẩu', async ({
    page,
  }) => {
    attachEvidenceGuards(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${BASE_URL}/dang-ky-phu-huynh`, { waitUntil: 'domcontentloaded' });
    await logoutIfNeeded(page);
    await page.goto(`${BASE_URL}/dang-ky-phu-huynh`, { waitUntil: 'domcontentloaded' });

    await expect(page.getByText(/Đăng ký Tài khoản Phụ huynh bằng Số điện thoại/i)).toBeVisible();
    await expect(page.getByText(/ID học sinh/i)).toHaveCount(0);

    // Bước 1: Yêu cầu OTP mô phỏng (không tạo user mới -> 0 rác DB)
    await page.getByPlaceholder(/0900123456/i).fill('0900987654');
    await page.getByRole('button', { name: /Gửi mã OTP xác nhận/i }).click();
    await expect(page.getByText(/Mã OTP mô phỏng \(môi trường nội bộ\): \d{6}/i)).toBeVisible({
      timeout: 10000,
    });
    await expect(page.getByPlaceholder(/DS-HS-0350/i)).toBeVisible();
    await expect(page.getByText(/ID học sinh/i)).toHaveCount(0);
    await evidence(page, 'TK-M13-03', 1, 'R-KH', 'tu-dang-ky-phu-huynh-otp-mo-phong');

    // GVCN lớp 12A1 (demo_school_staff_0033) xem yêu cầu liên kết chờ duyệt & xuất bảng bàn giao
    await loginAs(page, 'demo_school_staff_0033', DEMO_PW);
    await page.goto(`${BASE_URL}/portal/tai-khoan-hs-ph`, { waitUntil: 'domcontentloaded' });
    await expect(
      page.getByRole('heading', { name: /Tài khoản Học sinh & Phụ huynh/i })
    ).toBeVisible({ timeout: 15000 });
    await expect(page.getByText(/Xác nhận liên kết Phụ huynh lớp chủ nhiệm/i).first()).toBeVisible();
    await evidence(page, 'TK-M13-03', 2, 'R-GVCN', 'gvcn-duyet-lien-ket-phu-huynh-lop-12a1');

    // GVCN kiểm tra sang tab Xuất bảng bàn giao tài khoản lớp (không mật khẩu)
    await page.getByRole('tab', { name: /Xuất bảng bàn giao tài khoản lớp/i }).click();
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Xuất bảng bàn giao GVCN/i }).click();
    const download = await downloadPromise;
    const dlPath = await download.path();
    expect(dlPath).toBeTruthy();
    const wb = readXlsxWorkbook(fs.readFileSync(dlPath!));
    expect(wb.sheets.length).toBeGreaterThanOrEqual(2);
    const allCells = wb.sheets.flatMap((s) => s.rows.flat()).join(' ');
    expect(allCells).not.toContain('Demo@2026');
    expect(allCells.toLowerCase()).not.toContain('password');

    // Kiểm tra trên AcademicPage tab Phụ huynh không còn "ID học sinh"
    await page.goto(`${BASE_URL}/portal/hoc-vu`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('tab', { name: 'Phụ huynh' }).click();
    await expect(page.getByText(/Xác nhận liên kết phụ huynh/i).first()).toBeVisible({
      timeout: 10000,
    });
    await expect(page.getByText(/ID học sinh/i)).toHaveCount(0);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE_URL}/portal/tai-khoan-hs-ph`, { waitUntil: 'domcontentloaded' });
    await evidence(page, 'TK-M13-03', 3, 'R-GVCN', 'gvcn-tai-khoan-di-dong-390');
  });

  test('TK-M13-04: Giáo vụ quản lý tài khoản HS/PH, lọc PH anh/chị em, xem trước Excel mẫu 17 cột & xuất bàn giao lớp 10A4', async ({
    page,
  }) => {
    attachEvidenceGuards(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await loginAs(page, 'demo_school_staff_0046', DEMO_PW);

    await page.goto(`${BASE_URL}/portal/tai-khoan-hs-ph`, { waitUntil: 'domcontentloaded' });
    await expect(
      page.getByText(/Danh sách tài khoản Học sinh \(đăng nhập bằng Mã HS\)/i)
    ).toBeVisible({ timeout: 15000 });

    // Tìm học sinh chưa kích hoạt DS-HS-0835
    const searchInput = page.getByPlaceholder(/Mã HS, họ tên, SĐT phụ huynh/i);
    await searchInput.fill('DS-HS-0835');
    await searchInput.press('Enter');
    await expect(page.getByText('DS-HS-0835').first()).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('Chưa kích hoạt').first()).toBeVisible();
    await evidence(page, 'TK-M13-04', 1, 'R-GVU', 'giao-vu-danh-sach-tai-khoan-hs-gia-dinh');

    // Tab Phụ huynh: lọc chỉ PH có >= 2 con (anh/chị em)
    await page.getByRole('tab', { name: /Tài khoản Phụ huynh & Liên kết/i }).click();
    await expect(
      page.getByText(/Danh sách tài khoản Phụ huynh \(đăng nhập bằng Số điện thoại\)/i)
    ).toBeVisible({ timeout: 10000 });
    await page.locator('.ant-switch').click();
    await expect(page.getByText('0900033901').first()).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/2 con/i).first()).toBeVisible();
    await evidence(page, 'TK-M13-04', 2, 'R-GVU', 'giao-vu-loc-phu-huynh-anh-chi-em');

    // Tab Nhập / Xuất Excel & Bàn giao GVCN
    await page.getByRole('tab', { name: /Nhập \/ Xuất Excel & Bàn giao GVCN/i }).click();
    await expect(page.getByText(/Mẫu Excel 17 cột/i)).toBeVisible({ timeout: 10000 });

    // 1. Tải file mẫu 17 cột và xác minh đúng 17 cột tiêu đề
    const tplDlPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Tải file Excel mẫu \(17 cột\)/i }).click();
    const tplDl = await tplDlPromise;
    const tplWb = readXlsxWorkbook(fs.readFileSync((await tplDl.path())!));
    const headerRow = tplWb.sheets[0]?.rows.find(
      (r) => r.some((c) => /Mã học sinh/i.test(c)) && r.some((c) => /Họ tên cha/i.test(c))
    );
    expect(headerRow).toBeTruthy();
    expect(headerRow!.filter((c) => c.trim().length > 0).length).toBe(17);

    // 2. Xem trước file mẫu 40 dòng (có dòng lỗi & 1 cặp anh/chị em — chỉ preview, 0 ghi DB!)
    expect(fs.existsSync(SAMPLE_XLSX), `Thiếu tệp mẫu ${SAMPLE_XLSX}`).toBe(true);
    await page.locator('input[type="file"]').setInputFiles(SAMPLE_XLSX);
    await page.getByRole('button', { name: /Xem trước & Kiểm tra lỗi/i }).click();
    await expect(page.getByText(/Nhóm anh\/chị em/i)).toBeVisible({ timeout: 15000 });
    await expect(page.getByText(/Có lỗi/i).first()).toBeVisible();
    await evidence(page, 'TK-M13-04', 3, 'R-GVU', 'giao-vu-xem-truoc-nhap-excel-17-cot');

    // 3. Xuất bảng bàn giao GVCN cho lớp 10A4 -> kiểm tra có mã KH-... và 0 mật khẩu
    const classSelect = page.locator('.ant-select[aria-label="Lớp học Excel"]');
    await classSelect.click();
    await page.locator('.ant-select-item-option').filter({ hasText: /10A4/i }).first().click();
    const handoverPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Xuất bảng bàn giao GVCN/i }).click();
    const handoverDl = await handoverPromise;
    const handoverWb = readXlsxWorkbook(fs.readFileSync((await handoverDl.path())!));
    const handoverText = handoverWb.sheets.flatMap((s) => s.rows.flat()).join(' ');
    expect(handoverText).toContain('DS-HS-0835');
    expect(handoverText).toContain('KH-');
    expect(handoverText).not.toContain('Demo@2026');

    await page.setViewportSize({ width: 390, height: 844 });
    await evidence(page, 'TK-M13-04', 4, 'R-GVU', 'giao-vu-excel-di-dong-390');
  });
});
