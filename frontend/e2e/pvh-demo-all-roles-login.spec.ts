import fs from 'node:fs';
import path from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { attachEvidenceGuards } from './support/evidence';

/**
 * DEMO-18 — Quay video 1 mạch tất cả màn hình đăng nhập theo 16 nhóm quyền nội bộ (V50 / M13).
 *
 * - 100% CHỈ ĐỌC (chỉ đăng nhập / xem trang đích + cuộn menu trái / đăng xuất — 0 tạo/sửa/xóa dữ liệu nghiệp vụ).
 * - Khổ 1440×900 WebM, đặt dải chú thích tiếng Việt rõ ở bottom-left lệch sang phải (left: 280px)
 *   để KHÔNG che bất kỳ mục nào trên thanh menu bên trái (260px) và KHÔNG che nút Trợ lý AI góc phải.
 * - Xuất:
 *   1. docs/acceptance/2026-11-28/video/DEMO-18.webm
 *   2. docs/acceptance/2026-11-28/video/DEMO-18-roles-menus.json
 *   3. Cập nhật docs/acceptance/2026-11-28/video/DEMO-chapters.json (bước 18, totalSteps: 18)
 */

const VIDEO_OUT_DIR =
  process.env.PVH_VIDEO_DIR ||
  path.resolve(process.cwd(), '../docs/acceptance/2026-11-28/video');
const TMP_VIDEO_DIR = path.join(VIDEO_OUT_DIR, '_raw_demo18');
const CHAPTERS_PATH = path.join(VIDEO_OUT_DIR, 'DEMO-chapters.json');
const ROLES_MENUS_JSON_PATH = path.join(VIDEO_OUT_DIR, 'DEMO-18-roles-menus.json');
const DEMO_PASSWORD = process.env.PVH_DEMO_PASSWORD || 'Demo@2026';

interface RoleSpec {
  index: number;
  roleCode: string;
  roleLabel: string;
  username: string;
  password: string;
  note: string;
}

interface RoleMenuRecord {
  index: number;
  roleCode: string;
  roleLabel: string;
  username: string;
  timestampSeconds: number;
  timestampLabel: string;
  landingPath: string;
  displayName: string;
  headerRoleLabel: string;
  pageHeading: string;
  menuCount: number;
  menuItems: string[];
  note: string;
}

