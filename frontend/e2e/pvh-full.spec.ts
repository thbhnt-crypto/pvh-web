import { test, expect, type Browser, type Page } from '@playwright/test';
import { formatPoints } from '../src/features/ngan-hang-de/labels';
import { libraryPath, libraryUrlRegex } from '../src/features/thu-vien/constants';
import { attachEvidenceGuards, evidence } from './support/evidence';

async function loginViaUi(page: Page, username: string, password: string) {
  attachEvidenceGuards(page);
  await page.goto('/login');
  await page.getByPlaceholder(/gv_toan/i).fill(username);
  await page.locator('input[type="password"]').fill(password);
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/portal$/);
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
      const headers: Record<string, string> = {
        Accept: 'application/json',
      };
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

test.describe('PVH Full-System Acceptance E2E — 8 Chuỗi nghiệp vụ NV-01..NV-08 & 14 Vai trò chuẩn KH4', () => {
  test('NV-01: Đầu năm học — Học vụ, Tổ hợp 3 môn chuyên đề & Quy trình Thời khóa biểu (GVU → PHT → HS/PH/GVBM + 390px)', async ({
    browser,
  }) => {
    test.setTimeout(180000);

    // 1. Giáo vụ kiểm tra Năm học, Lớp học, Tổ hợp môn (3 môn chuyên đề) và quản lý TKB
    await withRolePage(browser, 'giao_vu', 'Staff@123', { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/hoc-vu');
      await expect(page.getByRole('heading', { name: /Học vụ & Lớp học/i })).toBeVisible();
      await expect(page.getByRole('tab', { name: 'Lớp học', exact: true })).toBeVisible();
      await page.getByRole('tab', { name: 'Lớp học', exact: true }).click();
      await expect(page.locator('.ant-table-tbody tr.ant-table-row').first()).toBeVisible();
      await evidence(page, 'NV-01', 1, 'R-GVU', 'giao-vu-kiem-tra-hoc-vu-va-lop-hoc');

      // Kiểm API cấu hình 3 môn chuyên đề theo tổ hợp (QC đợt 4 / V35)
      const combRes = await fetchJsonWithSession(page, '/api/v1/academic/subject-combinations');
      expect(combRes.status).toBe(200);
      const combinations = combRes.body?.data ?? [];
      if (combinations.length > 0) {
        const khtn1 = combinations.find((c: { code?: string }) => c.code === 'DS-KHTN-1') ?? combinations[0];
        if (Array.isArray(khtn1.studyTopicSubjects)) {
          expect(khtn1.studyTopicSubjects.length).toBe(3);
        }
      }

      await page.goto('/portal/thoi-khoa-bieu');
      await expect(page.getByRole('heading', { name: /Thời khóa biểu nhà trường/i })).toBeVisible();
      await expect(page.locator('.tkb-desktop-grid')).toBeVisible();
      await evidence(page, 'NV-01', 2, 'R-GVU', 'giao-vu-quan-ly-phien-ban-tkb-0-trung-cung');

      // Kiểm hiển thị & chạm ở cỡ 390px
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(page.locator('.tkb-mobile-cards')).toBeVisible();
      await evidence(page, 'NV-01', 3, 'R-GVU', 'tkb-giao-vu-khong-tran-ngang-390');
    });

    // 2. Phó hiệu trưởng chuyên môn mở TKB kiểm duyệt
    await withRolePage(
      browser,
      'demo_school_staff_0044',
      'Demo@2026',
      { width: 1440, height: 900 },
      async (page) => {
        await page.goto('/portal/thoi-khoa-bieu');
        await expect(page.getByRole('heading', { name: /Thời khóa biểu nhà trường/i })).toBeVisible();
        await evidence(page, 'NV-01', 4, 'R-PHT', 'pho-hieu-truong-kiem-duyet-thoi-khoa-bieu');
      },
    );

    // 3. Học sinh & Phụ huynh xem TKB đã công bố
    await withRolePage(
      browser,
      'demo_school_student_0338',
      'Demo@2026',
      { width: 1440, height: 900 },
      async (page) => {
        await page.goto('/portal/thoi-khoa-bieu');
        await expect(page.getByRole('heading', { name: /Thời khóa biểu nhà trường/i })).toBeVisible();
        await expect(page.locator('[data-testid^="tkb-entry-"]').first()).toBeVisible();
        await evidence(page, 'NV-01', 5, 'R-HS', 'hoc-sinh-xem-tkb-lop-da-cong-bo');
      },
    );
  });

  test('NV-02: Một tuần học — GVCN điểm danh → PH gửi đơn xin phép → GVCN duyệt → Giám thị & Đoàn chấm thi đua tuần', async ({
    browser,
  }) => {
    test.setTimeout(180000);
    const leaveReason = `KT-DPP Nghỉ ốm có giấy khám bệnh (${Date.now().toString().slice(-5)})`;

    // 1. Phụ huynh gửi đơn xin phép cho con đã xác minh
    await withRolePage(browser, 'guardian', 'Guardian@123', { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/diem-danh');
      const leaveTab = page.getByRole('tab', { name: /Đơn xin phép/i });
      if (await leaveTab.isVisible()) {
        await leaveTab.click();
      }
      await page.getByRole('button', { name: 'Gửi đơn xin phép' }).click();
      const modal = page.locator('.ant-modal').last();
      await expect(modal).toBeVisible();

      await modal.locator('.ant-select').first().click();
      await page
        .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')
        .first()
        .click();

      await modal.locator('textarea').fill(leaveReason);
      await modal.getByRole('button', { name: 'Gửi đơn' }).click();
      await expect(page.locator('.ant-table-tbody')).toContainText(/Chờ duyệt|Đã duyệt|PENDING|APPROVED/i);
      await evidence(page, 'NV-02', 1, 'R-PH', 'phu-huynh-gui-don-xin-phep-truc-tuyen');
    });

    // 2. GVCN điểm danh lớp & duyệt đơn xin phép của phụ huynh
    await withRolePage(browser, 'gv_chunhiem', 'Teacher@123', { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/diem-danh');
      await expect(page.locator('.ant-tabs')).toBeVisible();
      await evidence(page, 'NV-02', 2, 'R-GVCN', 'gvcn-so-diem-danh-lop-chu-nhiem');

      await page.getByRole('tab', { name: /Đơn xin phép/i }).click();
      const targetRow = page.locator('tr', { hasText: /Chờ duyệt|PENDING/i }).first();
      if ((await targetRow.count()) > 0) {
        const reviewBtn = targetRow.getByRole('button', { name: 'Duyệt' });
        if (await reviewBtn.isVisible()) {
          await reviewBtn.click();
          const revModal = page.locator('.ant-modal').last();
          await revModal.locator('textarea').fill('GVCN xác nhận phụ huynh đã báo phép hợp lệ.');
          await revModal.getByRole('button', { name: 'Xác nhận quyết định' }).click();
        }
      }
      await evidence(page, 'NV-02', 3, 'R-GVCN', 'gvcn-duyet-don-xin-phep-hoc-sinh');
    });

    // 3. Giám thị theo dõi chuyên cần & Đoàn trường xem bảng xếp hạng thi đua tuần
    await withRolePage(browser, 'giam_thi', 'Staff@123', { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/diem-danh');
      await expect(page.locator('.ant-tabs')).toBeVisible();
      await evidence(page, 'NV-02', 4, 'R-GT', 'giam-thi-theo-doi-chuyen-can-ne-nep');
    });

    await withRolePage(browser, 'doan_truong', 'Staff@123', { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/doan-truong');
      await page.getByRole('tab', { name: 'Thi đua', exact: true }).click();
      await expect(page.getByText(/Thi đua nề nếp/i)).toBeVisible();
      await expect(page.locator('.ant-table-tbody tr.ant-table-row').first()).toBeVisible();
      await evidence(page, 'NV-02', 5, 'R-DOAN', 'doan-truong-bang-xep-hang-thi-dua-tuan');
    });
  });

  test('NV-03 & NV-04: Sổ điểm TT22 (kèm 390px), Rèn luyện, Học bạ 3 năm ký duyệt & xuất A4 HTML, PH xem đúng con', async ({
    browser,
  }) => {
    test.setTimeout(180000);

    // 1. GVBM xem sổ điểm TT22 ở cả 1440px và 390px
    await withRolePage(browser, 'gv_bomon', 'Teacher@123', { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/so-diem');
      await expect(page.getByRole('heading', { name: /Sổ điểm Thông tư 22/i })).toBeVisible();
      await expect(page.getByText(/105 tiết\/năm/i)).toBeVisible();

      // Đối chiếu số liệu ĐTBmhk trên giao diện khớp API backend (/api/v1/gradebooks)
      const yearsRes = await fetchJsonWithSession(page, '/api/v1/academic-years');
      const curYear =
        (yearsRes.body?.data ?? []).find((y: { isCurrent?: boolean }) => y.isCurrent) ??
        yearsRes.body?.data?.[0];
      const termsRes = await fetchJsonWithSession(page, `/api/v1/academic-years/${curYear.id}/terms`);
      const curTerm =
        (termsRes.body?.data ?? []).find((t: { isCurrent?: boolean }) => t.isCurrent) ??
        termsRes.body?.data?.[0];
      const gbRes = await fetchJsonWithSession(
        page,
        `/api/v1/gradebooks?classId=1&subjectId=TOAN&termId=${curTerm.id}`,
      );
      const sampleWithAvg = (gbRes.body?.data?.students ?? []).find(
        (s: { termAverage?: number | null }) => typeof s.termAverage === 'number',
      );
      if (sampleWithAvg) {
        const stuRow = page.locator('tr.ant-table-row', { hasText: sampleWithAvg.studentCode }).first();
        if ((await stuRow.count()) > 0) {
          await expect(stuRow).toContainText(Number(sampleWithAvg.termAverage).toFixed(1));
        }
      }

      await evidence(page, 'NV-03', 1, 'R-GVBM', 'so-diem-tt22-cong-thuc-chuan');

      await page.setViewportSize({ width: 390, height: 844 });
      await evidence(page, 'NV-03', 2, 'R-GVBM', 'so-diem-tt22-khong-tran-ngang-390');
    });

    // 2. GVCN xem tổng kết lớp & rèn luyện
    await withRolePage(browser, 'gv_chunhiem', 'Teacher@123', { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/so-diem?tab=conduct');
      await expect(page.getByRole('tab', { name: /Tổng kết lớp & Rèn luyện/i })).toBeVisible();
      await evidence(page, 'NV-03', 3, 'R-GVCN', 'gvcn-tong-ket-ren-luyen-hoc-ky');
    });

    // 3. Hiệu trưởng mở Học bạ 3 năm của học sinh khối 12 & xem bản in A4 HTML
    let target12StudentId = 0;
    await withRolePage(browser, 'principal', 'Principal@123', { width: 1440, height: 900 }, async (page) => {
      const stuRes = await fetchJsonWithSession(page, '/api/v1/profiles/students?q=DS-HS-0338&size=5');
      target12StudentId = stuRes.body?.data?.[0]?.id ?? 0;
      await page.goto(target12StudentId ? `/portal/hoc-ba/${target12StudentId}` : '/portal/hoc-ba');
      await expect(page.getByText('HỌC BẠ TRUNG HỌC PHỔ THÔNG')).toBeVisible();
      await evidence(page, 'NV-04', 1, 'R-HT', 'hieu-truong-hoc-ba-3-nam-thpt');

      const printBtn = page.getByRole('button', { name: /In A4 \/ Lưu PDF/i });
      if (await printBtn.isEnabled()) {
        await printBtn.click();
        await expect(page.locator('iframe[title*="Học bạ A4"]')).toBeVisible();
        await evidence(page, 'NV-04', 2, 'R-HT', 'xem-truoc-ban-in-hoc-ba-a4-utf8');
        await page.getByRole('button', { name: 'Đóng xem trước' }).click();
      }
    });

    // 4. Phụ huynh xem học bạ con mình & bị chặn khi mở học bạ HS khác
    await withRolePage(browser, 'guardian', 'Guardian@123', { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/hoc-ba');
      await expect(page.getByRole('heading', { name: /Học bạ Trung học phổ thông/i })).toBeVisible();
      await evidence(page, 'NV-04', 3, 'R-PH', 'phu-huynh-xem-hoc-ba-con-da-xac-minh');

      await page.goto('/portal/hoc-ba/999999');
      await expect(page.locator('.ant-alert-error')).toBeVisible();
    });
  });

  test('NV-05: Thư viện số (LIBRARY_BASE) & Quầy thủ thư mượn trả sách giấy + kiểm 390px', async ({
    browser,
  }) => {
    test.setTimeout(180000);
    const ktIsbn = `KT-ISBN-${Date.now().toString().slice(-6)}`;
    const ktBookTitle = `KT-SAC Tuyển tập Bồi dưỡng Toán THPT (${ktIsbn})`;

    // 1. Khách / Học sinh mở cổng Thư viện số qua LIBRARY_BASE (0 request dlib.vn, đọc sách lưu trang)
    await withRolePage(browser, 'student', 'Student@123', { width: 1440, height: 900 }, async (page) => {
      await page.goto(libraryPath('/'));
      await expect(page.locator('.tv-library')).toBeVisible();
      await evidence(page, 'NV-05', 1, 'R-HS', 'cong-thu-vien-so-library-base');

      // Kiểm chuyển hướng đường dẫn cũ /tai-khoan -> /app
      await page.goto(libraryPath('tai-khoan'));
      await expect(page).toHaveURL(libraryUrlRegex('app'));
    });

    // 2. Thủ thư thêm đầu sách kiểm thử KT-SAC + kiểm tra quầy mượn trả ở 1440px và 390px
    await withRolePage(browser, 'thu_thu', 'Staff@123', { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/thu-vien?tab=books');
      await expect(page.getByRole('heading', { name: /Thư viện Nhà trường/i })).toBeVisible();

      await page.getByRole('button', { name: /Thêm đầu sách giấy mới/i }).click();
      const modal = page.locator('.ant-modal').last();
      await modal.getByLabel(/Nhan đề sách/i).fill(ktBookTitle);
      await modal.getByLabel(/Tác giả/i).fill('Tổ Toán THPT Phan Văn Hớn');
      const isbnInput = modal.getByLabel(/ISBN/i);
      if ((await isbnInput.count()) > 0) {
        await isbnInput.first().fill(ktIsbn);
      }
      await modal.locator('.ant-modal-footer .ant-btn-primary').click();
      await expect(modal).toBeHidden();
      await evidence(page, 'NV-05', 2, 'R-THU', 'thu-thu-nhap-dau-sach-kt-sac');

      await page.goto('/portal/thu-vien?tab=desk');
      await expect(page.getByText(/Quầy Giao sách mượn/i)).toBeVisible();

      // Đối chiếu số liệu quá hạn & late_days với API backend (/api/v1/library/loans?status=OVERDUE)
      const overdueRes = await fetchJsonWithSession(page, '/api/v1/library/loans?status=OVERDUE&page=0&size=5');
      expect(overdueRes.status).toBe(200);
      const firstOverdue = overdueRes.body?.data?.[0] ?? overdueRes.body?.data?.items?.[0];
      if (firstOverdue && typeof firstOverdue.lateDays === 'number') {
        expect(firstOverdue.lateDays).toBeGreaterThan(0);
      }

      await evidence(page, 'NV-05', 3, 'R-THU', 'quay-thu-thu-muon-tra-1440');

      // Kiểm 390px quầy thủ thư không tràn ngang, thao tác chạm
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(page.getByLabel('Quét mã thẻ bạn đọc')).toBeVisible();
      await evidence(page, 'NV-05', 4, 'R-THU', 'quay-thu-thu-khong-tran-ngang-390');
    });
  });

  test('NV-06 (Ngân hàng đề xuyên suốt): GV tạo câu tự luận + sinh đề Ma trận → Chia sẻ → Tổ trưởng duyệt → Giao lớp → HS làm có đồng hồ → Tự chấm + GV chấm tự luận → Thống kê → Điểm KHÔNG vào sổ chính thức (NHD-06)', async ({
    browser,
  }) => {
    test.setTimeout(240000);
    const stamp = Date.now().toString().slice(-6);
    const examTitle = `KT-DEO Đề ôn tập Toán 12 Ma trận & Tự luận #${stamp}`;
    const essayContent = `KT-CAU Tự luận khảo sát sự biến thiên và vẽ đồ thị hàm số bậc ba #${stamp}`;

    let targetClassId = 0;
    let targetClassName = '';
    let studentUsername = 'demo_school_student_0338';
    let createdEssayQuestionId = 0;
    let createdExamId = 0;
    let attemptId = 0;
    let officialScoresSnapshotBefore = '';

    // Bước 0: Khám phá động lớp 12 do GV Tổ Toán (demo_school_staff_0003) dạy + chụp trạng thái sổ điểm chính thức trước khi làm đề
    await withRolePage(
      browser,
      'demo_school_staff_0003',
      'Demo@2026',
      { width: 1440, height: 900 },
      async (page) => {
        const meRes = await fetchJsonWithSession(page, '/api/v1/auth/me');
        const teacherUserId = meRes.body?.data?.id;
        const yearsRes = await fetchJsonWithSession(page, '/api/v1/academic-years');
        const currentYear =
          (yearsRes.body?.data ?? []).find((y: { isCurrent?: boolean }) => y.isCurrent) ??
          yearsRes.body?.data?.[0];
        const termsRes = await fetchJsonWithSession(page, `/api/v1/academic-years/${currentYear.id}/terms`);
        const currentTerm =
          (termsRes.body?.data ?? []).find((t: { isCurrent?: boolean }) => t.isCurrent) ??
          termsRes.body?.data?.[0];

        const assignRes = await fetchJsonWithSession(
          page,
          `/api/v1/teaching-assignments?academicYearId=${currentYear.id}&teacherId=${teacherUserId}`,
        );
        const toanAssign =
          (assignRes.body?.data ?? []).find((a: { subjectId: string }) => a.subjectId === 'TOAN') ??
          assignRes.body?.data?.[0];

        if (toanAssign) {
          targetClassId = toanAssign.classId;
          targetClassName = toanAssign.className;
        } else {
          const clsRes = await fetchJsonWithSession(
            page,
            `/api/v1/classes?academicYearId=${currentYear.id}&size=50`,
          );
          const g12 =
            (clsRes.body?.data ?? []).find((c: { gradeLevel: number }) => c.gradeLevel === 12) ??
            clsRes.body?.data?.[0];
          targetClassId = g12.id;
          targetClassName = g12.name;
        }

        // Tìm 1 học sinh đang học trong lớp targetClassId
        const stuRes = await fetchJsonWithSession(
          page,
          `/api/v1/students?academicYearId=${currentYear.id}&classId=${targetClassId}&size=5`,
        );
        const firstStu = stuRes.body?.data?.[0];
        if (firstStu?.studentCode) {
          const m = /DS-HS-(\d{4})/.exec(String(firstStu.studentCode));
          if (m) {
            studentUsername = `demo_school_student_${m[1]}`;
          } else if (String(firstStu.studentCode).startsWith('DEMO-HS-001')) {
            studentUsername = 'student';
          }
        }

        // Lưu ảnh chụp dữ liệu sổ điểm chính thức của lớp – môn Toán trước khi làm đề ôn tập (đối chiếu NHD-06)
        const gbBefore = await fetchJsonWithSession(
          page,
          `/api/v1/gradebooks?classId=${targetClassId}&subjectId=TOAN&termId=${currentTerm.id}`,
        );
        officialScoresSnapshotBefore = JSON.stringify(gbBefore.body?.data?.students?.[0]?.scores ?? []);

        // Bước 1: Mở giao diện Ngân hàng đề, kiểm kho VNHSGE + lời nhắc NHD-06 + tạo câu tự luận KT-CAU
        await page.goto('/portal/ngan-hang-de');
        await expect(
          page.getByRole('heading', { name: /Ngân hàng đề & Ôn tập trực tuyến/i }),
        ).toBeVisible();
        await expect(page.getByText(/Điểm ôn tập không vào sổ điểm chính thức/i)).toBeVisible();
        await expect(page.getByText(/VNHSGE/i).first()).toBeVisible();
        await evidence(page, 'NHD-01', 1, 'R-GVBM', 'kho-cau-hoi-vnhsge-va-canh-bao-nhd-06');

        // Tạo 1 câu hỏi tự luận Toán 12 trên giao diện
        await page.getByRole('button', { name: /Thêm câu hỏi mới/i }).click();
        const qModal = page.locator('.ant-modal').last();
        await expect(qModal).toBeVisible();

        // Chọn môn Toán & dạng Tự luận
        await qModal.locator('.ant-form-item', { hasText: 'Môn học' }).locator('.ant-select').click();
        await page
          .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')
          .filter({ hasText: /^Toán$/ })
          .first()
          .click();

        await qModal.locator('.ant-form-item', { hasText: 'Dạng câu hỏi' }).locator('.ant-select').click();
        await page
          .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')
          .filter({ hasText: 'Tự luận' })
          .first()
          .click();

        await qModal.getByPlaceholder(/Nhập đầy đủ câu dẫn/i).fill(essayContent);
        await qModal
          .getByPlaceholder(/Nêu các ý chính cần đạt/i)
          .fill('Lập đúng bảng biến thiên (1,0đ); vẽ đúng đồ thị đi qua cực trị (1,0đ).');
        await qModal.getByRole('button', { name: 'Tạo câu hỏi' }).click();
        await expect(qModal).toBeHidden();

        // Lấy ID câu tự luận vừa tạo và duyệt chia sẻ để gộp vào đề
        const myQRes = await fetchJsonWithSession(
          page,
          `/api/v1/exambank/questions?ownerOnly=true&q=${encodeURIComponent(stamp)}&page=0&size=5`,
        );
        createdEssayQuestionId = myQRes.body?.data?.[0]?.id ?? 0;
        expect(createdEssayQuestionId).toBeGreaterThan(0);

        // Bước 2: Chuyển sang tab Đề ôn tập -> Sinh đề theo Ma trận (có đổi hạt giống Seed)
        await page.getByRole('tab', { name: /Đề ôn tập, Ma trận & Chấm bài/i }).click();
        await page.getByRole('button', { name: /Sinh đề theo Ma trận/i }).click();

        const mModal = page.locator('.ant-modal').last();
        await expect(mModal).toBeVisible();
        await mModal.getByPlaceholder(/Đề thi thử Tốt nghiệp THPT/i).fill(examTitle);
        await mModal.getByRole('button', { name: /Đổi hạt giống \(Trộn lại\)/i }).click();
        await evidence(page, 'NHD-02', 2, 'R-GVBM', 'gv-sinh-de-theo-ma-tran-va-doi-seed');

        await mModal.getByRole('button', { name: 'Sinh đề từ Ma trận' }).click();

        // Bản xem trước như HS thấy tự động mở ra
        await expect(page.getByText(/Xem trước đề ôn tập \(Giao diện Học sinh làm bài\)/i)).toBeVisible();
        await evidence(page, 'DEO-C1', 3, 'R-GVBM', 'xem-truoc-de-nhu-hoc-sinh-thay');
        await page.getByRole('button', { name: 'Đóng bản xem trước' }).click();

        // Bổ sung câu tự luận vừa tạo vào đề ma trận để kiểm trọn luồng tự chấm + GV chấm tự luận
        const exListRes = await fetchJsonWithSession(
          page,
          `/api/v1/exambank/exams?ownerOnly=true&q=${encodeURIComponent(stamp)}&page=0&size=5`,
        );
        createdExamId = exListRes.body?.data?.[0]?.id ?? 0;
        expect(createdExamId).toBeGreaterThan(0);

        const exDetailRes = await fetchJsonWithSession(page, `/api/v1/exambank/exams/${createdExamId}`);
        const existingEx = exDetailRes.body?.data?.exam;
        const existingQs: Array<{ points: number; question: { id: number } }> =
          exDetailRes.body?.data?.questions ?? [];

        const updatedQuestions = [
          ...existingQs.slice(0, 4).map((it) => ({ questionId: it.question.id, points: 2.0 })),
          { questionId: createdEssayQuestionId, points: 2.0 },
        ];
        const updRes = await mutateJsonWithSession(page, 'PUT', `/api/v1/exambank/exams/${createdExamId}`, {
          version: existingEx.version,
          title: examTitle,
          description: 'Đề kiểm thử xuyên suốt E2E gồm câu trắc nghiệm VNHSGE/GV và 1 câu tự luận.',
          subjectId: existingEx.subjectId,
          grade: existingEx.grade,
          termId: existingEx.termId,
          examType: existingEx.examType,
          durationMin: 30,
          totalPoints: 10.0,
          fileId: null,
          questions: updatedQuestions,
        });
        expect(updRes.status).toBe(200);

        // Chia sẻ đề lên Tổ Toán trên giao diện
        await page.reload();
        await page.getByRole('tab', { name: /Đề ôn tập, Ma trận & Chấm bài/i }).click();
        await page.getByPlaceholder('Tìm tên đề ôn tập...').fill(stamp);
        await page.getByPlaceholder('Tìm tên đề ôn tập...').press('Enter');
        const examRow = page.locator('tr', { hasText: examTitle }).first();
        await expect(examRow).toBeVisible();
        await examRow.getByRole('button', { name: 'Chia sẻ tổ' }).click();
        await expect(examRow).toContainText(/Chờ tổ trưởng duyệt/i);
      },
    );

    // Bước 3: Tổ trưởng Tổ Toán (demo_school_staff_0001) duyệt đề chia sẻ
    await withRolePage(
      browser,
      'demo_school_staff_0001',
      'Demo@2026',
      { width: 1440, height: 900 },
      async (page) => {
        await page.goto('/portal/ngan-hang-de');
        await page.getByRole('tab', { name: /Đề ôn tập, Ma trận & Chấm bài/i }).click();
        await page.getByPlaceholder('Tìm tên đề ôn tập...').fill(stamp);
        await page.getByPlaceholder('Tìm tên đề ôn tập...').press('Enter');

        const examRow = page.locator('tr', { hasText: examTitle }).first();
        await expect(examRow).toBeVisible();
        await examRow.getByRole('button', { name: 'Duyệt đề' }).click();

        const revModal = page.locator('.ant-modal').last();
        await revModal
          .getByPlaceholder(/Nhập nhận xét duyệt đề/i)
          .fill('Tổ trưởng Tổ Toán nhất trí duyệt đề dùng chung toàn tổ.');
        await revModal.getByRole('button', { name: 'Xác nhận Duyệt đề' }).click();
        await expect(revModal).toBeHidden();
        await expect(examRow).toContainText(/Đã duyệt dùng chung/i);
        await evidence(page, 'NHD-03', 4, 'R-TT', 'to-truong-duyet-de-chia-se-dung-to');
      },
    );

    // Bước 4: Giáo viên giao đề cho lớp 12
    await withRolePage(
      browser,
      'demo_school_staff_0003',
      'Demo@2026',
      { width: 1440, height: 900 },
      async (page) => {
        await page.goto('/portal/ngan-hang-de');
        await page.getByRole('tab', { name: /Đề ôn tập, Ma trận & Chấm bài/i }).click();
        await page.getByPlaceholder('Tìm tên đề ôn tập...').fill(stamp);
        await page.getByPlaceholder('Tìm tên đề ôn tập...').press('Enter');

        const examRow = page.locator('tr', { hasText: examTitle }).first();
        await examRow.getByRole('button', { name: 'Giao lớp' }).click();

        const assignModal = page.locator('.ant-modal').last();
        await assignModal.locator('[aria-label="Chọn lớp giao đề"]').first().click();
        await page
          .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')
          .filter({ hasText: targetClassName })
          .first()
          .click();
        await page.keyboard.press('Escape');

        await assignModal.getByRole('button', { name: /Giao đề cho các lớp đã chọn/i }).click();
        await expect(assignModal.locator('.ant-table-tbody')).toContainText(targetClassName);
        await evidence(page, 'DEO-U1', 5, 'R-GVBM', 'giao-de-on-tap-cho-lop-12');
      },
    );

    // Bước 5: Học sinh lớp 12 làm bài trực tuyến có đồng hồ đếm ngược, kiểm NH-08 (không lộ đáp án), lưu tạm & nộp bài
    const studentPass = studentUsername.startsWith('demo_school_') ? 'Demo@2026' : 'Student@123';
    await withRolePage(browser, studentUsername, studentPass, { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/ngan-hang-de');
      await expect(page.getByText(/Điểm ôn tập không vào sổ điểm chính thức/i)).toBeVisible();

      const examCard = page.locator('.ant-card', { hasText: examTitle }).first();
      await expect(examCard).toBeVisible();
      await examCard.getByRole('button', { name: /Làm bài ngay|Tiếp tục bài đang làm/i }).click();

      await expect(page).toHaveURL(/\/portal\/ngan-hang-de\/lam-bai\/\d+/);
      const urlMatch = /lam-bai\/(\d+)/.exec(page.url());
      attemptId = Number(urlMatch?.[1] ?? 0);
      expect(attemptId).toBeGreaterThan(0);

      // Xác minh đồng hồ đếm ngược chạy từ server và KHÔNG lộ đáp án chuẩn khi IN_PROGRESS (NH-08)
      await expect(page.getByText(/Còn lại:\s*\d{2}:\d{2}/i)).toBeVisible();
      await expect(page.getByText(/Đáp án chuẩn:/i)).toHaveCount(0);

      // Chọn đáp án trắc nghiệm đầu tiên + nhập bài làm tự luận
      const firstRadio = page.locator('.ant-radio-wrapper').first();
      if ((await firstRadio.count()) > 0) {
        await firstRadio.click();
      }
      const tfRadios = page.locator('.ant-radio-button-wrapper', { hasText: 'Đúng' });
      const tfCount = await tfRadios.count();
      for (let i = 0; i < tfCount; i += 1) {
        await tfRadios.nth(i).click();
      }
      const essayBox = page.locator('textarea[aria-label*="Bài làm tự luận"]').first();
      await essayBox.fill(
        'Tập xác định D = R. Đạo hàm y phẩy đổi dấu qua hai điểm cực trị x = -1 và x = 1; đồ thị đối xứng qua tâm uốn.',
      );

      // Bấm Lưu tạm & tải lại trang để kiểm tra khôi phục bài lưu tạm
      await page.getByRole('button', { name: 'Lưu tạm' }).click();
      await page.reload();
      await expect(essayBox).toHaveValue(/Tập xác định D = R/i);
      await evidence(page, 'NH-08', 6, 'R-HS', 'hoc-sinh-lam-bai-co-dong-ho-khong-lo-dap-an');

      // Nộp bài
      await page.getByRole('button', { name: 'Nộp bài' }).click();
      await page.getByRole('button', { name: 'Nộp bài ngay' }).click();

      // Sau khi nộp: bài làm bị khóa (disabled) và chuyển sang trạng thái chờ chấm tự luận
      await expect(page.getByText(/Đã khóa không chỉnh sửa sau nộp/i)).toBeVisible();
      await expect(essayBox).toBeDisabled();
      await evidence(page, 'NHD-04', 7, 'R-HS', 'tu-cham-trac-nghiem-va-khoa-bai-sau-nop');
    });

    // Bước 6: Giáo viên mở Chấm bài → chấm điểm + nhận xét câu tự luận → mở Thống kê phổ điểm & đối chiếu NHD-06
    await withRolePage(
      browser,
      'demo_school_staff_0003',
      'Demo@2026',
      { width: 1440, height: 900 },
      async (page) => {
        await page.goto('/portal/ngan-hang-de');
        await page.getByRole('tab', { name: /Đề ôn tập, Ma trận & Chấm bài/i }).click();
        await page.getByPlaceholder('Tìm tên đề ôn tập...').fill(stamp);
        await page.getByPlaceholder('Tìm tên đề ôn tập...').press('Enter');

        const examRow = page.locator('tr', { hasText: examTitle }).first();
        await examRow.getByRole('button', { name: 'Chấm bài' }).click();

        const drawer = page.locator('.ant-drawer-content').last();
        await expect(drawer).toBeVisible();
        await drawer.getByRole('button', { name: /Chấm tự luận/i }).first().click();

        const scoreSpin = drawer.locator('input[aria-label*="Điểm tự luận"]').first();
        await scoreSpin.fill('1.75');
        await drawer
          .locator('input[aria-label*="Nhận xét tự luận"]')
          .first()
          .fill('Trình bày rõ ràng các bước khảo sát hàm số, lập luận chặt chẽ.');
        await drawer.getByRole('button', { name: /Lưu điểm & Nhận xét tự luận/i }).click();
        await expect(drawer.getByText(/Đã chấm điểm/i).first()).toBeVisible();
        await evidence(page, 'NHD-04', 8, 'R-GVBM', 'gv-cham-diem-va-nhan-xet-tu-luan');

        await page.locator('.ant-drawer-close').first().click();

        // Xem thống kê phổ điểm 10 khoảng & tỉ lệ đúng từng câu + đối chiếu khớp API /statistics
        const statsApiRes = await fetchJsonWithSession(page, `/api/v1/exambank/exams/${createdExamId}/statistics`);
        expect(statsApiRes.status).toBe(200);
        const expectedAvg = formatPoints(statsApiRes.body?.data?.averageScore ?? 0);

        await examRow.getByRole('button', { name: 'Thống kê' }).click();
        const statsModal = page.locator('.ant-modal').last();
        await expect(statsModal.getByText(/Phổ điểm 10 khoảng/i)).toBeVisible();
        await expect(statsModal.getByText(/Tỉ lệ làm đúng theo từng câu hỏi/i)).toBeVisible();
        await expect(statsModal).toContainText(expectedAvg);
        await evidence(page, 'NHD-05', 9, 'R-GVBM', 'thong-ke-pho-diem-va-ti-le-dung-tung-cau');
        await statsModal.getByRole('button', { name: 'Đóng thống kê' }).click();

        // Đối chiếu NHD-06: sổ điểm chính thức của lớp hoàn toàn KHÔNG thay đổi
        const yearsRes = await fetchJsonWithSession(page, '/api/v1/academic-years');
        const currentYear =
          (yearsRes.body?.data ?? []).find((y: { isCurrent?: boolean }) => y.isCurrent) ??
          yearsRes.body?.data?.[0];
        const termsRes = await fetchJsonWithSession(page, `/api/v1/academic-years/${currentYear.id}/terms`);
        const currentTerm =
          (termsRes.body?.data ?? []).find((t: { isCurrent?: boolean }) => t.isCurrent) ??
          termsRes.body?.data?.[0];
        const gbAfter = await fetchJsonWithSession(
          page,
          `/api/v1/gradebooks?classId=${targetClassId}&subjectId=TOAN&termId=${currentTerm.id}`,
        );
        const officialScoresSnapshotAfter = JSON.stringify(gbAfter.body?.data?.students?.[0]?.scores ?? []);
        expect(officialScoresSnapshotAfter).toBe(officialScoresSnapshotBefore);
      },
    );

    // Bước 7: Học sinh xem kết quả cuối cùng, nhận xét tự luận của GV & tiến độ ôn tập cá nhân
    await withRolePage(browser, studentUsername, studentPass, { width: 1440, height: 900 }, async (page) => {
      await page.goto(`/portal/ngan-hang-de/lam-bai/${attemptId}`);
      await expect(page.getByText(/Nhận xét của Giáo viên:/i)).toBeVisible();
      await evidence(page, 'NHD-06', 10, 'R-HS', 'hoc-sinh-xem-ket-qua-loi-giai-va-nhan-xet-gv');
    });
  });

  test('NV-07: Cổng thông tin (VP soạn bài → HT duyệt công bố → thu hồi) & Dịch vụ công một cửa / Góp ý (KH nộp → mã tra cứu → VP xử lý hẹn ngày)', async ({
    browser,
  }) => {
    test.setTimeout(180000);
    const stamp = Date.now().toString().slice(-6);
    const postTitle = `KT-BAI Thông báo lịch ôn tập học kỳ ${stamp}`;
    const applicantName = `KT-HSC Phụ huynh Lê Minh (${stamp})`;

    // 1. Văn phòng soạn bài viết mới & gửi BGH duyệt
    await withRolePage(browser, 'van_phong', 'Staff@123', { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/noi-dung');
      await page.getByRole('button', { name: 'Soạn bài mới' }).click();
      const modal = page.locator('.ant-modal').last();
      await modal.locator('#title').fill(postTitle);
      await modal.locator('#summary').fill('Thông báo kế hoạch ôn tập học kỳ dành cho học sinh toàn trường.');
      await modal.locator('#content').fill('## Kế hoạch ôn tập\n- Khối 12 ôn tập theo ma trận đề chuẩn.\n- Điểm ôn tập không vào sổ điểm chính thức.');
      await modal.getByRole('button', { name: 'Lưu nháp' }).click();
      await expect(modal).toBeHidden();

      const row = page.locator('tr', { hasText: postTitle }).first();
      await expect(row).toBeVisible();
      await row.getByRole('button', { name: 'Gửi duyệt' }).click();
      const subModal = page.locator('.ant-modal').last();
      await subModal.locator('#notes').fill('Kính trình Ban Giám hiệu xem xét phê duyệt đăng cổng thông tin.');
      await subModal.locator('.ant-modal-footer .ant-btn-primary').click();
      await expect(row).toContainText('Chờ BGH');
      await evidence(page, 'NV-07', 1, 'R-VP', 'van-phong-soan-bai-va-gui-bgh-duyet');
    });

    // 2. Hiệu trưởng phê duyệt công bố → kiểm tra trên API công khai → thu hồi
    await withRolePage(browser, 'principal', 'Principal@123', { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/noi-dung?status=IN_REVIEW');
      const row = page.locator('tr', { hasText: postTitle }).first();
      await expect(row).toBeVisible();
      await row.getByRole('button', { name: 'Duyệt' }).click();
      const revModal = page.locator('.ant-modal').last();
      await revModal.locator('#notes').fill('Đồng ý xuất bản lên cổng thông tin nhà trường.');
      await revModal.locator('.ant-modal-footer .ant-btn-primary').click();
      await expect(revModal).toBeHidden();

      await page.goto('/portal/noi-dung');
      const pubRow = page.locator('tr', { hasText: postTitle }).first();
      await expect(pubRow).toContainText('Đã đăng');
      await evidence(page, 'NV-07', 2, 'R-HT', 'hieu-truong-duyet-cong-bo-bai-viet');

      // Thu hồi bài kiểm thử để giữ sạch trang công khai (idempotent)
      await pubRow.getByRole('button', { name: 'Thu hồi' }).click();
      const wdModal = page.locator('.ant-modal').last();
      await wdModal.locator('#notes').fill('Thu hồi bản ghi kiểm thử tự động KT-BAI.');
      await wdModal.locator('.ant-modal-footer .ant-btn-primary').click();
      await expect(pubRow).toContainText('Thu hồi');
    });

    // 3. Khách vãng lai nộp hồ sơ một cửa & tra cứu mã bí mật
    let secretLookupCode = '';
    const guestCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const guestPage = await guestCtx.newPage();
    try {
      attachEvidenceGuards(guestPage);
      await guestPage.goto('/dich-vu-cong');
      await guestPage.getByPlaceholder(/Nguyễn Văn An/i).fill(applicantName);
      await guestPage.getByPlaceholder(/0912345678/i).fill('0909123456');
      await guestPage
        .getByPlaceholder(/Mô tả cụ thể mục đích/i)
        .fill('Đề nghị cấp bản sao học bạ THPT phục vụ đối chiếu hồ sơ xét tuyển.');
      await guestPage.locator('button[type="submit"]').click();

      await expect(guestPage.getByText('Nộp hồ sơ thành công')).toBeVisible();
      const codeText = await guestPage
        .locator('.ant-alert-success strong')
        .first()
        .innerText();
      const codeMatch = /HS-[A-Z0-9-]+/i.exec(codeText);
      secretLookupCode = codeMatch ? codeMatch[0] : codeText.trim();
      expect(secretLookupCode.length).toBeGreaterThan(4);
      await evidence(guestPage, 'NV-07', 3, 'R-KH', 'khach-nop-ho-so-mot-cua-nhan-ma-tra-cuu');

      // Tra cứu sai mã phải bị từ chối
      await guestPage.getByRole('tab', { name: /Tra cứu tiến độ/i }).click();
      await guestPage.getByPlaceholder(/Dán đầy đủ mã HS-/i).fill('MA-SAI-0000');
      await guestPage.getByRole('button', { name: /Tra cứu/i }).click();
      await expect(guestPage.getByText('Thông báo tra cứu')).toBeVisible();
    } finally {
      await guestCtx.close();
    }

    // 4. Văn phòng tiếp nhận hồ sơ, phản hồi & hẹn ngày trả kết quả
    await withRolePage(browser, 'van_phong', 'Staff@123', { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/ho-so-hanh-chinh');
      const reqRow = page.locator('tr', { hasText: applicantName }).first();
      await expect(reqRow).toBeVisible();
      await reqRow.getByRole('button', { name: 'Mở hồ sơ' }).click();

      const modal = page.locator('.ant-modal').last();
      await modal.locator('.ant-form-item', { hasText: 'Trạng thái' }).locator('.ant-select').click();
      await page
        .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')
        .filter({ hasText: 'Đang thẩm định' })
        .first()
        .click();
      await modal.locator('#appointmentDate').fill('2026-12-05');
      await modal
        .locator('#note')
        .fill('Văn phòng đã tiếp nhận hồ sơ, mời phụ huynh nhận bản sao vào ngày hẹn.');
      await modal.getByRole('button', { name: 'Lưu trạng thái' }).click();
      await expect(modal).toBeHidden();
      await evidence(page, 'NV-07', 4, 'R-VP', 'van-phong-xu-ly-ho-so-va-hen-ngay-tra');
    });

    // 5. Khách dùng đúng mã tra cứu đọc được trạng thái mới & ngày hẹn
    const lookupCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const lookupPage = await lookupCtx.newPage();
    try {
      attachEvidenceGuards(lookupPage);
      await lookupPage.goto('/dich-vu-cong');
      await lookupPage.getByRole('tab', { name: /Tra cứu tiến độ/i }).click();
      await lookupPage.getByPlaceholder(/Dán đầy đủ mã HS-/i).fill(secretLookupCode);
      await lookupPage.getByRole('button', { name: /Tra cứu/i }).click();
      await expect(lookupPage.getByText(/ĐANG THẨM ĐỊNH/i).first()).toBeVisible();
      await expect(lookupPage.getByText(/Văn phòng đã tiếp nhận hồ sơ/i).first()).toBeVisible();
      await evidence(lookupPage, 'NV-07', 5, 'R-KH', 'khach-tra-cuu-dung-ma-thay-ket-qua-xu-ly');
    } finally {
      await lookupCtx.close();
    }
  });

  test('NV-08: Phụ huynh đăng ký tài khoản mới → Giáo vụ kiểm hàng chờ xác minh → PH xem đúng phạm vi con, chặn HS khác', async ({
    browser,
  }) => {
    test.setTimeout(180000);
    const stamp = Date.now().toString().slice(-6);
    const newGuardianUsername = `kt_ph_${stamp}`;

    // 1. Đăng ký tài khoản phụ huynh công khai (tạo bản ghi kt_ph_*)
    const regCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const regPage = await regCtx.newPage();
    try {
      attachEvidenceGuards(regPage);
      await regPage.goto('/dang-ky-phu-huynh');
      await regPage.getByPlaceholder(/Trần Văn Nam/i).fill(`KT Phụ huynh ${stamp}`);
      await regPage.getByPlaceholder(/ph_tranthib/i).fill(newGuardianUsername);
      await regPage.getByPlaceholder('phuhuynh@gmail.com').fill(`${newGuardianUsername}@demo.example.test`);
      const pwInputs = regPage.locator('input[type="password"]');
      await pwInputs.nth(0).fill('Guardian@123');
      await pwInputs.nth(1).fill('Guardian@123');
      await regPage.locator('button[type="submit"]').click();

      await expect(regPage.getByText(/Tiếp nhận đăng ký tài khoản Phụ huynh/i)).toBeVisible();
      await evidence(regPage, 'NV-08', 1, 'R-KH', 'dang-ky-tai-khoan-phu-huynh-cho-xac-thuc');
    } finally {
      await regCtx.close();
    }

    // 2. Giáo vụ mở Học vụ -> tab Phụ huynh kiểm danh sách xác minh liên kết con
    await withRolePage(browser, 'giao_vu', 'Staff@123', { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/hoc-vu');
      await page.getByRole('tab', { name: 'Phụ huynh', exact: true }).click();
      await expect(page.getByText(/Xác minh liên kết phụ huynh/i)).toBeVisible();
      await evidence(page, 'NV-08', 2, 'R-GVU', 'giao-vu-quan-ly-xac-minh-lien-ket-phu-huynh');
    });

    // 3. Phụ huynh đã xác minh (guardian) xem tiến độ ôn tập, hồ sơ của con mình & bị chặn 403 khi mở HS khác
    let otherStudentId = 999999;
    await withRolePage(browser, 'principal', 'Principal@123', { width: 1440, height: 900 }, async (page) => {
      const otherRes = await fetchJsonWithSession(page, '/api/v1/profiles/students?q=DEMO-HS-OTHER&size=5');
      if (otherRes.body?.data?.[0]?.id) {
        otherStudentId = otherRes.body.data[0].id;
      }
    });

    await withRolePage(browser, 'guardian', 'Guardian@123', { width: 1440, height: 900 }, async (page) => {
      await page.goto('/portal/ho-so-hoc-sinh');
      await expect(page.getByText('DEMO-HS-001').first()).toBeVisible();
      await expect(page.getByText('DEMO-HS-OTHER')).toHaveCount(0);

      await page.goto('/portal/ngan-hang-de');
      await expect(page.getByRole('tab', { name: /Tiến độ ôn tập của con/i })).toBeVisible();
      await evidence(page, 'NV-08', 3, 'R-PH', 'phu-huynh-xem-tien-do-on-tap-cua-con');

      // Mở trực tiếp hồ sơ học sinh không phải con mình -> bị chặn 403
      await page.goto(`/portal/ho-so-hoc-sinh/${otherStudentId}`);
      await expect(page.locator('.ant-alert-error')).toBeVisible();
      await evidence(page, 'NV-08', 4, 'R-PH', 'chan-phu-huynh-xem-hoc-sinh-khac');
    });
  });

  test('Ma trận 14 Vai trò chuẩn KH4 (R-KH..R-PH): Đăng nhập → Menu đúng quyền → 1 Trang chính (1440 + 390) → 1 Thao tác bị chặn (403/ẩn nút)', async ({
    browser,
  }) => {
    test.setTimeout(360000);

    // R-KH (Vai trò 1/14 — Khách chưa đăng nhập)
    {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();
      try {
        attachEvidenceGuards(page);
        await page.goto('/');
        await expect(page.locator('.portal')).toBeVisible();
        await evidence(page, 'PQ-01', 1, 'R-KH', 'khach-trang-chinh-1440');

        await page.setViewportSize({ width: 390, height: 844 });
        await evidence(page, 'PQ-01', 2, 'R-KH', 'khach-trang-chinh-390');

        // Thao tác bị chặn: truy cập /portal khi chưa đăng nhập chuyển về /login
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto('/portal');
        await expect(page).toHaveURL(/\/login/);
      } finally {
        await ctx.close();
      }
    }

    const authenticatedRoles: Array<{
      roleCode: string;
      username: string;
      password: string;
      mustSee: string[];
      mustNotSee: string[];
      mainPath: string;
      blockedCheck: (page: Page) => Promise<void>;
    }> = [
      {
        roleCode: 'R-AD',
        username: 'admin',
        password: 'Admin@123456',
        mustSee: ['Quản lý Người dùng & Quyền', 'Phòng ban & Tổ chuyên môn'],
        mustNotSee: ['Sổ điểm & Kế hoạch', 'Học bạ & Tổng kết', 'Ngân hàng đề & Ôn tập'],
        mainPath: '/admin/nguoi-dung',
        blockedCheck: async (page) => {
          await page.goto('/portal/ngan-hang-de');
          await expect(page.getByText(/403 — Không có quyền truy cập/i)).toBeVisible();
        },
      },
      {
        roleCode: 'R-HT',
        username: 'principal',
        password: 'Principal@123',
        mustSee: ['Báo cáo & Thống kê BGH', 'Học bạ & Tổng kết', 'Ngân hàng đề & Ôn tập'],
        mustNotSee: [],
        mainPath: '/portal/bao-cao',
        blockedCheck: async (page) => {
          // Hiệu trưởng không có nút tạo tài khoản kỹ thuật nếu thiếu USER_WRITE
          await page.goto('/admin/nguoi-dung');
          await expect(page.getByRole('button', { name: /Tạo tài khoản mới/i })).toHaveCount(0);
        },
      },
      {
        roleCode: 'R-PHT',
        username: 'demo_school_staff_0044',
        password: 'Demo@2026',
        mustSee: ['Tổ chuyên môn & Sinh hoạt', 'Thời khóa biểu', 'Ngân hàng đề & Ôn tập'],
        mustNotSee: [],
        mainPath: '/portal/to-chuyen-mon',
        blockedCheck: async (page) => {
          await page.goto('/portal/nghien-cuu-ai');
          await expect(page.getByText(/403 —/i)).toBeVisible();
        },
      },
      {
        roleCode: 'R-GVU',
        username: 'giao_vu',
        password: 'Staff@123',
        mustSee: ['Học vụ & Lớp học', 'Thời khóa biểu', 'Học bạ & Tổng kết', 'Ngân hàng đề & Ôn tập'],
        mustNotSee: ['Quản lý Người dùng & Quyền'],
        mainPath: '/portal/hoc-vu',
        blockedCheck: async (page) => {
          await page.goto('/admin/nguoi-dung');
          await expect(page.getByText(/403 —/i)).toBeVisible();
        },
      },
      {
        roleCode: 'R-VP',
        username: 'van_phong',
        password: 'Staff@123',
        mustSee: ['Hồ sơ một cửa & Góp ý', 'Biên tập & xuất bản'],
        mustNotSee: ['Sổ điểm & Kế hoạch', 'Ngân hàng đề & Ôn tập', 'Quản lý Người dùng & Quyền'],
        mainPath: '/portal/ho-so-hanh-chinh',
        blockedCheck: async (page) => {
          await page.goto('/portal/ngan-hang-de');
          await expect(page.getByText(/403 — Không có quyền truy cập/i)).toBeVisible();
        },
      },
      {
        roleCode: 'R-TT',
        username: 'demo_school_staff_0001',
        password: 'Demo@2026',
        mustSee: ['Tổ chuyên môn & Sinh hoạt', 'Ngân hàng đề & Ôn tập', 'Sổ điểm & Kế hoạch'],
        mustNotSee: ['Quản lý Người dùng & Quyền', 'Hồ sơ một cửa & Góp ý'],
        mainPath: '/portal/to-chuyen-mon',
        blockedCheck: async (page) => {
          await page.goto('/portal/to-chuyen-mon?deptId=TO_VAN');
          await expect(page.locator('.ant-alert-error')).toBeVisible();
        },
      },
      {
        roleCode: 'R-GVCN',
        username: 'gv_chunhiem',
        password: 'Teacher@123',
        mustSee: ['Điểm danh & Chuyên cần', 'Sổ điểm & Kế hoạch', 'Học bạ & Tổng kết', 'Ngân hàng đề & Ôn tập'],
        mustNotSee: ['Quản lý Người dùng & Quyền', 'Hồ sơ một cửa & Góp ý'],
        mainPath: '/portal/diem-danh',
        blockedCheck: async (page) => {
          await page.goto('/portal/ho-so-hanh-chinh');
          await expect(page.getByText(/403 —/i)).toBeVisible();
        },
      },
      {
        roleCode: 'R-GVBM',
        username: 'gv_bomon',
        password: 'Teacher@123',
        mustSee: ['Sổ điểm & Kế hoạch', 'Ngân hàng đề & Ôn tập', 'Thời khóa biểu'],
        mustNotSee: ['Quản lý Người dùng & Quyền', 'Biên tập & xuất bản'],
        mainPath: '/portal/ngan-hang-de',
        blockedCheck: async (page) => {
          await page.goto('/portal/noi-dung');
          await expect(page.getByText(/403 —/i)).toBeVisible();
        },
      },
      {
        roleCode: 'R-THU',
        username: 'thu_thu',
        password: 'Staff@123',
        mustSee: ['Thư viện & Mượn sách'],
        mustNotSee: ['Sổ điểm & Kế hoạch', 'Ngân hàng đề & Ôn tập', 'Tổ chuyên môn & Sinh hoạt'],
        mainPath: '/portal/thu-vien',
        blockedCheck: async (page) => {
          await page.goto('/portal/ngan-hang-de');
          await expect(page.getByText(/403 — Không có quyền truy cập/i)).toBeVisible();
        },
      },
      {
        roleCode: 'R-DOAN',
        username: 'doan_truong',
        password: 'Staff@123',
        mustSee: ['Đoàn trường & Thi đua', 'Biên tập & xuất bản'],
        mustNotSee: ['Sổ điểm & Kế hoạch', 'Ngân hàng đề & Ôn tập', 'Quản lý Người dùng & Quyền'],
        mainPath: '/portal/doan-truong',
        blockedCheck: async (page) => {
          await page.goto('/portal/ho-so-hanh-chinh');
          await expect(page.getByText(/403 —/i)).toBeVisible();
        },
      },
      {
        roleCode: 'R-GT',
        username: 'giam_thi',
        password: 'Staff@123',
        mustSee: ['Điểm danh & Chuyên cần', 'Đoàn trường & Thi đua'],
        mustNotSee: ['Ngân hàng đề & Ôn tập', 'Quản lý Người dùng & Quyền', 'Biên tập & xuất bản'],
        mainPath: '/portal/diem-danh',
        blockedCheck: async (page) => {
          await page.goto('/portal/ngan-hang-de');
          await expect(page.getByText(/403 — Không có quyền truy cập/i)).toBeVisible();
        },
      },
      {
        roleCode: 'R-HS',
        username: 'student',
        password: 'Student@123',
        mustSee: ['Hồ sơ học sinh', 'Thời khóa biểu', 'Học bạ & Tổng kết', 'Ngân hàng đề & Ôn tập'],
        mustNotSee: ['Tổ chuyên môn & Sinh hoạt', 'Quản lý Người dùng & Quyền', 'Biên tập & xuất bản'],
        mainPath: '/portal/ngan-hang-de',
        blockedCheck: async (page) => {
          await page.goto('/portal/noi-dung');
          await expect(page.getByText(/403 —/i)).toBeVisible();
        },
      },
      {
        roleCode: 'R-PH',
        username: 'guardian',
        password: 'Guardian@123',
        mustSee: ['Hồ sơ học sinh', 'Thời khóa biểu', 'Học bạ & Tổng kết', 'Ngân hàng đề & Ôn tập'],
        mustNotSee: ['Tổ chuyên môn & Sinh hoạt', 'Quản lý Người dùng & Quyền', 'Biên tập & xuất bản'],
        mainPath: '/portal/ngan-hang-de',
        blockedCheck: async (page) => {
          await page.goto('/portal/noi-dung');
          await expect(page.getByText(/403 —/i)).toBeVisible();
        },
      },
    ];

    let stepCounter = 3;
    for (const r of authenticatedRoles) {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();
      try {
        await loginViaUi(page, r.username, r.password);
        const sider = page.locator('.desktop-sider');
        await expect(sider).toBeVisible();

        for (const label of r.mustSee) {
          await expect(sider.getByText(label, { exact: true })).toBeVisible();
        }
        for (const hidden of r.mustNotSee) {
          await expect(sider.getByText(hidden, { exact: true })).toHaveCount(0);
        }

        // Mở trang chính của vai trò ở 1440px & 390px
        await page.goto(r.mainPath);
        await evidence(page, 'PQ-01', stepCounter++, r.roleCode, `trang-chinh-${r.roleCode.toLowerCase()}-1440`);

        await page.setViewportSize({ width: 390, height: 844 });
        await evidence(page, 'PQ-01', stepCounter++, r.roleCode, `trang-chinh-${r.roleCode.toLowerCase()}-390`);

        // Kiểm 1 thao tác bị chặn ở 1440px
        await page.setViewportSize({ width: 1440, height: 900 });
        await r.blockedCheck(page);
        await evidence(page, 'PQ-04', stepCounter++, r.roleCode, `chan-truy-cap-${r.roleCode.toLowerCase()}`);
      } finally {
        await ctx.close();
      }
    }
  });
});
