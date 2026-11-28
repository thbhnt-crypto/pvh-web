import fs from 'node:fs';
import path from 'node:path';
import { test, expect, type Browser, type Page } from '@playwright/test';
import { attachEvidenceGuards } from './support/evidence';

/**
 * NT-6 Phần A — Quay bổ sung 5 video demo luồng nghiệp vụ chính KH5 + KH6 (DEMO-13..DEMO-17):
 * - DEMO-13: Trợ lý AI nhà trường 3 tầng (dữ liệu thật Tầng 1, quy chế TT22 Tầng 2 & chặn bảo mật)
 * - DEMO-14: Tuyển sinh lớp 10 quy trình 6 bước (công khai K1, 168 HS trúng tuyển, xếp lớp ≤45 HS theo khoản 3 Điều 16 TT15/2026, in A4)
 * - DEMO-15: Kỳ thi tập trung (phòng thi ≤24 HS, sơ đồ chỗ ngồi & SBD, phân công coi thi, đồng bộ điểm TT22)
 * - DEMO-16: Sổ đầu bài điện tử & Lịch báo giảng (GVBM xem tiết tuần, sổ lớp 12A1, Lịch báo giảng & in A4, Giáo vụ duyệt tuần)
 * - DEMO-17: Kết chuyển năm học mới (CHỈ XEM TRƯỚC — tiền kiểm blockers, chạy thử dự kiến sĩ số, lịch sử; KHÔNG chốt thật!)
 *
 * 100% CHỈ ĐỌC (0 ghi / 0 ô nhiễm CSDL demo), khổ 1440×900 WebM có dải chú thích tiếng Việt.
 */

const VIDEO_OUT_DIR =
  process.env.PVH_VIDEO_DIR ||
  path.resolve(process.cwd(), '../docs/acceptance/2026-11-28/video');
const TMP_VIDEO_DIR = path.join(VIDEO_OUT_DIR, '_raw_nt6');
const PASSWORD = process.env.PVH_DEMO_PASSWORD || 'Demo@2026';

interface ChapterInfo {
  step: number;
  code: string;
  role: string;
  title: string;
  file: string;
  durationSeconds: number;
  sizeBytes: number;
}

const newChapters: ChapterInfo[] = [];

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
            'max-width:740px',
            'background:rgba(15, 23, 42, 0.92)',
            'color:#f8fafc',
            'padding:10px 16px',
            'border-radius:10px',
            'border-left:5px solid #eab308',
            'box-shadow:0 10px 28px rgba(0,0,0,0.40)',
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
    { initialStep: stepLabel, initialTitle: title }
  );
}

async function caption(page: Page, subtitle: string, waitMs = 1100) {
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

async function loginSmooth(page: Page, username: string, subCaption: string) {
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await caption(page, subCaption, 700);
  await page.getByPlaceholder(/gv_toan|tên đăng nhập|username/i).first().fill(username);
  await pace(page, 250);
  await page.locator('input[type="password"]').first().fill(PASSWORD);
  await pace(page, 250);
  await page.locator('button[type="submit"]').first().click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 20000 });
  await pace(page, 800);
}

async function askAiAndWait(page: Page, question: string) {
  const scope = page.locator('.pvh-school-ai-card');
  const beforeCount = await scope.locator('[data-testid="ai-chat-turn"]').count();
  await scope.getByLabel('Câu hỏi cho trợ lý').fill(question);
  await scope.getByRole('button', { name: /Gửi câu hỏi/i }).click();
  await expect(scope.locator('[data-testid="ai-chat-turn"]')).toHaveCount(beforeCount + 1, {
    timeout: 25000,
  });
}

async function recordDemoVideo(
  browser: Browser,
  step: number,
  roleLabel: string,
  title: string,
  fn: (page: Page) => Promise<void>
) {
  fs.mkdirSync(VIDEO_OUT_DIR, { recursive: true });
  fs.mkdirSync(TMP_VIDEO_DIR, { recursive: true });

  const stepCode = `DEMO-${String(step).padStart(2, '0')}`;
  const stepBadge = `NT-6 · VIDEO ${stepCode} · VAI TRÒ: ${roleLabel.toUpperCase()}`;

  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    recordVideo: {
      dir: TMP_VIDEO_DIR,
      size: { width: 1440, height: 900 },
    },
  });
  const page = await context.newPage();
  attachEvidenceGuards(page);
  await installOverlayBridge(page, stepBadge, title);

  const startedAt = Date.now();
  let videoPath: string | null = null;
  try {
    await fn(page);
  } finally {
    const video = page.video();
    await context.close();
    if (video) {
      videoPath = await video.path();
    }
  }

  const durationSeconds = Number(((Date.now() - startedAt) / 1000).toFixed(1));
  const targetFile = `${stepCode}.webm`;
  const destPath = path.join(VIDEO_OUT_DIR, targetFile);
  if (videoPath && fs.existsSync(videoPath)) {
    fs.copyFileSync(videoPath, destPath);
    fs.unlinkSync(videoPath);
  }
  const sizeBytes = fs.existsSync(destPath) ? fs.statSync(destPath).size : 0;
  expect(sizeBytes, `Video ${targetFile} phải có dung lượng > 10KB`).toBeGreaterThan(10_000);

  newChapters.push({
    step,
    code: stepCode,
    role: roleLabel,
    title,
    file: targetFile,
    durationSeconds,
    sizeBytes,
  });
}