const ALL_ROLES: RoleSpec[] = [
  {
    index: 1,
    roleCode: 'student',
    roleLabel: 'Học sinh (12A1)',
    username: 'DS-HS-0350',
    password: DEMO_PASSWORD,
    note: 'Đăng nhập bằng Mã học sinh chuẩn M13',
  },
  {
    index: 2,
    roleCode: 'guardian',
    roleLabel: 'Phụ huynh (2 con 12A1 & 10A1)',
    username: '0900033901',
    password: DEMO_PASSWORD,
    note: 'Đăng nhập bằng SĐT chuẩn M13 → Cổng Con tôi có bộ chọn 2 con anh/chị em',
  },
  {
    index: 3,
    roleCode: 'teacher',
    roleLabel: 'Giáo viên bộ môn (thuần)',
    username: 'demo_school_staff_0037',
    password: DEMO_PASSWORD,
    note: 'Chỉ dạy bộ môn (không chủ nhiệm): Sổ điểm TT22, Sổ đầu bài, Lịch báo giảng, Ngân hàng đề, Nghỉ phép',
  },
  {
    index: 4,
    roleCode: 'gv_chunhiem',
    roleLabel: 'Giáo viên chủ nhiệm (12A1)',
    username: 'demo_school_staff_0033',
    password: DEMO_PASSWORD,
    note: 'Tài khoản HS/PH lớp 12A1, điểm danh, học bạ, họp PH, y tế cảnh báo, khoản thu lớp',
  },
  {
    index: 5,
    roleCode: 'to_truong+tu_van_tam_ly',
    roleLabel: 'Tổ trưởng Toán + Tư vấn tâm lý',
    username: 'demo_school_staff_0001',
    password: DEMO_PASSWORD,
    note: 'Quản lý Tổ chuyên môn (TT15/2026) & Hồ sơ Tư vấn tâm lý bảo mật (TT18/2025)',
  },
  {
    index: 6,
    roleCode: 'to_pho',
    roleLabel: 'Tổ phó chuyên môn',
    username: 'demo_school_staff_0039',
    password: DEMO_PASSWORD,
    note: 'Tổ phó (không chủ nhiệm): Tổ chuyên môn, ngân hàng đề, sổ đầu bài, giảng dạy',
  },
  {
    index: 7,
    roleCode: 'giao_vu',
    roleLabel: 'Giáo vụ',
    username: 'demo_school_staff_0046',
    password: DEMO_PASSWORD,
    note: 'Quản lý Tài khoản HS/PH (Excel 17 cột), TKB, Kỳ thi, Tuyển sinh 10, Học bạ, Kết chuyển',
  },
  {
    index: 8,
    roleCode: 'hieu_truong',
    roleLabel: 'Hiệu trưởng',
    username: 'demo_school_staff_0043',
    password: DEMO_PASSWORD,
    note: 'Điều hành toàn trường: BGH, ký học bạ, duyệt TKB/nghỉ phép, báo cáo Sở, kết chuyển',
  },
  {
    index: 9,
    roleCode: 'pho_hieu_truong',
    roleLabel: 'Phó Hiệu trưởng',
    username: 'demo_school_staff_0044',
    password: DEMO_PASSWORD,
    note: 'Phê duyệt chuyên môn, TKB, học bạ, sổ đầu bài, kỳ thi, thi đua',
  },
  {
    index: 10,
    roleCode: 'van_phong',
    roleLabel: 'Văn phòng',
    username: 'demo_school_staff_0047',
    password: DEMO_PASSWORD,
    note: 'Văn thư đi/đến & lịch tuần, Cơ sở vật chất (400 thiết bị), Một cửa, Biên tập tin bài',
  },
  {
    index: 11,
    roleCode: 'ke_toan',
    roleLabel: 'Kế toán',
    username: 'demo_school_staff_0050',
    password: DEMO_PASSWORD,
    note: 'Khoản thu mô phỏng (học phí 0đ NQ 217/2025, BHYT & dịch vụ NĐ 238/2025), biên lai A5',
  },
  {
    index: 12,
    roleCode: 'y_te',
    roleLabel: 'Nhân viên Y tế',
    username: 'demo_school_staff_0051',
    password: DEMO_PASSWORD,
    note: 'Hồ sơ sức khỏe 504 HS (TTLT 13/2016, ghi audit), BHYT, phòng y tế',
  },
  {
    index: 13,
    roleCode: 'thu_thu',
    roleLabel: 'Thủ thư',
    username: 'demo_school_staff_0049',
    password: DEMO_PASSWORD,
    note: 'Quầy mượn/trả sách giấy, thẻ thư viện, nhập sách Excel, quá hạn',
  },
  {
    index: 14,
    roleCode: 'giam_thi',
    roleLabel: 'Giám thị',
    username: 'demo_school_staff_0052',
    password: DEMO_PASSWORD,
    note: 'Điểm danh, Thi đua nề nếp lớp, Kỳ thi tập trung, kỷ luật chuyên cần',
  },
  {
    index: 15,
    roleCode: 'doan_truong',
    roleLabel: 'Bí thư Đoàn trường',
    username: 'doan_truong',
    password: process.env.PVH_STAFF_PASSWORD || 'Staff@123',
    note: 'Đoàn trường & phong trào, Thi đua nề nếp, Câu lạc bộ học sinh (CLB)',
  },
  {
    index: 16,
    roleCode: 'admin',
    roleLabel: 'Admin kỹ thuật',
    username: 'admin',
    password: process.env.PVH_ADMIN_PASSWORD || 'Admin@123456',
    note: 'Chỉ quản trị kỹ thuật (người dùng, vai trò, phòng ban) — ẩn hoàn toàn điểm & hồ sơ học tập (PQ-04)',
  },
];

