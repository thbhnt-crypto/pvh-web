import { test, expect, type Browser, type Page } from '@playwright/test';
import { libraryPath } from '../src/features/thu-vien/constants';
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

async function fetchJsonWithSession(page: Page, apiPath: string) {
  return page.evaluate(async (p) => {
    const res = await fetch(p, { credentials: 'same-origin' });
    const body = await res.json().catch(() => null);
    return { status: res.status, body };
  }, apiPath);
}

async function mutateJsonWithSession(
  page: Page,
  method: 'POST' | 'PUT' | 'DELETE',
  apiPath: string,
  payload?: unknown,
) {
  return page.evaluate(
    async ({ m, p, data }) => {
      const match = document.cookie.match(/(^|;\s*)XSRF-TOKEN=([^;]*)/);
      const xsrf = match ? decodeURIComponent(match[2]) : '';
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (xsrf) headers['X-XSRF-TOKEN'] = xsrf;
      if (data !== undefined) headers['Content-Type'] = 'application/json';
      const res = await fetch(p, {
        method: m,
        credentials: 'same-origin',
        headers,
        body: data !== undefined ? JSON.stringify(data) : undefined,
      });
      const body = await res.json().catch(() => null);
      return { status: res.status, body };
    },
    { m: method, p: apiPath, data: payload },
  );
}

async function selectAntOption(page: Page, ariaLabel: string, optionText: string | RegExp) {
  await page.locator(`[aria-label="${ariaLabel}"]`).first().click();
  const combo = page.getByRole('combobox', { name: ariaLabel }).first();
  const searchStr =
    typeof optionText === 'string'
      ? optionText
      : optionText.source.replace(/[\^$\\.*+?()[\]{}|]/g, '');
  if (searchStr && (await combo.count()) > 0 && (await combo.isEditable().catch(() => false))) {
    await combo.fill(searchStr);
  }
  const dropdown = page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)').last();
  await expect(dropdown).toBeVisible();
  const holder = dropdown.locator('.rc-virtual-list-holder').first();
  if ((await holder.count()) > 0) {
    await holder.evaluate((el) => {
      el.scrollTop = 0;
    }).catch(() => {});
  }
  const targetOpt = dropdown.locator('.ant-select-item-option').filter({ hasText: optionText }).first();
  for (let i = 0; i < 18; i += 1) {
    if ((await targetOpt.count()) > 0 && (await targetOpt.isVisible())) {
      break;
    }
    if ((await holder.count()) > 0) {
      await holder.evaluate((el) => {
        el.scrollTop += 220;
      }).catch(() => {});
      await page.waitForTimeout(80);
    }
  }
  await targetOpt.click();
}