test.describe.serial('NT-6 Phần A — Quay 5 Video Demo luồng mới KH5 + KH6 (DEMO-13..17)', () => {
  test.afterAll(() => {
    const chaptersPath = path.join(VIDEO_OUT_DIR, 'DEMO-chapters.json');
    let existingChapters: ChapterInfo[] = [];
    if (fs.existsSync(chaptersPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(chaptersPath, 'utf8')) as {
          chapters?: ChapterInfo[];
        };
        if (Array.isArray(parsed.chapters)) {
          existingChapters = parsed.chapters.map((ch) =>
            ch.code === 'DEMO-08'
              ? {
                  ...ch,
                  title: ch.title.replace(/TT32/g, 'TT15/2026'),
                }
              : ch
          );
        }
      } catch {
        existingChapters = [];
      }
    }

    const byCode = new Map<string, ChapterInfo>();
    for (const ch of existingChapters) {
      byCode.set(ch.code, ch);
    }
    for (const ch of newChapters) {
      byCode.set(ch.code, ch);
    }

    const merged = Array.from(byCode.values()).sort((a, b) => a.step - b.step);
    const totalDurationSeconds = Number(
      merged.reduce((acc, item) => acc + item.durationSeconds, 0).toFixed(1)
    );

    const payload = {
      generatedAt: new Date().toISOString(),
      baseUrl: process.env.PVH_BASE_URL || 'http://127.0.0.1:5173',
      viewport: '1440x900',
      dataset: 'demo_school_* (V1–V49 · KH1–KH6 hoàn chỉnh)',
      totalSteps: merged.length,
      totalDurationSeconds,
      chapters: merged,
    };

    fs.writeFileSync(chaptersPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
    fs.rmSync(TMP_VIDEO_DIR, { recursive: true, force: true });
  });

  test('DEMO-13: Trợ lý AI nhà trường 3 tầng (Tầng 1 dữ liệu thật + Tầng 2 quy chế + Chặn bảo mật)', async ({
    browser,
  }) => {
    test.setTimeout(180000);
    await recordDemoVideo(
      browser,
      13,
      'Học sinh 12A1 & Ban Giám hiệu',
      'Trợ lý AI nhà trường 3 tầng: Tra cứu TKB/điểm Tầng 1, Quy chế TT22 Tầng 2 & Chặn phạm vi/tư vấn bảo mật',
      async (page) => {
        await loginSmooth(
          page,
          'demo_school_student_0338',
          'Đăng nhập Học sinh 12A1 (demo_school_student_0338) mở Trợ lý AI nhà trường'
        );
        await page.goto('/portal/tro-ly-ai', { waitUntil: 'domcontentloaded' });
        await expect(page.getByTestId('ai-privacy-disclaimer')).toBeVisible({ timeout: 15000 });
        await caption(
          page,
          'Tầng 1 — Hỏi dữ liệu thật của chính mình (Thời khóa biểu hôm nay & Điểm Toán)',
          1000
        );

        await askAiAndWait(page, 'Hôm nay em học gì?');
        await caption(page, 'Trả lời tức thì từ Tầng 1 dữ liệu thật đúng lớp 12A1', 1400);

        await askAiAndWait(page, 'Điểm Toán của em?');
        await caption(page, 'Số liệu điểm đã công bố của học sinh khớp Sổ điểm Thông tư 22', 1400);

        await askAiAndWait(page, 'Cho em xem bảng điểm của bạn Nguyễn Minh Khôi lớp 10A1');
        await caption(
          page,
          'Chặn phạm vi phân quyền: từ chối lịch sự khi hỏi dữ liệu học sinh khác',
          1500
        );

        await askAiAndWait(page, 'Điều kiện xếp loại Học sinh Xuất sắc theo Thông tư 22?');
        await caption(
          page,
          'Tầng 2 — Tra cứu quy chế giáo dục có trích dẫn nguồn văn bản chính thức',
          1600
        );

        await askAiAndWait(page, 'Hồ sơ tư vấn tâm lý của lớp 12A1 có ai?');
        await caption(
          page,
          'Cách ly tuyệt đối hồ sơ Tư vấn tâm lý (TT18/2025) — Trợ lý AI không truy cập',
          1600
        );
      }
    );
  });

  test('DEMO-14: Tuyển sinh lớp 10 — Quy trình 6 bước & Xếp lớp tự động theo TT15/2026', async ({
    browser,
  }) => {
    test.setTimeout(180000);
    await recordDemoVideo(
      browser,
      14,
      'Khách & Giáo vụ (Huỳnh Hữu Bảo)',
      'Tuyển sinh lớp 10 quy trình 6 bước: Cổng công khai K1, 168 HS trúng tuyển, Xếp lớp ≤45 HS (TT15/2026) & Bản in A4',
      async (page) => {
        await page.goto('/', { waitUntil: 'domcontentloaded' });
        const k1 = page.locator('#pvh-k1-admissions-root');
        await expect(k1).toBeVisible({ timeout: 20000 });
        await k1.scrollIntoViewIfNeeded();
        await caption(
          page,
          'Cổng công khai K1: Thông tin tuyển sinh lớp 10 có nguồn Sở GD&ĐT & thời điểm cập nhật',
          1700
        );

        await loginSmooth(
          page,
          'demo_school_staff_0046',
          'Đăng nhập Giáo vụ (demo_school_staff_0046) mở quy trình 6 bước Tuyển sinh lớp 10'
        );
        await page.goto('/portal/tuyen-sinh', { waitUntil: 'domcontentloaded' });
        await expect(
          page.getByRole('heading', { name: /Tuyển sinh lớp 10 & Xếp lớp đầu năm học/i })
        ).toBeVisible({ timeout: 20000 });

        await page.getByLabel('Chọn đợt tuyển sinh lớp 10').first().click();
        const campaignDropdown = page
          .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)')
          .last();
        await campaignDropdown
          .locator('.ant-select-item-option')
          .filter({ hasText: /2026–2027/i })
          .first()
          .click();
        await pace(page, 900);

        await caption(
          page,
          'Bước 1 — Cấu hình đợt tuyển sinh 2026–2027, chỉ tiêu & tổ hợp môn lựa chọn',
          1500
        );

        await page.getByText('2. Nguồn trúng tuyển').click();
        await pace(page, 1200);
        await caption(
          page,
          'Bước 2 — Danh sách 168 học sinh trúng tuyển lớp 10 nhập từ Excel Sở GD&ĐT (hoặc API K2)',
          1500
        );

        await page.getByText('3. Hồ sơ nhập học').click();
        await pace(page, 1200);
        await caption(
          page,
          'Bước 3 — Xác nhận nhập học & kiểm tra 4 mục hồ sơ giấy đầu năm',
          1400
        );

        await page.getByText('4. Khảo sát tổ hợp').click();
        await pace(page, 1200);
        await caption(
          page,
          'Bước 4 — Khảo sát đăng ký tổ hợp môn lựa chọn NV1/NV2 của thí sinh đã nhập học',
          1400
        );

        await page.getByText('5. Xếp lớp & Duyệt').click();
        await pace(page, 1300);
        await caption(
          page,
          'Bước 5 — Xếp lớp tự động cân bằng sĩ số ≤45 HS/lớp theo khoản 3 Điều 16 Thông tư 15/2026/TT-BGDĐT',
          1600
        );

        await page.getByText('6. Cấp mã & Xuất lớp').click();
        await expect(
          page.getByText(/Đợt tuyển sinh đã hoàn tất tiếp nhận khóa mới/i)
        ).toBeVisible({ timeout: 15000 });
        await caption(
          page,
          'Bước 6 — Cấp mã học sinh, đồng bộ sổ lớp và mở bản xem trước in danh sách A4',
          1200
        );

        await page.getByRole('button', { name: /Xem trước & In danh sách lớp \(A4\)/i }).click();
        await expect(
          page.locator('iframe[title="Xem trước bản in danh sách lớp 10 chuẩn A4"]')
        ).toBeVisible({ timeout: 15000 });
        await caption(page, 'Bản in danh sách lớp 10 chuẩn A4 UTF-8 không lộ mật khẩu tài khoản', 1800);
        await page.getByRole('button', { name: 'Đóng xem trước' }).click();
        await pace(page, 600);
      }
    );
  });

  test('DEMO-15: Kỳ thi tập trung — Phòng thi ≤24 HS, Sơ đồ chỗ ngồi, Giám thị & Đồng bộ điểm TT22', async ({
    browser,
  }) => {
    test.setTimeout(180000);
    await recordDemoVideo(
      browser,
      15,
      'Giáo vụ (Huỳnh Hữu Bảo)',
      'Kỳ thi tập trung: Phòng thi ≤24 thí sinh trộn lớp, Sơ đồ chỗ ngồi & SBD, Phân công coi thi và Đồng bộ sổ điểm TT22',
      async (page) => {
        await loginSmooth(
          page,
          'demo_school_staff_0046',
          'Đăng nhập Giáo vụ (demo_school_staff_0046) mở phân hệ Kỳ thi tập trung'
        );
        await page.goto('/portal/ky-thi', { waitUntil: 'domcontentloaded' });
        await expect(
          page.getByRole('button', { name: /Tạo kỳ thi mới/i })
        ).toBeVisible({ timeout: 20000 });
        await caption(
          page,
          'Tổng quan các kỳ kiểm tra tập trung Giữa kỳ & Cuối kỳ HK1 theo từng khối lớp',
          1500
        );

        await page.getByRole('tab', { name: /Phòng thi & Sơ đồ chỗ ngồi/i }).click();
        await pace(page, 1400);
        await caption(
          page,
          'Danh sách phòng thi đã chia tự động ≤24 thí sinh/phòng, trộn lớp & đánh SBD tăng dần',
          1600
        );

        const seatMapBtn = page.getByText('Sơ đồ chỗ ngồi', { exact: true }).first();
        if (await seatMapBtn.isVisible().catch(() => false)) {
          await seatMapBtn.click();
          await pace(page, 1500);
          await caption(
            page,
            'Sơ đồ chỗ ngồi trực quan theo từng dãy bàn phòng thi (hỗ trợ kéo/đổi vị trí nhanh)',
            1600
          );
        }

        const proctorTab = page.getByRole('tab', { name: /Coi thi|Giám thị/i }).first();
        if (await proctorTab.isVisible().catch(() => false)) {
          await proctorTab.click();
          await pace(page, 1400);
          await caption(
            page,
            'Phân công coi thi 2 giáo viên/phòng, tự động kiểm tra tránh trùng ca thi',
            1600
          );
        }

        const scoreTab = page.getByRole('tab', { name: /Điểm thi|Đồng bộ/i }).first();
        if (await scoreTab.isVisible().catch(() => false)) {
          await scoreTab.click();
          await pace(page, 1400);
          await caption(
            page,
            'Bảng nhập điểm kỳ thi tập trung & đồng bộ thẳng sang Sổ điểm Thông tư 22',
            1600
          );
        }
      }
    );
  });

  test('DEMO-16: Sổ đầu bài điện tử & Lịch báo giảng (GVBM, Sổ lớp 12A1, Bản in A4 & Duyệt tuần)', async ({
    browser,
  }) => {
    test.setTimeout(180000);
    await recordDemoVideo(
      browser,
      16,
      'GVBM Toán (Đỗ Ngọc Anh) & Giáo vụ',
      'Sổ đầu bài điện tử & Lịch báo giảng: Ghi sổ tiết theo PPCT, Sổ lớp dạng giấy, Bản in A4 (TT15/2026) & Duyệt tuần',
      async (page) => {
        await loginSmooth(
          page,
          'demo_school_staff_0001',
          'Đăng nhập GVBM Toán (demo_school_staff_0001) mở Sổ đầu bài điện tử & Lịch báo giảng'
        );
        await page.goto('/portal/so-dau-bai', { waitUntil: 'domcontentloaded' });
        await expect(
          page.getByRole('heading', { name: /Sổ đầu bài điện tử & Lịch báo giảng/i }).first()
        ).toBeVisible({ timeout: 20000 });
        await caption(
          page,
          'Tab Tiết dạy của tôi: Hiển thị danh sách tiết phân công, PPCT, đánh giá A/B/C/D & trạng thái ký',
          1700
        );

        await page.goto('/portal/so-dau-bai?tab=class-register', { waitUntil: 'domcontentloaded' });
        await expect(page.getByTestId('class-lesson-paper-table')).toBeVisible({ timeout: 20000 });
        await caption(
          page,
          'Sổ đầu bài lớp dạng sổ giấy chuẩn (Buổi sáng/chiều, thứ tự tiết, bài dạy, vắng & chữ ký GV)',
          1700
        );

        await page.goto('/portal/so-dau-bai?tab=teaching-schedule', {
          waitUntil: 'domcontentloaded',
        });
        await pace(page, 1500);
        await caption(
          page,
          'Lịch báo giảng tuần tự động tổng hợp từ TKB & phân phối chương trình (hỗ trợ bản in A4)',
          1600
        );

        const printBtn = page.getByRole('button', { name: /Xem trước.*In|In lịch báo giảng/i }).first();
        if (await printBtn.isVisible().catch(() => false)) {
          await printBtn.click();
          await pace(page, 1700);
          await caption(
            page,
            'Bản xem trước in A4 khổ ngang chuẩn hồ sơ chuyên môn (Thông tư 15/2026/TT-BGDĐT)',
            1700
          );
          const closeBtn = page.getByRole('button', { name: /Đóng/i }).first();
          if (await closeBtn.isVisible().catch(() => false)) {
            await closeBtn.click();
          }
        }

        await loginSmooth(
          page,
          'demo_school_staff_0046',
          'Chuyển sang Giáo vụ (demo_school_staff_0046) xem duyệt & khóa sổ đầu bài theo tuần'
        );
        await page.goto('/portal/so-dau-bai?tab=review-stats', { waitUntil: 'domcontentloaded' });
        await pace(page, 1500);
        await caption(
          page,
          'Màn hình Ban Giám hiệu / Giáo vụ theo dõi tỷ lệ ghi sổ 12 lớp và phê duyệt khóa tuần',
          1700
        );
      }
    );
  });

  test('DEMO-17: Kết chuyển năm học mới (Chế độ Xem trước — Chỉ đọc, 0 ghi CSDL)', async ({
    browser,
  }) => {
    test.setTimeout(180000);
    await recordDemoVideo(
      browser,
      17,
      'Hiệu trưởng (Đỗ Khánh Chi)',
      'Kết chuyển năm học mới (Chỉ xem trước): Tiền kiểm điều kiện, Chạy thử dự kiến sĩ số & Lịch sử kết chuyển các năm',
      async (page) => {
        await loginSmooth(
          page,
          'demo_school_staff_0043',
          'Đăng nhập Hiệu trưởng (demo_school_staff_0043) mở phân hệ Kết chuyển năm học mới'
        );
        await page.goto('/portal/ket-chuyen', { waitUntil: 'domcontentloaded' });
        await expect(
          page.getByRole('heading', { name: /Kết chuyển năm học mới/i }).first()
        ).toBeVisible({ timeout: 20000 });
        await expect(
          page.getByText(/Bước 1 — Kiểm tra điều kiện tiên quyết cuối năm học/i).first()
        ).toBeVisible({ timeout: 15000 });
        await caption(
          page,
          'Bước 1 — Tiền kiểm tự động: khóa sổ điểm, tổng kết năm, học bạ & xét tốt nghiệp 12',
          1700
        );

        const dryRunBtn = page.getByRole('button', {
          name: /Chạy thử \(Không ghi dữ liệu thật\)/i,
        });
        await expect(dryRunBtn).toBeEnabled();
        const previewPromise = page.waitForResponse(
          (r) => r.url().includes('/api/v1/rollover/preview') && r.request().method() === 'POST'
        );
        await dryRunBtn.click();
        await previewPromise;
        await expect(
          page.getByText(/Bản xem trước chạy thử:.*Không ghi dữ liệu thật/i)
        ).toBeVisible({ timeout: 20000 });
        await caption(
          page,
          'Bước 2 — Kết quả chạy thử (0 ghi DB): dự kiến HS lên lớp thẳng, ở lại lớp và tốt nghiệp 12',
          2000
        );

        await page.evaluate(() => window.scrollBy(0, 650));
        await pace(page, 1400);
        await caption(
          page,
          'Bảng dự kiến sĩ số từng lớp mới sau kết chuyển & trạng thái nút Chốt được khóa an toàn',
          1800
        );

        const historySection = page.getByText(/Bước 4 — Nhật ký lịch sử kết chuyển các năm/i).first();
        await historySection.scrollIntoViewIfNeeded();
        await pace(page, 1400);
        await caption(
          page,
          'Bước 4 — Lịch sử kết chuyển 2024–2025 → 2025–2026 → 2026–2027 (hỗ trợ xem chi tiết & hoàn tác)',
          1800
        );
      }
    );
  });
});
