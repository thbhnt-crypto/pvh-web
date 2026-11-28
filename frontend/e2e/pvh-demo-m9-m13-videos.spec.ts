import fs from 'node:fs';
import path from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { attachEvidenceGuards } from './support/evidence';

/**
 * Quay bổ sung trọn bộ 4 video minh chứng cho các phân hệ mới còn lại (100% CHỈ ĐỌC — 0 ghi DB):
 * - DEMO-19.webm: KH5 M9 (Y tế TTLT 13/2016, Khoản thu miễn học phí 0đ NQ 217/2025, CSVC 400 TB, Thông báo đa kênh)
 * - DEMO-20.webm: KH6 M11 (Kiểm tra lại / Rèn luyện hè TT22/TT89 & Thi/Xét Tốt nghiệp THPT)
 * - DEMO-21.webm: KH6 M12 gọn (Trọn bộ 8 phân hệ vận hành: Thi đua, Văn thư, Nghỉ phép/Dạy thay, Họp PH, Đánh giá GV, Tư vấn tâm lý, CLB, Báo cáo Sở)
 * - DEMO-22.webm: M13 Tài khoản HS & PH chuẩn trường thật (Kích hoạt 1 lần, Tự đăng ký OTP, Cổng Con tôi 2 con, GVCN duyệt/bàn giao, Giáo vụ lọc anh/chị em & Xem trước Excel 17 cột)
 */

const VIDEO_OUT_DIR =
  process.env.PVH_VIDEO_DIR ||
  path.resolve(process.cwd(), '../docs/acceptance/2026-11-28/video');
const CHAPTERS_PATH = path.join(VIDEO_OUT_DIR, 'DEMO-chapters.json');
const SAMPLE_XLSX = path.resolve(
  process.cwd(),
  '../infra/scripts/seed-demo-school/mau-nhap-hoc-sinh-gia-dinh.xlsx'
);
const DEMO_PW = process.env.PVH_DEMO_PASSWORD || 'Demo@2026';

async function installCaptionOverlay(page: Page, storagePrefix: string) {
  await page.context().addInitScript((prefix: string) => {
    const render = () => {
      const badge = sessionStorage.getItem(`${prefix}_badge`) || '';
      const title = sessionStorage.getItem(`${prefix}_title`) || '';
      const sub = sessionStorage.getItem(`${prefix}_sub`) || '';
      if (!badge && !title) return;
      const hasSider = Boolean(document.querySelector('.desktop-sider'));
      let el = document.getElementById('__pvh-demo-m9m13-overlay');
      if (!el && document.body) {
        el = document.createElement('div');
        el.id = '__pvh-demo-m9m13-overlay';
        document.body.appendChild(el);
      }
      if (el) {
        el.style.cssText = [
          'position:fixed',
          hasSider ? 'left:280px' : 'left:24px',
          'bottom:18px',
          'z-index:2147483647',
          'max-width:820px',
          'background:rgba(15, 23, 42, 0.93)',
          'color:#f8fafc',
          'padding:10px 16px',
          'border-radius:10px',
          'border-left:5px solid #38bdf8',
          'box-shadow:0 10px 28px rgba(0,0,0,0.42)',
          'font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif',
          'pointer-events:none',
          'backdrop-filter:blur(4px)',
        ].join(';');
        el.innerHTML =
          `<div style="font-size:11.5px;font-weight:700;letter-spacing:0.4px;color:#7dd3fc;margin-bottom:2px;">${badge}</div>` +
          `<div style="font-size:15px;font-weight:700;line-height:1.35;color:#ffffff;">${title}</div>` +
          (sub ? `<div style="font-size:12.5px;color:#cbd5e1;margin-top:3px;">▸ ${sub}</div>` : '');
      }
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', render);
    } else {
      render();
    }
    setInterval(render, 250);
  }, storagePrefix);
}

