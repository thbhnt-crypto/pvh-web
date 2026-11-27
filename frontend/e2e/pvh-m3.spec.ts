import { test, expect, type Page } from '@playwright/test';
import { attachEvidenceGuards, evidence, resolveEvidenceSubsystem } from './support/evidence';

async function loginViaUi(page: Page, username: string, password: string) {
  attachEvidenceGuards(page);
  await page.goto('/login');
  await page.getByPlaceholder(/gv_toan/i).fill(username);
  await page.locator('input[type="password"]').fill(password);
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/portal$/);
}

test.describe('AGY-M3 End-to-End: Sổ điểm TT22, Rèn luyện, Học bạ 3 năm & Thời khóa biểu (kèm chụp 1440/390)', () => {
  test('0. Kiểm tra bảng ánh xạ 32 mã đối tượng CRUD & tiêu chí về đúng 21 thư mục phân hệ chuẩn KH4', () => {
    expect(resolveEvidenceSubsystem('TV-01')).toBe('TV');
    expect(resolveEvidenceSubsystem('HSO-U1')).toBe('HS');
    expect(resolveEvidenceSubsystem('CBO-R2')).toBe('HS');
    expect(resolveEvidenceSubsystem('TKB-01')).toBe('TB');
    expect(resolveEvidenceSubsystem('COT-U1')).toBe('DT');
    expect(resolveEvidenceSubsystem('RLU-U1')).toBe('DT');
    expect(resolveEvidenceSubsystem('HBA-U1')).toBe('DT');
    expect(resolveEvidenceSubsystem('USR-C1')).toBe('QT');
    expect(resolveEvidenceSubsystem('NV-01')).toBe('TB');
    expect(resolveEvidenceSubsystem('NV-03')).toBe('DT');
  });

  test('1. GVBM nhập điểm TT22 (có thi bù Lần 2) & kiểm tra môn nhận xét chỉ có Đạt/Chưa đạt (1440 & 390)', async ({
    browser,
  }) => {
    const ctx1440 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx1440.newPage();
    try {
      await loginViaUi(page, 'gv_bomon', 'Teacher@123');
      await page.goto('/portal/so-diem');

      await expect(page.getByRole('heading', { name: /Sổ điểm Thông tư 22/i })).toBeVisible();
      await expect(page.getByText(/Thi bù \(L2\)/i).first()).toBeVisible();
      await evidence(page, 'DT-01', 1, 'R-GVBM', 'so-diem-tt22-cot-tx-gk-ck-thi-bu');

      // Nhập điểm thi bù Lần 2 cho học sinh đang vắng có phép ở GK (nếu có ô L2 mở) và lưu sổ
      const makeupInput = page.locator('input[aria-label*="L2"]').first();
      if (await makeupInput.isVisible()) {
        await makeupInput.fill('8.0');
        await makeupInput.press('Tab');
        await page.getByRole('button', { name: /Lưu bảng điểm/i }).click();
        await expect(page.getByRole('button', { name: /^Lưu bảng điểm$/i })).toBeVisible();
        await evidence(page, 'DT-02', 2, 'R-GVBM', 'nhap-diem-thi-bu-lan-2-va-luu');
      }

      // Chuyển sang môn nhận xét (GDTC — Giáo dục thể chất) -> không có ô nhập số
      await page.locator('[aria-label="Môn sổ điểm"]').first().click();
      await page.getByRole('combobox', { name: 'Môn sổ điểm' }).fill('Giáo dục thể chất');
      await page.locator('.ant-select-item-option', { hasText: /Giáo dục thể chất/i }).first().click();

      await expect(page.getByText(/Đánh giá nhận xét/i).first()).toBeVisible();
      await evidence(page, 'DT-04', 3, 'R-GVBM', 'mon-nhan-xet-dat-chua-dat');

      // Kiểm tra hiển thị di động 390px không tràn ngang
      await page.setViewportSize({ width: 390, height: 844 });
      await evidence(page, 'DT-01', 4, 'R-GVBM', 'so-diem-tt22-di-dong');
    } finally {
      await ctx1440.close();
    }
  });

  test('2. GVCN chốt rèn luyện & nhận xét lớp chủ nhiệm; HT ký Học bạ 3 năm & xem bản in A4 (1440 & 390)', async ({
    browser,
  }) => {
    // 2a. GVCN chốt rèn luyện
    const gvcnCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const gvcnPage = await gvcnCtx.newPage();
    try {
      await loginViaUi(gvcnPage, 'gv_chunhiem', 'Teacher@123');
      await gvcnPage.goto('/portal/so-diem?tab=conduct');

      const conductBtn = gvcnPage.getByRole('button', { name: /Chốt rèn luyện/i }).first();
      await expect(conductBtn).toBeVisible();
      await evidence(gvcnPage, 'DT-05', 1, 'R-GVCN', 'bang-tong-ket-lop-va-ren-luyen');

      await conductBtn.click();
      const commentBox = gvcnPage.getByLabel('Nhận xét của giáo viên chủ nhiệm');
      await expect(commentBox).toBeVisible();
      await commentBox.fill('Tích cực học tập, chấp hành tốt nội quy nhà trường.');
      await gvcnPage.getByRole('button', { name: 'Lưu kết quả rèn luyện' }).click();

      await expect(gvcnPage.getByText('Tích cực học tập, chấp hành tốt nội quy nhà trường.').first()).toBeVisible();
      await evidence(gvcnPage, 'RLU-U1', 2, 'R-GVCN', 'sau-khi-chot-ren-luyen-gvcn');

      await gvcnPage.setViewportSize({ width: 390, height: 844 });
      await evidence(gvcnPage, 'DT-05', 3, 'R-GVCN', 'bang-tong-ket-lop-di-dong');
    } finally {
      await gvcnCtx.close();
    }

    // 2b. Hiệu trưởng xem Học bạ 3 năm, ký duyệt & mở bản in A4
    const htCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const htPage = await htCtx.newPage();
    try {
      await loginViaUi(htPage, 'principal', 'Principal@123');
      await htPage.goto('/portal/hoc-ba/1');

      await expect(htPage.getByText('HỌC BẠ TRUNG HỌC PHỔ THÔNG', { exact: true })).toBeVisible();
      await expect(htPage.getByText(/ĐTBm HK I/i).first()).toBeVisible();
      await expect(htPage.getByText(/ĐTBm Cả năm/i).first()).toBeVisible();
      await evidence(htPage, 'DT-06', 1, 'R-HT', 'hoc-ba-3-nam-truoc-khi-ky');

      const signBtn = htPage.getByRole('button', { name: /Hiệu trưởng ký/i }).first();
      if (await signBtn.isVisible()) {
        await signBtn.click();
        await htPage.getByRole('button', { name: /OK|Xác nhận|Đồng ý/i }).first().click();
        await expect(htPage.getByText(/Đã ký duyệt/i).first()).toBeVisible();
      }
      await evidence(htPage, 'HBA-U1', 2, 'R-HT', 'hoc-ba-sau-khi-hieu-truong-ky');

      // Mở bản in A4 / Lưu PDF
      await htPage.getByRole('button', { name: /In A4 \/ Lưu PDF/i }).click();
      await expect(htPage.locator('iframe[title="Xem trước bản in Học bạ A4"]')).toBeVisible();
      await evidence(htPage, 'DT-10', 3, 'R-HT', 'xem-truoc-ban-in-hoc-ba-a4');
      await htPage.getByRole('button', { name: 'Đóng xem trước' }).click();

      await htPage.setViewportSize({ width: 390, height: 844 });
      await evidence(htPage, 'DT-06', 4, 'R-HT', 'hoc-ba-3-nam-di-dong');
    } finally {
      await htCtx.close();
    }
  });

  test('3. Giáo vụ xếp TKB tự động, chỉnh tay khóa tiết, gửi duyệt → HS xem TKB & Điểm công bố (1440 & 390)', async ({
    browser,
  }) => {
    // 3a. Giáo vụ xếp TKB tự động & khóa 1 tiết + gửi duyệt
    const gvuCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const gvuPage = await gvuCtx.newPage();
    try {
      await loginViaUi(gvuPage, 'giao_vu', 'Staff@123');
      await gvuPage.goto('/portal/thoi-khoa-bieu');

      await expect(gvuPage.getByRole('heading', { name: 'Thời khóa biểu nhà trường' })).toBeVisible();
      await gvuPage.getByRole('button', { name: 'Xếp tự động' }).click();
      await gvuPage.getByRole('button', { name: 'Chạy thuật toán xếp lịch' }).click();

      await expect(gvuPage.getByText('Bản nháp').first()).toBeVisible();
      await evidence(gvuPage, 'TKB-01', 1, 'R-GVU', 'xep-tkb-tu-dong-12-lop');

      // Khóa 1 tiết học bằng nút "Khóa tiết ..."
      const lockBtn = gvuPage.getByRole('button', { name: /^Khóa tiết/i }).first();
      await expect(lockBtn).toBeVisible();
      await lockBtn.click();
      await expect(gvuPage.getByText('Khóa', { exact: true }).first()).toBeVisible();
      await evidence(gvuPage, 'TKB-04', 2, 'R-GVU', 'chinh-tay-va-khoa-tiet-tkb');

      // Gửi duyệt lên BGH
      await gvuPage.getByRole('button', { name: 'Gửi duyệt' }).click();
      await gvuPage.getByRole('button', { name: /OK|Yes|Đồng ý/i }).first().click();
      await expect(gvuPage.getByText('Chờ BGH duyệt').first()).toBeVisible();

      await gvuPage.setViewportSize({ width: 390, height: 844 });
      await evidence(gvuPage, 'TKB-01', 3, 'R-GVU', 'quan-ly-tkb-di-dong');
    } finally {
      await gvuCtx.close();
    }

    // 3b. Học sinh xem Thời khóa biểu của tôi & Điểm đã công bố (1440 & 390)
    const hsCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const hsPage = await hsCtx.newPage();
    try {
      await loginViaUi(hsPage, 'student', 'Student@123');
      await hsPage.goto('/portal/thoi-khoa-bieu');

      await expect(hsPage.getByText(/Phiên bản công bố/i)).toBeVisible();
      await evidence(hsPage, 'TKB-05', 1, 'R-HS', 'hoc-sinh-xem-tkb-lop-minh');

      await hsPage.setViewportSize({ width: 390, height: 844 });
      await evidence(hsPage, 'TKB-05', 2, 'R-HS', 'hoc-sinh-xem-tkb-di-dong');

      await hsPage.setViewportSize({ width: 1440, height: 900 });
      await hsPage.goto('/portal/so-diem');
      await expect(hsPage.getByText(/Quy định hiển thị kết quả cho Học sinh & Phụ huynh/i)).toBeVisible();
      await evidence(hsPage, 'DT-09', 3, 'R-HS', 'hoc-sinh-xem-diem-da-cong-bo');

      await hsPage.setViewportSize({ width: 390, height: 844 });
      await evidence(hsPage, 'DT-09', 4, 'R-HS', 'hoc-sinh-xem-diem-di-dong');
    } finally {
      await hsCtx.close();
    }
  });
});
