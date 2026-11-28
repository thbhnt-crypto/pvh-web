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

async function selectAntOption(page: Page, ariaLabel: string, optionText: string | RegExp) {
  await page.locator(`[aria-label="${ariaLabel}"]`).first().click();
  const combo = page.getByRole('combobox', { name: ariaLabel }).first();
  const searchStr =
    typeof optionText === 'string'
      ? optionText
      : optionText.source.replace(/[\^$\\.*+?()[\]{}|]/g, '');
  if (searchStr) {
    await combo.fill(searchStr);
  }
  await page
    .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')
    .filter({ hasText: optionText })
    .first()
    .click();
}

test.describe('AGY-M4 Phần A — Kiểm thử E2E Sổ điểm TT22, Rèn luyện, Học bạ 3 năm & TKB trên DB thật 3 năm', () => {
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
    expect(resolveEvidenceSubsystem('NV-05')).toBe('TV');
    expect(resolveEvidenceSubsystem('NV-06')).toBe('TC');
  });

  test('1. GVBM nhập điểm TT22 có thi bù L2, đối chiếu TBm backend, khóa → sửa điểm → duyệt & kiểm môn nhận xét', async ({
    browser,
  }) => {
    test.setTimeout(150000);

    // Đảm bảo sổ Toán lớp DEMO-12A1 đang mở (idempotent nếu chạy lại nhiều lần)
    const prepCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const prepPage = await prepCtx.newPage();
    try {
      await loginViaUi(prepPage, 'giao_vu', 'Staff@123');
      await prepPage.goto('/portal/so-diem');
      await selectAntOption(prepPage, 'Lớp sổ điểm', 'DEMO-12A1');
      await selectAntOption(prepPage, 'Môn sổ điểm', 'Toán');
      await expect(prepPage.getByText(/105 tiết\/năm → 4 cột ĐĐGtx/i)).toBeVisible();

      const reopenBtn = prepPage.getByRole('button', { name: /Mở khóa sổ/i });
      if (await reopenBtn.isVisible()) {
        await reopenBtn.click();
        await prepPage.getByPlaceholder(/ghi rõ lý do|nhập lý do/i).or(prepPage.locator('.ant-modal textarea')).first().fill('Mở khóa phục vụ kiểm thử tự động');
        await prepPage.getByRole('button', { name: 'Xác nhận mở khóa' }).click();
        await expect(prepPage.getByText(/Đang mở nhập điểm/i).first()).toBeVisible();
      }
    } finally {
      await prepCtx.close();
    }

    // 1a. GVBM mở sổ Toán DEMO-12A1 (tự chọn đúng lớp phân công), nhập TX1..TX4 + GK thi bù L2 + CK L1
    const gvbmCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const gvbmPage = await gvbmCtx.newPage();
    try {
      await loginViaUi(gvbmPage, 'gv_bomon', 'Teacher@123');
      await gvbmPage.goto('/portal/so-diem');

      await expect(gvbmPage.getByRole('heading', { name: /Sổ điểm Thông tư 22/i })).toBeVisible();
      // Kiểm nghiệp vụ số cột TX theo số tiết: Toán 105 tiết/năm -> đúng 4 cột ĐĐGtx
      await expect(gvbmPage.getByText(/105 tiết\/năm → 4 cột ĐĐGtx/i)).toBeVisible();

      const initBtn = gvbmPage.getByRole('button', { name: /Khởi tạo sổ điểm TT22/i });
      if (await initBtn.isVisible()) {
        await initBtn.click();
      }

      await expect(gvbmPage.getByText(/Thi bù \(L2\)/i).first()).toBeVisible();
      await evidence(gvbmPage, 'DT-01', 1, 'R-GVBM', 'so-diem-tt22-4-cot-tx-theo-105-tiet');

      // Nhập điểm cho DEMO-HS-001: TX1=8, TX2=8, TX3=9, TX4=7; GK L1 Vắng có phép -> GK L2=8.5; CK L1=9.0
      // ĐTBmHK = (8 + 8 + 9 + 7 + 2*8.5 + 3*9.0) / 9 = 76 / 9 = 8.4
      const fillCell = async (labelRegex: RegExp, val: string) => {
        const input = gvbmPage.getByRole('spinbutton', { name: labelRegex }).first();
        await input.fill(val);
        await input.press('Tab');
      };

      await fillCell(/TX1.*L1 DEMO-HS-001/i, '8');
      await fillCell(/TX2.*L1 DEMO-HS-001/i, '8');
      await fillCell(/TX3.*L1 DEMO-HS-001/i, '9');
      await fillCell(/TX4.*L1 DEMO-HS-001/i, '7');
      const cdSpin = gvbmPage.getByRole('spinbutton', { name: /CĐ.*L1 DEMO-HS-001/i });
      if ((await cdSpin.count()) > 0) {
        await cdSpin.first().fill('8');
        await cdSpin.first().press('Tab');
      }

      // Đánh dấu GK L1 Vắng có phép để mở ô Thi bù L2
      const gkAbsBtn = gvbmPage.getByRole('button', { name: /Đánh dấu vắng.*Giữa kỳ.*DEMO-HS-001/i }).first();
      await gkAbsBtn.click();
      await gvbmPage.locator('[aria-label="Trạng thái vắng Giữa kỳ DEMO-HS-001"]').first().click();
      await gvbmPage
        .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')
        .filter({ hasText: /Vắng có phép/i })
        .first()
        .click();
      await gvbmPage.keyboard.press('Escape');

      // Nhập điểm Thi bù L2 = 8.5 và Cuối kỳ L1 = 9.0
      await fillCell(/Giữa kỳ.*L2 DEMO-HS-001/i, '8.5');
      await fillCell(/Cuối kỳ.*L1 DEMO-HS-001/i, '9');

      await gvbmPage.getByRole('button', { name: /Lưu bảng điểm/i }).click();
      await expect(gvbmPage.getByRole('button', { name: /^Lưu bảng điểm$/i })).toBeVisible();

      // Tải lại từ backend thật để xác minh ĐTBmHK do Java tính khớp chính xác 8.4
      await gvbmPage.reload();
      const hsRow = gvbmPage.locator('tr', { hasText: 'DEMO-HS-001' });
      await expect(hsRow).toContainText('8.4');
      await evidence(gvbmPage, 'DT-02', 2, 'R-GVBM', 'nhap-diem-thi-bu-lan-2-khop-tbm-8-4');

      // 1b. Khi sổ Toán đang OPEN (chưa công bố), Học sinh DEMO-HS-001 KHÔNG thấy điểm 8.4 (DT-09)
      const hsCheckCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const hsCheckPage = await hsCheckCtx.newPage();
      try {
        await loginViaUi(hsCheckPage, 'student', 'Student@123');
        await hsCheckPage.goto('/portal/so-diem');
        const studentToanRow = hsCheckPage.locator('tr', { hasText: 'Toán' }).first();
        await expect(studentToanRow).toContainText('Chưa công bố');
        await expect(studentToanRow).not.toContainText('8.4');
      } finally {
        await hsCheckCtx.close();
      }

      // 1c. Giáo vụ thử khóa sổ DEMO-12A1 khi còn HS chưa đủ điểm -> hệ thống chặn đúng quy tắc TT22;
      // đồng thời kiểm danh mục môn không còn "Chuyên đề học tập" riêng, rồi mở khóa -> khóa lại sổ 11A1 (2025–2026 đã đủ điểm 42 HS)
      const lockCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const lockPage = await lockCtx.newPage();
      try {
        await loginViaUi(lockPage, 'giao_vu', 'Staff@123');
        await lockPage.goto('/portal/so-diem?tab=book');
        await selectAntOption(lockPage, 'Lớp sổ điểm', 'DEMO-12A1');

        // Xác minh không còn môn riêng "Chuyên đề học tập" trong bộ chọn sổ điểm
        await lockPage.locator('[aria-label="Môn sổ điểm"]').first().click();
        await expect(
          lockPage
            .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')
            .filter({ hasText: /Chuyên đề học tập/i })
        ).toHaveCount(0);
        await lockPage.keyboard.press('Escape');

        await selectAntOption(lockPage, 'Môn sổ điểm', 'Toán');
        await lockPage.getByRole('button', { name: 'Khóa sổ' }).click();
        await lockPage.getByRole('button', { name: /OK|Đồng ý|Xác nhận/i }).first().click();
        await expect(lockPage.getByText(/còn học sinh thiếu điểm/i)).toBeVisible();

        // Chuyển sang năm 2025–2026 lớp 11A1 (đủ điểm toàn lớp): Mở khóa -> Khóa sổ
        await selectAntOption(lockPage, 'Năm học sổ điểm', /2025–2026/);
        await selectAntOption(lockPage, 'Lớp sổ điểm', '11A1');
        await selectAntOption(lockPage, 'Môn sổ điểm', 'Toán');
        const reopen11A1 = lockPage.getByRole('button', { name: /Mở khóa sổ/i });
        if (await reopen11A1.isVisible()) {
          await reopen11A1.click();
          await lockPage.locator('.ant-modal textarea').fill('Mở khóa kiểm tra quy trình khóa sổ');
          await lockPage.getByRole('button', { name: 'Xác nhận mở khóa' }).click();
          await expect(lockPage.getByText(/Đang mở nhập điểm/i).first()).toBeVisible();
        }
        await lockPage.getByRole('button', { name: 'Khóa sổ' }).click();
        await lockPage.getByRole('button', { name: /OK|Đồng ý|Xác nhận/i }).first().click();
        await expect(lockPage.getByText(/Đã khóa sổ/i).first()).toBeVisible();
      } finally {
        await lockCtx.close();
      }

      await gvbmPage.setViewportSize({ width: 390, height: 844 });
      await evidence(gvbmPage, 'DT-01', 3, 'R-GVBM', 'so-diem-tt22-di-dong');
    } finally {
      await gvbmCtx.close();
    }

    // 1d. GVBM dạy Toán 11A1 năm 2025–2026 (demo_school_staff_0006) gửi yêu cầu sửa điểm sau khóa cho DS-HS-0337
    const t11Ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const t11Page = await t11Ctx.newPage();
    try {
      await loginViaUi(t11Page, 'demo_school_staff_0006', 'Demo@2026');
      await t11Page.goto('/portal/so-diem?tab=book');
      await selectAntOption(t11Page, 'Năm học sổ điểm', /2025–2026/);
      await selectAntOption(t11Page, 'Lớp sổ điểm', '11A1');
      await selectAntOption(t11Page, 'Môn sổ điểm', 'Toán');

      await t11Page.getByRole('button', { name: /Đề xuất sửa TX1.*L1 DS-HS-0337/i }).first().click();
      const spin = t11Page.locator('.ant-modal').getByRole('spinbutton').first();
      const curVal = Number((await spin.inputValue()) || '8');
      const nextVal = curVal >= 9.5 ? '8.5' : (curVal + 0.5).toFixed(1);
      await spin.fill(nextVal);
      await t11Page.locator('.ant-modal textarea').fill('Chấm phúc khảo bài kiểm tra TX1 lớp 11A1');
      await t11Page.getByRole('button', { name: /Gửi yêu cầu|Xác nhận/i }).last().click();
      await expect(t11Page.locator('.ant-modal')).toBeHidden();
    } finally {
      await t11Ctx.close();
    }

    // 1e. Giáo vụ phê duyệt sửa điểm, công bố điểm 11A1 (2025–2026) & kiểm tra môn nhận xét GDTC
    const gvuCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const gvuPage = await gvuCtx.newPage();
    try {
      await loginViaUi(gvuPage, 'giao_vu', 'Staff@123');
      await gvuPage.goto('/portal/so-diem?tab=changes');

      const approveBtn = gvuPage
        .locator('tr', { hasText: /Đỗ Đức Bảo|DS-HS-0337/i })
        .getByRole('button', { name: 'Duyệt' })
        .first();
      await expect(approveBtn).toBeVisible();
      await approveBtn.click();
      await gvuPage.locator('.ant-modal textarea').fill('Đồng ý điều chỉnh theo biên bản chấm lại');
      await gvuPage.getByRole('button', { name: 'Xác nhận quyết định' }).click();
      await expect(gvuPage.locator('.ant-modal')).toBeHidden();

      await gvuPage.goto('/portal/so-diem?tab=book');
      await selectAntOption(gvuPage, 'Năm học sổ điểm', /2025–2026/);
      await selectAntOption(gvuPage, 'Lớp sổ điểm', '11A1');
      await selectAntOption(gvuPage, 'Môn sổ điểm', 'Toán');

      const pubBtn = gvuPage.getByRole('button', { name: 'Công bố điểm' });
      if (await pubBtn.isVisible()) {
        await pubBtn.click();
        await gvuPage.getByRole('button', { name: /OK|Đồng ý|Xác nhận/i }).first().click();
        await expect(gvuPage.getByText(/Đã công bố/i).first()).toBeVisible();
      }
      await evidence(gvuPage, 'COT-U1', 4, 'R-GVU', 'duyet-sua-diem-sau-khoa-va-cong-bo');

      // Kiểm môn nhận xét Giáo dục thể chất (THE_DUC) ở năm hiện hành lớp 10A1 -> chỉ có Đạt/Chưa đạt, 0 spinbutton
      await selectAntOption(gvuPage, 'Năm học sổ điểm', /2026–2027/);
      await selectAntOption(gvuPage, 'Lớp sổ điểm', '10A1');
      await selectAntOption(gvuPage, 'Môn sổ điểm', /Giáo dục thể chất/i);
      await expect(gvuPage.getByText(/Đánh giá nhận xét/i).first()).toBeVisible();
      await expect(gvuPage.locator('table').getByRole('spinbutton')).toHaveCount(0);
      await evidence(gvuPage, 'DT-04', 5, 'R-GVU', 'mon-nhan-xet-gdtc-khong-nhap-so');
    } finally {
      await gvuCtx.close();
    }
  });

  test('2. GVCN chốt rèn luyện; HT xem Học bạ 3 năm thật, sửa điểm sau ký → NEEDS_RESIGN → ký lại & kiểm lỗi 404 trung thực', async ({
    browser,
  }) => {
    test.setTimeout(150000);

    // 2a. GVCN chốt rèn luyện lớp chủ nhiệm DEMO-12A1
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
      await commentBox.fill('Chăm ngoan, tích cực học tập và chấp hành tốt nội quy nhà trường.');
      await gvcnPage.getByRole('button', { name: 'Lưu kết quả rèn luyện' }).click();

      await expect(
        gvcnPage
          .getByText('Chăm ngoan, tích cực học tập và chấp hành tốt nội quy nhà trường.')
          .first()
      ).toBeVisible();
      await evidence(gvcnPage, 'RLU-U1', 2, 'R-GVCN', 'sau-khi-chot-ren-luyen-gvcn');

      await gvcnPage.setViewportSize({ width: 390, height: 844 });
      await evidence(gvcnPage, 'DT-05', 3, 'R-GVCN', 'bang-tong-ket-lop-di-dong');
    } finally {
      await gvcnCtx.close();
    }

    // 2b. Tra cứu động studentId của DS-HS-0337 và đảm bảo Học bạ năm 2025–2026 đang SIGNED trước khi sửa điểm sau khóa
    let hs0337Id = 1842;
    const preSignCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const preSignPage = await preSignCtx.newPage();
    try {
      await loginViaUi(preSignPage, 'principal', 'Principal@123');
      const foundId = await preSignPage.evaluate(async () => {
        const r = await fetch('/api/v1/profiles/students?q=DS-HS-0337&size=10', {
          credentials: 'same-origin',
        });
        const j = await r.json().catch(() => null);
        const items = j?.data?.items ?? j?.data ?? [];
        const match = Array.isArray(items)
          ? items.find((s: { studentCode?: string }) => s.studentCode === 'DS-HS-0337') ?? items[0]
          : null;
        return match?.id ?? null;
      });
      if (foundId) {
        hs0337Id = Number(foundId);
      }
      await preSignPage.goto(`/portal/hoc-ba/${hs0337Id}`);
      await preSignPage.getByRole('tab', { name: /Lớp 11A1/i }).click();
      const signBtn = preSignPage
        .getByRole('button', { name: /Hiệu trưởng ký (duyệt|lại) Học bạ/i })
        .first();
      if (await signBtn.isVisible()) {
        await signBtn.click();
        await preSignPage.getByRole('button', { name: /OK|Xác nhận|Đồng ý/i }).first().click();
        await expect(
          preSignPage.getByRole('button', { name: /Hiệu trưởng ký (duyệt|lại) Học bạ/i })
        ).toHaveCount(0);
      }
    } finally {
      await preSignCtx.close();
    }

    // Giáo viên dạy Toán 11A1 (năm 2025–2026 đã SIGNED) gửi sửa điểm cho DS-HS-0337 (id=1842) -> Giáo vụ duyệt -> kích hoạt NEEDS_RESIGN
    const t57Ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const t57Page = await t57Ctx.newPage();
    try {
      await loginViaUi(t57Page, 'demo_school_staff_0006', 'Demo@2026');
      await t57Page.goto('/portal/so-diem');
      await selectAntOption(t57Page, 'Năm học sổ điểm', /2025–2026/);
      await selectAntOption(t57Page, 'Lớp sổ điểm', '11A1');
      await selectAntOption(t57Page, 'Môn sổ điểm', 'Toán');

      const editBtn = t57Page.getByRole('button', { name: /Đề xuất sửa TX1.*L1 DS-HS-0337/i }).first();
      await expect(editBtn).toBeVisible();
      await editBtn.click();

      const spin = t57Page.locator('.ant-modal').getByRole('spinbutton').first();
      const currentVal = Number((await spin.inputValue()) || '8');
      const nextVal = currentVal >= 9.5 ? '8.5' : (currentVal + 0.5).toFixed(1);
      await spin.fill(nextVal);
      await t57Page.locator('.ant-modal textarea').fill('Bổ sung kết quả chấm phúc khảo cấp trường');
      await t57Page.getByRole('button', { name: /Gửi yêu cầu|Xác nhận/i }).last().click();
      await expect(t57Page.locator('.ant-modal')).toBeHidden();
    } finally {
      await t57Ctx.close();
    }

    const gvuApproveCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const gvuApprovePage = await gvuApproveCtx.newPage();
    try {
      await loginViaUi(gvuApprovePage, 'giao_vu', 'Staff@123');
      await gvuApprovePage.goto('/portal/so-diem?tab=changes');
      const approveRowBtn = gvuApprovePage
        .locator('tr', { hasText: /Đỗ Đức Bảo|DS-HS-0337/i })
        .getByRole('button', { name: 'Duyệt' })
        .first();
      await expect(approveRowBtn).toBeVisible();
      await approveRowBtn.click();
      await gvuApprovePage.locator('.ant-modal textarea').fill('Duyệt cập nhật điểm vào học bạ');
      await gvuApprovePage.getByRole('button', { name: 'Xác nhận quyết định' }).click();
      await expect(gvuApprovePage.locator('.ant-modal')).toBeHidden();
    } finally {
      await gvuApproveCtx.close();
    }

    // 2c. Hiệu trưởng mở Học bạ 3 năm của DS-HS-0337: thấy NEEDS_RESIGN ("Cần ký lại"), ký lại -> SIGNED, xem bản in A4, và kiểm 404 trung thực
    const htCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const htPage = await htCtx.newPage();
    try {
      await loginViaUi(htPage, 'principal', 'Principal@123');
      await htPage.goto(`/portal/hoc-ba/${hs0337Id}`);

      await expect(htPage.getByText('HỌC BẠ TRUNG HỌC PHỔ THÔNG', { exact: true })).toBeVisible();
      await expect(htPage.getByText(/Lớp 10A1/i).first()).toBeVisible();
      await expect(htPage.getByText(/Lớp 11A1/i).first()).toBeVisible();
      await expect(htPage.getByText(/Lớp 12A1/i).first()).toBeVisible();

      // Xác minh năm 2025–2026 đã tự động chuyển sang NEEDS_RESIGN sau khi sửa điểm sau khóa
      const resignBtn = htPage.getByRole('button', { name: /Hiệu trưởng ký lại Học bạ/i }).first();
      await expect(resignBtn).toBeVisible();
      await evidence(htPage, 'DT-06', 1, 'R-HT', 'hoc-ba-3-nam-trang-thai-needs-resign');

      await resignBtn.click();
      await htPage.getByRole('button', { name: /OK|Xác nhận|Đồng ý/i }).first().click();
      await expect(htPage.getByRole('button', { name: /Hiệu trưởng ký lại Học bạ/i })).toHaveCount(0);
      await evidence(htPage, 'HBA-U1', 2, 'R-HT', 'hoc-ba-sau-khi-hieu-truong-ky-lai');

      // Mở bản in A4 / Lưu PDF
      await htPage.getByRole('button', { name: /In A4 \/ Lưu PDF/i }).click();
      await expect(htPage.locator('iframe[title="Xem trước bản in Học bạ A4"]')).toBeVisible();
      await evidence(htPage, 'DT-10', 3, 'R-HT', 'xem-truoc-ban-in-hoc-ba-a4');
      await htPage.getByRole('button', { name: 'Đóng xem trước' }).click();

      await htPage.setViewportSize({ width: 390, height: 844 });
      await evidence(htPage, 'DT-06', 4, 'R-HT', 'hoc-ba-3-nam-di-dong');

      // Kiểm chứng Phần A: truy cập ID học sinh không tồn tại (999999) hiện lỗi 404 trung thực, KHÔNG hiện dữ liệu mẫu giả
      await htPage.setViewportSize({ width: 1440, height: 900 });
      await htPage.goto('/portal/hoc-ba/999999');
      await expect(htPage.locator('.ant-alert-error')).toBeVisible();
      await expect(htPage.getByText('HỌC BẠ TRUNG HỌC PHỔ THÔNG', { exact: true })).toHaveCount(0);
    } finally {
      await htCtx.close();
    }
  });

  test('3. Chuỗi TKB trọn luồng (Xếp tự động → Khóa tiết → Gửi duyệt → HT Duyệt → Công bố) & HS/PH xem điểm/TKB đúng phạm vi', async ({
    browser,
  }) => {
    test.setTimeout(150000);
    const versionName = `TKB tự động E2E ${Date.now().toString().slice(-5)}`;

    // 3a. Giáo vụ xếp TKB tự động, khóa 1 tiết học & Gửi duyệt
    const gvuCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const gvuPage = await gvuCtx.newPage();
    try {
      await loginViaUi(gvuPage, 'giao_vu', 'Staff@123');
      await gvuPage.goto('/portal/thoi-khoa-bieu');

      await expect(gvuPage.getByRole('heading', { name: 'Thời khóa biểu nhà trường' })).toBeVisible();
      await gvuPage.getByRole('button', { name: 'Xếp tự động' }).click();
      await gvuPage.getByLabel('Tên phiên bản thời khóa biểu').fill(versionName);
      await gvuPage.getByRole('button', { name: 'Chạy thuật toán xếp lịch' }).click();

      await expect(gvuPage.getByText('Bản nháp').first()).toBeVisible({ timeout: 30000 });
      await evidence(gvuPage, 'TKB-01', 1, 'R-GVU', 'xep-tkb-tu-dong-14-lop');

      const lockBtn = gvuPage.getByRole('button', { name: /^Khóa tiết/i }).first();
      await expect(lockBtn).toBeVisible();
      await lockBtn.click();
      await expect(gvuPage.getByText('Khóa', { exact: true }).first()).toBeVisible();
      await evidence(gvuPage, 'TKB-04', 2, 'R-GVU', 'chinh-tay-va-khoa-tiet-tkb');

      await gvuPage.getByRole('button', { name: 'Gửi duyệt' }).click();
      await gvuPage.getByRole('button', { name: /OK|Yes|Đồng ý/i }).first().click();
      await expect(gvuPage.getByText('Chờ BGH duyệt').first()).toBeVisible();

      await gvuPage.setViewportSize({ width: 390, height: 844 });
      await evidence(gvuPage, 'TKB-01', 3, 'R-GVU', 'quan-ly-tkb-di-dong');
    } finally {
      await gvuCtx.close();
    }

    // 3b. Hiệu trưởng phê duyệt phiên bản TKB vừa gửi
    const htCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const htPage = await htCtx.newPage();
    try {
      await loginViaUi(htPage, 'principal', 'Principal@123');
      await htPage.goto('/portal/thoi-khoa-bieu');
      await selectAntOption(htPage, 'Chọn phiên bản thời khóa biểu', versionName);

      await htPage.getByRole('button', { name: 'Phê duyệt TKB' }).click();
      await htPage.getByRole('button', { name: /OK|Yes|Đồng ý/i }).first().click();
      await expect(htPage.getByText(/Đã phê duyệt/i).first()).toBeVisible();
    } finally {
      await htCtx.close();
    }

    // 3c. Giáo vụ công bố phiên bản TKB đã duyệt
    const pubCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const pubPage = await pubCtx.newPage();
    try {
      await loginViaUi(pubPage, 'giao_vu', 'Staff@123');
      await pubPage.goto('/portal/thoi-khoa-bieu');
      await selectAntOption(pubPage, 'Chọn phiên bản thời khóa biểu', versionName);

      await pubPage.getByRole('button', { name: 'Công bố áp dụng' }).click();
      await pubPage.getByRole('button', { name: /OK|Yes|Đồng ý/i }).first().click();
      await expect(pubPage.getByText(/Đang áp dụng/i).first()).toBeVisible();
    } finally {
      await pubCtx.close();
    }

    // 3d. Học sinh lớp 12A1 (demo_school_student_0337) xem TKB vừa công bố & Điểm đã công bố (1440 & 390)
    const hsCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const hsPage = await hsCtx.newPage();
    try {
      await loginViaUi(hsPage, 'demo_school_student_0337', 'Demo@2026');
      await hsPage.goto('/portal/thoi-khoa-bieu');
      await expect(hsPage.getByText(new RegExp(`Phiên bản công bố:.*${versionName}`))).toBeVisible();
      await evidence(hsPage, 'TKB-05', 1, 'R-HS', 'hoc-sinh-xem-tkb-lop-minh');

      await hsPage.setViewportSize({ width: 390, height: 844 });
      await evidence(hsPage, 'TKB-05', 2, 'R-HS', 'hoc-sinh-xem-tkb-di-dong');

      await hsPage.setViewportSize({ width: 1440, height: 900 });
      await hsPage.goto('/portal/so-diem');
      await expect(hsPage.locator('tr', { hasText: /Chuyên đề học tập/i })).toHaveCount(0);
      await selectAntOption(hsPage, 'Năm học sổ điểm', /2025–2026/);
      const toanRow = hsPage.locator('tr', { hasText: 'Toán' }).first();
      await expect(toanRow).toBeVisible();
      await expect(toanRow).not.toContainText('Chưa công bố');
      await evidence(hsPage, 'DT-09', 3, 'R-HS', 'hoc-sinh-xem-diem-da-cong-bo');

      await hsPage.setViewportSize({ width: 390, height: 844 });
      await evidence(hsPage, 'DT-09', 4, 'R-HS', 'hoc-sinh-xem-diem-di-dong');
    } finally {
      await hsCtx.close();
    }

    // 3e. Phụ huynh của DS-HS-0337 (demo_school_guardian_0337) chỉ xem được con đã xác minh và bị chặn 403 khi mở Học bạ HS khác
    const phCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const phPage = await phCtx.newPage();
    try {
      await loginViaUi(phPage, 'demo_school_guardian_0337', 'Demo@2026');
      await phPage.goto('/portal/so-diem');
      await selectAntOption(phPage, 'Năm học sổ điểm', /2025–2026/);
      await expect(phPage.locator('tr', { hasText: 'Toán' }).first()).not.toContainText('Chưa công bố');
      await evidence(phPage, 'DT-09', 5, 'R-PH', 'phu-huynh-xem-diem-con-da-xac-minh');

      await phPage.goto('/portal/hoc-ba/13');
      await expect(phPage.locator('.ant-alert-error')).toBeVisible();
    } finally {
      await phCtx.close();
    }
  });
});