async function setCaption(page: Page, prefix: string, badge: string, title: string, sub: string) {
  await page
    .evaluate(
      ({ p, b, t, s }) => {
        try {
          sessionStorage.setItem(`${p}_badge`, b);
          sessionStorage.setItem(`${p}_title`, t);
          sessionStorage.setItem(`${p}_sub`, s);
        } catch {
          // ignore
        }
        const el = document.getElementById('__pvh-demo-m9m13-overlay');
        if (el) {
          const hasSider = Boolean(document.querySelector('.desktop-sider'));
          el.style.left = hasSider ? '280px' : '24px';
          el.innerHTML =
            `<div style="font-size:11.5px;font-weight:700;letter-spacing:0.4px;color:#7dd3fc;margin-bottom:2px;">${b}</div>` +
            `<div style="font-size:15px;font-weight:700;line-height:1.35;color:#ffffff;">${t}</div>` +
            (s ? `<div style="font-size:12.5px;color:#cbd5e1;margin-top:3px;">▸ ${s}</div>` : '');
        }
      },
      { p: prefix, b: badge, t: title, s: sub }
    )
    .catch(() => {});
}

async function logoutClean(page: Page) {
  const accountBtn = page.getByRole('button', { name: /Menu tài khoản/i }).first();
  if (await accountBtn.isVisible().catch(() => false)) {
    await accountBtn.click();
    const logoutItem = page.getByText('Đăng xuất phiên làm việc', { exact: false }).first();
    if (await logoutItem.isVisible({ timeout: 3000 }).catch(() => false)) {
      await logoutItem.click();
      await page.waitForURL((u) => u.pathname.startsWith('/login'), { timeout: 15000 }).catch(() => {});
    }
  }
  if (!page.url().includes('/login')) {
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
  }
}

async function loginAs(page: Page, identifier: string, password = DEMO_PW) {
  await logoutClean(page);
  const input = page.getByPlaceholder(/DS-HS-0350|tên đăng nhập|gv_toan/i).first();
  await expect(input).toBeVisible({ timeout: 15000 });
  await input.fill(identifier);
  await page.getByPlaceholder(/Nhập mật khẩu/i).first().fill(password);
  await page.getByRole('button', { name: /Đăng nhập/i }).first().click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 20000 });
  await page.waitForLoadState('networkidle').catch(() => {});
}

async function smoothScrollPeek(page: Page, distance = 360) {
  await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'smooth' }), distance).catch(() => {});
  await page.waitForTimeout(1100);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' })).catch(() => {});
  await page.waitForTimeout(500);
}

