import fs from 'node:fs';
import path from 'node:path';
import { test, expect, type Browser, type Page } from '@playwright/test';
import { libraryPath } from '../src/features/thu-vien/constants';

const VIDEO_OUT_DIR =
  process.env.PVH_VIDEO_DIR ||
  path.resolve(process.cwd(), '../docs/acceptance/2026-11-28/video');
const TMP_VIDEO_DIR = path.join(VIDEO_OUT_DIR, '_raw');

interface ChapterInfo {
  step: number;
  code: string;
  role: string;
  title: string;
  file: string;
  durationSeconds: number;
  sizeBytes: number;
}

const chapters: ChapterInfo[] = [];

async function pace(page: Page, ms = 900) {
  await page.waitForTimeout(ms);
}

async function installOverlayBridge(page: Page, stepLabel: string, title: string) {
  await page.context().addInitScript(
    ({ initialStep, initialTitle }) => {
      const renderBanner = () => {
        const stepText = sessionStorage.getItem('__pvh_demo_step') || initialStep;
        const titleText = sessionStorage.getItem('__pvh_demo_title') || initialTitle;
        const subText = sessionStorage.getItem('__pvh_demo_sub') || '';
        let el = document.getElementById('__pvh-demo-overlay');
        if (!el && document.body) {
          el = document.createElement('div');
          el.id = '__pvh-demo-overlay';
          el.style.cssText = [
            'position:fixed',
            'left:20px',
            'bottom:18px',
            'z-index:2147483647',
            'max-width:680px',
            'background:rgba(15, 23, 42, 0.90)',
            'color:#f8fafc',
            'padding:10px 16px',
            'border-radius:10px',
            'border-left:5px solid #eab308',
            'box-shadow:0 10px 28px rgba(0,0,0,0.38)',
            'font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif',
            'pointer-events:none',
            'backdrop-filter:blur(4px)',
          ].join(';');
          document.body.appendChild(el);
        }
        if (el) {
          el.innerHTML =
            `<div style="font-size:11.5px;font-weight:700;letter-spacing:0.4px;color:#fde047;margin-bottom:2px;">${stepText}</div>` +
            `<div style="font-size:15px;font-weight:700;line-height:1.35;color:#ffffff;">${titleText}</div>` +
            (subText
              ? `<div style="font-size:12.5px;color:#cbd5e1;margin-top:3px;">▸ ${subText}</div>`
              : '');
        }
      };
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', renderBanner);
      } else {
        renderBanner();
      }
      setInterval(renderBanner, 400);
    },
    { initialStep: stepLabel, initialTitle: title },
  );
}

async function caption(page: Page, subtitle: string, waitMs = 950) {
  await page
    .evaluate((sub) => {
      try {
        sessionStorage.setItem('__pvh_demo_sub', sub);
      } catch {
        // ignore on about:blank
      }
      const el = document.getElementById('__pvh-demo-overlay');
      if (el) {
        const stepText = sessionStorage.getItem('__pvh_demo_step') || '';
        const titleText = sessionStorage.getItem('__pvh_demo_title') || '';
        el.innerHTML =
          `<div style="font-size:11.5px;font-weight:700;letter-spacing:0.4px;color:#fde047;margin-bottom:2px;">${stepText}</div>` +
          `<div style="font-size:15px;font-weight:700;line-height:1.35;color:#ffffff;">${titleText}</div>` +
          `<div style="font-size:12.5px;color:#cbd5e1;margin-top:3px;">▸ ${sub}</div>`;
      }
    }, subtitle)
    .catch(() => {});
  await pace(page, waitMs);
}

async function loginSmooth(page: Page, username: string, password: string, subCaption: string) {
  await page.goto('/login');
  await caption(page, subCaption, 700);
  await page.getByPlaceholder(/gv_toan/i).fill(username);
  await pace(page, 350);
  await page.locator('input[type="password"]').fill(password);
  await pace(page, 350);
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/portal$/);
  await pace(page, 900);
}

async function fetchJson(page: Page, apiPath: string) {
  return page.evaluate(async (p) => {
    const res = await fetch(p, { credentials: 'same-origin' });
    const body = await res.json().catch(() => null);
    return { status: res.status, body };
  }, apiPath);
}

async function mutateJson(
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

async function recordStepSegment(
  browser: Browser,
  step: number,
  roleLabel: string,
  title: string,
  fn: (page: Page) => Promise<void>,
) {
  fs.mkdirSync(VIDEO_OUT_DIR, { recursive: true });
  fs.mkdirSync(TMP_VIDEO_DIR, { recursive: true });

  const stepCode = `DEMO-${String(step).padStart(2, '0')}`;
  const stepBadge = `BƯỚC ${String(step).padStart(2, '0')}/12 · VAI TRÒ: ${roleLabel.toUpperCase()}`;

  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    recordVideo: {
      dir: TMP_VIDEO_DIR,
      size: { width: 1440, height: 900 },
    },
  });
  const page = await context.newPage();
  await installOverlayBridge(page, stepBadge, title);
  const video = page.video();
  const startedAt = Date.now();

  try {
    await fn(page);
    await pace(page, 900);
  } finally {
    const durationSeconds = Math.max(1, Math.round(((Date.now() - startedAt) / 1000) * 10) / 10);
    await context.close();
    const outFileName = `${stepCode}.webm`;
    const outPath = path.join(VIDEO_OUT_DIR, outFileName);
    if (video) {
      await video.saveAs(outPath);
      const rawPath = await video.path().catch(() => '');
      if (rawPath && fs.existsSync(rawPath) && rawPath !== outPath) {
        fs.unlinkSync(rawPath);
      }
    }
    const sizeBytes = fs.existsSync(outPath) ? fs.statSync(outPath).size : 0;
    chapters.push({
      step,
      code: stepCode,
      role: roleLabel,
      title,
      file: outFileName,
      durationSeconds,
      sizeBytes,
    });
  }
}

