import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { expect, type Page } from '@playwright/test';

/**
 * 21 thư mục phân hệ chuẩn theo Kế hoạch 4 mục 9.1.
 */
export const ACCEPTANCE_SUBSYSTEMS = [
  'CT',
  'TV',
  'TK',
  'QT',
  'HS',
  'HV',
  'DD',
  'DT',
  'TB',
  'TC',
  'KT',
  'NH',
  'HT',
  'DN',
  'ND',
  'HC',
  'TBA',
  'BC',
  'UI',
  'DL',
  'NF',
] as const;

export type AcceptanceSubsystem = (typeof ACCEPTANCE_SUBSYSTEMS)[number];

const SUBSYSTEM_SET = new Set<string>(ACCEPTANCE_SUBSYSTEMS);

/**
 * Bảng ánh xạ 32 đối tượng CRUD 3 chữ cái (Kế hoạch 4 mục 4.2) và các mã tiêu chí
 * Kế hoạch 3 / chuỗi nghiệp vụ mục 5.1 sang đúng 1 trong 21 thư mục phân hệ mục 9.1.
 */
export const ENTITY_TO_SUBSYSTEM_MAP: Record<string, AcceptanceSubsystem> = {
  // 32 đối tượng CRUD (mục 4.2)
  USR: 'QT',
  ROL: 'QT',
  DEP: 'QT',
  HSO: 'HS',
  CBO: 'HS',
  NAM: 'HV',
  LOP: 'HV',
  MON: 'HV',
  PCG: 'HV',
  TKB: 'TB',
  DDA: 'DD',
  DPP: 'DD',
  COT: 'DT',
  RLU: 'DT',
  HBA: 'DT',
  KTH: 'KT',
  KHT: 'TC',
  HOP: 'TC',
  SAC: 'TV',
  THE: 'TV',
  MUO: 'TV',
  CAU: 'NH',
  DEO: 'NH',
  BTA: 'HT',
  QUZ: 'HT',
  DOA: 'DN',
  BAI: 'ND',
  TLS: 'TV',
  HSC: 'HC',
  HDA: 'CT',
  TIN: 'CT',
  TBA: 'TBA',

  // Mã tiêu chí Kế hoạch 3 dùng chung (mục 5)
  TH: 'CT',
  PQ: 'QT',
  TCM: 'TC',
  NHD: 'NH',

  // Mã tiêu chí Kế hoạch 5 & Kế hoạch 6
  AI: 'TBA',
  XX: 'DT',
  SDB: 'TB',
  KTT: 'KT',
  YT: 'HS',
  KTHU: 'HC',
  CSVC: 'HC',
  TBPH: 'TBA',
  TS: 'HV',
  KC: 'HV',
  KTL: 'DT',
  TN: 'DT',
  TD: 'DN',
  VT: 'HC',
  NP: 'TC',
  HP: 'TBA',
  DG: 'TC',
  TV2: 'HS',
  CLB: 'DN',
};

/**
 * Ánh xạ 8 chuỗi nghiệp vụ thật (mục 5.1) về thư mục phân hệ trọng tâm.
 */
const WORKFLOW_CASE_MAP: Record<string, AcceptanceSubsystem> = {
  'NV-01': 'TB',
  'NV-02': 'DD',
  'NV-03': 'DT',
  'NV-04': 'DT',
  'NV-05': 'TV',
  'NV-06': 'TC',
  'NV-07': 'CT',
  'NV-08': 'TK',
};

export interface EvidenceManifestEntry {
  caseCode: string;
  step: number;
  role: string;
  subsystem: AcceptanceSubsystem;
  fileName: string;
  relativePath: string;
  url: string;
  viewport: {
    width: number;
    height: number;
  };
  timestamp: string;
  sha256: string;
}

export interface EvidenceManifest {
  generatedAt: string;
  entries: EvidenceManifestEntry[];
}

export interface EvidenceOptions {
  /**
   * Ghi đè thư mục gốc lưu ảnh minh chứng và `manifest.json`.
   * Mặc định đọc `process.env.PVH_EVIDENCE_DIR` hoặc `docs/acceptance/<YYYY-MM-DD>/evidence`.
   */
  rootDir?: string;
  /**
   * Bật/tắt chụp toàn trang (`fullPage`). Mặc định `true`.
   */
  fullPage?: boolean;
  /**
   * Bỏ qua kiểm tra tràn ngang 390px trong trường hợp ngoại lệ được ghi nhận. Mặc định `false`.
   */
  skipHorizontalOverflowCheck?: boolean;
}

