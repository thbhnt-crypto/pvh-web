import { test, expect, type Page } from '@playwright/test';
import { libraryPath, libraryUrlRegex } from '../src/features/thu-vien/constants';
import { attachEvidenceGuards, evidence } from './support/evidence';

async function loginViaUi(page: Page, username: string, password: string, redirectAfter?: string) {
  attachEvidenceGuards(page);
  const url = redirectAfter
    ? `/login?redirect=${encodeURIComponent(redirectAfter)}`
    : '/login';
  await page.goto(url);
  await page.getByPlaceholder(/gv_toan/i).fill(username);
  await page.locator('input[type="password"]').fill(password);
  await page.locator('button[type="submit"]').click();
  if (redirectAfter) {
    await expect(page).toHaveURL(new RegExp(redirectAfter.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  } else {
    await expect(page).toHaveURL(/\/portal$/);
  }
}

async function fetchJsonWithSession(page: Page, apiPath: string) {
  return page.evaluate(async (p) => {
    const r = await fetch(p, { credentials: 'same-origin' });
    return { status: r.status, body: await r.json().catch(() => null) };
  }, apiPath);
}

test.describe('AGY-M4 Phần E — E2E Tổ chuyên môn (NV-06), Khen thưởng/Kỷ luật, Thư viện mượn trả & Sách số (NV-05)', () => {
  test('1. NV-06 Tổ chuyên môn: GV soạn nháp → Tổ trưởng từ chối → Gửi lại → Tổ trưởng duyệt → BGH duyệt + Biên bản họp & PQ-03 (1440/390)', async ({
    browser,
  }) => {
    test.setTimeout(180000);
    const planTitle = `Kế hoạch chuyên môn Toán E2E ${Date.now().toString().slice(-5)}`;

    // Tra cứu tài khoản Tổ trưởng và Giáo viên thành viên của TO_TOAN từ dữ liệu thật
    let headStaffCode = '';
    let memberStaffCode = '';
    let deptId = 'TO_TOAN';

    const probeCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const probePage = await probeCtx.newPage();
    try {
      await loginViaUi(probePage, 'principal', 'Principal@123');
      const deptsRes = await fetchJsonWithSession(probePage, '/api/v1/departments?type=SUBJECT');
      const depts = deptsRes.body?.data ?? [];
      if (depts.length > 0) {
        deptId = depts.find((d: { id: string }) => d.id === 'TO_TOAN')?.id ?? depts[0].id;
      }
      const detailRes = await fetchJsonWithSession(probePage, `/api/v1/departments/${deptId}`);
      const members: Array<{
        userId: number;
        email: string | null;
        roleInDept: string;
      }> = detailRes.body?.data?.members ?? [];

      const headMember = members.find((m) => m.roleInDept === 'HEAD');
      const normalMember = members.find((m) => m.roleInDept === 'MEMBER') ?? members.find((m) => m.roleInDept !== 'HEAD');

      const extractUsername = (email: string | null | undefined) =>
        email && email.includes('@') ? email.split('@')[0] : '';

      headStaffCode = extractUsername(headMember?.email);
      memberStaffCode = extractUsername(normalMember?.email) || 'gv_bomon';
    } finally {
      await probeCtx.close();
    }

    const memberPass = memberStaffCode.startsWith('demo_school_') ? 'Demo@2026' : 'Teacher@123';
    const headPass = headStaffCode.startsWith('demo_school_') ? 'Demo@2026' : 'Teacher@123';

    // 1a. Giáo viên tổ soạn kế hoạch nháp -> gửi duyệt
    const gvCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const gvPage = await gvCtx.newPage();
    try {
      await loginViaUi(gvPage, memberStaffCode, memberPass);
      await gvPage.goto(`/portal/to-chuyen-mon?deptId=${deptId}&tab=plans`);

      await expect(
        gvPage.getByRole('heading', { name: /Quản lý Tổ chuyên môn/i })
      ).toBeVisible();
      await gvPage.getByRole('button', { name: /Soạn kế hoạch mới/i }).click();

      await gvPage.getByPlaceholder(/Kế hoạch dạy học môn Toán/i).fill(planTitle);
      await gvPage
        .getByPlaceholder(/Nêu mục tiêu, phân phối chương trình/i)
        .fill('Phân phối chương trình chuyên đề Toán học kỳ I và kế hoạch kiểm tra định kỳ.');
      await gvPage.getByRole('button', { name: 'Lưu kế hoạch' }).click();
      await expect(gvPage.locator('.ant-modal')).toBeHidden();

      const planRow = gvPage.locator('tr', { hasText: planTitle }).first();
      await expect(planRow).toContainText('Bản nháp');
      await evidence(gvPage, 'KHT-C1', 1, 'R-GVBM', 'gv-soan-nhap-ke-hoach-to-chuyen-mon');

      await planRow.getByRole('button', { name: 'Gửi duyệt' }).click();
      await expect(planRow).toContainText(/Chờ Tổ trưởng duyệt/i);
    } finally {
      await gvCtx.close();
    }

    // 1b. Tổ trưởng từ chối kèm lý do + kiểm PQ-03 (không mở được tổ khác)
    if (headStaffCode) {
      const headCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const headPage = await headCtx.newPage();
      try {
        await loginViaUi(headPage, headStaffCode, headPass);
        await headPage.goto(`/portal/to-chuyen-mon?deptId=${deptId}&tab=plans`);

        const planRow = headPage.locator('tr', { hasText: planTitle }).first();
        await expect(planRow).toBeVisible();
        await planRow.getByRole('button', { name: 'Từ chối' }).click();

        await headPage
          .getByLabel('Ý kiến nhận xét phê duyệt')
          .fill('Đề nghị bổ sung lịch thao giảng cụm trường tháng 11');
        await headPage.getByRole('button', { name: 'Xác nhận từ chối' }).click();
        await expect(headPage.locator('.ant-modal')).toBeHidden();
        await expect(planRow).toContainText(/Cần chỉnh sửa/i);
        await evidence(headPage, 'NV-06', 2, 'R-TTCM', 'to-truong-tu-choi-ke-hoach-kem-ly-do');

        // Kiểm PQ-03: Tổ trưởng Tổ Toán truy cập Tổ Ngữ văn (TO_VAN) bị chặn 403
        const otherDept = deptId === 'TO_VAN' ? 'TO_NGOAI_NGU' : 'TO_VAN';
        await headPage.goto(`/portal/to-chuyen-mon?deptId=${otherDept}`);
        await expect(headPage.locator('.ant-alert-error')).toBeVisible();
        await evidence(headPage, 'PQ-03', 3, 'R-TTCM', 'chan-403-truy-cap-to-chuyen-mon-khac');
      } finally {
        await headCtx.close();
      }
    }

    // 1c. Giáo viên sửa & gửi lại
    const gvResubCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const gvResubPage = await gvResubCtx.newPage();
    try {
      await loginViaUi(gvResubPage, memberStaffCode, memberPass);
      await gvResubPage.goto(`/portal/to-chuyen-mon?deptId=${deptId}&tab=plans`);
      const planRow = gvResubPage.locator('tr', { hasText: planTitle }).first();
      await expect(planRow).toContainText(/Cần chỉnh sửa/i);
      await planRow.getByRole('button', { name: 'Gửi lại' }).click();
      await expect(planRow).toContainText(/Chờ Tổ trưởng duyệt/i);
    } finally {
      await gvResubCtx.close();
    }

    // 1d. Tổ trưởng duyệt cấp Tổ + lên lịch/biên bản họp tổ
    if (headStaffCode) {
      const headApproveCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const headApprovePage = await headApproveCtx.newPage();
      try {
        await loginViaUi(headApprovePage, headStaffCode, headPass);
        await headApprovePage.goto(`/portal/to-chuyen-mon?deptId=${deptId}&tab=plans`);

        const planRow = headApprovePage.locator('tr', { hasText: planTitle }).first();
        await planRow.getByRole('button', { name: 'Tổ trưởng duyệt' }).click();
        await headApprovePage
          .getByLabel('Ý kiến nhận xét phê duyệt')
          .fill('Nhất trí thông qua tại tổ, kính trình Ban Giám hiệu phê duyệt');
        await headApprovePage.getByRole('button', { name: 'Xác nhận phê duyệt' }).click();
        await expect(headApprovePage.locator('.ant-modal')).toBeHidden();
        await expect(planRow).toContainText(/Tổ trưởng đã duyệt/i);

        // Kiểm tra tab Biên bản & Điểm danh họp tổ
        await headApprovePage.getByRole('tab', { name: /Lịch họp, Biên bản/i }).click();
        await expect(headApprovePage.getByRole('button', { name: /Lên lịch họp tổ mới/i })).toBeVisible();
        await evidence(headApprovePage, 'HOP-R1', 4, 'R-TTCM', 'lich-hop-va-diem-danh-to-chuyen-mon');
      } finally {
        await headApproveCtx.close();
      }
    }

    // 1e. Ban Giám hiệu (Hiệu trưởng) phê duyệt cấp trường + xem Báo cáo tổ (1440 & 390)
    const vpCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const vpPage = await vpCtx.newPage();
    try {
      await loginViaUi(vpPage, 'principal', 'Principal@123');
      await vpPage.goto(`/portal/to-chuyen-mon?deptId=${deptId}&tab=plans`);

      const planRow = vpPage.locator('tr', { hasText: planTitle }).first();
      await expect(planRow).toBeVisible();
      await planRow.getByRole('button', { name: 'BGH phê duyệt' }).click();
      await vpPage
        .getByLabel('Ý kiến nhận xét phê duyệt')
        .fill('Ban Giám hiệu phê duyệt triển khai trong năm học');
      await vpPage.getByRole('button', { name: 'Xác nhận phê duyệt' }).click();
      await expect(vpPage.locator('.ant-modal')).toBeHidden();
      await expect(planRow).toContainText(/BGH đã phê duyệt/i);
      await evidence(vpPage, 'NV-06', 5, 'R-HT', 'bgh-phe-duyet-hoan-tat-ke-hoach-to');

      await vpPage.getByRole('tab', { name: /Báo cáo tổng hợp tổ/i }).click();
      await expect(vpPage.getByText(/Tổng số kế hoạch năm học/i)).toBeVisible();
      await evidence(vpPage, 'TCM-04', 6, 'R-HT', 'bao-cao-tong-hop-to-chuyen-mon');

      await vpPage.setViewportSize({ width: 390, height: 844 });
      await evidence(vpPage, 'TCM-04', 7, 'R-HT', 'to-chuyen-mon-di-dong');
    } finally {
      await vpCtx.close();
    }
  });

  test('2. Khen thưởng & Kỷ luật học sinh: Giáo vụ ghi quyết định, thu hồi kỷ luật khi HS tiến bộ & HS chỉ xem (1440/390)', async ({
    browser,
  }) => {
    test.setTimeout(120000);
    const rewardTitle = `Học sinh Tiêu biểu E2E ${Date.now().toString().slice(-4)}`;

    const gvuCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const gvuPage = await gvuCtx.newPage();
    try {
      await loginViaUi(gvuPage, 'giao_vu', 'Staff@123');
      await gvuPage.goto('/portal/ho-so-hoc-sinh/13');
      await gvuPage.getByRole('tab', { name: 'Khen thưởng/Kỷ luật' }).click();

      // Ghi quyết định khen thưởng
      await gvuPage.getByRole('button', { name: /Ghi quyết định khen thưởng/i }).click();
      await gvuPage.getByPlaceholder(/Học sinh Xuất sắc/i).fill(rewardTitle);
      await gvuPage.getByRole('button', { name: 'Lưu khen thưởng' }).click();
      await expect(gvuPage.locator('.ant-modal')).toBeHidden();
      await expect(gvuPage.getByText(rewardTitle)).toBeVisible();

      // Ghi quyết định kỷ luật rồi thu hồi ngay khi học sinh tiến bộ
      await gvuPage.getByRole('button', { name: /Ghi quyết định kỷ luật/i }).click();
      await gvuPage.locator('.ant-modal textarea').first().fill('Đi học muộn 2 buổi đầu tuần');
      await gvuPage.getByRole('button', { name: 'Lưu kỷ luật' }).click();
      await expect(gvuPage.locator('.ant-modal')).toBeHidden();

      const discRow = gvuPage.locator('tr', { hasText: 'Đi học muộn 2 buổi đầu tuần' }).first();
      await expect(discRow).toBeVisible();
      await discRow.getByRole('button', { name: /Thu hồi Kỷ luật/i }).click();
      await gvuPage
        .getByLabel('Lý do thu hồi kỷ luật')
        .fill('Học sinh đã đi học đúng giờ liên tục trong 4 tuần tiếp theo.');
      await gvuPage.getByRole('button', { name: 'Xác nhận thu hồi' }).click();
      await expect(gvuPage.locator('.ant-modal')).toBeHidden();
      await expect(discRow).toContainText(/Đã thu hồi/i);
      await evidence(gvuPage, 'KTH-U1', 1, 'R-GVU', 'ghi-khen-thuong-va-thu-hoi-ky-luat');

      await gvuPage.setViewportSize({ width: 390, height: 844 });
      await evidence(gvuPage, 'KTH-U1', 2, 'R-GVU', 'khen-thuong-ky-luat-di-dong');
    } finally {
      await gvuCtx.close();
    }

    // Học sinh mở hồ sơ chính mình: xem được khen thưởng nhưng KHÔNG có nút thêm/sửa/thu hồi
    const hsCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const hsPage = await hsCtx.newPage();
    try {
      await loginViaUi(hsPage, 'student', 'Student@123');
      await hsPage.goto('/portal/ho-so-hoc-sinh/13');
      await hsPage.getByRole('tab', { name: 'Khen thưởng/Kỷ luật' }).click();
      await expect(hsPage.getByText(rewardTitle)).toBeVisible();
      await expect(hsPage.getByRole('button', { name: /Ghi quyết định|Đề xuất/i })).toHaveCount(0);
    } finally {
      await hsCtx.close();
    }
  });

  test('3. NV-05 Thư viện sách giấy & Thẻ: HS đăng ký → Thủ thư duyệt → Giao tại quầy → Trả trễ (late_days > 0) & Thẻ khóa bị chặn (1440/390)', async ({
    browser,
  }) => {
    test.setTimeout(180000);

    // Dùng HS có thẻ ACTIVE (vd demo_school_student_0001) cho luồng mượn thành công,
    // và giữ nguyên thẻ LOCKED của demo_school_student_0337 để thử chặn mượn theo đúng dữ liệu V34!
    let readerUsername = 'demo_school_student_0001';
    let readerPass = 'Demo@2026';
    let readerCardNo = '';
    let lockedCardNo = '';
    let availableBarcode = '';

    // Chuẩn bị qua Thủ thư: lấy 1 HS có thẻ ACTIVE (còn hạn mức) + mã thẻ LOCKED của 0337 + 1 bản sách AVAILABLE
    const prepCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const prepPage = await prepCtx.newPage();
    try {
      await loginViaUi(prepPage, 'thu_thu', 'Staff@123');
      const activeCardsRes = await fetchJsonWithSession(
        prepPage,
        '/api/v1/library/cards?status=ACTIVE&cardType=STUDENT&size=30'
      );
      const activeCards: Array<{
        id: number;
        cardNo: string;
        status: string;
        userCode?: string | null;
        activeLoansCount?: number;
        maxLoans?: number;
      }> =
        activeCardsRes.body?.data?.items ??
        activeCardsRes.body?.data ??
        activeCardsRes.body?.items ??
        [];

      const candidate = activeCards.find((c) => {
        const cardMatch = /DS-TV-HS-(\d{4})/i.exec(c.cardNo ?? '');
        const hasQuota = (c.activeLoansCount ?? 0) < (c.maxLoans ?? 3);
        return Boolean(cardMatch && cardMatch[1] !== '0337' && hasQuota);
      });
      if (candidate) {
        const digits = /DS-TV-HS-(\d{4})/i.exec(candidate.cardNo)![1];
        readerUsername = `demo_school_student_${digits}`;
        readerPass = 'Demo@2026';
        readerCardNo = candidate.cardNo;
      } else {
        readerUsername = 'student';
        readerPass = 'Student@123';
      }

      const lockedRes = await fetchJsonWithSession(prepPage, '/api/v1/library/cards?q=0337&size=10');
      const lockedItems: Array<{ cardNo: string; status: string }> =
        lockedRes.body?.data?.items ?? lockedRes.body?.data ?? lockedRes.body?.items ?? [];
      lockedCardNo =
        lockedItems.find((c) => c.status === 'LOCKED')?.cardNo ?? '';

      const titlesRes = await fetchJsonWithSession(
        prepPage,
        '/api/v1/library/physical/titles?availableOnly=true&size=10'
      );
      const titles = titlesRes.body?.data ?? titlesRes.body?.items ?? [];
      for (const t of titles) {
        const detail = await fetchJsonWithSession(
          prepPage,
          `/api/v1/library/physical/titles/${t.id}`
        );
        const copies: Array<{ barcode: string; status: string }> =
          detail.body?.data?.copies ?? [];
        const free = copies.find((c) => c.status === 'AVAILABLE');
        if (free) {
          availableBarcode = free.barcode;
          break;
        }
      }
    } finally {
      await prepCtx.close();
    }

    // 3a. Học sinh vào trang Tra cứu thư viện React, thấy sách giấy + số bản còn, bấm Đăng ký mượn
    const hsCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const hsPage = await hsCtx.newPage();
    try {
      await loginViaUi(
        hsPage,
        readerUsername,
        readerPass,
        libraryPath('tra-cuu-truc-tuyen')
      );

      const physSection = hsPage.getByLabel('Sách giấy tại Thư viện trường');
      await expect(physSection).toBeVisible({ timeout: 20000 });
      await expect(physSection.getByText(/Số bản còn:/i).first()).toBeVisible();
      await evidence(hsPage, 'TV-01', 1, 'R-HS', 'tra-cuu-sach-giay-so-ban-con');

      const borrowBtns = physSection.getByRole('button', { name: 'Đăng ký mượn' });
      const btnCount = await borrowBtns.count();
      for (let idx = 0; idx < Math.min(btnCount, 5); idx++) {
        await borrowBtns.nth(idx).click();
        await hsPage.waitForTimeout(500);
        await expect(physSection.getByRole('alert')).toBeVisible();
        const alertText = (await physSection.getByRole('alert').textContent()) ?? '';
        if (/Đã gửi đăng ký mượn/i.test(alertText)) {
          break;
        }
      }
      await expect(physSection.getByRole('alert')).toContainText(/Đã gửi đăng ký mượn/i);

      // Mở trang "Thẻ & sách của tôi" kiểm tra thẻ + yêu cầu chờ
      await hsPage.goto(libraryPath('app'));
      await expect(hsPage.getByRole('heading', { name: /Thẻ & sách của tôi/i })).toBeVisible();
      if (readerCardNo) {
        await expect(hsPage.getByText(readerCardNo)).toBeVisible();
      }
      await evidence(hsPage, 'TV-02', 2, 'R-HS', 'the-va-sach-cua-toi-hoc-sinh');

      await hsPage.setViewportSize({ width: 390, height: 844 });
      await evidence(hsPage, 'TV-02', 3, 'R-HS', 'the-va-sach-cua-toi-di-dong');
    } finally {
      await hsCtx.close();
    }

    // 3b. Thủ thư duyệt yêu cầu, quét mã thẻ + mã vạch giao tại quầy (Enter), nhận trả trễ (late_days > 0), và thử khóa thẻ bị chặn
    const libCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const libPage = await libCtx.newPage();
    try {
      await loginViaUi(libPage, 'thu_thu', 'Staff@123');
      await libPage.goto('/portal/thu-vien?tab=desk');

      await expect(
        libPage.getByRole('heading', { name: /Thư viện Nhà trường & Quản lý Mượn trả/i })
      ).toBeVisible();

      // Duyệt yêu cầu PENDING vừa gửi
      const approveBtn = libPage.getByRole('button', { name: 'Duyệt' }).first();
      if (await approveBtn.isVisible()) {
        await approveBtn.click();
      }

      // Quét mã thẻ + mã vạch tại Quầy Giao sách bằng phím Enter
      expect(readerCardNo).toBeTruthy();
      expect(availableBarcode).toBeTruthy();

      const cardInput = libPage.getByLabel('Quét mã thẻ bạn đọc');
      await cardInput.fill(readerCardNo);
      await cardInput.press('Enter');

      const barcodeInput = libPage.getByLabel('Quét mã vạch bản sách mượn');
      await barcodeInput.fill(availableBarcode);
      await barcodeInput.press('Enter');

      await expect(libPage.getByText(/Đã giao:/i)).toBeVisible();
      await evidence(libPage, 'NV-05', 4, 'R-THU', 'quay-muon-tra-giao-sach-ma-vach');

      // Nhận trả trễ hạn (đặt ngày trả thực tế sau hôm nay 20 ngày -> vượt chu kỳ 14 ngày => late_days >= 5)
      const futureReturn = new Date(Date.now() + 20 * 86400_000).toISOString().slice(0, 10);
      await libPage.getByLabel('Ngày trả thực tế').fill(futureReturn);
      const returnBarcodeInput = libPage.getByLabel('Quét mã vạch bản sách trả');
      await returnBarcodeInput.fill(availableBarcode);
      await returnBarcodeInput.press('Enter');

      await expect(libPage.getByText(/Số ngày trả trễ \(late_days\):\s*[1-9]\d*\s*ngày/i)).toBeVisible();
      await evidence(libPage, 'NV-05', 5, 'R-THU', 'nhan-tra-sach-tre-han-late-days');

      // Chuyển sang Quản lý Thẻ: kiểm thao tác Khóa -> Mở khóa trên readerCardNo (trả lại Đang hoạt động),
      // đồng thời quét thẻ LOCKED gốc của 0337 tại quầy để xác minh bị chặn mượn mà không làm bẩn trạng thái LOCKED của 0337!
      await libPage.getByRole('tab', { name: /Quản lý Thẻ & Lịch sử/i }).click();
      const searchCard = libPage.getByLabel('Tra cứu thẻ thư viện theo mã, họ tên hoặc lớp');
      await searchCard.fill(readerCardNo);
      await searchCard.press('Enter');

      const cardRow = libPage.locator('tr', { hasText: readerCardNo }).first();
      await cardRow.getByRole('button', { name: 'Khóa' }).click();
      await libPage.getByLabel('Lý do khóa hoặc cấp lại thẻ').fill('Kiểm thử thao tác khóa và mở khóa thẻ');
      await libPage.getByRole('button', { name: 'Xác nhận khóa thẻ' }).click();
      await expect(libPage.locator('.ant-modal')).toBeHidden();
      await expect(cardRow).toContainText(/Đang bị khóa/i);
      await evidence(libPage, 'THE-U1', 6, 'R-THU', 'quan-ly-the-thu-vien-khoa-the');

      const targetLockedCard = lockedCardNo || readerCardNo;

      // Quét thẻ đang khóa tại quầy -> báo lỗi rõ ràng
      await libPage.getByRole('tab', { name: /Quầy Mượn \/ Trả/i }).click();
      await libPage.getByLabel('Quét mã thẻ bạn đọc').fill(targetLockedCard);
      await libPage.getByLabel('Quét mã vạch bản sách mượn').fill(availableBarcode);
      await libPage.getByLabel('Quét mã vạch bản sách mượn').press('Enter');
      await expect(libPage.getByText(/Thẻ thư viện đang bị khóa/i)).toBeVisible();
      await evidence(libPage, 'TV-04', 7, 'R-THU', 'chan-muon-sach-khi-the-bi-khoa');

      // Mở khóa lại readerCardNo để không làm bẩn dữ liệu dùng chung (KH4 §2)
      await libPage.getByRole('tab', { name: /Quản lý Thẻ & Lịch sử/i }).click();
      const searchCardUnlock = libPage.getByLabel('Tra cứu thẻ thư viện theo mã, họ tên hoặc lớp');
      await searchCardUnlock.fill(readerCardNo);
      await searchCardUnlock.press('Enter');
      await libPage.locator('tr', { hasText: readerCardNo }).first().getByRole('button', { name: 'Mở khóa' }).click();
      await expect(libPage.locator('tr', { hasText: readerCardNo }).first()).toContainText(/Đang hoạt động/i);

      await libPage.setViewportSize({ width: 390, height: 844 });
      await evidence(libPage, 'NV-05', 8, 'R-THU', 'quan-tri-thu-vien-di-dong');
    } finally {
      await libCtx.close();
    }
  });

  test('4. Mượn sách số & lưu tiến độ đọc trên server bằng tài khoản trường (xóa localStorage + reload vẫn giữ trang 2)', async ({
    browser,
  }) => {
    test.setTimeout(120000);

    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    try {
      await loginViaUi(page, 'student', 'Student@123', libraryPath('tra-cuu-truc-tuyen'));

      const firstBookLink = page.locator('.tv-book-title a').first();
      await expect(firstBookLink).toBeVisible({ timeout: 25000 });
      await firstBookLink.click();

      await expect(page).toHaveURL(libraryUrlRegex('sach\\/\\d+'));
      await page.getByRole('button', { name: 'Mượn và đọc' }).click();
      await expect(page).toHaveURL(libraryUrlRegex('doc-sach\\/\\d+'));

      const readNext = page.locator('#read-next');
      await expect(readNext).toBeEnabled({ timeout: 30000 });
      if ((await page.locator('#read-page').inputValue()) !== '0') {
        await page.locator('#read-page').selectOption('0');
        await expect(page.locator('#read-page')).toHaveValue('0');
      }
      await readNext.click();
      await expect(page.locator('#read-page')).toHaveValue('1');
      await expect(page.locator('#read-count')).toContainText(/2\s*\//);
      await expect(page.locator('#read-status')).toContainText(/tài khoản trường/i);

      // Xóa sạch localStorage rồi reload để chứng minh vị trí đọc trang 2 được khôi phục từ server Java!
      await page.evaluate(() => localStorage.clear());
      await page.reload();

      await expect(page.locator('#read-next')).toBeEnabled({ timeout: 30000 });
      await expect(page.locator('#read-page')).toHaveValue('1');
      await expect(page.locator('#read-count')).toContainText(/2\s*\//);
      await evidence(page, 'TV-07', 1, 'R-HS', 'doc-sach-so-giu-vi-tri-trang-2-tren-server');

      await page.setViewportSize({ width: 390, height: 844 });
      await evidence(page, 'TV-07', 2, 'R-HS', 'doc-sach-so-di-dong');
    } finally {
      await ctx.close();
    }
  });
});