function upsertChapter(entry: {
  step: number;
  code: string;
  role: string;
  title: string;
  file: string;
  durationSeconds: number;
  sizeBytes: number;
}) {
  const chaptersData = JSON.parse(fs.readFileSync(CHAPTERS_PATH, 'utf8'));
  const others = (chaptersData.chapters || []).filter((c: { code: string }) => c.code !== entry.code);
  others.push(entry);
  others.sort((a: { step: number }, b: { step: number }) => a.step - b.step);
  const sumDuration = Number(
    others
      .reduce((acc: number, c: { durationSeconds: number }) => acc + Number(c.durationSeconds || 0), 0)
      .toFixed(1)
  );
  const next = {
    ...chaptersData,
    generatedAt: new Date().toISOString(),
    dataset: 'demo_school_* (V1–V50 · KH1–KH6 + M13 hoàn chỉnh)',
    totalSteps: others.length,
    totalDurationSeconds: sumDuration,
    chapters: others,
  };
  fs.writeFileSync(CHAPTERS_PATH, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
}

async function recordDemo(
  browser: import('@playwright/test').Browser,
  opts: {
    step: number;
    code: string;
    role: string;
    title: string;
    run: (page: Page, caption: (badge: string, title: string, sub: string) => Promise<void>) => Promise<void>;
  }
) {
  fs.mkdirSync(VIDEO_OUT_DIR, { recursive: true });
  const tmpDir = path.join(VIDEO_OUT_DIR, `_raw_${opts.code.toLowerCase()}`);
  fs.rmSync(tmpDir, { recursive: true, force: true });
  fs.mkdirSync(tmpDir, { recursive: true });

  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    recordVideo: { dir: tmpDir, size: { width: 1440, height: 900 } },
  });
  const page = await context.newPage();
  attachEvidenceGuards(page);
  const prefix = `__pvh_${opts.code}`;
  await installCaptionOverlay(page, prefix);
  const caption = (b: string, t: string, s: string) => setCaption(page, prefix, b, t, s);

  const startedAt = Date.now();
  let recordedPath: string | null = null;
  try {
    await opts.run(page, caption);
  } finally {
    const v = page.video();
    await context.close();
    if (v) recordedPath = await v.path();
  }

  const durationSeconds = Number(((Date.now() - startedAt) / 1000).toFixed(1));
  const file = `${opts.code}.webm`;
  const dest = path.join(VIDEO_OUT_DIR, file);
  if (recordedPath && fs.existsSync(recordedPath)) {
    fs.copyFileSync(recordedPath, dest);
    fs.unlinkSync(recordedPath);
  }
  fs.rmSync(tmpDir, { recursive: true, force: true });

  const sizeBytes = fs.existsSync(dest) ? fs.statSync(dest).size : 0;
  expect(sizeBytes, `${file} phải > 50KB`).toBeGreaterThan(50_000);
  upsertChapter({
    step: opts.step,
    code: opts.code,
    role: opts.role,
    title: opts.title,
    file,
    durationSeconds,
    sizeBytes,
  });
}