interface PageGuardState {
  forbiddenRequests: string[];
  pageErrors: string[];
}

const guardedPages = new WeakMap<Page, PageGuardState>();

const FORBIDDEN_URL_PATTERNS = [/dlib\.vn/i, /\/thu-vien-so\/assets\//i];

/**
 * Gắn bộ lắng nghe toàn cục cho `page` để bắt mọi yêu cầu rò sang `dlib.vn`,
 * `/thu-vien-so/assets/` hoặc lỗi `pageerror` chưa xử lý (Kế hoạch 4 mục 9.2).
 */
export function attachEvidenceGuards(page: Page): PageGuardState {
  const existing = guardedPages.get(page);
  if (existing) {
    return existing;
  }

  const state: PageGuardState = {
    forbiddenRequests: [],
    pageErrors: [],
  };

  page.on('request', (req) => {
    const url = req.url();
    if (FORBIDDEN_URL_PATTERNS.some((re) => re.test(url))) {
      state.forbiddenRequests.push(url);
    }
  });

  page.on('pageerror', (err) => {
    state.pageErrors.push(err?.message || String(err));
  });

  guardedPages.set(page, state);
  return state;
}

/**
 * Tra cứu thư mục phân hệ chuẩn (1 trong 21 thư mục ở mục 9.1) từ mã ca kiểm thử.
 * Ví dụ:
 * - `'TV-01'` -> `'TV'`
 * - `'HSO-U1'` -> `'HS'`
 * - `'TKB-01'` -> `'TB'`
 * - `'NV-03'` -> `'DT'`
 */
export function resolveEvidenceSubsystem(caseCode: string): AcceptanceSubsystem {
  const normalized = caseCode.trim().toUpperCase();
  if (WORKFLOW_CASE_MAP[normalized]) {
    return WORKFLOW_CASE_MAP[normalized];
  }

  const prefix = normalized.split('-')[0] || '';
  if (ENTITY_TO_SUBSYSTEM_MAP[prefix]) {
    return ENTITY_TO_SUBSYSTEM_MAP[prefix];
  }
  if (SUBSYSTEM_SET.has(prefix)) {
    return prefix as AcceptanceSubsystem;
  }

  throw new Error(
    `Không xác định được thư mục phân hệ chuẩn (mục 9.1) cho mã ca "${caseCode}". ` +
      `Hãy dùng tiền tố thuộc 21 phân hệ hoặc 32 mã đối tượng mục 4.2.`
  );
}

function sanitizeSlug(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'buoc';
}

function resolveDefaultEvidenceRoot(): string {
  if (process.env.PVH_EVIDENCE_DIR) {
    return path.resolve(process.env.PVH_EVIDENCE_DIR);
  }
  const today = new Date().toISOString().slice(0, 10);
  return path.resolve(process.cwd(), '..', 'docs', 'acceptance', today, 'evidence');
}

function upsertManifestEntry(rootDir: string, entry: EvidenceManifestEntry): void {
  const manifestPath = path.join(rootDir, 'manifest.json');
  let manifest: EvidenceManifest = {
    generatedAt: new Date().toISOString(),
    entries: [],
  };

  if (fs.existsSync(manifestPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as EvidenceManifest;
      if (parsed && Array.isArray(parsed.entries)) {
        manifest = parsed;
      }
    } catch {
      // Tạo mới nếu file manifest cũ bị hỏng định dạng
    }
  }

  const nextEntries = manifest.entries.filter((item) => item.relativePath !== entry.relativePath);
  nextEntries.push(entry);
  nextEntries.sort((a, b) => a.relativePath.localeCompare(b.relativePath));

  manifest.generatedAt = new Date().toISOString();
  manifest.entries = nextEntries;

  fs.mkdirSync(rootDir, { recursive: true });
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
}

/**
 * Chuẩn bị DOM trước khi chụp toàn trang:
 * - Bật `reducedMotion: 'reduce'`
 * - Ép `img[loading="lazy"]` sang `eager`
 * - Cuộn dọc toàn trang để kích hoạt các khối lộ diện theo cuộn rồi đưa về đầu trang
 */
async function preparePageForFullScreenshot(page: Page): Promise<void> {
  await page.emulateMedia({ reducedMotion: 'reduce' });

  await page.evaluate(async () => {
    const lazyImages = Array.from(document.querySelectorAll<HTMLImageElement>('img[loading="lazy"]'));
    for (const img of lazyImages) {
      img.loading = 'eager';
      if (img.dataset?.src && !img.src) {
        img.src = img.dataset.src;
      }
    }

    const step = Math.max(320, Math.floor(window.innerHeight * 0.8));
    const maxScroll = Math.max(
      document.body?.scrollHeight ?? 0,
      document.documentElement?.scrollHeight ?? 0
    );

    for (let y = 0; y <= maxScroll; y += step) {
      window.scrollTo(0, y);
      await new Promise((resolve) => setTimeout(resolve, 35));
    }
    window.scrollTo(0, 0);

    // Chờ ngắn cho các ảnh cùng origin hoàn tất giải mã (tối đa 1500ms để không treo vì ảnh ngoài)
    await Promise.race([
      Promise.all(
        Array.from(document.images)
          .filter((img) => !img.complete && img.src.startsWith(window.location.origin))
          .map(
            (img) =>
              new Promise<void>((resolve) => {
                img.addEventListener('load', () => resolve(), { once: true });
                img.addEventListener('error', () => resolve(), { once: true });
              })
          )
      ),
      new Promise<void>((resolve) => setTimeout(resolve, 1500)),
    ]);
  });

  await page.waitForTimeout(200);
}

/**
 * Hàm chụp ảnh minh chứng dùng chung theo Kế hoạch 4 mục 9.1–9.2.
 *
 * Ví dụ:
 * `await evidence(page, 'TV-01', 3, 'R-THU', 'giao-sach-ghi-han-tra');`
 * -> Lưu `evidence/TV/TV-01_03_R-THU_1440_giao-sach-ghi-han-tra.png`
 *    và cập nhật `evidence/manifest.json` (`url`, `role`, `viewport`, `timestamp`, `sha256`).
 */
export async function evidence(
  page: Page,
  caseCode: string,
  step: number,
  role: string,
  description: string,
  options: EvidenceOptions = {}
): Promise<EvidenceManifestEntry> {
  const guard = attachEvidenceGuards(page);
  const subsystem = resolveEvidenceSubsystem(caseCode);
  const rootDir = options.rootDir ? path.resolve(options.rootDir) : resolveDefaultEvidenceRoot();

  await preparePageForFullScreenshot(page);

  const viewport = page.viewportSize() ?? { width: 1440, height: 900 };

  // Đánh trượt ngay nếu có yêu cầu tới dlib.vn, /thu-vien-so/assets/ hoặc pageerror chưa bắt
  expect(
    guard.forbiddenRequests,
    `Phát hiện request bị cấm (dlib.vn hoặc /thu-vien-so/assets/) ở ca ${caseCode}: ${guard.forbiddenRequests.join(', ')}`
  ).toEqual([]);

  expect(
    guard.pageErrors,
    `Phát hiện lỗi runtime (pageerror) chưa bắt ở ca ${caseCode}: ${guard.pageErrors.join(' | ')}`
  ).toEqual([]);

  // Ở cỡ màn hình di động 390px, tự động kiểm tra không bị tràn ngang (mục 6.2 & 9.2)
  if (viewport.width <= 390 && !options.skipHorizontalOverflowCheck) {
    const dimensions = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(
      dimensions.scrollWidth,
      `Trang ${page.url()} bị tràn ngang ở cỡ ${viewport.width}px (scrollWidth=${dimensions.scrollWidth} > innerWidth=${dimensions.innerWidth})`
    ).toBeLessThanOrEqual(dimensions.innerWidth + 1);
  }

  const normalizedCase = caseCode.trim().toUpperCase();
  const stepStr = String(Math.max(1, Math.floor(step))).padStart(2, '0');
  const normalizedRole = role.trim().toUpperCase();
  const slug = sanitizeSlug(description);
  const fileName = `${normalizedCase}_${stepStr}_${normalizedRole}_${viewport.width}_${slug}.png`;
  const subsystemDir = path.join(rootDir, subsystem);
  const fullPath = path.join(subsystemDir, fileName);

  fs.mkdirSync(subsystemDir, { recursive: true });

  const buffer = await page.screenshot({
    path: fullPath,
    fullPage: options.fullPage ?? true,
  });

  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  const timestamp = new Date().toISOString();
  const relativePath = `${subsystem}/${fileName}`;

  const manifestEntry: EvidenceManifestEntry = {
    caseCode: normalizedCase,
    step: Math.max(1, Math.floor(step)),
    role: normalizedRole,
    subsystem,
    fileName,
    relativePath,
    url: page.url(),
    viewport,
    timestamp,
    sha256,
  };

  upsertManifestEntry(rootDir, manifestEntry);
  return manifestEntry;
}