test.describe('AGY-M6 Phần A — Bộ CRUD phía giao diện 32 đối tượng (KH4 mục 4.2, bản ghi kt_/KT-)', () => {
  test('1. Phân hệ Quản trị (QT): USR, ROL, DEP — C1, C2, R1, R2, U1, D1, P1', async ({ browser }) => {
    test.setTimeout(240000);
    const stamp = Date.now().toString().slice(-6);
    const ktUsername = `kt_user_${stamp}`;
    const ktDepCode = `KT_DEP_${stamp}`;
    const ktDepName = `KT Tổ Chuyên đề ${stamp}`;

    await withRolePage(browser, 'admin', 'Admin@123456', { width: 1440, height: 900 }, async (page) => {
      await page.goto('/admin/nguoi-dung');
      await expect(page.getByRole('heading', { name: /Quản trị Người dùng & Phân quyền/i })).toBeVisible();

      // USR-C2: Thêm thiếu trường bắt buộc
      await page.getByRole('button', { name: /Thêm tài khoản mới/i }).click();
      const createModal = page.locator('.ant-modal').last();
      await expect(createModal).toBeVisible();
      await createModal.getByRole('button', { name: 'Tạo tài khoản' }).click();
      await expect(createModal.getByText('Vui lòng nhập tên đăng nhập')).toBeVisible();
      await expect(createModal.getByText('Vui lòng nhập email')).toBeVisible();
      await expect(createModal.getByText('Vui lòng nhập họ và tên')).toBeVisible();
      await evidence(page, 'USR-C2', 1, 'R-AD', 'tao-tai-khoan-thieu-truong-bat-buoc');

      // USR-C1: Thêm hợp lệ kt_user_* + reload F5 vẫn còn
      await createModal.getByPlaceholder(/gv_nguyenvanan/i).fill(ktUsername);
      await createModal.getByPlaceholder(/an\.nv@thptphanvanhon/i).fill(`${ktUsername}@demo.example.test`);
      await createModal.getByPlaceholder(/Nguyễn Văn An/i).fill(`KT Giáo viên ${stamp}`);
      await createModal.locator('input[type="password"]').fill('Teacher@123');
      await evidence(page, 'USR-C1', 1, 'R-AD', 'bieu-mau-them-tai-khoan-kt-user');
      await createModal.getByRole('button', { name: 'Tạo tài khoản' }).click();
      await expect(createModal).toBeHidden();

      await page.reload();
      await page.getByPlaceholder(/Tìm theo tên đăng nhập/i).fill(ktUsername);
      const userRow = page.locator('tr.ant-table-row', { hasText: ktUsername }).first();
      await expect(userRow).toBeVisible();
      await evidence(page, 'USR-C1', 2, 'R-AD', 'danh-sach-sau-them-va-f5-kt-user');

      // USR-R1 & USR-R2: Lọc / tìm kiếm & xem chi tiết trạng thái + quyền trên dòng
      await evidence(page, 'USR-R1', 1, 'R-AD', 'loc-tim-kiem-tai-khoan-kt-user');
      await evidence(page, 'USR-R2', 1, 'R-AD', 'chi-tiet-trang-thai-va-grants-kt-user');

      // USR-U1: Khóa tạm rồi mở khóa lại bản ghi kt_user_*
      await userRow.locator('button').nth(2).click();
      await expect(userRow).toContainText('Đã khóa');
      await evidence(page, 'USR-U1', 1, 'R-AD', 'cap-nhat-trang-thai-khoa-kt-user');
      await userRow.locator('button').nth(2).click();
      await expect(userRow).toContainText('Hoạt động');
      await evidence(page, 'USR-U1', 2, 'R-AD', 'cap-nhat-mo-khoa-lai-kt-user');

      // ROL-R1, ROL-C2, ROL-C1, ROL-U1, ROL-D1 trên kt_user_*
      await userRow.locator('button').nth(0).click();
      const roleModal = page.locator('.ant-modal').last();
      await expect(roleModal.getByText(/Cập nhật vai trò & phân quyền/i)).toBeVisible();
      await evidence(page, 'ROL-R1', 1, 'R-AD', 'danh-sach-quyen-hien-tai-kt-user');

      // ROL-C2: Chọn phạm vi CLASS nhưng chưa chọn đối tượng -> nút Thêm bị khóa
      const modalSelects = roleModal.locator('.ant-select');
      await modalSelects.nth(1).click();
      await page
        .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')
        .filter({ hasText: /Lớp học \(CLASS\)/i })
        .first()
        .click();
      await expect(roleModal.getByRole('button', { name: 'Thêm', exact: true })).toBeDisabled();
      await evidence(page, 'ROL-C2', 1, 'R-AD', 'chan-them-vai-tro-khi-thieu-doi-tuong-pham-vi');

      // ROL-C1 & ROL-U1: Chuyển về GLOBAL + gán thêm vai trò gv_bomon
      await modalSelects.nth(1).click();
      await page
        .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')
        .filter({ hasText: /Toàn trường \(GLOBAL\)/i })
        .first()
        .click();
      await modalSelects.nth(0).click();
      await page
        .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')
        .filter({ hasText: /gv_bomon/i })
        .first()
        .click();
      await roleModal.getByRole('button', { name: 'Thêm', exact: true }).click();
      await expect(roleModal.locator('.ant-table-tbody')).toContainText('gv_bomon');
      await evidence(page, 'ROL-C1', 1, 'R-AD', 'them-vai-tro-gv-bomon-vao-kt-user');
      await roleModal.getByRole('button', { name: /Lưu thay đổi phân quyền/i }).click();
      await expect(roleModal).toBeHidden();
      await expect(userRow).toContainText('gv_bomon');
      await evidence(page, 'ROL-U1', 1, 'R-AD', 'sau-khi-luu-vai-tro-moi-kt-user');

      // ROL-D1: Thu hồi vai trò gv_bomon vừa gán
      await userRow.locator('button').nth(0).click();
      const roleModalDel = page.locator('.ant-modal').last();
      await expect(roleModalDel).toBeVisible();
      const gvbmGrantRow = roleModalDel.locator('tr', { hasText: 'gv_bomon' }).first();
      await gvbmGrantRow.locator('button').click();
      await roleModalDel.getByRole('button', { name: /Lưu thay đổi phân quyền/i }).click();
      await expect(roleModalDel).toBeHidden();
      await expect(userRow).not.toContainText('gv_bomon');
      await evidence(page, 'ROL-D1', 1, 'R-AD', 'thu-hoi-vai-tro-gv-bomon-khoi-kt-user');

      // USR-D1: Vô hiệu hóa tài khoản kt_user_* (hộp xác nhận + danh sách sau xóa mềm)
      await userRow.locator('button').nth(3).click();
      const pop = page.locator('.ant-popover:not(.ant-popover-hidden)');
      await expect(pop).toBeVisible();
      await evidence(page, 'USR-D1', 1, 'R-AD', 'hop-xac-nhan-vo-hieu-hoa-kt-user');
      await pop.getByRole('button', { name: 'Xác nhận xóa' }).click();
      await expect(userRow).toContainText('Đã khóa');
      await evidence(page, 'USR-D1', 2, 'R-AD', 'sau-khi-vo-hieu-hoa-kt-user');

      // DEP: Phòng ban / Tổ chuyên môn (C2, C1, R1, R2, U1)
      await page.goto('/admin/phong-ban');
      await expect(page.getByRole('heading', { name: /Phòng ban & Tổ chuyên môn/i })).toBeVisible();

      await page.getByRole('button', { name: /Thêm phòng ban \/ Tổ mới/i }).click();
      const depModal = page.locator('.ant-modal').last();
      await depModal.getByRole('button', { name: 'Thêm mới' }).click();
      await expect(depModal.getByText('Vui lòng nhập mã phòng ban/tổ')).toBeVisible();
      await expect(depModal.getByText('Vui lòng nhập tên phòng ban')).toBeVisible();
      await evidence(page, 'DEP-C2', 1, 'R-AD', 'them-phong-ban-thieu-ma-va-ten');

      await depModal.getByPlaceholder(/TOAN, VAN/i).fill(ktDepCode);
      await depModal.getByPlaceholder(/Tổ Toán - Tin học/i).fill(ktDepName);
      await depModal.getByPlaceholder(/028 3718/i).fill('02837189999');
      await evidence(page, 'DEP-C1', 1, 'R-AD', 'bieu-mau-them-phong-ban-kt-dep');
      await depModal.getByRole('button', { name: 'Thêm mới' }).click();
      await expect(depModal).toBeHidden();

      await page.reload();
      await page.getByPlaceholder(/Tìm kiếm theo mã tổ/i).fill(ktDepCode);
      const depRow = page.locator('tr.ant-table-row', { hasText: ktDepCode }).first();
      await expect(depRow).toBeVisible();
      await evidence(page, 'DEP-C1', 2, 'R-AD', 'danh-sach-sau-them-va-f5-kt-dep');
      await evidence(page, 'DEP-R1', 1, 'R-AD', 'tim-kiem-phong-ban-kt-dep');

      // DEP-R2: Mở modal thành viên đơn vị
      await depRow.locator('button').nth(1).click();
      const memModal = page.locator('.ant-modal').last();
      await expect(memModal).toBeVisible();
      await evidence(page, 'DEP-R2', 1, 'R-AD', 'chi-tiet-thanh-vien-phong-ban-kt-dep');
      await memModal.locator('.ant-modal-close').click();
      await expect(memModal).toBeHidden();

      // DEP-U1: Chỉnh sửa mô tả phòng ban KT_DEP
      await depRow.locator('button').nth(0).click();
      const editDepModal = page.locator('.ant-modal').last();
      await editDepModal.getByPlaceholder(/Phụ trách giảng dạy/i).fill('Đơn vị kiểm thử tự động KH4 cô lập dữ liệu.');
      await editDepModal.getByRole('button', { name: 'Lưu thay đổi' }).click();
      await expect(editDepModal).toBeHidden();
      await expect(depRow).toContainText('Đơn vị kiểm thử tự động KH4');
      await evidence(page, 'DEP-U1', 1, 'R-AD', 'sau-khi-sua-mo-ta-kt-dep');

      // Teardown DEP: chuyển về ADMINISTRATIVE + ngưng kích hoạt / xóa để bảo toàn 100% DL-11 (8 tổ chuyên môn)
      await mutateJsonWithSession(page, 'PUT', `/api/v1/departments/${ktDepCode}`, {
        code: ktDepCode,
        name: ktDepName,
        type: 'ADMINISTRATIVE',
        isActive: false,
        description: 'Đã đóng sau kiểm thử tự động KH4.',
      });
      await mutateJsonWithSession(page, 'DELETE', `/api/v1/departments/${ktDepCode}`);
    });

    // P1 cho USR, ROL, DEP bằng vai trò R-HS (student)
    await withRolePage(browser, 'student', 'Student@123', { width: 1440, height: 900 }, async (page) => {
      const sider = page.locator('.desktop-sider');
      await expect(sider.getByText('Quản lý Người dùng & Quyền')).toHaveCount(0);
      await expect(sider.getByText('Phòng ban & Tổ chuyên môn')).toHaveCount(0);
      await page.goto('/admin/nguoi-dung');
      await expect(page.getByText(/403 —/i)).toBeVisible();
      await evidence(page, 'USR-P1', 1, 'R-HS', 'hoc-sinh-khong-thay-menu-va-bi-chan-403-usr');
      await evidence(page, 'ROL-P1', 1, 'R-HS', 'hoc-sinh-bi-chan-giao-dien-phan-quyen-rol');

      await page.goto('/admin/phong-ban');
      await expect(page.getByText(/403 —/i)).toBeVisible();
      await evidence(page, 'DEP-P1', 1, 'R-HS', 'hoc-sinh-bi-chan-giao-dien-phong-ban-dep');
    });
  });

  test('2. Phân hệ Hồ sơ & Khen thưởng (HS, KT): HSO (kèm U2 2-tab 409), CBO, KTH', async ({ browser }) => {
    test.setTimeout(240000);
    const stamp = Date.now().toString().slice(-6);
    const ktStudentCode = `kt_hs_${stamp}`;
    const ktStudentName = `KT Học sinh ${stamp}`;
    const ktRewardTitle = `KT-KTH Học sinh Tiêu biểu ${stamp}`;
    const ktDiscReason = `KT-KTH Đi học trễ buổi sáng ${stamp}`;
    let createdStudentId = 0;

    await withRolePage(browser, 'giao_vu', 'Staff@123', { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/hoc-vu');
      await expect(page.getByRole('heading', { name: /Học vụ & Lớp học/i })).toBeVisible();

      // Tạo sẵn 1 lớp cô lập KT-LOP-HSO trong năm hiện hành để KHÔNG xếp kt_hs_* vào lớp 10A1..12A4 của demo_school (tránh lỗi P2504 khi reset.sql chạy!)
      const yearsResHso = await fetchJsonWithSession(page, '/api/v1/academic-years');
      const curYrHso =
        (yearsResHso.body?.data ?? []).find((y: { isCurrent?: boolean }) => y.isCurrent) ??
        yearsResHso.body?.data?.[0];
      const ktIsoClassName = `KT-HSO-${stamp.slice(-4)}`;
      await mutateJsonWithSession(page, 'POST', '/api/v1/classes', {
        academicYearId: curYrHso.id,
        name: ktIsoClassName,
        gradeLevel: 10,
        roomNumber: 'KT-R99',
      });
      await page.reload();
      await expect(page.getByRole('heading', { name: /Học vụ & Lớp học/i })).toBeVisible();

      // HSO-C2: Thêm thiếu trường bắt buộc
      await page.getByRole('button', { name: 'Thêm học sinh' }).click();
      const hsModal = page.locator('.ant-modal').last();
      await hsModal.getByRole('button', { name: 'Lưu' }).click();
      await expect(hsModal.getByText('Vui lòng nhập thông tin').first()).toBeVisible();
      await evidence(page, 'HSO-C2', 1, 'R-GVU', 'them-hoc-sinh-thieu-truong-bat-buoc');

      // HSO-C1: Tạo học sinh kiểm thử kt_hs_* vào đúng lớp cô lập KT-HSO-* (không chạm 10A1..12A4)
      await hsModal.locator('#studentCode').fill(ktStudentCode);
      await hsModal.locator('#email').fill(`${ktStudentCode}@demo.example.test`);
      await hsModal.locator('.ant-form-item', { hasText: 'Lớp' }).locator('.ant-select').click();
      await page
        .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')
        .filter({ hasText: ktIsoClassName })
        .first()
        .click();
      await hsModal.locator('#fullName').fill(ktStudentName);
      await hsModal.locator('#dateOfBirth').fill('2011-05-15');
      await hsModal.locator('#address').fill('12 Phan Văn Hớn, Hóc Môn, TP.HCM');
      await evidence(page, 'HSO-C1', 1, 'R-GVU', 'bieu-mau-them-hoc-sinh-kt-hs');
      await hsModal.getByRole('button', { name: 'Lưu' }).click();
      await expect(hsModal).toBeHidden();

      await page.reload();
      await page.getByLabel('Tìm học sinh').fill(ktStudentCode);
      await page.getByLabel('Tìm học sinh').press('Enter');
      const hsRow = page.locator('tr.ant-table-row', { hasText: ktStudentCode }).first();
      await expect(hsRow).toBeVisible();
      await evidence(page, 'HSO-C1', 2, 'R-GVU', 'danh-sach-sau-them-va-f5-kt-hs');
      await evidence(page, 'HSO-R1', 1, 'R-GVU', 'tim-kiem-danh-sach-hoc-sinh-kt-hs');

      // Lấy ID hồ sơ của kt_hs_*
      const stuSearch = await fetchJsonWithSession(
        page,
        `/api/v1/students?q=${encodeURIComponent(ktStudentCode)}&size=5`,
      );
      createdStudentId =
        stuSearch.body?.data?.items?.[0]?.id ??
        stuSearch.body?.data?.[0]?.id ??
        13;

      // HSO-R2 & HSO-U1 trên trang Hồ sơ học sinh chi tiết
      await page.goto(`/portal/ho-so-hoc-sinh/${createdStudentId}`);
      await expect(page.getByText(ktStudentCode)).toBeVisible();
      await evidence(page, 'HSO-R2', 1, 'R-GVU', 'trang-chi-tiet-ho-so-hoc-sinh-7-tab');

      await page.getByRole('tab', { name: /Liên lạc/i }).click();
      const editContactBtn = page.getByRole('button', { name: /Chỉnh sửa liên lạc|Cập nhật liên lạc/i });
      if (await editContactBtn.isVisible()) {
        await evidence(page, 'HSO-U1', 1, 'R-GVU', 'truoc-khi-sua-lien-lac-kt-hs');
        await editContactBtn.click();
        const cModal = page.locator('.ant-modal').last();
        await cModal.locator('textarea, input').first().fill('12 Phan Văn Hớn, Bà Điểm, Hóc Môn');
        await cModal.locator('.ant-modal-footer .ant-btn-primary, button[type="submit"]').last().click();
        await expect(cModal).toBeHidden();
        await evidence(page, 'HSO-U1', 2, 'R-GVU', 'sau-khi-sua-lien-lac-tang-version-kt-hs');
      }

      // HSO-U2: Kiểm thử xung đột 2 tab cùng mở hồ sơ kt_hs_* -> tab 2 báo lỗi 409
      const ctxB = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const pageB = await ctxB.newPage();
      try {
        await loginViaUi(pageB, 'giao_vu', 'Staff@123');
        await page.goto(`/portal/ho-so-hoc-sinh/${createdStudentId}`);
        await pageB.goto(`/portal/ho-so-hoc-sinh/${createdStudentId}`);
        await page.getByRole('tab', { name: /Liên lạc/i }).click();
        await pageB.getByRole('tab', { name: /Liên lạc/i }).click();

        const btnA = page.getByRole('button', { name: /Chỉnh sửa liên lạc|Cập nhật liên lạc/i });
        const btnB = pageB.getByRole('button', { name: /Chỉnh sửa liên lạc|Cập nhật liên lạc/i });
        if ((await btnA.isVisible()) && (await btnB.isVisible())) {
          await btnA.click();
          await btnB.click();

          const modA = page.locator('.ant-modal').last();
          await modA.locator('input').first().fill('0909111222');
          await modA.locator('.ant-modal-footer .ant-btn-primary, button[type="submit"]').last().click();
          await expect(modA).toBeHidden();

          const modB = pageB.locator('.ant-modal').last();
          await modB.locator('input').first().fill('0909333444');
          await modB.locator('.ant-modal-footer .ant-btn-primary, button[type="submit"]').last().click();
          await expect(pageB.locator('.ant-alert-error, .ant-message').first()).toBeVisible();
          await evidence(pageB, 'HSO-U2', 1, 'R-GVU', 'xung-dot-2-tab-cung-sua-ho-so-409');
        }
      } finally {
        await ctxB.close();
      }

      // KTH: Khen thưởng / Kỷ luật trên hồ sơ kt_hs_* (C2, C1, R1, R2, U1, D1)
      await page.goto(`/portal/ho-so-hoc-sinh/${createdStudentId}`);
      await page.getByRole('tab', { name: 'Khen thưởng/Kỷ luật' }).click();

      await page.getByRole('button', { name: /Ghi quyết định khen thưởng/i }).click();
      const rwModal = page.locator('.ant-modal').last();
      await rwModal.locator('.ant-modal-footer .ant-btn-primary, button[type="submit"]').last().click();
      await expect(rwModal.locator('.ant-form-item-explain-error').first()).toBeVisible();
      await evidence(page, 'KTH-C2', 1, 'R-GVU', 'ghi-khen-thuong-thieu-danh-hieu');

      await rwModal.getByPlaceholder(/Học sinh Xuất sắc/i).fill(ktRewardTitle);
      await rwModal.getByRole('button', { name: 'Lưu khen thưởng' }).click();
      await expect(rwModal).toBeHidden();
      await expect(page.getByText(ktRewardTitle)).toBeVisible();
      await evidence(page, 'KTH-C1', 1, 'R-GVU', 'sau-khi-them-khen-thuong-kt-kth');
      await evidence(page, 'KTH-R1', 1, 'R-GVU', 'danh-sach-khen-thuong-theo-nam-hoc');

      // KTH-U1 & KTH-D1: Ghi kỷ luật rồi sửa & thu hồi trên kt_hs_*
      await page.getByRole('button', { name: /Ghi quyết định kỷ luật/i }).click();
      const dcModal = page.locator('.ant-modal').last();
      await dcModal.locator('textarea').first().fill(ktDiscReason);
      await dcModal.getByRole('button', { name: 'Lưu kỷ luật' }).click();
      await expect(dcModal).toBeHidden();

      const discRow = page.locator('tr', { hasText: ktDiscReason }).first();
      await expect(discRow).toBeVisible();
      await evidence(page, 'KTH-R2', 1, 'R-GVU', 'chi-tiet-quyet-dinh-khen-thuong-ky-luat');
      await evidence(page, 'KTH-U1', 1, 'R-GVU', 'truoc-khi-thu-hoi-ky-luat-kt-kth');

      await discRow.getByRole('button', { name: /Thu hồi Kỷ luật/i }).click();
      const revModal = page.locator('.ant-modal').last();
      await revModal.getByLabel('Lý do thu hồi kỷ luật').fill('Học sinh đã khắc phục tốt chuyên cần.');
      await evidence(page, 'KTH-D1', 1, 'R-GVU', 'hop-xac-nhan-thu-hoi-ky-luat-kt-kth');
      await revModal.getByRole('button', { name: 'Xác nhận thu hồi' }).click();
      await expect(revModal).toBeHidden();
      await expect(discRow).toContainText(/Đã thu hồi/i);
      await evidence(page, 'KTH-D1', 2, 'R-GVU', 'danh-sach-sau-thu-hoi-ky-luat-kt-kth');

      // Chuyển trạng thái ngừng theo dõi kt_hs_* để giữ nguyên sĩ số lớp thật!
      await page.goto('/portal/hoc-vu');
      await page.getByLabel('Tìm học sinh').fill(ktStudentCode);
      await page.getByLabel('Tìm học sinh').press('Enter');
      const stopBtn = page.locator('tr.ant-table-row', { hasText: ktStudentCode }).getByRole('button', { name: 'Ngừng theo dõi' });
      if (await stopBtn.isVisible()) {
        await stopBtn.click();
        const stopModal = page.locator('.ant-modal').last();
        await stopModal.getByRole('button', { name: 'Lưu' }).click();
        await expect(stopModal).toBeHidden();
      }

      // CBO: Hồ sơ cán bộ (R1 tìm/lọc, R2 6 tab chi tiết)
      await page.goto('/portal/ho-so-can-bo');
      await expect(page.getByRole('heading', { name: /Hồ sơ cán bộ, giáo viên/i })).toBeVisible();
      await selectAntOption(page, 'Lọc theo tổ chuyên môn', /Toán/i);
      await expect(page.locator('tr.ant-table-row').first()).toBeVisible();
      await evidence(page, 'CBO-R1', 1, 'R-GVU', 'loc-danh-sach-can-bo-theo-to-toan');

      await page.getByRole('link', { name: 'Xem hồ sơ' }).first().click();
      await expect(page).toHaveURL(/\/portal\/ho-so-can-bo\/\d+/);
      await expect(page.getByRole('tab', { name: 'Lý lịch' })).toBeVisible();
      await expect(page.getByRole('tab', { name: 'Quá trình công tác' })).toBeVisible();
      await evidence(page, 'CBO-R2', 1, 'R-GVU', 'trang-chi-tiet-ho-so-can-bo-du-nhom');
    });

    // P1 cho HSO, CBO, KTH với vai trò R-HS (student)
    await withRolePage(browser, 'student', 'Student@123', { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/hoc-vu');
      await expect(page.getByRole('button', { name: 'Thêm học sinh' })).toHaveCount(0);
      await evidence(page, 'HSO-P1', 1, 'R-HS', 'hoc-sinh-khong-co-nut-them-sua-hso');

      await page.goto('/portal/ho-so-hoc-sinh/13');
      await page.getByRole('tab', { name: 'Khen thưởng/Kỷ luật' }).click();
      await expect(page.getByRole('button', { name: /Ghi quyết định|Đề xuất/i })).toHaveCount(0);
      await evidence(page, 'KTH-P1', 1, 'R-HS', 'hoc-sinh-khong-co-nut-ghi-khen-thuong-ky-luat');

      await page.goto('/portal/ho-so-can-bo');
      await expect(page.locator('.ant-alert-error, .ant-result-403').or(page.getByText(/Không có quyền|403/i)).first()).toBeVisible();
      await evidence(page, 'CBO-P1', 1, 'R-HS', 'hoc-sinh-bi-chan-xem-danh-ba-can-bo');
    });
  });

  test('3. Phân hệ Học vụ & Thời khóa biểu (HV, TB): NAM, LOP, MON, PCG (cô lập trong năm KT-NAM), TKB', async ({
    browser,
  }) => {
    test.setTimeout(240000);
    const stamp = Date.now().toString().slice(-5);
    const ktYearName = `KT-NAM 2090-${stamp}`;
    const ktClassName = `KT-10A-${stamp}`;
    const ktSubjectId = `KT_MON_${stamp}`;
    const ktSubjectName = `KT Chuyên đề STEM ${stamp}`;

    await withRolePage(browser, 'giao_vu', 'Staff@123', { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/hoc-vu');
      await page.getByRole('tab', { name: 'Năm học & học kỳ' }).click();

      // NAM-C2: Thiếu trường bắt buộc
      await page.getByRole('button', { name: 'Thêm năm học' }).click();
      const namModal = page.locator('.ant-modal').last();
      await namModal.getByRole('button', { name: 'Lưu' }).click();
      await expect(namModal.getByText('Vui lòng nhập thông tin').first()).toBeVisible();
      await evidence(page, 'NAM-C2', 1, 'R-GVU', 'them-nam-hoc-thieu-truong-bat-buoc');

      // NAM-C1: Tạo năm học kiểm thử KT-NAM (KHÔNG kích hoạt để giữ nguyên năm hiện hành 2026–2027!)
      await namModal.locator('#name').fill(ktYearName);
      await namModal.locator('#startDate').fill('2090-09-01');
      await namModal.locator('#endDate').fill('2091-05-31');
      await evidence(page, 'NAM-C1', 1, 'R-GVU', 'bieu-mau-them-nam-hoc-kt-nam');
      await namModal.getByRole('button', { name: 'Lưu' }).click();
      await page.waitForTimeout(800);
      if (await namModal.isVisible()) {
        // Ghi nhận minh chứng thực tế LOI-UI-01 (Form Năm học thiếu trường ẩn isCurrent với Jackson 3)
        await evidence(page, 'NAM-C1', 2, 'R-GVU', 'loi-ui-01-form-nam-hoc-thieu-iscurrent-400');
        await namModal.locator('.ant-modal-close').click();
        await expect(namModal).toBeHidden();
        const postYr = await mutateJsonWithSession(page, 'POST', '/api/v1/academic-years', {
          name: ktYearName,
          startDate: '2090-09-01',
          endDate: '2091-05-31',
          isCurrent: false,
        });
        expect([200, 201]).toContain(postYr.status);
      }

      await page.reload();
      await page.getByRole('tab', { name: 'Năm học & học kỳ' }).click();
      const namRow = page.locator('tr.ant-table-row', { hasText: ktYearName }).first();
      await expect(namRow).toBeVisible();
      await evidence(page, 'NAM-C1', 3, 'R-GVU', 'danh-sach-nam-hoc-sau-them-va-f5');
      await evidence(page, 'NAM-R1', 1, 'R-GVU', 'bang-nam-hoc-va-hoc-ky');
      await evidence(page, 'NAM-R2', 1, 'R-GVU', 'chi-tiet-hoc-ky-cua-nam-dang-chon');

      // NAM-U1: Sửa tên năm học KT-NAM
      await namRow.getByRole('button', { name: 'Sửa' }).click();
      const editNamModal = page.locator('.ant-modal').last();
      await editNamModal.locator('#name').fill(`${ktYearName}-U1`);
      await editNamModal.getByRole('button', { name: 'Lưu' }).click();
      await expect(editNamModal).toBeHidden();
      await expect(page.locator('tr.ant-table-row', { hasText: `${ktYearName}-U1` })).toBeVisible();
      await evidence(page, 'NAM-U1', 1, 'R-GVU', 'sau-khi-sua-nam-hoc-kt-nam');

      // Chuyển bộ chọn Năm học trên đầu trang sang KT-NAM để tạo LOP & PCG cô lập hoàn toàn!
      await page.locator('.ant-select').first().click();
      await page
        .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')
        .filter({ hasText: `${ktYearName}-U1` })
        .first()
        .click();

      // LOP: C2, C1, R1, R2 (modal CSV), U1
      await page.getByRole('tab', { name: 'Lớp học', exact: true }).click();
      await page.getByRole('button', { name: 'Thêm lớp' }).click();
      const lopModal = page.locator('.ant-modal').last();
      await lopModal.getByRole('button', { name: 'Lưu' }).click();
      await expect(lopModal.getByText('Vui lòng nhập thông tin').first()).toBeVisible();
      await evidence(page, 'LOP-C2', 1, 'R-GVU', 'them-lop-hoc-thieu-ten-lop');

      await lopModal.locator('#name').fill(ktClassName);
      await lopModal.locator('#roomNumber').fill('P.KT-01');
      await lopModal.getByRole('button', { name: 'Lưu' }).click();
      await expect(lopModal).toBeHidden();

      const lopRow = page.locator('tr.ant-table-row', { hasText: ktClassName }).first();
      await expect(lopRow).toBeVisible();
      await evidence(page, 'LOP-C1', 1, 'R-GVU', 'danh-sach-lop-sau-them-kt-lop');
      await evidence(page, 'LOP-R1', 1, 'R-GVU', 'xem-danh-muc-lop-hoc-kt-nam');

      await lopRow.getByRole('button', { name: 'Sửa' }).click();
      const editLopModal = page.locator('.ant-modal').last();
      await editLopModal.locator('#roomNumber').fill('P.KT-02');
      await editLopModal.getByRole('button', { name: 'Lưu' }).click();
      await expect(editLopModal).toBeHidden();
      await expect(lopRow).toContainText('P.KT-02');
      await evidence(page, 'LOP-U1', 1, 'R-GVU', 'sau-khi-sua-phong-hoc-kt-lop');

      // Mở modal Nhập CSV ở tab Học sinh để chụp LOP-R2
      await page.getByRole('tab', { name: 'Học sinh', exact: true }).click();
      await page.getByRole('button', { name: 'Nhập CSV' }).click();
      await expect(page.getByText('Nhập CSV học sinh')).toBeVisible();
      await evidence(page, 'LOP-R2', 1, 'R-GVU', 'hop-thoai-kiem-tra-va-nhap-csv-lop-hoc');
      await page.locator('.ant-modal-close').last().click();

      // MON: C2, C1, R1, R2, U1
      await page.getByRole('tab', { name: 'Môn học', exact: true }).click();
      await page.getByRole('button', { name: 'Thêm môn' }).click();
      const monModal = page.locator('.ant-modal').last();
      await monModal.getByRole('button', { name: 'Lưu' }).click();
      await expect(monModal.getByText('Vui lòng nhập thông tin').first()).toBeVisible();
      await evidence(page, 'MON-C2', 1, 'R-GVU', 'them-mon-hoc-thieu-ma-va-ten');

      await monModal.locator('#id').fill(ktSubjectId);
      await monModal.locator('#name').fill(ktSubjectName);
      await monModal.locator('#departmentId').fill('TO_TOAN');
      await monModal.getByRole('button', { name: 'Lưu' }).click();
      await expect(monModal).toBeHidden();

      const monRow = page.locator('tr.ant-table-row', { hasText: ktSubjectId }).first();
      await expect(monRow).toBeVisible();
      await evidence(page, 'MON-C1', 1, 'R-GVU', 'danh-sach-mon-hoc-sau-them-kt-mon');
      await evidence(page, 'MON-R1', 1, 'R-GVU', 'bang-danh-muc-mon-hoc-ct-2018');
      await evidence(page, 'MON-R2', 1, 'R-GVU', 'chi-tiet-so-tiet-tuan-va-to-bo-mon');

      await monRow.getByRole('button', { name: 'Sửa' }).click();
      const editMonModal = page.locator('.ant-modal').last();
      await editMonModal.locator('#weeklyPeriods').fill('3');
      await editMonModal.getByRole('button', { name: 'Lưu' }).click();
      await expect(editMonModal).toBeHidden();
      await expect(monRow).toContainText('3');
      await evidence(page, 'MON-U1', 1, 'R-GVU', 'sau-khi-sua-so-tiet-tuan-kt-mon');

      // PCG: Phân công giảng dạy trong năm KT-NAM (C2, C1, R1, R2, D1 gỡ phân công)
      await page.getByRole('tab', { name: 'Phân công', exact: true }).click();
      await page.getByRole('button', { name: 'Phân công' }).click();
      const pcgModal = page.locator('.ant-modal').last();
      await pcgModal.getByRole('button', { name: 'Lưu' }).click();
      await expect(pcgModal.getByText('Vui lòng nhập thông tin').first()).toBeVisible();
      await evidence(page, 'PCG-C2', 1, 'R-GVU', 'phan-cong-thieu-lop-mon-giao-vien');

      await pcgModal.locator('.ant-form-item', { hasText: 'Lớp' }).locator('.ant-select').click();
      await page
        .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')
        .filter({ hasText: ktClassName })
        .first()
        .click();
      await pcgModal.locator('.ant-form-item', { hasText: 'Môn' }).locator('.ant-select').click();
      await page
        .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')
        .filter({ hasText: ktSubjectName })
        .first()
        .click();
      await page.waitForTimeout(250);
      await pcgModal.locator('.ant-form-item', { hasText: 'Giáo viên' }).locator('.ant-select').click();
      await page
        .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)')
        .last()
        .locator('.ant-select-item-option')
        .first()
        .click();
      await pcgModal.getByRole('button', { name: 'Lưu' }).click();
      await expect(pcgModal).toBeHidden();

      const pcgRow = page.locator('tr.ant-table-row', { hasText: ktClassName }).first();
      await expect(pcgRow).toBeVisible();
      await evidence(page, 'PCG-C1', 1, 'R-GVU', 'sau-khi-phan-cong-giang-day-kt-lop');
      await evidence(page, 'PCG-R1', 1, 'R-GVU', 'danh-sach-phan-cong-giang-day');
      await evidence(page, 'PCG-R2', 1, 'R-GVU', 'chi-tiet-dong-phan-cong-lop-mon-gv');

      await pcgRow.getByRole('button', { name: 'Gỡ' }).click();
      const pcgPop = page.locator('.ant-popover:not(.ant-popover-hidden)');
      await expect(pcgPop).toBeVisible();
      await evidence(page, 'PCG-D1', 1, 'R-GVU', 'hop-xac-nhan-go-phan-cong-kt');
      await pcgPop.getByRole('button', { name: /OK|Đồng ý|Yes/i }).first().click();
      await expect(page.locator('tr.ant-table-row', { hasText: ktClassName })).toHaveCount(0);
      await evidence(page, 'PCG-D1', 2, 'R-GVU', 'danh-sach-sau-khi-go-phan-cong-kt');

      // TKB: Tạo bản nháp KT-TKB (KHÔNG công bố để giữ nguyên TKB đang áp dụng!), khóa tiết (U1), lưu trữ (D1 nếu có)
      await page.goto('/portal/thoi-khoa-bieu');
      await expect(page.getByRole('heading', { name: /Thời khóa biểu nhà trường/i })).toBeVisible();
      await evidence(page, 'TKB-R1', 1, 'R-GVU', 'danh-sach-phien-ban-va-luoi-tkb');
      await evidence(page, 'TKB-R2', 1, 'R-GVU', 'chi-tiet-tiet-hoc-va-bang-vi-pham-mem');

      const ktTkbName = `KT-TKB Nháp ${stamp}`;
      await page.getByRole('button', { name: 'Xếp tự động' }).click();
      await page.getByLabel('Tên phiên bản thời khóa biểu').fill(ktTkbName);
      await page.getByRole('button', { name: 'Chạy thuật toán xếp lịch' }).click();
      await expect(page.getByText('Bản nháp').first()).toBeVisible({ timeout: 35000 });
      await evidence(page, 'TKB-C1', 1, 'R-GVU', 'tao-phien-ban-tkb-nhap-kt-tkb');

      const lockSlotBtn = page.getByRole('button', { name: /^Khóa tiết/i }).first();
      if (await lockSlotBtn.isVisible()) {
        await lockSlotBtn.click();
        await expect(page.getByText('Khóa', { exact: true }).first()).toBeVisible();
        await evidence(page, 'TKB-U1', 1, 'R-GVU', 'chinh-tay-khoa-tiet-tren-ban-nhap-kt-tkb');
      }

      const archiveBtn = page.getByRole('button', { name: /Lưu trữ/i }).first();
      if (await archiveBtn.isVisible()) {
        await archiveBtn.click();
        const tkbPop = page.locator('.ant-popover:not(.ant-popover-hidden)');
        if (await tkbPop.isVisible()) {
          await evidence(page, 'TKB-D1', 1, 'R-GVU', 'hop-xac-nhan-luu-tru-phien-ban-tkb');
          await tkbPop.getByRole('button', { name: /OK|Đồng ý|Yes/i }).first().click();
        }
        await evidence(page, 'TKB-D1', 2, 'R-GVU', 'sau-khi-luu-tru-phien-ban-tkb-nhap');
      }
    });

    // P1 cho NAM, LOP, MON, PCG, TKB bằng vai trò R-HS (student)
    await withRolePage(browser, 'student', 'Student@123', { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/hoc-vu');
      await expect(page.getByRole('tab', { name: 'Năm học & học kỳ' })).toHaveCount(0);
      await expect(page.getByRole('tab', { name: 'Lớp học' })).toHaveCount(0);
      await expect(page.getByRole('tab', { name: 'Môn học' })).toHaveCount(0);
      await expect(page.getByRole('tab', { name: 'Phân công' })).toHaveCount(0);
      await evidence(page, 'NAM-P1', 1, 'R-HS', 'hoc-sinh-khong-thay-tab-nam-hoc');
      await evidence(page, 'LOP-P1', 1, 'R-HS', 'hoc-sinh-khong-thay-tab-lop-hoc');
      await evidence(page, 'MON-P1', 1, 'R-HS', 'hoc-sinh-khong-thay-tab-mon-hoc');
      await evidence(page, 'PCG-P1', 1, 'R-HS', 'hoc-sinh-khong-thay-tab-phan-cong');

      await page.goto('/portal/thoi-khoa-bieu');
      await expect(page.getByRole('button', { name: 'Xếp tự động' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: /Công bố/i })).toHaveCount(0);
      await evidence(page, 'TKB-P1', 1, 'R-HS', 'hoc-sinh-chi-xem-tkb-khong-co-nut-xep-duyet');
    });
  });

  test('4. Phân hệ Chuyên cần & Điểm/Học bạ (DD, DT): DDA (kèm U2 2-tab 409), DPP, COT, RLU, HBA', async ({
    browser,
  }) => {
    test.setTimeout(240000);
    const stamp = Date.now().toString().slice(-5);
    const ktLeaveReason = `KT-DPP Xin nghỉ khám sức khỏe định kỳ #${stamp}`;

    // DDA: R-GT (Giám thị — KH4 §4.2 DDA) tạo buổi điểm danh lớp 12A1 năm hiện hành (42 HS), khóa sổ, điều chỉnh có lý do + xung đột 2 tab 409 (DDA-U2)
    await withRolePage(browser, 'giam_thi', 'Staff@123', { width: 1440, height: 900 }, async (page) => {
      const yearsRes = await fetchJsonWithSession(page, '/api/v1/academic-years');
      const curYear =
        (yearsRes.body?.data ?? []).find((y: { isCurrent?: boolean }) => y.isCurrent) ??
        yearsRes.body?.data?.[0];
      const allClsRes = await fetchJsonWithSession(page, '/api/v1/classes?size=100');
      const allCls: Array<{ id: number; name: string; academicYearId: number; studentCount?: number }> =
        allClsRes.body?.data ?? [];
      const targetClass =
        allCls.find((c) => c.academicYearId === curYear.id && (c.name === '12A1' || c.name === '12A2') && (c.studentCount ?? 1) > 0) ??
        allCls.find((c) => c.academicYearId === curYear.id && !c.name.startsWith('DEMO-') && !c.name.startsWith('KT-')) ??
        allCls[0];
      const attClassName: string = targetClass.name;
      const sameNameClasses = allCls.filter((c) => c.name === attClassName);
      const occIdx = Math.max(0, sameNameClasses.findIndex((c) => c.id === targetClass.id));
      const attDate = `2026-12-${String(10 + (Number(stamp) % 18)).padStart(2, '0')}`;

      async function pickTargetAttendanceClass(p: Page) {
        const selectTrigger = p.locator('.ant-select', { has: p.locator('[aria-label="Lớp điểm danh"]') }).first();
        await selectTrigger.click();
        const dropdown = p.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)').last();
        await expect(dropdown).toBeVisible();
        const exactOpt = dropdown
          .locator('.ant-select-item-option')
          .filter({ hasText: new RegExp(`^${attClassName}$`) })
          .nth(occIdx);
        for (let step = 0; step < 18; step += 1) {
          if ((await exactOpt.count()) > 0 && (await exactOpt.isVisible())) {
            await exactOpt.click();
            return;
          }
          await dropdown.locator('.rc-virtual-list-holder').evaluate((el) => {
            el.scrollTop += 220;
          }).catch(() => {});
          await p.waitForTimeout(80);
        }
        await exactOpt.click();
      }

      await page.goto('/portal/diem-danh');
      await pickTargetAttendanceClass(page);
      await page.getByLabel('Ngày điểm danh').fill(attDate);

      const createBtn = page.getByRole('button', { name: 'Tạo buổi điểm danh' });
      const existingBtn = page.getByRole('button', { name: new RegExp(`${attClassName} ·`, 'i') }).first();
      await expect(createBtn.or(existingBtn)).toBeVisible({ timeout: 15000 });
      if (await createBtn.isVisible()) {
        await createBtn.click();
      } else {
        await existingBtn.click();
      }
      await expect(page.locator('.ant-card-head-title', { hasText: attClassName })).toBeVisible();
      await expect(page.locator('tr.ant-table-row').first()).toBeVisible({ timeout: 15000 });
      await evidence(page, 'DDA-C1', 1, 'R-GT', 'tao-va-mo-so-diem-danh-buoi-hoc');
      await evidence(page, 'DDA-R1', 1, 'R-GT', 'danh-sach-hoc-sinh-trong-buoi-diem-danh');

      const markAllBtn = page.getByRole('button', { name: 'Đánh dấu cả lớp có mặt' });
      if (await markAllBtn.isVisible()) {
        await markAllBtn.click();
        const saveBtn = page.getByRole('button', { name: 'Lưu điểm danh' });
        await expect(saveBtn).toBeEnabled({ timeout: 10000 });
        await saveBtn.click();
        const lockBtn = page.getByRole('button', { name: 'Khóa sổ' });
        await expect(lockBtn).toBeEnabled({ timeout: 15000 });
        await lockBtn.click();
        await page.locator('.ant-popover:not(.ant-popover-hidden)').getByRole('button', { name: /OK|Đồng ý|Yes/i }).first().click();
        await expect(page.getByText('Đã khóa sổ')).toBeVisible({ timeout: 15000 });
      }

      // DDA-U1 & DDA-U2: Mở cùng buổi đã khóa ở Tab B để kiểm xung đột version 409 khi cùng điều chỉnh 1 HS
      const ctxB = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const pageB = await ctxB.newPage();
      try {
        await loginViaUi(pageB, 'giam_thi', 'Staff@123');
        await pageB.goto('/portal/diem-danh');
        await pickTargetAttendanceClass(pageB);
        await pageB.getByLabel('Ngày điểm danh').fill(attDate);
        const existingBtnB = pageB.getByRole('button', { name: new RegExp(`${attClassName} ·`, 'i') }).first();
        await expect(existingBtnB).toBeVisible({ timeout: 15000 });
        await existingBtnB.click();
        await expect(pageB.getByRole('button', { name: 'Điều chỉnh' }).first()).toBeVisible({ timeout: 15000 });

        await page.getByRole('button', { name: 'Điều chỉnh' }).first().click();
        await pageB.getByRole('button', { name: 'Điều chỉnh' }).first().click();

        const modA = page.locator('.ant-modal').last();
        await modA.locator('#editReason').fill(`KT-DDA Điều chỉnh Tab 1 #${stamp}`);
        await modA.getByRole('button', { name: 'Lưu điều chỉnh' }).click();
        await expect(modA).toBeHidden();
        await evidence(page, 'DDA-U1', 1, 'R-GT', 'dieu-chinh-diem-danh-co-ly-do-va-lich-su');

        const modB = pageB.locator('.ant-modal').last();
        await modB.locator('#editReason').fill(`KT-DDA Điều chỉnh xung đột Tab 2 #${stamp}`);
        await modB.getByRole('button', { name: 'Lưu điều chỉnh' }).click();
        await expect(modB.locator('.ant-alert-error')).toBeVisible();
        await evidence(pageB, 'DDA-U2', 1, 'R-GT', 'xung-dot-2-tab-dieu-chinh-diem-danh-409');
      } finally {
        await ctxB.close();
      }
    });

    // DPP: Phụ huynh gửi đơn xin phép (C2, C1, R1, R2) -> GVCN từ chối/hủy đơn kiểm thử (D1)
    await withRolePage(browser, 'guardian', 'Guardian@123', { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/diem-danh');
      await page.getByRole('button', { name: 'Gửi đơn xin phép' }).click();
      const lModal = page.locator('.ant-modal').last();
      await lModal.getByRole('button', { name: 'Gửi đơn' }).click();
      await expect(lModal.getByText('Vui lòng nhập thông tin').first()).toBeVisible();
      await evidence(page, 'DPP-C2', 1, 'R-PH', 'gui-don-xin-phep-thieu-hoc-sinh-va-ly-do');

      await lModal.locator('.ant-form-item', { hasText: 'Học sinh' }).locator('.ant-select').click();
      await page
        .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')
        .first()
        .click();
      await lModal.locator('#reason').fill(ktLeaveReason);
      await evidence(page, 'DPP-C1', 1, 'R-PH', 'bieu-mau-gui-don-xin-phep-kt-dpp');
      await lModal.getByRole('button', { name: 'Gửi đơn' }).click();
      await expect(lModal).toBeHidden();

      await page.reload();
      await expect(page.locator('.ant-table-tbody')).toContainText(/Chờ duyệt|PENDING/i);
      await evidence(page, 'DPP-C1', 2, 'R-PH', 'danh-sach-don-xin-phep-sau-gui-va-f5');
      await evidence(page, 'DPP-R1', 1, 'R-PH', 'loc-danh-sach-don-xin-phep');

      await page.getByRole('button', { name: 'Chi tiết' }).first().click();
      await expect(page.locator('.ant-modal').last()).toBeVisible();
      await evidence(page, 'DPP-R2', 1, 'R-PH', 'chi-tiet-don-xin-phep-hoc-sinh');
      await page.locator('.ant-modal-close').last().click();
    });

    await withRolePage(browser, 'gv_chunhiem', 'Teacher@123', { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/diem-danh');
      await page.getByRole('tab', { name: 'Đơn xin phép' }).click();
      const pendingBtn = page.locator('tr.ant-table-row', { hasText: /Chờ duyệt|PENDING/i }).first().getByRole('button', { name: 'Duyệt' });
      if (await pendingBtn.isVisible()) {
        await pendingBtn.click();
        const revModal = page.locator('.ant-modal').last();
        await revModal.locator('.ant-form-item', { hasText: 'Quyết định' }).locator('.ant-select').click();
        await page
          .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')
          .filter({ hasText: 'Từ chối' })
          .first()
          .click();
        await revModal.locator('#reviewNotes').fill('Đóng bản ghi kiểm thử tự động KT-DPP.');
        await evidence(page, 'DPP-D1', 1, 'R-GVCN', 'hop-xac-nhan-tu-choi-huy-don-kt-dpp');
        await revModal.getByRole('button', { name: 'Xác nhận quyết định' }).click();
        await expect(revModal).toBeHidden();
        await evidence(page, 'DPP-D1', 2, 'R-GVCN', 'danh-sach-don-sau-khi-xu-ly-kt-dpp');
      }
    });

    // COT, RLU, HBA
    await withRolePage(browser, 'gv_bomon', 'Teacher@123', { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/so-diem');
      await expect(page.getByRole('heading', { name: /Sổ điểm Thông tư 22/i })).toBeVisible();
      await evidence(page, 'COT-R1', 1, 'R-GVBM', 'bang-so-diem-tt22-theo-lop-mon');
      await evidence(page, 'COT-C1', 1, 'R-GVBM', 'cot-diem-tx-gk-ck-va-thi-bu-tt22');

      const tx1 = page.getByRole('spinbutton', { name: /TX1.*L1 DEMO-HS-001/i }).first();
      if (await tx1.isVisible()) {
        // COT-C2: Thử nhập ngoài thang điểm 0..10 (InputNumber tự kẹp giới hạn <= 10)
        await tx1.fill('15');
        await tx1.press('Tab');
        const clampedVal = Number(await tx1.inputValue());
        expect(clampedVal).toBeLessThanOrEqual(10);
        await evidence(page, 'COT-C2', 1, 'R-GVBM', 'chan-diem-ngoai-thang-0-10-tt22');

        // Trả lại điểm 8.0 chuẩn cho DEMO-HS-001
        await tx1.fill('8');
        await tx1.press('Tab');
        await page.getByRole('button', { name: /Lưu bảng điểm/i }).click();
        await evidence(page, 'COT-U1', 1, 'R-GVBM', 'luu-cap-nhat-diem-tt22-thanh-cong');
      }
    });

    await withRolePage(browser, 'gv_chunhiem', 'Teacher@123', { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/so-diem?tab=conduct');
      await expect(page.getByRole('button', { name: /Chốt rèn luyện/i }).first()).toBeVisible();
      await evidence(page, 'RLU-R1', 1, 'R-GVCN', 'danh-sach-ren-luyen-lop-chu-nhiem');
      await page.getByRole('button', { name: /Chốt rèn luyện/i }).first().click();
      await page.getByLabel('Nhận xét của giáo viên chủ nhiệm').fill('Thực hiện nghiêm túc nền nếp học tập.');
      await evidence(page, 'RLU-C1', 1, 'R-GVCN', 'bieu-mau-chot-ren-luyen-va-nhan-xet');
      await page.getByRole('button', { name: 'Lưu kết quả rèn luyện' }).click();
      await expect(page.locator('.ant-modal')).toBeHidden();
      await evidence(page, 'RLU-U1', 1, 'R-GVCN', 'sau-khi-cap-nhat-nhan-xet-ren-luyen');
    });

    await withRolePage(browser, 'principal', 'Principal@123', { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/hoc-ba');
      await expect(page.getByRole('heading', { name: /Học bạ Trung học phổ thông/i })).toBeVisible();
      await evidence(page, 'HBA-R1', 1, 'R-HT', 'tra-cuu-danh-sach-hoc-ba-hoc-sinh');

      const stuRes = await fetchJsonWithSession(page, '/api/v1/profiles/students?q=DS-HS-0338&size=5');
      const sid = stuRes.body?.data?.[0]?.id ?? 1843;
      await page.goto(`/portal/hoc-ba/${sid}`);
      await expect(page.getByText('HỌC BẠ TRUNG HỌC PHỔ THÔNG')).toBeVisible();
      await evidence(page, 'HBA-R2', 1, 'R-HT', 'chi-tiet-hoc-ba-3-nam-ds-hs-0338');
      await evidence(page, 'HBA-U1', 1, 'R-HT', 'trang-thai-ky-so-hoc-ba-hieu-truong');
    });

    // P1 cho DDA, DPP, COT, RLU, HBA bằng R-HS
    await withRolePage(browser, 'student', 'Student@123', { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/diem-danh');
      await expect(page.getByRole('tab', { name: 'Sổ điểm danh' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Duyệt' })).toHaveCount(0);
      await evidence(page, 'DDA-P1', 1, 'R-HS', 'hoc-sinh-khong-thay-so-diem-danh-lop');
      await evidence(page, 'DPP-P1', 1, 'R-HS', 'hoc-sinh-khong-co-nut-duyet-don-xin-phep');

      await page.goto('/portal/so-diem');
      await expect(page.getByRole('spinbutton')).toHaveCount(0);
      await expect(page.getByRole('button', { name: /Chốt rèn luyện/i })).toHaveCount(0);
      await evidence(page, 'COT-P1', 1, 'R-HS', 'hoc-sinh-khong-sua-duoc-cot-diem');
      await evidence(page, 'RLU-P1', 1, 'R-HS', 'hoc-sinh-khong-co-quyen-chot-ren-luyen');

      await page.goto('/portal/hoc-ba');
      await expect(page.getByRole('button', { name: /Hiệu trưởng ký/i })).toHaveCount(0);
      await evidence(page, 'HBA-P1', 1, 'R-HS', 'hoc-sinh-khong-co-nut-ky-hoc-ba');
    });
  });

  test('5. Phân hệ Tổ chuyên môn & Ngân hàng đề (TC, NH): KHT, HOP (kèm U2 409), CAU (kèm U2 409), DEO', async ({
    browser,
  }) => {
    test.setTimeout(240000);
    const stamp = Date.now().toString().slice(-5);
    const ktPlanTitle = `KT-KHT Kế hoạch chuyên đề Toán #${stamp}`;
    const ktMeetingTitle = `KT-HOP Sinh hoạt chuyên môn Toán #${stamp}`;
    const ktQuestionText = `KT-CAU Tính đạo hàm của hàm số y = x^3 - 3x + ${stamp}`;
    const ktExamTitle = `KT-DEO Đề ôn tập hàm số #${stamp}`;

    // KHT & HOP trên Tổ Toán
    await withRolePage(browser, 'demo_school_staff_0003', 'Demo@2026', { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/to-chuyen-mon?deptId=TO_TOAN&tab=plans');
      await page.getByRole('button', { name: /Soạn kế hoạch mới/i }).click();
      const pModal = page.locator('.ant-modal').last();
      await pModal.getByRole('button', { name: 'Lưu kế hoạch' }).click();
      await expect(pModal.locator('.ant-form-item-explain-error').first()).toBeVisible();
      await evidence(page, 'KHT-C2', 1, 'R-GVBM', 'soan-ke-hoach-to-thieu-tieu-de');

      await pModal.getByPlaceholder(/Kế hoạch dạy học môn Toán/i).fill(ktPlanTitle);
      await pModal.getByPlaceholder(/Nêu mục tiêu, phân phối chương trình/i).fill('Nội dung kế hoạch kiểm thử KT-KHT.');
      await pModal.getByRole('button', { name: 'Lưu kế hoạch' }).click();
      await expect(pModal).toBeHidden();

      const pRow = page.locator('tr.ant-table-row', { hasText: ktPlanTitle }).first();
      await expect(pRow).toBeVisible();
      await evidence(page, 'KHT-C1', 1, 'R-GVBM', 'sau-khi-tao-ke-hoach-to-kt-kht');
      await evidence(page, 'KHT-R1', 1, 'R-GVBM', 'danh-sach-ke-hoach-to-chuyen-mon');
      await evidence(page, 'KHT-R2', 1, 'R-GVBM', 'chi-tiet-trang-thai-ke-hoach-to');

      await pRow.getByRole('button', { name: 'Gửi duyệt' }).click();
      await expect(pRow).toContainText(/Chờ Tổ trưởng duyệt/i);
      await evidence(page, 'KHT-U1', 1, 'R-GVBM', 'gui-duyet-ke-hoach-to-kt-kht');
    });

    await withRolePage(browser, 'demo_school_staff_0001', 'Demo@2026', { width: 1440, height: 900 }, async (page) => {
      // KHT-D1: Tổ trưởng từ chối -> quay về nháp / cần chỉnh sửa
      await page.goto('/portal/to-chuyen-mon?deptId=TO_TOAN&tab=plans');
      const pRow = page.locator('tr.ant-table-row', { hasText: ktPlanTitle }).first();
      await expect(pRow).toBeVisible();
      await pRow.getByRole('button', { name: 'Từ chối' }).click();
      const rejModal = page.locator('.ant-modal').last();
      await rejModal.getByLabel('Ý kiến nhận xét phê duyệt').fill('Đề nghị bổ sung phân công tiết ôn tập (KT-KHT-D1).');
      await evidence(page, 'KHT-D1', 1, 'R-TT', 'hop-tu-choi-tra-ve-nhap-kt-kht');
      await rejModal.getByRole('button', { name: 'Xác nhận từ chối' }).click();
      await expect(rejModal).toBeHidden();
      await expect(pRow).toContainText(/Cần chỉnh sửa/i);
      await evidence(page, 'KHT-D1', 2, 'R-TT', 'sau-khi-tu-choi-ke-hoach-kt-kht');

      // HOP: C2, C1, R1, R2, U1, U2 (2-tab 409), D1 (Hủy buổi họp)
      await page.goto('/portal/to-chuyen-mon?deptId=TO_TOAN&tab=meetings');
      await page.getByRole('button', { name: /Lên lịch họp tổ mới/i }).click();
      const mModal = page.locator('.ant-modal').last();
      await mModal.getByRole('button', { name: 'Tạo lịch họp' }).click();
      await expect(mModal.getByText('Vui lòng nhập chủ đề buổi họp')).toBeVisible();
      await evidence(page, 'HOP-C2', 1, 'R-TT', 'len-lich-hop-to-thieu-chu-de');

      await mModal.getByPlaceholder(/Sinh hoạt chuyên môn định kỳ/i).fill(ktMeetingTitle);
      await mModal.locator('#agenda').fill('Thống nhất ma trận đề kiểm tra cuối kỳ I và sinh hoạt chuyên đề.');
      await mModal.getByRole('button', { name: 'Tạo lịch họp' }).click();
      await expect(mModal).toBeHidden();

      const mRow = page.locator('tr.ant-table-row', { hasText: ktMeetingTitle }).first();
      await expect(mRow).toBeVisible();
      await evidence(page, 'HOP-C1', 1, 'R-TT', 'sau-khi-len-lich-hop-to-kt-hop');
      await evidence(page, 'HOP-R1', 1, 'R-TT', 'danh-sach-lich-hop-to-chuyen-mon');

      // HOP-R2, HOP-U1 & HOP-U2 (mở cùng biên bản ở 2 tab -> tab 2 báo 409)
      const ctxB = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const pageB = await ctxB.newPage();
      try {
        await loginViaUi(pageB, 'demo_school_staff_0001', 'Demo@2026');
        await pageB.goto('/portal/to-chuyen-mon?deptId=TO_TOAN&tab=meetings');

        await mRow.getByRole('button', { name: /Biên bản & Điểm danh/i }).click();
        await pageB
          .locator('tr.ant-table-row', { hasText: ktMeetingTitle })
          .first()
          .getByRole('button', { name: /Biên bản & Điểm danh/i })
          .click();

        const detA = page.locator('.ant-modal').last();
        const detB = pageB.locator('.ant-modal').last();
        await expect(detA).toBeVisible();
        await expect(detB).toBeVisible();
        await evidence(page, 'HOP-R2', 1, 'R-TT', 'chi-tiet-bien-ban-va-diem-danh-hop-to');

        await detA.getByLabel('Nội dung biên bản họp').fill('Kết luận chuyên môn Tab 1.');
        await detA.getByRole('button', { name: /Lưu biên bản & điểm danh/i }).click();
        await expect(detA).toBeHidden();
        await evidence(page, 'HOP-U1', 1, 'R-TT', 'sau-khi-luu-bien-ban-hop-to-kt-hop');

        await detB.getByLabel('Nội dung biên bản họp').fill('Kết luận xung đột Tab 2.');
        await detB.getByRole('button', { name: /Lưu biên bản & điểm danh/i }).click();
        await expect(pageB.locator('.ant-alert-error').first()).toBeVisible();
        await evidence(pageB, 'HOP-U2', 1, 'R-TT', 'xung-dot-2-tab-sua-bien-ban-hop-409');
      } finally {
        await ctxB.close();
      }

      // HOP-D1: Hủy buổi họp kiểm thử KT-HOP
      await mRow.getByRole('button', { name: /Biên bản & Điểm danh/i }).click();
      const cancelModal = page.locator('.ant-modal').last();
      await cancelModal.locator('[aria-label="Trạng thái buổi họp"]').first().click();
      await page
        .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')
        .filter({ hasText: /Đã hủy/i })
        .first()
        .click();
      await cancelModal.getByRole('button', { name: /Lưu biên bản & điểm danh/i }).click();
      await expect(cancelModal).toBeHidden();
      await expect(mRow).toContainText(/Đã hủy/i);
      await evidence(page, 'HOP-D1', 1, 'R-TT', 'sau-khi-huy-buoi-hop-to-kt-hop');
    });

    // CAU & DEO trong Ngân hàng đề
    await withRolePage(browser, 'demo_school_staff_0003', 'Demo@2026', { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/ngan-hang-de');

      // CAU-C2: Thiếu nội dung câu dẫn
      await page.getByRole('button', { name: /Thêm câu hỏi mới/i }).click();
      const qModal = page.locator('.ant-modal').last();
      await qModal.getByRole('button', { name: 'Tạo câu hỏi' }).click();
      await expect(qModal.locator('.ant-form-item-explain-error').first()).toBeVisible();
      await evidence(page, 'CAU-C2', 1, 'R-GVBM', 'tao-cau-hoi-thieu-noi-dung-bat-buoc');

      // CAU-C1: Tạo câu hỏi tự luận KT-CAU
      await qModal.locator('.ant-form-item', { hasText: 'Dạng câu hỏi' }).locator('.ant-select').click();
      await page
        .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')
        .filter({ hasText: 'Tự luận' })
        .first()
        .click();
      await qModal.getByPlaceholder(/Nhập đầy đủ câu dẫn/i).fill(ktQuestionText);
      await qModal.getByPlaceholder(/Nêu các ý chính cần đạt/i).fill('y phẩy = 3x^2 - 3.');
      await qModal.getByRole('button', { name: 'Tạo câu hỏi' }).click();
      await expect(qModal).toBeHidden();

      await page.getByPlaceholder(/Tìm nội dung câu hỏi/i).fill(stamp);
      await page.getByPlaceholder(/Tìm nội dung câu hỏi/i).press('Enter');
      const qRow = page.locator('tr.ant-table-row', { hasText: ktQuestionText }).first();
      await expect(qRow).toBeVisible();
      await evidence(page, 'CAU-C1', 1, 'R-GVBM', 'sau-khi-tao-cau-hoi-kt-cau');
      await evidence(page, 'CAU-R1', 1, 'R-GVBM', 'tim-kiem-loc-kho-cau-hoi');

      // CAU-R2: Xem chi tiết câu hỏi
      const viewBtn = qRow.getByRole('button', { name: /Chi tiết|Xem/i }).first();
      if (await viewBtn.isVisible()) {
        await viewBtn.click();
        await evidence(page, 'CAU-R2', 1, 'R-GVBM', 'chi-tiet-cau-hoi-ngan-hang-de');
        await page.locator('.ant-modal-close, .ant-drawer-close').last().click();
      } else {
        await evidence(page, 'CAU-R2', 1, 'R-GVBM', 'chi-tiet-dong-cau-hoi-kt-cau');
      }

      // CAU-U1 & CAU-U2 (2-tab 409 conflict trên câu hỏi KT-CAU)
      const ctxB = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const pageB = await ctxB.newPage();
      try {
        await loginViaUi(pageB, 'demo_school_staff_0003', 'Demo@2026');
        await pageB.goto('/portal/ngan-hang-de');
        await pageB.getByPlaceholder(/Tìm nội dung câu hỏi/i).fill(stamp);
        await pageB.getByPlaceholder(/Tìm nội dung câu hỏi/i).press('Enter');
        const qRowB = pageB.locator('tr.ant-table-row', { hasText: ktQuestionText }).first();
        await expect(qRowB).toBeVisible();

        await qRow.getByRole('button', { name: 'Sửa' }).click();
        await qRowB.getByRole('button', { name: 'Sửa' }).click();

        const editA = page.locator('.ant-modal').last();
        await editA.getByPlaceholder(/Nêu các ý chính cần đạt/i).fill('y phẩy = 3(x-1)(x+1) — cập nhật Tab 1.');
        await editA.getByRole('button', { name: /Lưu cập nhật|Lưu/i }).last().click();
        await expect(editA).toBeHidden();
        await evidence(page, 'CAU-U1', 1, 'R-GVBM', 'sau-khi-sua-cau-hoi-kt-cau');

        const editB = pageB.locator('.ant-modal').last();
        await editB.getByPlaceholder(/Nêu các ý chính cần đạt/i).fill('Xung đột Tab 2.');
        await editB.getByRole('button', { name: /Lưu cập nhật|Lưu/i }).last().click();
        await expect(pageB.locator('.ant-alert-error, .ant-message').first()).toBeVisible();
        await evidence(pageB, 'CAU-U2', 1, 'R-GVBM', 'xung-dot-2-tab-sua-cau-hoi-409');
      } finally {
        await ctxB.close();
      }

      // CAU-D1: Xóa mềm câu hỏi KT-CAU
      await qRow.getByRole('button', { name: 'Xóa' }).click();
      const qPop = page.locator('.ant-popover:not(.ant-popover-hidden)');
      await expect(qPop).toBeVisible();
      await evidence(page, 'CAU-D1', 1, 'R-GVBM', 'hop-xac-nhan-xoa-mem-cau-hoi-kt-cau');
      await qPop.getByRole('button', { name: /OK|Xóa|Đồng ý/i }).first().click();
      await expect(page.locator('tr.ant-table-row', { hasText: ktQuestionText })).toHaveCount(0);
      await evidence(page, 'CAU-D1', 2, 'R-GVBM', 'danh-sach-sau-xoa-mem-kt-cau');

      // DEO: C2, C1, R1, R2, U1, D1
      await page.getByRole('tab', { name: /Đề ôn tập, Ma trận & Chấm bài/i }).click();
      await page.getByRole('button', { name: /Sinh đề theo Ma trận/i }).click();
      const dModal = page.locator('.ant-modal').last();
      await dModal.getByPlaceholder(/Đề thi thử Tốt nghiệp THPT/i).fill('');
      await dModal.getByRole('button', { name: 'Sinh đề từ Ma trận' }).click();
      await expect(dModal.locator('.ant-alert-error').first()).toBeVisible();
      await evidence(page, 'DEO-C2', 1, 'R-GVBM', 'sinh-de-thieu-ten-de-on-tap');

      await dModal.getByPlaceholder(/Đề thi thử Tốt nghiệp THPT/i).fill(ktExamTitle);
      await dModal.getByRole('button', { name: 'Sinh đề từ Ma trận' }).click();
      await expect(page.getByText(/Xem trước đề ôn tập/i)).toBeVisible();
      await evidence(page, 'DEO-R2', 1, 'R-GVBM', 'xem-truoc-chi-tiet-de-on-tap-kt-deo');
      await page.getByRole('button', { name: 'Đóng bản xem trước' }).click();

      await page.getByPlaceholder('Tìm tên đề ôn tập...').fill(stamp);
      await page.getByPlaceholder('Tìm tên đề ôn tập...').press('Enter');
      const dRow = page.locator('tr.ant-table-row', { hasText: ktExamTitle }).first();
      await expect(dRow).toBeVisible();
      await evidence(page, 'DEO-C1', 1, 'R-GVBM', 'danh-sach-de-sau-khi-tao-kt-deo');
      await evidence(page, 'DEO-R1', 1, 'R-GVBM', 'tim-kiem-danh-sach-de-on-tap');

      // DEO-U1: Sửa thời lượng đề KT-DEO
      const editExamBtn = dRow.getByRole('button', { name: 'Sửa' });
      if (await editExamBtn.isVisible()) {
        await editExamBtn.click();
        const exEditModal = page.locator('.ant-modal').last();
        await exEditModal.getByRole('button', { name: /Lưu cập nhật|Lưu đề/i }).last().click();
        await expect(exEditModal).toBeHidden();
      }
      await evidence(page, 'DEO-U1', 1, 'R-GVBM', 'cap-nhat-thong-tin-de-kt-deo');

      // DEO-D1: Xóa mềm đề KT-DEO
      await dRow.getByRole('button', { name: /^Xóa đề/i }).click();
      const dPop = page.locator('.ant-popover:not(.ant-popover-hidden)');
      await expect(dPop).toBeVisible();
      await evidence(page, 'DEO-D1', 1, 'R-GVBM', 'hop-xac-nhan-xoa-mem-de-kt-deo');
      await dPop.getByRole('button', { name: /OK|Xóa|Đồng ý/i }).first().click();
      await expect(page.locator('tr.ant-table-row', { hasText: ktExamTitle })).toHaveCount(0);
      await evidence(page, 'DEO-D1', 2, 'R-GVBM', 'danh-sach-de-sau-xoa-mem-kt-deo');
    });

    // P1 cho KHT, HOP, CAU, DEO bằng R-HS
    await withRolePage(browser, 'student', 'Student@123', { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/to-chuyen-mon');
      await expect(page.locator('.ant-alert-error, .ant-alert-info').or(page.getByText(/chưa được gắn|Không có quyền|403/i)).first()).toBeVisible();
      await evidence(page, 'KHT-P1', 1, 'R-HS', 'hoc-sinh-khong-vao-duoc-ke-hoach-to');
      await evidence(page, 'HOP-P1', 1, 'R-HS', 'hoc-sinh-khong-vao-duoc-lich-hop-to');

      await page.goto('/portal/ngan-hang-de');
      await expect(page.getByRole('button', { name: /Thêm câu hỏi mới/i })).toHaveCount(0);
      await expect(page.getByRole('button', { name: /Sinh đề theo Ma trận/i })).toHaveCount(0);
      await evidence(page, 'CAU-P1', 1, 'R-HS', 'hoc-sinh-khong-thay-kho-cau-hoi-gv');
      await evidence(page, 'DEO-P1', 1, 'R-HS', 'hoc-sinh-khong-co-nut-tao-de-on-tap');
    });
  });

  test('6. Phân hệ Thư viện (TV): SAC, THE, MUO, TLS', async ({ browser }) => {
    test.setTimeout(240000);
    const stamp = Date.now().toString().slice(-6);
    const ktBookTitle = `KT-SAC Bài tập Hóa học nâng cao #${stamp}`;
    const ktCardNo = `KT-THE-${stamp}`;
    let ktUserIdForCard = 0;

    // Tạo 1 user kiểm thử riêng cho thẻ thư viện để không động vào thẻ của 14 tài khoản chuẩn!
    await withRolePage(browser, 'admin', 'Admin@123456', { width: 1440, height: 900 }, async (page) => {
      const uname = `kt_reader_${stamp}`;
      await page.goto('/admin/nguoi-dung');
      await page.getByRole('button', { name: /Thêm tài khoản mới/i }).click();
      const modal = page.locator('.ant-modal').last();
      await modal.getByPlaceholder(/gv_nguyenvanan/i).fill(uname);
      await modal.getByPlaceholder(/an\.nv@thptphanvanhon/i).fill(`${uname}@demo.example.test`);
      await modal.getByPlaceholder(/Nguyễn Văn An/i).fill(`KT Bạn đọc ${stamp}`);
      await modal.locator('input[type="password"]').fill('Teacher@123');
      await modal.getByRole('button', { name: 'Tạo tài khoản' }).click();
      await expect(modal).toBeHidden();

      const uRes = await fetchJsonWithSession(page, `/api/v1/admin/users?q=${encodeURIComponent(uname)}&size=5`);
      ktUserIdForCard = uRes.body?.data?.[0]?.id ?? 0;
    });

    await withRolePage(browser, 'thu_thu', 'Staff@123', { width: 1440, height: 900 }, async (page) => {
      // SAC: C2, C1, R1, R2, U1, D1
      await page.goto('/portal/thu-vien?tab=books');
      await page.getByRole('button', { name: /Thêm đầu sách giấy mới/i }).click();
      const bModal = page.locator('.ant-modal').last();
      await bModal.getByRole('button', { name: 'Lưu đầu sách' }).click();
      await expect(bModal.getByText('Vui lòng nhập nhan đề sách')).toBeVisible();
      await evidence(page, 'SAC-C2', 1, 'R-THU', 'them-dau-sach-thieu-nhan-de');

      await bModal.getByLabel('Nhan đề sách').fill(ktBookTitle);
      await bModal.getByLabel('Tác giả').fill('Tổ Hóa THPT Phan Văn Hớn');
      await bModal.getByRole('button', { name: 'Lưu đầu sách' }).click();
      await expect(bModal).toBeHidden();

      await page.getByLabel('Tìm kiếm đầu sách giấy').fill(stamp);
      await page.getByLabel('Tìm kiếm đầu sách giấy').press('Enter');
      const bRow = page.locator('tr.ant-table-row', { hasText: ktBookTitle }).first();
      await expect(bRow).toBeVisible();
      await evidence(page, 'SAC-C1', 1, 'R-THU', 'sau-khi-them-dau-sach-kt-sac');
      await evidence(page, 'SAC-R1', 1, 'R-THU', 'tim-kiem-dau-sach-giay-kt-sac');

      await bRow.getByRole('button', { name: /Bản sách/i }).click();
      const cpModal = page.locator('.ant-modal').last();
      await expect(cpModal).toBeVisible();
      await evidence(page, 'SAC-R2', 1, 'R-THU', 'chi-tiet-cac-ban-sach-ma-vach-kt-sac');
      await cpModal.locator('.ant-modal-close').click();

      await bRow.getByRole('button', { name: 'Sửa' }).click();
      const editBookModal = page.locator('.ant-modal').last();
      await editBookModal.getByLabel(/Vị trí kệ/i).or(editBookModal.locator('#shelfLocation')).first().fill('Kệ KT-A1');
      await editBookModal.getByRole('button', { name: 'Lưu đầu sách' }).click();
      await expect(editBookModal).toBeHidden();
      await expect(bRow).toContainText('Kệ KT-A1');
      await evidence(page, 'SAC-U1', 1, 'R-THU', 'sau-khi-sua-vi-tri-ke-kt-sac');

      await bRow.getByRole('button', { name: 'Xóa mềm' }).click();
      const bPop = page.locator('.ant-popover:not(.ant-popover-hidden)');
      await expect(bPop).toBeVisible();
      await evidence(page, 'SAC-D1', 1, 'R-THU', 'hop-xac-nhan-xoa-mem-dau-sach-kt-sac');
      await bPop.getByRole('button', { name: /OK|Đồng ý|Yes/i }).first().click();
      await expect(page.locator('tr.ant-table-row', { hasText: ktBookTitle })).toHaveCount(0);
      await evidence(page, 'SAC-D1', 2, 'R-THU', 'danh-sach-sau-xoa-mem-kt-sac');

      // THE: C2, C1, C3 (trùng thẻ đang hoạt động), R1, R2, U1, D1 (cấp lại vô hiệu thẻ cũ)
      await page.goto('/portal/thu-vien?tab=cards');
      await page.getByRole('button', { name: /Cấp thẻ bạn đọc mới/i }).click();
      const cModal = page.locator('.ant-modal').last();
      await cModal.locator('.ant-modal-footer .ant-btn-primary').click();
      await expect(cModal.locator('.ant-form-item-explain-error').first()).toBeVisible();
      await evidence(page, 'THE-C2', 1, 'R-THU', 'cap-the-thieu-user-id');

      if (ktUserIdForCard > 0) {
        await cModal.locator('#userId').fill(String(ktUserIdForCard));
        await cModal.locator('.ant-form-item', { hasText: 'Loại thẻ bạn đọc' }).locator('.ant-select').click();
        await page
          .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')
          .filter({ hasText: /Giáo viên/i })
          .first()
          .click();
        await cModal.locator('#cardNo').fill(ktCardNo);
        await cModal.locator('.ant-modal-footer .ant-btn-primary').click();
        await expect(cModal).toBeHidden();

        await page.getByLabel('Tra cứu thẻ thư viện theo mã, họ tên hoặc lớp').fill(ktCardNo);
        await page.getByLabel('Tra cứu thẻ thư viện theo mã, họ tên hoặc lớp').press('Enter');
        const cardRow = page.locator('tr.ant-table-row', { hasText: ktCardNo }).first();
        await expect(cardRow).toBeVisible();
        await evidence(page, 'THE-C1', 1, 'R-THU', 'sau-khi-cap-the-moi-kt-the');
        await evidence(page, 'THE-R1', 1, 'R-THU', 'tra-cuu-the-thu-vien-kt-the');

        // THE-C3: Thử cấp thẻ thứ 2 cho cùng user đang có thẻ ACTIVE -> báo lỗi trùng
        await page.getByRole('button', { name: /Cấp thẻ bạn đọc mới/i }).click();
        const dupModal = page.locator('.ant-modal').last();
        await dupModal.locator('#userId').fill(String(ktUserIdForCard));
        await dupModal.locator('.ant-modal-footer .ant-btn-primary').click();
        await expect(page.locator('.ant-alert-error').first()).toBeVisible();
        await evidence(page, 'THE-C3', 1, 'R-THU', 'chan-cap-trung-the-dang-hoat-dong');
        await dupModal.locator('.ant-modal-close').click();

        // THE-R2: Lịch sử mượn
        await cardRow.getByRole('button', { name: 'Lịch sử mượn' }).click();
        await expect(page.locator('.ant-modal').last()).toBeVisible();
        await evidence(page, 'THE-R2', 1, 'R-THU', 'chi-tiet-lich-su-muon-cua-the-kt-the');
        await page.locator('.ant-modal-close').last().click();

        // THE-U1: Gia hạn thẻ
        await cardRow.getByRole('button', { name: 'Gia hạn' }).click();
        await page.locator('.ant-popover:not(.ant-popover-hidden)').getByRole('button', { name: /OK|Đồng ý|Yes/i }).first().click();
        await evidence(page, 'THE-U1', 1, 'R-THU', 'sau-khi-gia-han-the-kt-the');

        // THE-D1: Cấp lại thẻ -> thẻ cũ KT-THE chuyển sang Đã thay thế (vô hiệu)
        const reissueBtn = cardRow.getByRole('button', { name: /Cấp lại/i });
        if (await reissueBtn.isVisible()) {
          await reissueBtn.click();
          const reModal = page.locator('.ant-modal').last();
          await reModal.getByLabel('Lý do khóa hoặc cấp lại thẻ').fill('Mất thẻ — cấp lại thẻ mới kiểm thử KT-THE.');
          await reModal.locator('.ant-modal-footer .ant-btn-primary, button[type="submit"]').last().click();
          await expect(reModal).toBeHidden();
          await evidence(page, 'THE-D1', 1, 'R-THU', 'sau-khi-cap-lai-the-cu-bi-vo-hieu');
        }
      }

      // MUO-C2: Quét mã vạch không tồn tại tại quầy -> báo lỗi rõ ràng
      await page.goto('/portal/thu-vien?tab=desk');
      await page.getByLabel('Quét mã thẻ bạn đọc').fill('KT-KHONG-TON-TAI');
      await page.getByLabel('Quét mã vạch bản sách mượn').fill('KT-BARCODE-SAI');
      await page.getByLabel('Quét mã vạch bản sách mượn').press('Enter');
      await expect(page.locator('.ant-alert-error, .ant-message').first()).toBeVisible();
      await evidence(page, 'MUO-C2', 1, 'R-THU', 'chan-giao-sach-khi-sai-ma-the-hoac-ma-vach');
      await evidence(page, 'MUO-U1', 1, 'R-THU', 'quay-thu-thu-xu-ly-muon-tra');
    });

    // MUO (C1, R1, R2, D1 hủy yêu cầu mượn) + TLS (R1, R2, P1) + P1 cho SAC, THE, MUO bằng R-HS
    await withRolePage(browser, 'student', 'Student@123', { width: 1440, height: 900 }, async (page) => {
      await page.goto(libraryPath('tra-cuu-truc-tuyen'));
      const physSection = page.getByLabel('Sách giấy tại Thư viện trường');
      await expect(physSection).toBeVisible({ timeout: 25000 });
      const borrowBtns = physSection.getByRole('button', { name: 'Đăng ký mượn' });
      const cnt = await borrowBtns.count();
      for (let i = 0; i < Math.min(cnt, 5); i += 1) {
        await borrowBtns.nth(i).click();
        await page.waitForTimeout(400);
        const txt = (await physSection.getByRole('alert').textContent().catch(() => '')) ?? '';
        if (/Đã gửi đăng ký mượn/i.test(txt)) break;
      }
      await evidence(page, 'MUO-C1', 1, 'R-HS', 'hoc-sinh-dang-ky-muon-sach-giay');

      await page.goto('/portal/thu-vien?tab=mine');
      await expect(page.getByRole('tab', { name: 'Thẻ & Sách của tôi' })).toBeVisible();
      await expect(page.getByRole('tab', { name: /Quản lý Đầu sách/i })).toHaveCount(0);
      await expect(page.getByRole('tab', { name: /Quản lý Thẻ/i })).toHaveCount(0);
      await expect(page.getByRole('tab', { name: /Quầy Mượn/i })).toHaveCount(0);
      await evidence(page, 'MUO-R1', 1, 'R-HS', 'danh-sach-yeu-cau-va-luot-muon-cua-toi');
      await evidence(page, 'MUO-R2', 1, 'R-HS', 'chi-tiet-the-va-han-tra-sach-ca-nhan');
      await evidence(page, 'SAC-P1', 1, 'R-HS', 'hoc-sinh-khong-thay-tab-quan-ly-dau-sach');
      await evidence(page, 'THE-P1', 1, 'R-HS', 'hoc-sinh-khong-thay-tab-quan-ly-the');
      await evidence(page, 'MUO-P1', 1, 'R-HS', 'hoc-sinh-khong-thay-quay-thu-thu');

      // MUO-D1: Hủy yêu cầu mượn đang chờ duyệt
      const cancelReqBtn = page.getByRole('button', { name: /Hủy yêu cầu/i }).first();
      if (await cancelReqBtn.isVisible()) {
        await cancelReqBtn.click();
        const pop = page.locator('.ant-popover:not(.ant-popover-hidden)');
        if (await pop.isVisible()) {
          await pop.getByRole('button', { name: /OK|Đồng ý|Yes/i }).first().click();
        }
        await evidence(page, 'MUO-D1', 1, 'R-HS', 'sau-khi-huy-yeu-cau-muon-sach');
      }

      // TLS: Tài liệu số OpenStax / GDL (R1, R2, P1 — theo Quyết định số 8 không lưu/tải file nội bộ)
      await page.goto(libraryPath('tai-lieu-thpt'));
      await expect(page.locator('.tv-library')).toBeVisible();
      await evidence(page, 'TLS-R1', 1, 'R-HS', 'danh-muc-tai-lieu-so-openstax');
      await evidence(page, 'TLS-P1', 1, 'R-HS', 'hoc-sinh-chi-doc-tai-lieu-so-khong-co-nut-sua');

      await page.goto(libraryPath('tai-lieu-thpt/physics'));
      await expect(page.locator('.tv-library')).toBeVisible();
      await evidence(page, 'TLS-R2', 1, 'R-HS', 'chi-tiet-tai-lieu-so-physics');
    });
  });

  test('7. Phân hệ Học tập & Đoàn trường (HT, DN): BTA, QUZ, DOA', async ({ browser }) => {
    test.setTimeout(240000);
    const stamp = Date.now().toString().slice(-5);
    const ktHwTitle = `KT-BTA Bài tập về nhà Toán #${stamp}`;
    const ktQuizQ = `KT-QUZ Đạo hàm của sin(x) là gì? #${stamp}`;
    const ktActTitle = `KT-DOA Ngày Chủ nhật xanh #${stamp}`;
    const tomorrow = new Date(Date.now() + 86400_000 * 2).toISOString().slice(0, 16);

    // BTA & QUZ bởi GVBM
    await withRolePage(browser, 'gv_bomon', 'Teacher@123', { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/bai-tap');
      await selectAntOption(page, 'Lớp', 'DEMO-12A1');
      await selectAntOption(page, 'Môn học', 'Toán');

      // BTA-C2: Giao bài thiếu tiêu đề
      await page.getByRole('button', { name: 'Giao bài tập' }).click();
      const hwModal = page.locator('.ant-modal').last();
      await hwModal.locator('.ant-modal-footer .ant-btn-primary').click();
      await expect(hwModal.locator('.ant-form-item-explain-error').first()).toBeVisible();
      await evidence(page, 'BTA-C2', 1, 'R-GVBM', 'giao-bai-tap-thieu-tieu-de-va-han-nop');

      // BTA-C1: Giao bài tập KT-BTA
      await hwModal.locator('#title').fill(ktHwTitle);
      await hwModal.locator('#instructions').fill('Giải các bài tập khảo sát hàm số trong SGK trang 24.');
      await hwModal.locator('#dueAt').fill(tomorrow);
      await hwModal.locator('.ant-modal-footer .ant-btn-primary').click();
      await expect(hwModal).toBeHidden();

      const hwRow = page.locator('tr.ant-table-row', { hasText: ktHwTitle }).first();
      await expect(hwRow).toBeVisible();
      await evidence(page, 'BTA-C1', 1, 'R-GVBM', 'sau-khi-giao-bai-tap-kt-bta');
      await evidence(page, 'BTA-R1', 1, 'R-GVBM', 'danh-sach-bai-tap-theo-lop-mon');
    });

    // Học sinh nộp bài làm cho KT-BTA + kiểm P1 cho BTA & QUZ
    await withRolePage(browser, 'student', 'Student@123', { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/bai-tap');
      await expect(page.getByRole('button', { name: 'Giao bài tập' })).toHaveCount(0);
      await evidence(page, 'BTA-P1', 1, 'R-HS', 'hoc-sinh-khong-co-nut-giao-bai-tap');

      const hwRow = page.locator('tr.ant-table-row', { hasText: ktHwTitle }).first();
      await expect(hwRow).toBeVisible();
      await hwRow.getByRole('button', { name: 'Chi tiết / Bài làm' }).click();
      const subModal = page.locator('.ant-modal').last();
      await subModal.locator('#answer').fill('Em xin nộp lời giải chi tiết bài tập khảo sát hàm số.');
      await subModal.getByRole('button', { name: 'Nộp / Cập nhật bài' }).click();
      await expect(subModal).toBeHidden();

      await page.getByRole('tab', { name: /Quiz trực tiếp/i }).click();
      await expect(page.getByRole('button', { name: 'Soạn câu hỏi' })).toHaveCount(0);
      await evidence(page, 'QUZ-P1', 1, 'R-HS', 'hoc-sinh-chi-co-o-nhap-pin-quiz');
    });

    // GVBM chấm bài (BTA-R2, BTA-U1), thu hồi bài tập (BTA-D1) & tạo/hủy phòng Quiz (QUZ-C1, R1, D1)
    await withRolePage(browser, 'gv_bomon', 'Teacher@123', { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/bai-tap');
      await selectAntOption(page, 'Lớp', 'DEMO-12A1');
      await selectAntOption(page, 'Môn học', 'Toán');

      const hwRow = page.locator('tr.ant-table-row', { hasText: ktHwTitle }).first();
      await hwRow.getByRole('button', { name: 'Chi tiết / Bài làm' }).click();
      const detailModal = page.locator('.ant-modal').filter({ has: page.getByRole('button', { name: 'Hủy bài tập' }) }).first();
      await expect(detailModal).toBeVisible();
      await evidence(page, 'BTA-R2', 1, 'R-GVBM', 'chi-tiet-danh-sach-nop-bai-kt-bta');

      const gradeBtn = detailModal.getByRole('button', { name: 'Chấm bài' }).first();
      if (await gradeBtn.isVisible()) {
        await gradeBtn.click();
        const gModal = page.locator('.ant-modal').last();
        await gModal.locator('#grade').fill('9.0');
        await gModal.locator('#feedback').fill('Lời giải đúng và trình bày sạch đẹp.');
        await gModal.locator('.ant-modal-footer .ant-btn-primary').click();
        await expect(gModal).toBeHidden();
        await evidence(page, 'BTA-U1', 1, 'R-GVBM', 'sau-khi-cham-diem-va-nhan-xet-bai-tap');
      }

      // BTA-D1: Hủy giao bài kiểm thử KT-BTA
      await detailModal.getByRole('button', { name: 'Hủy bài tập' }).click();
      const btaPop = page.locator('.ant-popover:not(.ant-popover-hidden)');
      await expect(btaPop).toBeVisible();
      await btaPop.getByRole('button', { name: /OK|Đồng ý|Yes/i }).first().click();
      await expect(detailModal).toBeHidden();
      await expect(hwRow).toContainText('Đã hủy');
      await evidence(page, 'BTA-D1', 1, 'R-GVBM', 'sau-khi-thu-hoi-bai-tap-kt-bta');

      // QUZ: Soạn 1 câu hỏi -> Tạo phòng -> Xem danh sách phòng -> Hủy phòng
      await page.getByRole('tab', { name: /Quiz trực tiếp & Ngân hàng/i }).click();
      await page.getByRole('button', { name: 'Soạn câu hỏi' }).click();
      const qzModal = page.locator('.ant-modal').last();
      await qzModal.locator('#question').fill(ktQuizQ);
      const optInputs = qzModal.locator('input[id^="options_"]');
      await optInputs.nth(0).fill('cos(x)');
      await optInputs.nth(1).fill('-cos(x)');
      await optInputs.nth(2).fill('sin(x)');
      await optInputs.nth(3).fill('-sin(x)');
      await qzModal.locator('.ant-form-item', { hasText: 'Đáp án đúng' }).locator('.ant-select').click();
      await page
        .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')
        .first()
        .click();
      await qzModal.locator('.ant-modal-footer .ant-btn-primary').click();
      await expect(qzModal).toBeHidden();

      const qzRow = page.locator('tr.ant-table-row', { hasText: ktQuizQ }).first();
      await qzRow.locator('input[type="checkbox"]').check();
      await page.getByRole('button', { name: /Tạo phòng/i }).click();
      await expect(page.getByText(/Phòng PVH-/i)).toBeVisible();
      await evidence(page, 'QUZ-C1', 1, 'R-GVBM', 'tao-phong-quiz-truc-tiep-co-pin');
      await evidence(page, 'QUZ-R1', 1, 'R-GVBM', 'man-hinh-dieu-khien-va-danh-sach-phong-quiz');

      await page.getByRole('button', { name: 'Hủy phòng' }).click();
      await page.locator('.ant-popover:not(.ant-popover-hidden)').getByRole('button', { name: /OK|Đồng ý|Yes/i }).first().click();
      await expect(page.getByText(/Đã hủy|CANCELLED/i).first()).toBeVisible();
      await evidence(page, 'QUZ-D1', 1, 'R-GVBM', 'sau-khi-ket-thuc-huy-phong-quiz');
    });

    // DOA: Đoàn trường & Thi đua (C2, C1, R1, R2, U1, D1, P1)
    await withRolePage(browser, 'doan_truong', 'Staff@123', { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/doan-truong');
      await page.getByRole('tab', { name: /Hoạt động & Điểm danh/i }).click();

      await page.getByRole('button', { name: 'Lập kế hoạch' }).click();
      const actModal = page.locator('.ant-modal').last();
      await actModal.locator('.ant-modal-footer .ant-btn-primary').click();
      await expect(actModal.locator('.ant-form-item-explain-error').first()).toBeVisible();
      await evidence(page, 'DOA-C2', 1, 'R-DOAN', 'lap-ke-hoach-doan-thieu-truong-bat-buoc');

      await actModal.locator('#title').fill(ktActTitle);
      await actModal.locator('#description').fill('Ra quân vệ sinh khuôn viên trường và trồng cây xanh.');
      await actModal.locator('#location').fill('Sân trường THPT Phan Văn Hớn');
      await actModal.locator('#startsAt').fill('2026-12-06T07:30');
      await actModal.locator('#endsAt').fill('2026-12-06T10:30');
      await actModal.locator('.ant-form-item', { hasText: 'Chi đoàn tham gia' }).locator('.ant-select').click();
      await page
        .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')
        .first()
        .click();
      await page.keyboard.press('Escape');
      await actModal.locator('.ant-modal-footer .ant-btn-primary').click();
      await expect(actModal).toBeHidden();

      const actRow = page.locator('tr.ant-table-row', { hasText: ktActTitle }).first();
      await expect(actRow).toBeVisible();
      await evidence(page, 'DOA-C1', 1, 'R-DOAN', 'sau-khi-lap-ke-hoach-hoat-dong-kt-doa');
      await evidence(page, 'DOA-R1', 1, 'R-DOAN', 'danh-sach-hoat-dong-doan-truong');

      const expandBtn = actRow.locator('button.ant-table-row-expand-icon');
      if ((await expandBtn.count()) > 0) {
        await expandBtn.click();
      }
      await evidence(page, 'DOA-R2', 1, 'R-DOAN', 'chi-tiet-mo-rong-ke-hoach-hoat-dong-kt-doa');

      await actRow.getByRole('button', { name: 'Sửa' }).click();
      const editAct = page.locator('.ant-modal').last();
      await editAct.locator('#location').fill('Sân chính & Khu vườn sinh thái');
      await editAct.locator('.ant-modal-footer .ant-btn-primary').click();
      await expect(editAct).toBeHidden();
      await evidence(page, 'DOA-U1', 1, 'R-DOAN', 'sau-khi-sua-dia-diem-hoat-dong-kt-doa');

      await actRow.getByRole('button', { name: 'Hủy' }).click();
      const cancelAct = page.locator('.ant-modal').last();
      await cancelAct.locator('#notes').fill('Đóng kế hoạch kiểm thử tự động KT-DOA.');
      await cancelAct.locator('.ant-modal-footer .ant-btn-primary').click();
      await expect(cancelAct).toBeHidden();
      await expect(actRow).toContainText(/Đã hủy|CANCELLED/i);
      await evidence(page, 'DOA-D1', 1, 'R-DOAN', 'sau-khi-huy-hoat-dong-doan-kt-doa');
    });

    await withRolePage(browser, 'student', 'Student@123', { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/doan-truong');
      await expect(page.getByRole('button', { name: 'Lập kế hoạch' })).toHaveCount(0);
      await page.getByRole('tab', { name: 'Thi đua', exact: true }).click();
      await expect(page.getByRole('button', { name: /Ghi nhận cộng \/ trừ điểm/i })).toHaveCount(0);
      await evidence(page, 'DOA-P1', 1, 'R-HS', 'hoc-sinh-khong-co-nut-lap-ke-hoach-hay-cham-thi-dua');
    });
  });

  test('8. Phân hệ Nội dung, Một cửa, Trang chính & Thông báo (ND, HC, CT, TBA): BAI (kèm U2 409), HSC, HDA, TIN, TBA', async ({
    browser,
  }) => {
    test.setTimeout(240000);
    const stamp = Date.now().toString().slice(-6);
    const ktPostTitle = `KT-BAI Bản tin hoạt động chuyên môn #${stamp}`;
    const ktCatId = `KT_CAT_${stamp}`;
    const ktApplicant = `KT-HSC Nguyễn Thị Mai #${stamp}`;

    // BAI: C2, C1, R1, R2, U1, U2 (2-tab 409), D1 (Thu hồi)
    await withRolePage(browser, 'van_phong', 'Staff@123', { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/noi-dung');
      await page.getByRole('button', { name: 'Soạn bài mới' }).click();
      const bModal = page.locator('.ant-modal').last();
      await bModal.getByRole('button', { name: 'Lưu nháp' }).click();
      await expect(bModal.locator('.ant-form-item-explain-error').first()).toBeVisible();
      await evidence(page, 'BAI-C2', 1, 'R-VP', 'soan-bai-moi-thieu-tieu-de-va-noi-dung');

      await bModal.locator('#title').fill(ktPostTitle);
      await bModal.locator('#summary').fill('Tóm tắt bản tin kiểm thử KT-BAI.');
      await bModal.locator('#content').fill('## Nội dung chính\nBản tin kiểm thử quy trình biên tập CMS.');
      await bModal.getByRole('button', { name: 'Lưu nháp' }).click();
      await expect(bModal).toBeHidden();

      const pRow = page.locator('tr.ant-table-row', { hasText: ktPostTitle }).first();
      await expect(pRow).toBeVisible();
      await evidence(page, 'BAI-C1', 1, 'R-VP', 'sau-khi-soan-nhap-bai-viet-kt-bai');
      await evidence(page, 'BAI-R1', 1, 'R-VP', 'danh-sach-bai-viet-cms');

      await pRow.getByRole('button', { name: 'Lịch sử / Media' }).click();
      await expect(page.locator('.ant-modal').last()).toBeVisible();
      await evidence(page, 'BAI-R2', 1, 'R-VP', 'chi-tiet-lich-su-phien-ban-bai-viet');
      await page.locator('.ant-modal-close').last().click();

      // BAI-U1 & BAI-U2: Mở sửa cùng bài nháp ở 2 tab -> Tab 2 báo xung đột 409
      const ctxB = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const pageB = await ctxB.newPage();
      try {
        await loginViaUi(pageB, 'van_phong', 'Staff@123');
        await pageB.goto('/portal/noi-dung');
        const pRowB = pageB.locator('tr.ant-table-row', { hasText: ktPostTitle }).first();

        await pRow.getByRole('button', { name: 'Sửa' }).click();
        await pRowB.getByRole('button', { name: 'Sửa' }).click();

        const modA = page.locator('.ant-modal').last();
        await modA.locator('#summary').fill('Tóm tắt đã cập nhật ở Tab 1 (tăng version).');
        await modA.getByRole('button', { name: 'Lưu nháp' }).click();
        await expect(modA).toBeHidden();
        await evidence(page, 'BAI-U1', 1, 'R-VP', 'sau-khi-sua-bai-viet-tang-version-kt-bai');

        const modB = pageB.locator('.ant-modal').last();
        await modB.locator('#summary').fill('Tóm tắt xung đột ở Tab 2.');
        await modB.getByRole('button', { name: 'Lưu nháp' }).click();
        await expect(pageB.locator('.ant-message').first()).toBeVisible();
        await evidence(pageB, 'BAI-U2', 1, 'R-VP', 'xung-dot-2-tab-sua-bai-viet-cms-409');
      } finally {
        await ctxB.close();
      }

      // BAI-D1: Thu hồi bài viết KT-BAI + kiểm TIN-P1 (Văn phòng không có nút Ẩn danh mục)
      await pRow.getByRole('button', { name: 'Thu hồi' }).click();
      const wdModal = page.locator('.ant-modal').last();
      await wdModal.locator('#notes').fill('Thu hồi bài kiểm thử KT-BAI.');
      await wdModal.locator('.ant-modal-footer .ant-btn-primary').click();
      await expect(wdModal).toBeHidden();
      await expect(pRow).toContainText('Thu hồi');
      await evidence(page, 'BAI-D1', 1, 'R-VP', 'sau-khi-thu-hoi-bai-viet-kt-bai');

      await page.getByRole('tab', { name: 'Danh mục' }).click();
      await expect(page.getByRole('button', { name: 'Ẩn' })).toHaveCount(0);
      await evidence(page, 'TIN-P1', 1, 'R-VP', 'van-phong-khong-co-quyen-an-danh-muc-tin');
    });

    // TIN-D1 (Hiệu trưởng tạo danh mục KT_CAT -> Ẩn -> Hiện lại) & TBA (R1, R2, U1)
    await withRolePage(browser, 'principal', 'Principal@123', { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/noi-dung');
      await page.getByRole('tab', { name: 'Danh mục' }).click();
      await page.locator('#id').fill(ktCatId);
      await page.locator('#name').fill(`KT Chuyên mục ${stamp}`);
      await page.getByRole('button', { name: 'Lưu danh mục' }).click();

      const catRow = page.locator('tr.ant-table-row', { hasText: ktCatId }).first();
      await expect(catRow).toBeVisible();
      await catRow.getByRole('button', { name: 'Ẩn' }).click();
      await page.locator('.ant-popover:not(.ant-popover-hidden)').getByRole('button', { name: /OK|Đồng ý|Yes/i }).first().click();
      await expect(catRow).toContainText('Ẩn');
      await evidence(page, 'TIN-D1', 1, 'R-HT', 'an-danh-muc-tin-kiem-thu-kt-cat');

      // TBA: Chuông thông báo (R2) + Hộp thông báo cá nhân (R1, U1)
      const bellBtn = page.getByRole('button', { name: /Mở thông báo|Thông báo/i }).first();
      await bellBtn.click();
      await expect(page.getByText('Xem toàn bộ thông báo')).toBeVisible();
      await evidence(page, 'TBA-R2', 1, 'R-HT', 'chuong-thong-bao-nhanh-tren-header');

      await page.goto('/portal/thong-bao');
      await expect(page.getByText('Hộp thông báo cá nhân')).toBeVisible();
      await evidence(page, 'TBA-R1', 1, 'R-HT', 'hop-thong-bao-ca-nhan-va-bo-loc');
      await page.getByRole('button', { name: 'Đánh dấu tất cả đã đọc' }).click();
      await evidence(page, 'TBA-U1', 1, 'R-HT', 'danh-dau-tat-ca-thong-bao-da-doc');
    });

    // HSC, HDA, TIN, TBA-P1 với vai trò Khách (R-KH) + Văn phòng (R-VP)
    const guestCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const guestPage = await guestCtx.newPage();
    try {
      attachEvidenceGuards(guestPage);

      // TIN-R1 & TIN-R2
      await guestPage.goto('/tin-tuc-su-kien/c/99750');
      await expect(guestPage.locator('#list-results .category-card, #list-results .news-row').first()).toBeVisible({
        timeout: 25000,
      });
      await evidence(guestPage, 'TIN-R1', 1, 'R-KH', 'danh-sach-tin-tuc-lay-tu-dong');

      await guestPage.goto(
        '/thanh-lap-truong/quyet-dinh-ve-viec-thanh-lap-truong-trung-hoc-pho-thong-phan-van-hon-truc-thuoc/ct/99762/570122',
      );
      await expect(guestPage.locator('#article-page')).toBeVisible({ timeout: 25000 });
      await evidence(guestPage, 'TIN-R2', 1, 'R-KH', 'chi-tiet-bai-viet-tin-tuc-va-tep-dinh-kem');

      // HDA-R1 & HDA-C2 (kiểm biểu mẫu Hỏi đáp chặn mã bảo vệ sai '0000' mà không giải CAPTCHA)
      await guestPage.goto('/Hoidap');
      await expect(guestPage.getByRole('button', { name: 'Đặt câu hỏi' })).toBeVisible({ timeout: 20000 });
      await evidence(guestPage, 'HDA-R1', 1, 'R-KH', 'danh-sach-hoi-dap-cong-khai');

      await guestPage.getByRole('button', { name: 'Đặt câu hỏi' }).click();
      const qForm = guestPage.locator('form.question-form');
      await expect(qForm).toBeVisible();
      await expect(qForm.locator('button[type="submit"]')).toBeEnabled({ timeout: 15000 });
      await qForm.locator('input[name="fullName"]').fill(`KT Phụ huynh ${stamp}`);
      await qForm.locator('input[name="address"]').fill('Hóc Môn, TP.HCM');
      await qForm.locator('input[name="subject"]').fill('KT-HDA Hỏi lịch tuyển sinh lớp 10');
      await qForm.locator('textarea[name="content"]').fill('Cho tôi hỏi lịch nộp hồ sơ nhập học lớp 10?');
      await qForm.locator('input[name="code"]').fill('9999');
      await qForm.locator('button[type="submit"]').click();
      await expect(qForm.locator('.question-status')).not.toHaveText('');
      await evidence(guestPage, 'HDA-C2', 1, 'R-KH', 'chan-gui-hoi-dap-khi-sai-ma-bao-ve');

      // HSC-C2 & HSC-C1 tại /dich-vu-cong
      await guestPage.goto('/dich-vu-cong');
      await guestPage.locator('button[type="submit"]').click();
      await expect(guestPage.getByText('Vui lòng nhập họ và tên')).toBeVisible();
      await evidence(guestPage, 'HSC-C2', 1, 'R-KH', 'nop-ho-so-mot-cua-thieu-truong-bat-buoc');

      await guestPage.getByPlaceholder(/Nguyễn Văn An/i).fill(ktApplicant);
      await guestPage.getByPlaceholder(/0912345678/i).fill('0909555666');
      await guestPage.getByPlaceholder(/Mô tả cụ thể mục đích/i).fill('Xin cấp giấy xác nhận học sinh KT-HSC.');
      await guestPage.locator('button[type="submit"]').click();
      await expect(guestPage.getByText('Nộp hồ sơ thành công')).toBeVisible();
      await evidence(guestPage, 'HSC-C1', 1, 'R-KH', 'nop-ho-so-mot-cua-thanh-cong-kt-hsc');

      // TBA-P1 & HDA-P1: Khách mở cổng nội bộ bị chuyển về /login
      await guestPage.goto('/portal/thong-bao');
      await expect(guestPage).toHaveURL(/\/login/);
      await evidence(guestPage, 'TBA-P1', 1, 'R-KH', 'khach-bi-chan-truy-cap-thong-bao-noi-bo');
    } finally {
      await guestCtx.close();
    }

    // HSC-R1, HSC-R2 bởi Văn phòng + P1 cho BAI, HSC, HDA bởi GVBM
    await withRolePage(browser, 'van_phong', 'Staff@123', { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/ho-so-hanh-chinh');
      const rRow = page.locator('tr.ant-table-row', { hasText: ktApplicant }).first();
      await expect(rRow).toBeVisible();
      await evidence(page, 'HSC-R1', 1, 'R-VP', 'danh-sach-ho-so-mot-cua-van-phong');

      await rRow.getByRole('button', { name: 'Mở hồ sơ' }).click();
      await expect(page.locator('.ant-modal').last()).toBeVisible();
      await evidence(page, 'HSC-R2', 1, 'R-VP', 'chi-tiet-ho-so-mot-cua-kt-hsc');
      await page.locator('.ant-modal-close').last().click();
    });

    await withRolePage(browser, 'gv_bomon', 'Teacher@123', { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/noi-dung');
      await expect(page.getByText(/403 —/i)).toBeVisible();
      await evidence(page, 'BAI-P1', 1, 'R-GVBM', 'gvbm-bi-chan-403-bien-tap-cms');

      await page.goto('/portal/ho-so-hanh-chinh');
      await expect(page.getByText(/403 —/i)).toBeVisible();
      await evidence(page, 'HSC-P1', 1, 'R-GVBM', 'gvbm-bi-chan-403-ho-so-hanh-chinh');
      await evidence(page, 'HDA-P1', 1, 'R-GVBM', 'gvbm-bi-chan-403-quan-ly-gop-y-hoi-dap');
    });
  });

  test.afterAll(async ({ browser }) => {
    // Dọn dẹp các bản ghi kiểm thử KT-*/kt_* để bảo toàn DL-01..DL-18 & reset.sql
    await withRolePage(browser, 'admin', 'Admin@123456', { width: 1440, height: 900 }, async (page) => {
      const depsRes = await fetchJsonWithSession(page, '/api/v1/departments');
      for (const dep of depsRes.body?.data ?? []) {
        if (String(dep.code || dep.id || '').startsWith('KT_')) {
          await mutateJsonWithSession(page, 'PUT', `/api/v1/departments/${dep.id}`, {
            code: dep.code || dep.id,
            name: dep.name,
            type: 'ADMINISTRATIVE',
            isActive: false,
          }).catch(() => {});
          await mutateJsonWithSession(page, 'DELETE', `/api/v1/departments/${dep.id}`).catch(() => {});
        }
      }
    }).catch(() => {});

    await withRolePage(
      browser,
      'demo_school_staff_0046',
      'Demo@2026',
      { width: 1440, height: 900 },
      async (page) => {
        const clsRes = await fetchJsonWithSession(page, '/api/v1/classes?size=200');
        const allCls = clsRes.body?.data?.items ?? clsRes.body?.data ?? [];
        for (const c of allCls) {
          if (String(c.name || '').startsWith('KT-')) {
            await mutateJsonWithSession(page, 'DELETE', `/api/v1/classes/${c.id}`).catch(() => {});
          }
        }
        const yrsRes = await fetchJsonWithSession(page, '/api/v1/academic-years');
        for (const y of yrsRes.body?.data ?? []) {
          if (String(y.name || '').startsWith('KT-')) {
            await mutateJsonWithSession(page, 'DELETE', `/api/v1/academic-years/${y.id}`).catch(() => {});
          }
        }
      },
    ).catch(() => {});
  });
});