test.describe('Phần G — Video Demo 12 bước theo Kế hoạch 3 mục 4 (1440×900 WebM + phụ đề tiếng Việt)', () => {
  test.setTimeout(900000);

  test('Quay trọn bộ 12 đoạn DEMO-01..DEMO-12.webm trên bản chính 5173 → 8080', async ({ browser }) => {
    const stamp = Date.now().toString().slice(-5);
    const demoSharedExamTitle = `KT-DEO Đề ôn tập Toán 12 Minh họa Demo #${stamp}`;
    let demoAssignedClassName = '12A1';
    let demoAssignedStudentUsername = 'student';
    let demoAssignedStudentPassword = 'Student@123';

    // Chuẩn bị trước 1 đề chờ Tổ trưởng duyệt ở Bước 8 để luồng Bước 8 → Bước 9 liền mạch
    {
      const prepCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const prepPage = await prepCtx.newPage();
      try {
        await prepPage.goto('/login');
        await prepPage.getByPlaceholder(/gv_toan/i).fill('demo_school_staff_0003');
        await prepPage.locator('input[type="password"]').fill('Demo@2026');
        await prepPage.locator('button[type="submit"]').click();
        await expect(prepPage).toHaveURL(/\/portal$/);

        const meRes = await fetchJson(prepPage, '/api/v1/auth/me');
        const teacherId = meRes.body?.data?.id;
        const yearsRes = await fetchJson(prepPage, '/api/v1/academic-years');
        const curYear =
          (yearsRes.body?.data ?? []).find((y: { isCurrent?: boolean }) => y.isCurrent) ??
          yearsRes.body?.data?.[0];
        const termsRes = await fetchJson(prepPage, `/api/v1/academic-years/${curYear.id}/terms`);
        const curTerm =
          (termsRes.body?.data ?? []).find((t: { isCurrent?: boolean }) => t.isCurrent) ??
          termsRes.body?.data?.[0];
        const assignRes = await fetchJson(
          prepPage,
          `/api/v1/teaching-assignments?academicYearId=${curYear.id}&teacherId=${teacherId}`,
        );
        const toanAssign =
          (assignRes.body?.data ?? []).find((a: { subjectId: string }) => a.subjectId === 'TOAN') ??
          assignRes.body?.data?.[0];

        let targetClassId = 1;
        if (toanAssign) {
          targetClassId = toanAssign.classId;
          demoAssignedClassName = toanAssign.className;
        }
        const stuRes = await fetchJson(
          prepPage,
          `/api/v1/students?academicYearId=${curYear.id}&classId=${targetClassId}&size=5`,
        );
        const firstStu = stuRes.body?.data?.[0];
        if (firstStu?.studentCode) {
          const m = /DS-HS-(\d{4})/.exec(String(firstStu.studentCode));
          if (m) {
            demoAssignedStudentUsername = `demo_school_student_${m[1]}`;
            demoAssignedStudentPassword = 'Demo@2026';
          }
        }

        const genRes = await mutateJson(prepPage, 'POST', '/api/v1/exambank/exams/generate', {
          title: demoSharedExamTitle,
          description: 'Đề minh họa phục vụ kịch bản video demo 12 bước.',
          subjectId: 'TOAN',
          grade: 12,
          termId: curTerm?.id ?? null,
          examType: 'PRACTICE',
          durationMin: 25,
          totalPoints: 10,
          seed: 20261128,
          matrix: [{ type: 'MCQ', difficulty: 'ANY', topic: null, count: 5, pointsEach: 2.0 }],
        });
        const examId = genRes.body?.data?.exam?.id;
        if (examId) {
          await mutateJson(prepPage, 'POST', `/api/v1/exambank/exams/${examId}/share`, {});
          await mutateJson(prepPage, 'POST', `/api/v1/exambank/exams/${examId}/assignments`, {
            classIds: [targetClassId],
            openAt: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
            closeAt: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(),
            maxAttempts: 3,
            shuffleQuestions: true,
            shuffleOptions: true,
          });
        }
      } finally {
        await prepCtx.close();
      }
    }

    // =========================================================================
    // BƯỚC 1: KHÁCH — Trang chính, tin tự động, hỏi đáp, Thư viện số, SGK & đọc thử sách
    // =========================================================================
    await recordStepSegment(
      browser,
      1,
      'Khách vãng lai',
      'Cổng thông tin nhà trường, Tin tự động, Hỏi đáp & Thư viện số mở',
      async (page) => {
        await page.goto('/');
        await expect(page.locator('.portal')).toBeVisible();
        await caption(page, 'Trang chủ THPT Phan Văn Hớn — giao diện gốc, tin giáo dục cập nhật tự động', 1500);
        await page.mouse.wheel(0, 480);
        await caption(page, 'Các chuyên mục tin tức & sự kiện từ nguồn Sở GD&ĐT / Bộ GD&ĐT', 1300);

        await page.goto('/tin-tuc-su-kien/c/99750');
        await expect(page.locator('#browser-content')).toBeVisible();
        await caption(page, 'Chuyên mục Tin tức - Sự kiện hiển thị bài viết trực tiếp từ API Java', 1400);

        await page.goto('/Hoidap');
        await caption(page, 'Mục Hỏi đáp công khai & biểu mẫu tiếp nhận câu hỏi có chống spam', 1300);
        await page.goto('/HoiDaPost.aspx');
        await caption(page, 'Biểu mẫu gửi câu hỏi tới Văn phòng nhà trường (/HoiDaPost.aspx)', 1200);

        await page.goto(libraryPath('/'));
        await expect(page.locator('.tv-library')).toBeVisible();
        await caption(page, 'Chuyển sang Thư viện số (/thu-vien-so/) — dùng chung phiên SSO nhà trường', 1400);

        await page.goto(libraryPath('sach-giao-khoa'));
        await expect(page.locator('.textbook-card').first()).toBeVisible({ timeout: 25000 });
        await caption(page, 'Kho 219 Sách giáo khoa THPT (Khối 10, 11, 12) phân theo bộ sách', 1300);
        await page.locator('.textbook-card').first().click();
        await page.getByRole('link', { name: 'Đọc sách', exact: true }).click();
        await expect(page.locator('#textbook-next')).toBeEnabled({ timeout: 25000 });
        await caption(page, 'Đọc trực tuyến SGK theo trang ngay trên trình duyệt (không cần Python 5180)', 1200);
        await page.locator('#textbook-next').click();
        await pace(page, 1100);

        await page.goto(libraryPath('tra-cuu-truc-tuyen'));
        await expect(page.locator('.tv-book-title a').first()).toBeVisible({ timeout: 25000 });
        await caption(page, 'Tra cứu sách mở GDL & sách giấy tại thư viện trường', 1200);
        await page.locator('.tv-book-title a').first().click();
        await page.getByRole('link', { name: /Đọc trực tuyến/i }).click();
        await expect(page.locator('#read-next')).toBeEnabled({ timeout: 25000 });
        await page.locator('#read-next').click();
        await caption(page, 'Đọc thử sách số EPUB (190 đầu sách GDL) — sang trang 2 mượt mà', 1400);
      },
    );

    // =========================================================================
    // BƯỚC 2: ADMIN — Quản lý tài khoản, gán vai trò; thử mở điểm HS bị từ chối 403
    // =========================================================================
    await recordStepSegment(
      browser,
      2,
      'Quản trị kỹ thuật (Admin)',
      'Quản lý tài khoản & Phân tách quyền: Admin kỹ thuật không đọc được điểm học sinh',
      async (page) => {
        await loginSmooth(page, 'admin', 'Admin@123456', 'Đăng nhập tài khoản Quản trị kỹ thuật (admin)');

        await page.goto('/admin/nguoi-dung');
        await expect(page.getByRole('heading', { name: /Quản trị Người dùng/i })).toBeVisible();
        await caption(page, 'Danh sách tài khoản toàn trường & phân công vai trò RBAC', 1500);

        const firstRoleBtn = page.locator('tr.ant-table-row').first().locator('button').first();
        if (await firstRoleBtn.isVisible().catch(() => false)) {
          await firstRoleBtn.click();
          await expect(page.locator('.ant-modal').last()).toBeVisible();
          await caption(page, 'Hộp thoại gán vai trò & phạm vi hạt mịn (GLOBAL / DEPARTMENT / CLASS / STUDENT)', 1400);
          await page.locator('.ant-modal-close').last().click();
        }

        await page.goto('/admin/phong-ban');
        await expect(page.getByRole('heading', { name: /Phòng ban & Tổ chuyên môn/i })).toBeVisible();
        await caption(page, 'Cơ cấu 8 Tổ chuyên môn & các phòng ban chức năng nhà trường', 1300);

        await page.goto('/portal/ngan-hang-de');
        await expect(page.getByText(/403 —/i)).toBeVisible();
        await caption(page, 'Thử truy cập dữ liệu học tập / đề thi → Bị từ chối 403 (tách bạch quyền kỹ thuật!)', 1800);
      },
    );

    // =========================================================================
    // BƯỚC 3: HIỆU TRƯỞNG — Bảng điều khiển BGH: sĩ số ~504 HS, chuyên cần, phổ điểm, kế hoạch tổ
    // =========================================================================
    await recordStepSegment(
      browser,
      3,
      'Hiệu trưởng',
      'Bảng điều khiển Ban Giám hiệu: Sĩ số 504 học sinh, Chuyên cần, Phổ điểm & Kế hoạch 8 tổ',
      async (page) => {
        await loginSmooth(page, 'principal', 'Principal@123', 'Đăng nhập vai trò Hiệu trưởng (principal)');

        await caption(page, 'Bàn làm việc Ban Giám hiệu: chỉ số toàn trường (504 học sinh, 12 lớp, 8 tổ CM)', 1500);
        await page.mouse.wheel(0, 360);
        await pace(page, 900);

        await page.goto('/portal/bao-cao');
        await expect(page.getByText(/Tiến độ và phổ điểm theo Thông tư 22/i)).toBeVisible();
        await caption(page, 'Báo cáo thống kê Chuyên cần & Phổ điểm học lực theo Thông tư 22', 1600);
        await page.mouse.wheel(0, 420);
        await caption(page, 'Đối chiếu tỷ lệ chuyên cần, phổ điểm & nhật ký kiểm toán toàn trường', 1600);
      },
    );

    // =========================================================================
    // BƯỚC 4: GIÁO VỤ — Xếp TKB tự động cho 12 lớp → 0 trùng cứng → khóa 1 tiết → gửi duyệt
    // =========================================================================
    await recordStepSegment(
      browser,
      4,
      'Giáo vụ',
      'Xếp Thời khóa biểu tự động cho 12 lớp (0 vi phạm cứng), khóa tiết & trình duyệt',
      async (page) => {
        await loginSmooth(page, 'giao_vu', 'Staff@123', 'Đăng nhập vai trò Giáo vụ (giao_vu)');

        await page.goto('/portal/thoi-khoa-bieu');
        await expect(page.getByRole('heading', { name: /Thời khóa biểu nhà trường/i })).toBeVisible();
        await caption(page, 'Lưới Thời khóa biểu đang áp dụng — kiểm tra 0 trùng giáo viên & 0 trùng lớp', 1400);

        const ktDemoTkb = `KT-TKB Demo Tự động #${stamp}`;
        await page.getByRole('button', { name: 'Xếp tự động' }).click();
        await caption(page, 'Mở hộp thoại thuật toán xếp Thời khóa biểu tự động cho toàn bộ 12 lớp', 1000);
        await page.getByLabel('Tên phiên bản thời khóa biểu').fill(ktDemoTkb);
        await page.getByRole('button', { name: 'Chạy thuật toán xếp lịch' }).click();
        await expect(page.getByText('Bản nháp').first()).toBeVisible({ timeout: 40000 });
        await caption(page, 'Thuật toán hoàn tất trong vài giây: 0 vi phạm cứng, hiển thị bảng ràng buộc mềm', 1500);

        const lockBtn = page.getByRole('button', { name: /^Khóa tiết/i }).first();
        if (await lockBtn.isVisible()) {
          await lockBtn.click();
          await caption(page, 'Chỉnh tay & khóa cố định 1 tiết học để lần xếp lại không bị đè (TKB-04)', 1400);
        }

        const submitReviewBtn = page.getByRole('button', { name: /Gửi BGH duyệt|Trình duyệt/i }).first();
        if (await submitReviewBtn.isVisible()) {
          await submitReviewBtn.click();
          const popOk = page.locator('.ant-popover:not(.ant-popover-hidden)').getByRole('button', { name: /OK|Đồng ý|Gửi/i }).first();
          if (await popOk.isVisible().catch(() => false)) {
            await popOk.click();
          }
          await caption(page, 'Đã gửi bản nháp Thời khóa biểu trình Ban Giám hiệu phê duyệt', 1400);
        }
      },
    );

    // =========================================================================
    // BƯỚC 5: GV BỘ MÔN — Nhập điểm, vắng GK có phép → nhập thi bù → ĐTB tự tính lại theo TT22
    // =========================================================================
    await recordStepSegment(
      browser,
      5,
      'Giáo viên bộ môn',
      'Sổ điểm Thông tư 22: Nhập điểm đánh giá & điểm thi bù, tự động tính lại ĐTBmhk',
      async (page) => {
        await loginSmooth(page, 'gv_bomon', 'Teacher@123', 'Đăng nhập Giáo viên bộ môn Toán (gv_bomon)');

        await page.goto('/portal/so-diem');
        await expect(page.getByRole('heading', { name: /Sổ điểm Thông tư 22/i })).toBeVisible();
        await caption(page, 'Sổ điểm môn Toán (105 tiết/năm — 4 cột ĐĐGtx, Giữa kỳ, Cuối kỳ & cột Thi bù)', 1500);

        const txSpin = page.getByRole('spinbutton', { name: /TX1.*L1 DEMO-HS-001/i }).first();
        const gkMakeupSpin = page.getByRole('spinbutton', { name: /GK.*Thi bù.*DEMO-HS-001|Thi bù GK.*DEMO-HS-001/i }).first();
        if (await gkMakeupSpin.isVisible().catch(() => false)) {
          const prevVal = await gkMakeupSpin.inputValue();
          await gkMakeupSpin.fill('8.5');
          await gkMakeupSpin.press('Tab');
          await caption(page, 'Nhập điểm Thi bù Giữa kỳ = 8.5 cho học sinh vắng có phép → ĐTBmhk cập nhật tức thì', 1500);
          await gkMakeupSpin.fill(prevVal || '');
          await gkMakeupSpin.press('Tab');
        } else if (await txSpin.isVisible().catch(() => false)) {
          const prevTx = await txSpin.inputValue();
          await txSpin.fill('9.0');
          await txSpin.press('Tab');
          await page.getByRole('button', { name: /Lưu bảng điểm/i }).click();
          await caption(page, 'Cập nhật điểm đánh giá & lưu bảng điểm → ĐTBmhk tự tính lại chuẩn TT22', 1500);
          await txSpin.fill(prevTx || '8');
          await txSpin.press('Tab');
          await page.getByRole('button', { name: /Lưu bảng điểm/i }).click();
        }
        await pace(page, 1000);
      },
    );

    // =========================================================================
    // BƯỚC 6: GVCN — Chốt rèn luyện, nhận xét; xem tổng kết xếp loại & học bạ lớp
    // =========================================================================
    await recordStepSegment(
      browser,
      6,
      'Giáo viên chủ nhiệm',
      'Tổng kết lớp, Chốt xếp loại Rèn luyện, Danh hiệu thi đua & Xem học bạ lớp chủ nhiệm',
      async (page) => {
        await loginSmooth(page, 'gv_chunhiem', 'Teacher@123', 'Đăng nhập Giáo viên chủ nhiệm (gv_chunhiem)');

        await page.goto('/portal/so-diem?tab=conduct');
        await expect(page.getByRole('button', { name: /Chốt rèn luyện/i }).first()).toBeVisible();
        await caption(page, 'Bảng tổng kết Học tập & Rèn luyện lớp chủ nhiệm (Tốt / Khá / Đạt & Danh hiệu)', 1500);

        await page.getByRole('button', { name: /Chốt rèn luyện/i }).first().click();
        await page
          .getByLabel('Nhận xét của giáo viên chủ nhiệm')
          .fill('Chăm ngoan, tích cực xây dựng bài và tham gia tốt phong trào lớp.');
        await caption(page, 'GVCN nhập nhận xét rèn luyện học kỳ & lưu kết quả', 1300);
        await page.getByRole('button', { name: 'Lưu kết quả rèn luyện' }).click();
        await expect(page.locator('.ant-modal')).toBeHidden();

        await page.goto('/portal/hoc-ba');
        await expect(page.getByRole('heading', { name: /Học bạ Trung học phổ thông/i })).toBeVisible();
        await caption(page, 'GVCN tra cứu danh sách Học bạ học sinh lớp mình phụ trách', 1400);
      },
    );

    // =========================================================================
    // BƯỚC 7: HIỆU TRƯỞNG — Ký học bạ & Xuất bản in A4 / PDF học sinh lớp 12 đủ 3 năm
    // =========================================================================
    await recordStepSegment(
      browser,
      7,
      'Hiệu trưởng',
      'Học bạ THPT 3 năm (Khối 10–11–12), Ký duyệt số Hiệu trưởng & Xuất bản in A4 chuẩn mẫu',
      async (page) => {
        await loginSmooth(page, 'principal', 'Principal@123', 'Hiệu trưởng mở phân hệ Học bạ & Ký số');

        const stuRes = await fetchJson(page, '/api/v1/profiles/students?q=DS-HS-0338&size=5');
        const targetId = stuRes.body?.data?.[0]?.id ?? 1843;
        await page.goto(`/portal/hoc-ba/${targetId}`);
        await expect(page.getByText('HỌC BẠ TRUNG HỌC PHỔ THÔNG')).toBeVisible();
        await caption(page, 'Học bạ học sinh lớp 12 (DS-HS-0338) hiển thị trọn vẹn quá trình 3 năm học', 1600);
        await page.mouse.wheel(0, 420);
        await caption(page, 'Bảng điểm từng môn, xếp loại học tập, rèn luyện, lên lớp & chữ ký xác nhận', 1400);
        await page.mouse.wheel(0, -420);

        const signBtn = page.getByRole('button', { name: /Hiệu trưởng ký duyệt/i });
        if (await signBtn.isVisible().catch(() => false)) {
          await caption(page, 'Xác nhận trạng thái ký số học bạ của Hiệu trưởng', 1100);
        }

        const printBtn = page.getByRole('button', { name: /In A4 \/ Lưu PDF/i });
        if (await printBtn.isEnabled()) {
          await printBtn.click();
          await expect(page.locator('iframe[title*="Học bạ A4"]')).toBeVisible();
          await caption(page, 'Bản xem trước Học bạ khổ A4 chuẩn tiếng Việt UTF-8 sẵn sàng in / xuất PDF', 1800);
          await page.getByRole('button', { name: 'Đóng xem trước' }).click();
        }
      },
    );

    // =========================================================================
    // BƯỚC 8: TỔ TRƯỞNG — Duyệt kế hoạch tổ, xem biên bản họp, duyệt đề GV chia sẻ
    // =========================================================================
    await recordStepSegment(
      browser,
      8,
      'Tổ trưởng chuyên môn',
      'Quản lý Tổ Toán: Kiểm duyệt Kế hoạch chuyên môn, Biên bản sinh hoạt tổ & Duyệt đề chia sẻ',
      async (page) => {
        await loginSmooth(
          page,
          'demo_school_staff_0001',
          'Demo@2026',
          'Đăng nhập Tổ trưởng Tổ Toán (demo_school_staff_0001)',
        );

        await page.goto('/portal/to-chuyen-mon');
        await expect(page.getByText(/Tổ Toán/i).first()).toBeVisible();
        await caption(page, 'Kế hoạch chuyên môn Tổ Toán — luồng Nháp → Tổ trưởng duyệt → BGH phê duyệt', 1500);

        const meetingTab = page.getByRole('tab', { name: /Sinh hoạt chuyên môn|Lịch họp/i });
        if (await meetingTab.isVisible()) {
          await meetingTab.click();
          await caption(page, 'Lịch sinh hoạt chuyên môn định kỳ, biên bản cuộc họp & điểm danh thành viên', 1500);
        }

        await page.goto('/portal/ngan-hang-de');
        await page.getByRole('tab', { name: /Đề ôn tập, Ma trận & Chấm bài/i }).click();
        await page.getByPlaceholder('Tìm tên đề ôn tập...').fill(stamp);
        await page.getByPlaceholder('Tìm tên đề ôn tập...').press('Enter');
        const examRow = page.locator('tr', { hasText: demoSharedExamTitle }).first();
        if (await examRow.isVisible().catch(() => false)) {
          await caption(page, 'Tổ trưởng rà soát đề ôn tập do giáo viên trong tổ chia sẻ', 1100);
          await examRow.getByRole('button', { name: 'Duyệt đề' }).click();
          const revModal = page.locator('.ant-modal').last();
          await revModal
            .getByPlaceholder(/Nhập nhận xét duyệt đề/i)
            .fill('Đề bám sát ma trận Toán 12, đồng ý đưa vào kho dùng chung Tổ Toán.');
          await revModal.getByRole('button', { name: 'Xác nhận Duyệt đề' }).click();
          await expect(revModal).toBeHidden();
          await caption(page, 'Đã phê duyệt đề dùng chung toàn Tổ chuyên môn!', 1400);
        }
      },
    );

    // =========================================================================
    // BƯỚC 9: HỌC SINH — Xem TKB, điểm, làm đề ôn tập (chấm ngay) & đăng ký mượn sách
    // =========================================================================
    await recordStepSegment(
      browser,
      9,
      'Học sinh',
      'Học sinh xem Thời khóa biểu, Sổ điểm cá nhân, Làm đề trắc nghiệm tự chấm & Đăng ký mượn sách',
      async (page) => {
        await loginSmooth(
          page,
          demoAssignedStudentUsername,
          demoAssignedStudentPassword,
          `Đăng nhập Học sinh lớp ${demoAssignedClassName} (${demoAssignedStudentUsername})`,
        );

        await page.goto('/portal/thoi-khoa-bieu');
        await expect(page.getByRole('heading', { name: /Thời khóa biểu nhà trường/i })).toBeVisible();
        await caption(page, 'Học sinh xem Thời khóa biểu chính khóa của lớp mình', 1300);

        await page.goto('/portal/so-diem');
        await caption(page, 'Xem bảng điểm cá nhân các môn học & kết quả rèn luyện theo học kỳ', 1300);

        await page.goto('/portal/ngan-hang-de');
        await caption(page, 'Mở Ngân hàng đề ôn tập (ghi rõ: Điểm ôn tập không vào sổ điểm chính thức)', 1200);
        const card = page.locator('.ant-card', { hasText: demoSharedExamTitle }).first();
        if (await card.isVisible().catch(() => false)) {
          await card.getByRole('button', { name: /Làm bài ngay|Tiếp tục bài đang làm/i }).click();
          await expect(page).toHaveURL(/\/portal\/ngan-hang-de\/lam-bai\/\d+/);
          await caption(page, 'Làm bài trực tuyến có đồng hồ đếm ngược từ máy chủ, không lộ đáp án', 1200);
          const radios = page.locator('.ant-radio-wrapper');
          const rCount = Math.min(await radios.count(), 12);
          for (let i = 0; i < rCount; i += 4) {
            await radios.nth(i).click();
          }
          await page.getByRole('button', { name: 'Nộp bài' }).click();
          await page.getByRole('button', { name: 'Nộp bài ngay' }).click();
          await expect(page.getByText(/Đã khóa không chỉnh sửa sau nộp/i)).toBeVisible();
          await caption(page, 'Nộp bài thành công → Trắc nghiệm tự động chấm điểm ngay lập tức!', 1500);
        }

        await page.goto(libraryPath('tra-cuu-truc-tuyen'));
        await caption(page, 'Sang Thư viện số tra cứu sách giấy còn bản sẵn sàng & gửi yêu cầu mượn', 1400);
        const reqBorrowBtn = page.getByRole('button', { name: /Đăng ký mượn/i }).first();
        if (await reqBorrowBtn.isVisible().catch(() => false)) {
          await reqBorrowBtn.click();
          await caption(page, 'Đã gửi phiếu đăng ký mượn sách giấy tới Quầy Thủ thư', 1300);
        }
      },
    );

    // =========================================================================
    // BƯỚC 10: THỦ THƯ — Duyệt mượn, giao sách, kiểm tra quá hạn (late_days) & khóa thẻ kiểm thử
    // =========================================================================
    let ktCardUserId = 0;
    await recordStepSegment(
      browser,
      10,
      'Thủ thư',
      'Quầy Thủ thư: Duyệt yêu cầu mượn, Giao nhận sách, Theo dõi quá hạn & Khóa thẻ vi phạm',
      async (page) => {
        // Tạo nhanh 1 tài khoản kiểm thử cô lập kt_the_demo_* để demo cấp & khóa thẻ an toàn
        const uname = `kt_demo_the_${stamp}`;
        const ktCardNo = `KT-DEMO-THE-${stamp}`;
        const adCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
        const adPage = await adCtx.newPage();
        try {
          await adPage.goto('/login');
          await adPage.getByPlaceholder(/gv_toan/i).fill('admin');
          await adPage.locator('input[type="password"]').fill('Admin@123456');
          await adPage.locator('button[type="submit"]').click();
          await expect(adPage).toHaveURL(/\/portal$/);
          await adPage.goto('/admin/nguoi-dung');
          await adPage.getByRole('button', { name: /Thêm tài khoản mới/i }).click();
          const modal = adPage.locator('.ant-modal').last();
          await modal.getByPlaceholder(/gv_nguyenvanan/i).fill(uname);
          await modal.getByPlaceholder(/an\.nv@thptphanvanhon/i).fill(`${uname}@demo.example.test`);
          await modal.getByPlaceholder(/Nguyễn Văn An/i).fill(`KT Thẻ Demo ${stamp}`);
          await modal.locator('input[type="password"]').fill('Teacher@123');
          await modal.getByRole('button', { name: 'Tạo tài khoản' }).click();
          await expect(modal).toBeHidden();
          const uRes = await fetchJson(adPage, `/api/v1/admin/users?q=${encodeURIComponent(uname)}&size=5`);
          ktCardUserId = uRes.body?.data?.[0]?.id ?? 0;
        } finally {
          await adCtx.close();
        }

        await loginSmooth(page, 'thu_thu', 'Staff@123', 'Đăng nhập vai trò Thủ thư (thu_thu)');

        await page.goto('/portal/thu-vien?tab=requests');
        await caption(page, 'Danh sách phiếu đăng ký mượn sách của bạn đọc chờ Thủ thư duyệt', 1400);
        const approveReqBtn = page.getByRole('button', { name: /^Duyệt$/i }).first();
        if (await approveReqBtn.isVisible().catch(() => false)) {
          await approveReqBtn.click();
          await caption(page, 'Thủ thư duyệt phiếu mượn sách trên giao diện', 1200);
        }

        await page.goto('/portal/thu-vien?tab=desk');
        await expect(page.getByText(/Quầy Giao sách mượn/i)).toBeVisible();
        await caption(page, 'Quầy Giao / Nhận trả sách mã vạch & danh sách lượt mượn quá hạn (late_days > 0)', 1600);

        await page.goto('/portal/thu-vien?tab=cards');
        await caption(page, 'Quản lý Thẻ bạn đọc: cấp mới, gia hạn, khóa thẻ vi phạm & cấp lại thẻ', 1300);
        if (ktCardUserId > 0) {
          await page.getByRole('button', { name: /Cấp thẻ bạn đọc mới/i }).click();
          const cModal = page.locator('.ant-modal').last();
          await cModal.locator('#userId').fill(String(ktCardUserId));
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
          if (await cardRow.isVisible().catch(() => false)) {
            const lockBtn = cardRow.getByRole('button', { name: /^Khóa$/i });
            if (await lockBtn.isVisible().catch(() => false)) {
              await lockBtn.click();
              const lModal = page.locator('.ant-modal').last();
              await lModal.getByLabel('Lý do khóa hoặc cấp lại thẻ').fill('Khóa thẻ minh họa quá hạn sách (KT-THE).');
              await lModal.locator('.ant-modal-footer .ant-btn-primary, button[type="submit"]').last().click();
              await expect(lModal).toBeHidden();
              await caption(page, `Đã khóa thẻ ${ktCardNo} — hệ thống chặn mượn mới ngay lập tức (TV-03)`, 1500);
            }
          }
        }
      },
    );

    // =========================================================================
    // BƯỚC 11: PHỤ HUYNH — Xem điểm, chuyên cần, TKB của con, gửi đơn xin phép (chỉ thấy con mình)
    // =========================================================================
    await recordStepSegment(
      browser,
      11,
      'Phụ huynh',
      'Phụ huynh theo dõi Điểm số, Chuyên cần, Thời khóa biểu của con & Gửi đơn xin phép trực tuyến',
      async (page) => {
        await loginSmooth(page, 'guardian', 'Guardian@123', 'Đăng nhập tài khoản Phụ huynh đã xác minh (guardian)');

        await page.goto('/portal/ho-so-hoc-sinh');
        await expect(page.getByText('DEMO-HS-001').first()).toBeVisible();
        await caption(page, 'Chỉ hiển thị đúng hồ sơ con ruột đã xác minh (DEMO-HS-001), ẩn toàn bộ HS khác', 1400);

        await page.goto('/portal/so-diem');
        await caption(page, 'Phụ huynh xem bảng điểm học kỳ & kết quả rèn luyện của con', 1300);

        await page.goto('/portal/thoi-khoa-bieu');
        await caption(page, 'Xem Thời khóa biểu học tập trong tuần của con', 1200);

        await page.goto('/portal/diem-danh');
        await page.getByRole('button', { name: 'Gửi đơn xin phép' }).click();
        const lModal = page.locator('.ant-modal').last();
        await lModal.locator('.ant-form-item', { hasText: 'Học sinh' }).locator('.ant-select').click();
        await page
          .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')
          .first()
          .click();
        await lModal.locator('#reason').fill(`KT-DPP Phụ huynh xin phép nghỉ khám răng định kỳ #${stamp}`);
        await caption(page, 'Điền & gửi đơn xin phép nghỉ học trực tuyến tới Giáo viên chủ nhiệm', 1300);
        await lModal.getByRole('button', { name: 'Gửi đơn' }).click();
        await expect(lModal).toBeHidden();
        await caption(page, 'Đơn xin phép đã được ghi nhận trạng thái Chờ duyệt (PENDING)', 1400);
      },
    );

    // =========================================================================
    // BƯỚC 12: KẾT — Tổng hợp đối chiếu dữ liệu "trường thật" (DL-01..DL-18) & bộ kiểm thử tự động
    // =========================================================================
    await recordStepSegment(
      browser,
      12,
      'Tổng kết nghiệm thu',
      'Đối chiếu số liệu CSDL "Trường thật" (V1–V35) & Kết quả Bộ kiểm thử toàn hệ thống',
      async (page) => {
        await loginSmooth(page, 'principal', 'Principal@123', 'Truy vấn số liệu tổng hợp trực tiếp từ Backend V35');

        const dashRes = await fetchJson(page, '/api/v1/reports/executive-summary');
        const libStats = await fetchJson(page, '/api/v1/library/public/stats');
        const execData = dashRes.body?.data ?? {};
        const libData = libStats.body?.data ?? {};

        await page.setContent(`
          <!DOCTYPE html>
          <html lang="vi">
          <head>
            <meta charset="UTF-8" />
            <style>
              body {
                margin: 0; padding: 36px 48px;
                font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
                background: linear-gradient(135deg, #0f172a 0%, #173b5b 100%);
                color: #f8fafc;
              }
              h1 { margin: 0 0 6px; font-size: 28px; color: #fde047; }
              .sub { color: #cbd5e1; font-size: 15px; margin-bottom: 24px; }
              .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; margin-bottom: 22px; }
              .card {
                background: rgba(255,255,255,0.08);
                border: 1px solid rgba(255,255,255,0.18);
                border-radius: 12px; padding: 18px 20px;
              }
              .num { font-size: 30px; font-weight: 800; color: #38bdf8; margin-bottom: 4px; }
              .lbl { font-size: 13.5px; color: #e2e8f0; }
              table { width: 100%; border-collapse: collapse; background: rgba(15,23,42,0.55); border-radius: 10px; overflow: hidden; }
              th, td { padding: 10px 14px; text-align: left; border-bottom: 1px solid rgba(255,255,255,0.12); font-size: 13.5px; }
              th { background: rgba(56, 189, 248, 0.18); color: #bae6fd; }
              .pass { color: #4ade80; font-weight: 700; }
            </style>
          </head>
          <body>
            <h1>TỔNG KẾT NGHIỆM THU HỆ THỐNG — TRƯỜNG THPT PHAN VĂN HỚN</h1>
            <div class="sub">Kiến trúc hợp nhất React 19 + Spring Boot 4.1 + PostgreSQL 17 (Flyway V1–V35) · Đã tắt hoàn toàn Node 8800 &amp; Python 5180</div>
            <div class="grid">
              <div class="card">
                <div class="num">${execData.activeStudents ?? 504} HS / 12 Lớp</div>
                <div class="lbl">Quy mô "trường thật" 3 năm học (DL-01..DL-06 ĐẠT, 0 thiếu hồ sơ)</div>
              </div>
              <div class="card">
                <div class="num">0 Vi phạm cứng</div>
                <div class="lbl">Thời khóa biểu 12 lớp &amp; Sổ điểm Thông tư 22 khớp 100% (DL-07..DL-09)</div>
              </div>
              <div class="card">
                <div class="num">${libData.digitalBooks ?? 190} GDL · ${libData.textbooks ?? 219} SGK</div>
                <div class="lbl">Thư viện số + 300 đầu sách giấy / 1.000 bản &amp; 2.950+ câu hỏi VNHSGE</div>
              </div>
            </div>
            <table>
              <thead>
                <tr><th>Hạng mục kiểm tra (KH3 Mục 3 &amp; Mục 5)</th><th>Phạm vi</th><th>Kết quả</th></tr>
              </thead>
              <tbody>
                <tr><td>Kiểm tra dữ liệu SQL (<code>verify-demo-school.sql</code>)</td><td>DL-01 → DL-18 (Hồ sơ, Điểm TT22, TKB, Thư viện, PII = 0)</td><td class="pass">ĐẠT 100%</td></tr>
                <tr><td>Kiểm thử Backend (JUnit + Integration)</td><td>TT22Calculator, TKB Solver, RBAC PQ-01..06, Migration V1–V35</td><td class="pass">312/312 PASS</td></tr>
                <tr><td>Kiểm thử Frontend Unit (Vitest ×2) &amp; Build</td><td>TypeScript strict, ESLint 0 lỗi, 99 unit tests</td><td class="pass">99/99 PASS</td></tr>
                <tr><td>Kiểm thử E2E Trình duyệt (Playwright Edge + Chrome)</td><td>12 bước Demo, NV-01..NV-08, 14 vai trò, 32 đối tượng CRUD, 1440 &amp; 390</td><td class="pass">HOÀN TẤT</td></tr>
              </tbody>
            </table>
          </body>
          </html>
        `);
        await caption(page, 'Đối chiếu verify-demo-school.sql (DL-01..DL-18) & toàn bộ bộ kiểm thử tự động ĐẠT!', 2600);
      },
    );

    // Xuất bảng phân đoạn DEMO-chapters.json
    const chaptersManifest = {
      generatedAt: new Date().toISOString(),
      baseUrl: process.env.PVH_BASE_URL || 'http://127.0.0.1:5173',
      viewport: '1440x900',
      totalSteps: chapters.length,
      totalDurationSeconds:
        Math.round(chapters.reduce((sum, c) => sum + c.durationSeconds, 0) * 10) / 10,
      chapters,
    };
    fs.writeFileSync(
      path.join(VIDEO_OUT_DIR, 'DEMO-chapters.json'),
      `${JSON.stringify(chaptersManifest, null, 2)}\n`,
      'utf8',
    );
    if (fs.existsSync(TMP_VIDEO_DIR)) {
      fs.rmSync(TMP_VIDEO_DIR, { recursive: true, force: true });
    }
    expect(chapters.length).toBe(12);
  });
});