function formatMmSs(sec: number): string {
  const whole = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(whole / 60)).padStart(2, '0');
  const ss = String(whole % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

async function installRoleBannerBridge(page: Page) {
  await page.context().addInitScript(() => {
    const render = () => {
      const badge = sessionStorage.getItem('__pvh_r18_badge') || 'DEMO-18 · ĐĂNG NHẬP 16 NHÓM QUYỀN';
      const title =
        sessionStorage.getItem('__pvh_r18_title') ||
        'Màn hình đăng nhập thống nhất & giao diện phân quyền thực tế';
      const sub = sessionStorage.getItem('__pvh_r18_sub') || '';
      const hasSider = Boolean(document.querySelector('.desktop-sider'));

      let el = document.getElementById('__pvh-demo18-overlay');
      if (!el && document.body) {
        el = document.createElement('div');
        el.id = '__pvh-demo18-overlay';
        document.body.appendChild(el);
      }
      if (el) {
        el.style.cssText = [
          'position:fixed',
          hasSider ? 'left:280px' : 'left:24px',
          'bottom:18px',
          'z-index:2147483647',
          'max-width:780px',
          'background:rgba(15, 23, 42, 0.93)',
          'color:#f8fafc',
          'padding:10px 16px',
          'border-radius:10px',
          'border-left:5px solid #eab308',
          'box-shadow:0 10px 28px rgba(0,0,0,0.42)',
          'font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif',
          'pointer-events:none',
          'backdrop-filter:blur(4px)',
        ].join(';');
        el.innerHTML =
          `<div style="font-size:11.5px;font-weight:700;letter-spacing:0.4px;color:#fde047;margin-bottom:2px;">${badge}</div>` +
          `<div style="font-size:15px;font-weight:700;line-height:1.35;color:#ffffff;">${title}</div>` +
          (sub
            ? `<div style="font-size:12.5px;color:#cbd5e1;margin-top:3px;">▸ ${sub}</div>`
            : '');
      }
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', render);
    } else {
      render();
    }
    setInterval(render, 250);
  });
}

async function setBanner(page: Page, badge: string, title: string, sub: string) {
  await page
    .evaluate(
      ({ b, t, s }) => {
        try {
          sessionStorage.setItem('__pvh_r18_badge', b);
          sessionStorage.setItem('__pvh_r18_title', t);
          sessionStorage.setItem('__pvh_r18_sub', s);
        } catch {
          // ignore
        }
        const el = document.getElementById('__pvh-demo18-overlay');
        if (el) {
          const hasSider = Boolean(document.querySelector('.desktop-sider'));
          el.style.left = hasSider ? '280px' : '24px';
          el.innerHTML =
            `<div style="font-size:11.5px;font-weight:700;letter-spacing:0.4px;color:#fde047;margin-bottom:2px;">${b}</div>` +
            `<div style="font-size:15px;font-weight:700;line-height:1.35;color:#ffffff;">${t}</div>` +
            (s
              ? `<div style="font-size:12.5px;color:#cbd5e1;margin-top:3px;">▸ ${s}</div>`
              : '');
        }
      },
      { b: badge, t: title, s: sub }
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
  // Đảm bảo trở về /login sạch không mang ?redirect=... của vai trò trước
  if (!page.url().endsWith('/login')) {
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
  }
}

test.describe('DEMO-18: Video đăng nhập 16 nhóm quyền nội bộ (Chỉ đọc)', () => {
  test.setTimeout(240000);

  test('Quay video DEMO-18.webm và xuất bảng menu thực tế 16 vai trò', async ({ browser }) => {
    fs.mkdirSync(VIDEO_OUT_DIR, { recursive: true });
    fs.mkdirSync(TMP_VIDEO_DIR, { recursive: true });

    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      recordVideo: {
        dir: TMP_VIDEO_DIR,
        size: { width: 1440, height: 900 },
      },
    });

    const page = await context.newPage();
    attachEvidenceGuards(page);
    await installRoleBannerBridge(page);

    const startedAt = Date.now();
    const collected: RoleMenuRecord[] = [];
    let recordedVideoPath: string | null = null;

    try {
      // Mở đầu (~3s): Màn hình /login chưa đăng nhập
      await page.goto('/login', { waitUntil: 'domcontentloaded' });
      await expect(page.getByPlaceholder(/gv_toan|tên đăng nhập|username/i).first()).toBeVisible({
        timeout: 15000,
      });
      await setBanner(
        page,
        'DEMO-18 · MỞ ĐẦU (00:00) · MÀN HÌNH ĐĂNG NHẬP THỐNG NHẤT (M13)',
        'Một ô đăng nhập chung cho Học sinh (Mã HS), Phụ huynh (SĐT) & Cán bộ/GV',
        'Hỗ trợ Kích hoạt tài khoản lần đầu (/kich-hoat-tai-khoan) và Phụ huynh tự đăng ký OTP'
      );
      await page.waitForTimeout(3000);

      // Duyệt tuần tự đủ 16 nhóm quyền
      for (const spec of ALL_ROLES) {
        const stt = String(spec.index).padStart(2, '0');
        const loginBadge = `DEMO-18 · QUYỀN ${stt}/16 · ĐANG ĐĂNG NHẬP: ${spec.roleLabel.toUpperCase()}`;
        await setBanner(
          page,
          loginBadge,
          `Tài khoản: ${spec.username} (${spec.roleCode})`,
          spec.note
        );

        const userInput = page.getByPlaceholder(/gv_toan|tên đăng nhập|username/i).first();
        await expect(userInput).toBeVisible({ timeout: 15000 });
        await userInput.fill(spec.username);
        await page.locator('input[type="password"]').first().fill(spec.password);
        await page.waitForTimeout(200);
        await page.locator('button[type="submit"]').first().click();

        await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 20000 });
        await expect(page.locator('.desktop-sider .ant-menu-item').first()).toBeVisible({
          timeout: 15000,
        });
        await page.waitForTimeout(500);

        const elapsedSec = Number(((Date.now() - startedAt) / 1000).toFixed(1));
        const tsLabel = formatMmSs(elapsedSec);

        // Trích xuất chính xác đường dẫn, tên hiển thị, nhãn vai trò & toàn bộ menu sidebar
        const extracted = await page.evaluate(() => {
          const items = Array.from(
            document.querySelectorAll<HTMLElement>('.desktop-sider .ant-menu-item')
          )
            .map((el) => (el.textContent || '').replace(/\s+/g, ' ').trim())
            .filter(Boolean);
          const nameEl = document.querySelector<HTMLElement>('.dashboard-user-label > div:first-child');
          const roleEl = document.querySelector<HTMLElement>('.dashboard-user-label > div:nth-child(2)');
          const headingEl = document.querySelector<HTMLElement>(
            'main.ant-layout-content h1, main.ant-layout-content h2, main.ant-layout-content h3, .ant-layout-content h1, .ant-layout-content h2'
          );
          const sider = document.querySelector<HTMLElement>('.desktop-sider');
          const siderHeight = sider ? Math.ceil(sider.getBoundingClientRect().height) : 0;
          const docHeight = document.documentElement.scrollHeight;
          return {
            pathname: window.location.pathname,
            displayName: (nameEl?.textContent || '').trim(),
            headerRoleLabel: (roleEl?.textContent || '').trim(),
            pageHeading: (headingEl?.textContent || '').replace(/\s+/g, ' ').trim(),
            menuItems: items,
            siderHeight,
            docHeight,
          };
        });

        expect(
          extracted.menuItems.length,
          `Vai trò ${spec.username} phải hiển thị ít nhất 1 mục menu sidebar`
        ).toBeGreaterThan(0);

        // Riêng Admin kỹ thuật phải ẩn các menu học tập (PQ-04)
        if (spec.roleCode === 'admin') {
          expect(extracted.menuItems.some((m) => /Sổ điểm|Học bạ|Con tôi/i.test(m))).toBe(false);
        }

        const viewBadge = `DEMO-18 · QUYỀN ${stt}/16 (${tsLabel}) · ${spec.roleLabel.toUpperCase()} · ${extracted.menuItems.length} MỤC MENU`;
        const viewTitle = `${extracted.displayName || spec.username} — Tài khoản: ${spec.username} · Trang đích: ${extracted.pathname}`;
        await setBanner(page, viewBadge, viewTitle, spec.note);

        // Giữ màn hình đầu ~2.0s để nhìn rõ phần đầu sidebar + nội dung trang đích
        await page.waitForTimeout(2000);

        // Nếu menu bên trái vượt khung nhìn 900px, cuộn mượt xuống cuối sidebar để thấy trọn 100% menu
        const maxScrollNeeded = Math.max(0, extracted.siderHeight - 860);
        if (maxScrollNeeded > 40) {
          await page.evaluate((y) => {
            window.scrollTo({ top: y, behavior: 'smooth' });
          }, maxScrollNeeded);
          await page.waitForTimeout(1800);
          await page.evaluate(() => {
            window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
          });
          await page.waitForTimeout(250);
        } else {
          await page.waitForTimeout(1700);
        }

        collected.push({
          index: spec.index,
          roleCode: spec.roleCode,
          roleLabel: spec.roleLabel,
          username: spec.username,
          timestampSeconds: elapsedSec,
          timestampLabel: tsLabel,
          landingPath: extracted.pathname,
          displayName: extracted.displayName,
          headerRoleLabel: extracted.headerRoleLabel,
          pageHeading: extracted.pageHeading,
          menuCount: extracted.menuItems.length,
          menuItems: extracted.menuItems,
          note: spec.note,
        });

        await logoutClean(page);
      }

      // Khung kết ngắn (~1.5s) trên màn hình /login
      await setBanner(
        page,
        'DEMO-18 · HOÀN TẤT 16/16 NHÓM QUYỀN NỘI BỘ (V50 / M13)',
        'Đủ 16 vai trò · Phân tách quyền rạch ròi (Admin kỹ thuật ẩn toàn bộ dữ liệu học tập)',
        'Xem bảng chi tiết menu & mốc thời gian trong DEMO-18-roles-menus.json và BAO-CAO-CUOI.md'
      );
      await page.waitForTimeout(1500);
    } finally {
      const video = page.video();
      await context.close();
      if (video) {
        recordedVideoPath = await video.path();
      }
    }

    const totalDurationSeconds = Number(((Date.now() - startedAt) / 1000).toFixed(1));
    const destVideoPath = path.join(VIDEO_OUT_DIR, 'DEMO-18.webm');
    if (recordedVideoPath && fs.existsSync(recordedVideoPath)) {
      fs.copyFileSync(recordedVideoPath, destVideoPath);
      fs.unlinkSync(recordedVideoPath);
    }
    fs.rmSync(TMP_VIDEO_DIR, { recursive: true, force: true });

    const sizeBytes = fs.existsSync(destVideoPath) ? fs.statSync(destVideoPath).size : 0;
    expect(sizeBytes, 'DEMO-18.webm phải có dung lượng > 50KB').toBeGreaterThan(50_000);
    expect(collected).toHaveLength(16);

    // Ghi tệp JSON chi tiết 16 quyền + menu thực tế + mốc thời gian
    const rolesMenusPayload = {
      generatedAt: new Date().toISOString(),
      videoFile: 'DEMO-18.webm',
      viewport: '1440x900',
      durationSeconds: totalDurationSeconds,
      sizeBytes,
      totalRoles: collected.length,
      roles: collected,
    };
    fs.writeFileSync(
      ROLES_MENUS_JSON_PATH,
      `${JSON.stringify(rolesMenusPayload, null, 2)}\n`,
      'utf8'
    );

    // Cập nhật DEMO-chapters.json (bổ sung bước 18 DEMO-18)
    const chaptersData = JSON.parse(fs.readFileSync(CHAPTERS_PATH, 'utf8'));
    const otherChapters = (chaptersData.chapters || []).filter(
      (c: { code: string }) => c.code !== 'DEMO-18'
    );
    otherChapters.push({
      step: 18,
      code: 'DEMO-18',
      role: 'Toàn bộ 16 nhóm quyền nội bộ (M13)',
      title:
        'Tổng quan màn hình đăng nhập thống nhất & giao diện menu thực tế của đủ 16 nhóm quyền (HS Mã HS, PH SĐT 2 con, GVBM, GVCN, Tổ trưởng/Tư vấn, Tổ phó, Giáo vụ, BGH, Văn phòng, Kế toán, Y tế, Thủ thư, Giám thị, Đoàn trường, Admin kỹ thuật)',
      file: 'DEMO-18.webm',
      durationSeconds: totalDurationSeconds,
      sizeBytes,
    });
    otherChapters.sort((a: { step: number }, b: { step: number }) => a.step - b.step);
    const sumDuration = Number(
      otherChapters
        .reduce((acc: number, c: { durationSeconds: number }) => acc + Number(c.durationSeconds || 0), 0)
        .toFixed(1)
    );
    const updatedChapters = {
      ...chaptersData,
      generatedAt: new Date().toISOString(),
      dataset: 'demo_school_* (V1–V50 · KH1–KH6 + M13 hoàn chỉnh)',
      totalSteps: otherChapters.length,
      totalDurationSeconds: sumDuration,
      chapters: otherChapters,
    };
    fs.writeFileSync(CHAPTERS_PATH, `${JSON.stringify(updatedChapters, null, 2)}\n`, 'utf8');
  });
});