test.describe('DEMO-19..22: Video minh chứng đầy đủ M9, M11, M12 (8 phân hệ) & M13 (Chỉ đọc)', () => {
  test.setTimeout(240000);

  test('DEMO-19: KH5 M9 — Y tế học đường, Khoản thu 0đ, Cơ sở vật chất & Thông báo đa kênh', async ({
    browser,
  }) => {
    await recordDemo(browser, {
      step: 19,
      code: 'DEMO-19',
      role: 'Y tế · GVCN · Kế toán · Văn phòng · Phụ huynh',
      title:
        'KH5 M9: Y tế học đường bảo mật (TTLT 13/2016), Khoản thu miễn học phí 0đ (NQ 217/2025), CSVC 400 thiết bị & Thông báo đa kênh',
      run: async (page, caption) => {
        // 1. Nhân viên Y tế
        await loginAs(page, 'demo_school_staff_0051');
        await page.goto('/portal/y-te', { waitUntil: 'domcontentloaded' });
        await page.waitForLoadState('networkidle').catch(() => {});
        await caption(
          'DEMO-19 · PHẦN 1/5 · NHÂN VIÊN Y TẾ (demo_school_staff_0051)',
          'Y tế học đường & BHYT (TTLT 13/2016/TTLT-BYT-BGDĐT)',
          '504 hồ sơ sức khỏe, 300 lượt phòng y tế, thống kê BMI — mọi lần xem chi tiết đều ghi audit_logs'
        );
        await page.waitForTimeout(2600);
        await smoothScrollPeek(page, 320);

        // 2. GVCN xem Y tế (chỉ cảnh báo dị ứng tối thiểu)
        await loginAs(page, 'demo_school_staff_0033');
        await page.goto('/portal/y-te', { waitUntil: 'domcontentloaded' });
        await page.waitForLoadState('networkidle').catch(() => {});
        await caption(
          'DEMO-19 · PHẦN 2/5 · GV CHỦ NHIỆM 12A1 (demo_school_staff_0033)',
          'Cách ly dữ liệu y tế: GVCN chỉ xem cảnh báo dị ứng & SĐT khẩn cấp',
          'Ẩn hoàn toàn bệnh án nhạy cảm; gọi thẳng API hồ sơ chi tiết bị chặn HTTP 403'
        );
        await page.waitForTimeout(2600);

        // 3. Kế toán — Khoản thu miễn học phí 0đ
        await loginAs(page, 'demo_school_staff_0050');
        await page.goto('/portal/khoan-thu', { waitUntil: 'domcontentloaded' });
        await page.waitForLoadState('networkidle').catch(() => {});
        await caption(
          'DEMO-19 · PHẦN 3/5 · KẾ TOÁN (demo_school_staff_0050)',
          'Khoản thu & Miễn giảm — Miễn học phí công lập 0 đ (NQ 217/2025/QH15)',
          '504 phiếu thu mô phỏng theo NĐ 238/2025/NĐ-CP, chỉ ghi nhận biên lai A5 thủ công, 0 thanh toán trực tuyến'
        );
        await page.waitForTimeout(2600);
        await smoothScrollPeek(page, 340);

        // 4. Văn phòng — Cơ sở vật chất 400 thiết bị
        await loginAs(page, 'demo_school_staff_0047');
        await page.goto('/portal/co-so-vat-chat', { waitUntil: 'domcontentloaded' });
        await page.waitForLoadState('networkidle').catch(() => {});
        await caption(
          'DEMO-19 · PHẦN 4/5 · VĂN PHÒNG (demo_school_staff_0047)',
          'Cơ sở vật chất, 400 Thiết bị dạy học & Đặt phòng bộ môn',
          'Tự động kiểm trùng lịch TKB & kỳ thi tập trung (409), báo hỏng 3 bước & kiểm kê định kỳ'
        );
        await page.waitForTimeout(2600);
        await smoothScrollPeek(page, 320);

        // 5. Phụ huynh — Thông báo đa kênh
        await loginAs(page, '0900033901');
        await page.goto('/portal/thong-bao', { waitUntil: 'domcontentloaded' });
        await page.waitForLoadState('networkidle').catch(() => {});
        await caption(
          'DEMO-19 · PHẦN 5/5 · PHỤ HUYNH (0900033901)',
          'Thông báo đa kênh: IN_APP luôn bật, kênh ngoài không lộ chi tiết nhạy cảm',
          'Email / SMS / Zalo giả lập chỉ gửi thông báo chung, không chứa điểm số, số tiền hay triệu chứng y tế'
        );
        await page.waitForTimeout(2800);
      },
    });
  });

  test('DEMO-20: KH6 M11 — Kiểm tra lại / Rèn luyện hè (TT22/TT89) & Thi/Xét Tốt nghiệp THPT', async ({
    browser,
  }) => {
    await recordDemo(browser, {
      step: 20,
      code: 'DEMO-20',
      role: 'Hiệu trưởng · Giáo vụ · Học sinh 12A1',
      title:
        'KH6 M11: Kiểm tra lại & Rèn luyện hè (Điều 12–14 TT22 sửa đổi bởi TT89/2026) và Thi/Xét công nhận Tốt nghiệp THPT (TT24/2024, TT13/2026)',
      run: async (page, caption) => {
        // 1. Hiệu trưởng — Kiểm tra lại & Rèn luyện hè
        await loginAs(page, 'demo_school_staff_0043');
        await page.goto('/portal/kiem-tra-lai', { waitUntil: 'domcontentloaded' });
        await page.waitForLoadState('networkidle').catch(() => {});
        await caption(
          'DEMO-20 · PHẦN 1/3 · HIỆU TRƯỞNG (demo_school_staff_0043)',
          'Kiểm tra lại & Rèn luyện trong kỳ nghỉ hè (TT22 sửa đổi bởi TT89/2026)',
          'Quản lý 26 hồ sơ diện KT lại/RL hè, khóa nhập điểm khi chưa đạt RL hè & lưu Revision Học bạ trước/sau'
        );
        await page.waitForTimeout(3000);
        await smoothScrollPeek(page, 380);

        // 2. Giáo vụ — Thi & Xét tốt nghiệp THPT
        await loginAs(page, 'demo_school_staff_0046');
        await page.goto('/portal/tot-nghiep', { waitUntil: 'domcontentloaded' });
        await page.waitForLoadState('networkidle').catch(() => {});
        await caption(
          'DEMO-20 · PHẦN 2/3 · GIÁO VỤ (demo_school_staff_0046)',
          'Thi & Xét công nhận Tốt nghiệp THPT (TT24/2024 · TT13/2026 · TT10/2026)',
          '2 môn bắt buộc + 2 tự chọn, ĐXTN 50/50, 168 quyết định 2026 khớp rollover & kỳ thi 2027 đang đăng ký'
        );
        await page.waitForTimeout(3000);
        await smoothScrollPeek(page, 380);

        // 3. Học sinh lớp 12 — Đăng ký môn thi tốt nghiệp của mình
        await loginAs(page, 'DS-HS-0350');
        await page.goto('/portal/tot-nghiep', { waitUntil: 'domcontentloaded' });
        await page.waitForLoadState('networkidle').catch(() => {});
        await caption(
          'DEMO-20 · PHẦN 3/3 · HỌC SINH LỚP 12A1 (DS-HS-0350)',
          'Học sinh tự tra cứu đăng ký môn thi Tốt nghiệp THPT 2027',
          'Hiển thị rõ môn bắt buộc (Toán, Ngữ văn) và 2 môn tự chọn đúng tổ hợp; bị chặn 403 danh sách toàn trường'
        );
        await page.waitForTimeout(2800);
      },
    });
  });

  test('DEMO-21: KH6 M12 gọn — Trọn bộ 8 phân hệ vận hành nhà trường', async ({ browser }) => {
    await recordDemo(browser, {
      step: 21,
      code: 'DEMO-21',
      role: 'Giám thị · Văn phòng · GVCN · Tư vấn tâm lý · Hiệu trưởng',
      title:
        'KH6 M12 gọn (8 phân hệ vận hành): Thi đua nề nếp, Văn thư & Lịch tuần, Nghỉ phép/Dạy thay, Họp PH, Đánh giá GV/BDTX, Tư vấn tâm lý (TT18/2025), CLB & Báo cáo Sở',
      run: async (page, caption) => {
        // 1. Thi đua nề nếp (Giám thị)
        await loginAs(page, 'demo_school_staff_0052');
        await page.goto('/portal/thi-dua', { waitUntil: 'domcontentloaded' });
        await page.waitForLoadState('networkidle').catch(() => {});
        await caption(
          'DEMO-21 · PHÂN HỆ 1/8 · GIÁM THỊ (demo_school_staff_0052)',
          'Thi đua nề nếp lớp & Xếp hạng tuần (432 phiếu thi đua)',
          '7 tiêu chí nề nếp tự động liên kết số tiết tốt (loại A/B/C) từ Sổ đầu bài điện tử M8'
        );
        await page.waitForTimeout(2500);

        // 2. Văn thư & Lịch công tác (Văn phòng)
        await loginAs(page, 'demo_school_staff_0047');
        await page.goto('/portal/van-thu', { waitUntil: 'domcontentloaded' });
        await page.waitForLoadState('networkidle').catch(() => {});
        await caption(
          'DEMO-21 · PHÂN HỆ 2/8 · VĂN PHÒNG (demo_school_staff_0047)',
          'Sổ Văn thư đi/đến (170 công văn, 0 trùng số) & Lịch công tác tuần',
          'Tự động gắn cờ công văn quá hạn xử lý và đồng bộ lịch công tác toàn trường'
        );
        await page.waitForTimeout(2500);

        // 3. Họp phụ huynh (GVCN 12A1)
        await loginAs(page, 'demo_school_staff_0033');
        await page.goto('/portal/hop-phu-huynh', { waitUntil: 'domcontentloaded' });
        await page.waitForLoadState('networkidle').catch(() => {});
        await caption(
          'DEMO-21 · PHÂN HỆ 3/8 · GV CHỦ NHIỆM 12A1 (demo_school_staff_0033)',
          'Họp phụ huynh (24 buổi / 1.008 lượt tham dự & RSVP)',
          'Quản lý lịch họp lớp, biên bản họp, điểm danh phụ huynh và xác nhận tham dự trực tuyến'
        );
        await page.waitForTimeout(2500);

        // 4. Tư vấn tâm lý bảo mật (Cán bộ tư vấn)
        await loginAs(page, 'demo_school_staff_0001');
        await page.goto('/portal/tu-van-tam-ly', { waitUntil: 'domcontentloaded' });
        await page.waitForLoadState('networkidle').catch(() => {});
        await caption(
          'DEMO-21 · PHÂN HỆ 4/8 · CÁN BỘ TƯ VẤN TÂM LÝ (demo_school_staff_0001)',
          'Tư vấn tâm lý học đường bảo mật (TT18/2025/TT-BGDĐT)',
          '30 lịch hẹn & 24 hồ sơ cách ly tuyệt đối — ghi audit không lộ nội dung, chặn cứng ở AI Tầng 0 & SMS/Zalo'
        );
        await page.waitForTimeout(2600);

        // 5..8. Hiệu trưởng: Nghỉ phép/Dạy thay, Đánh giá GV, CLB, Báo cáo Sở
        await loginAs(page, 'demo_school_staff_0043');

        await page.goto('/portal/nghi-phep', { waitUntil: 'domcontentloaded' });
        await page.waitForLoadState('networkidle').catch(() => {});
        await caption(
          'DEMO-21 · PHÂN HỆ 5/8 · HIỆU TRƯỞNG (demo_school_staff_0043)',
          'Nghỉ phép giáo viên & Bố trí dạy thay liên kết Sổ đầu bài M8',
          '44 đơn nghỉ phép, 36 tiết dạy thay gợi ý GV rảnh không trùng TKB/lớp'
        );
        await page.waitForTimeout(2500);

        await page.goto('/portal/danh-gia-gv', { waitUntil: 'domcontentloaded' });
        await page.waitForLoadState('networkidle').catch(() => {});
        await caption(
          'DEMO-21 · PHÂN HỆ 6/8 · HIỆU TRƯỞNG (demo_school_staff_0043)',
          'Đánh giá chuẩn nghề nghiệp GV (TT20/2018 → TT30/2026) & BDTX 120 tiết',
          '43 phiếu đánh giá GV và 252 mục bồi dưỡng thường xuyên theo dõi chuẩn 120 tiết/năm'
        );
        await page.waitForTimeout(2500);

        await page.goto('/portal/cau-lac-bo', { waitUntil: 'domcontentloaded' });
        await page.waitForLoadState('networkidle').catch(() => {});
        await caption(
          'DEMO-21 · PHÂN HỆ 7/8 · HIỆU TRƯỞNG (demo_school_staff_0043)',
          'Câu lạc bộ học sinh (8 CLB · 250 thành viên)',
          'Quản lý sinh hoạt, điểm danh CLB và đăng ký trực tuyến cho học sinh'
        );
        await page.waitForTimeout(2400);

        await page.goto('/portal/bao-cao-so', { waitUntil: 'domcontentloaded' });
        await page.waitForLoadState('networkidle').catch(() => {});
        await caption(
          'DEMO-21 · PHÂN HỆ 8/8 · HIỆU TRƯỞNG (demo_school_staff_0043)',
          'Báo cáo thống kê gửi Sở GD&ĐT (TT03/2024 & TT25/2024 — 4 biểu .xlsx)',
          'Tổng hợp 504 HS / 12 lớp chính (tự loại lớp DEMO), không lộ danh tính cá nhân, khóa snapshot an toàn'
        );
        await page.waitForTimeout(2800);
        await smoothScrollPeek(page, 320);
      },
    });
  });

  test('DEMO-22: M13 Tài khoản HS & PH chuẩn trường thật — Kích hoạt, OTP, Cổng Con tôi 2 con & Nhập Excel 17 cột', async ({
    browser,
  }) => {
    await recordDemo(browser, {
      step: 22,
      code: 'DEMO-22',
      role: 'Khách · Phụ huynh 2 con · GVCN 12A1 · Giáo vụ',
      title:
        'M13 (V50): Kích hoạt tài khoản 1 lần không mật khẩu thô, Tự đăng ký PH bằng OTP, Cổng Con tôi đổi 2 con anh/chị em, GVCN duyệt/bàn giao & Giáo vụ xem trước Excel 17 cột (40 HS)',
      run: async (page, caption) => {
        // 1. Trang Kích hoạt lần đầu (chỉ đọc activation-info, không bấm kích hoạt!)
        await page.goto('/kich-hoat-tai-khoan?code=KH-M13S-0835', { waitUntil: 'domcontentloaded' });
        await expect(page.getByText('DS-HS-0835').first()).toBeVisible({ timeout: 15000 });
        await caption(
          'DEMO-22 · PHẦN 1/5 · KHÁCH — KÍCH HOẠT TÀI KHOẢN LẦN ĐẦU (M13)',
          'Kích hoạt bằng mã 1 lần KH-M13S-0835 (HS lớp 10A4) — 0 mật khẩu văn bản thường',
          'Học sinh/Phụ huynh tự đặt mật khẩu mới; mã kích hoạt băm SHA-256 tự vô hiệu ngay sau khi dùng'
        );
        await page.waitForTimeout(2800);

        // 2. Trang Phụ huynh tự đăng ký bằng SĐT + OTP (bỏ "ID học sinh nội bộ")
        await page.goto('/dang-ky-phu-huynh', { waitUntil: 'domcontentloaded' });
        await expect(page.getByText(/Đăng ký Tài khoản Phụ huynh bằng Số điện thoại/i)).toBeVisible({
          timeout: 15000,
        });
        await caption(
          'DEMO-22 · PHẦN 2/5 · KHÁCH — PHỤ HUYNH TỰ ĐĂNG KÝ OTP',
          'SĐT chưa có trong hồ sơ gia đình: OTP 6 số + Mã học sinh + Ngày sinh con',
          'Đã bỏ hoàn toàn "ID học sinh nội bộ" — sinh yêu cầu liên kết PENDING chờ GVCN đúng lớp duyệt'
        );
        await page.waitForTimeout(2600);

        // 3. Phụ huynh 2 con anh/chị em (0900033901) -> Cổng "Con tôi" -> đổi chọn con 12A1 <-> 10A1
        await loginAs(page, '0900033901');
        await page.goto('/portal/con-toi', { waitUntil: 'domcontentloaded' });
        await expect(page.getByText(/2 con đã liên kết/i)).toBeVisible({ timeout: 15000 });
        await caption(
          'DEMO-22 · PHẦN 3/5 · PHỤ HUYNH 2 CON (0900033901)',
          'Cổng "Con tôi": 25 cặp anh/chị em dùng chung 1 tài khoản phụ huynh',
          'Đang xem con 1: DS-HS-0339 (Lớp 12A1) — chuẩn bị chuyển sang con 2: DS-HS-0674 (Lớp 10A1)'
        );
        await page.waitForTimeout(2500);

        const childSelect = page.locator('.ant-select').filter({ hasText: /DS-HS-0339/i }).first();
        await childSelect.click();
        await page.locator('.ant-select-item-option').filter({ hasText: /DS-HS-0674/i }).first().click();
        await expect(page.locator('.ant-tag', { hasText: 'DS-HS-0674' }).first()).toBeVisible({
          timeout: 10000,
        });
        await caption(
          'DEMO-22 · PHẦN 3/5 · PHỤ HUYNH 2 CON (0900033901)',
          'Đã chuyển tức thì sang con thứ 2: DS-HS-0674 (Lớp 10A1)',
          'Cập nhật đồng bộ điểm công bố, chuyên cần, TKB, khoản thu & đơn xin nghỉ phép riêng từng con'
        );
        await page.waitForTimeout(2600);

        // 4. GVCN 12A1 — Hàng chờ duyệt liên kết & Bàn giao lớp
        await loginAs(page, 'demo_school_staff_0033');
        await page.goto('/portal/tai-khoan-hs-ph', { waitUntil: 'domcontentloaded' });
        await page.waitForLoadState('networkidle').catch(() => {});
        await caption(
          'DEMO-22 · PHẦN 4/5 · GV CHỦ NHIỆM 12A1 (demo_school_staff_0033)',
          'GVCN duyệt liên kết phụ huynh đúng lớp chủ nhiệm & Xuất bàn giao lớp 12A1',
          'Bảng bàn giao 2 sheet .xlsx chỉ gồm tên đăng nhập + mã kích hoạt (0 mật khẩu); chặn 403 với lớp khác'
        );
        await page.waitForTimeout(2800);

        // 5. Giáo vụ — Quản lý 504 HS / 479 PH, lọc anh/chị em & Xem trước Excel 17 cột (40 dòng — 0 ghi DB!)
        await loginAs(page, 'demo_school_staff_0046');
        await page.goto('/portal/tai-khoan-hs-ph', { waitUntil: 'domcontentloaded' });
        await page.waitForLoadState('networkidle').catch(() => {});
        await caption(
          'DEMO-22 · PHẦN 5/5 · GIÁO VỤ (demo_school_staff_0046)',
          'Quản trị 504 tài khoản Học sinh & 479 Phụ huynh (M13)',
          'Hỗ trợ tạo/sửa thủ công, lọc nhóm anh/chị em, cấp lại mã kích hoạt & nhập hàng loạt Excel 17 cột'
        );
        await page.waitForTimeout(2200);

        await page.getByRole('tab', { name: /Tài khoản Phụ huynh & Liên kết/i }).click();
        await page.waitForTimeout(1000);
        await page.locator('.ant-switch').first().click();
        await expect(page.getByText('0900033901').first()).toBeVisible({ timeout: 10000 });
        await caption(
          'DEMO-22 · PHẦN 5/5 · GIÁO VỤ — LỌC NHÓM ANH/CHỊ EM',
          'Hiển thị 25 tài khoản Phụ huynh có 2 con liên kết (VD: 0900033901)',
          'Hai anh/chị em cùng SĐT cha/mẹ tự động gộp chung 1 tài khoản phụ huynh duy nhất'
        );
        await page.waitForTimeout(2200);

        await page.getByRole('tab', { name: /Nhập \/ Xuất Excel & Bàn giao GVCN/i }).click();
        await expect(page.getByText(/Mẫu Excel 17 cột/i)).toBeVisible({ timeout: 10000 });
        await page.locator('input[type="file"]').setInputFiles(SAMPLE_XLSX);
        await page.getByRole('button', { name: /Xem trước & Kiểm tra lỗi/i }).click();
        await expect(page.getByText(/Nhóm anh\/chị em/i)).toBeVisible({ timeout: 15000 });
        await caption(
          'DEMO-22 · PHẦN 5/5 · GIÁO VỤ — XEM TRƯỚC EXCEL 17 CỘT (40 HS MẪU)',
          'Kiểm lỗi từng dòng tiếng Việt (previewToken SHA-256 — Chỉ xem trước, 0 ghi DB)',
          'Phát hiện tự động nhóm anh/chị em dùng chung SĐT PH và báo rõ 4 dòng lỗi ngày sinh/SĐT/trùng mã'
        );
        await page.waitForTimeout(3000);
        await smoothScrollPeek(page, 360);
      },
    });
  });
});
