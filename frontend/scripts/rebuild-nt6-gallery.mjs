import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Rebuild docs/acceptance/2026-11-28/evidence/manifest.json + gallery.html
 * and validate 0 broken image/video links + 0 ĐẠT cells without evidence in ui-matrix.md.
 */

const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..');
const ACCEPTANCE_DIR = path.join(REPO_ROOT, 'docs', 'acceptance', '2026-11-28');
const EVIDENCE_DIR = path.join(ACCEPTANCE_DIR, 'evidence');
const VIDEO_DIR = path.join(ACCEPTANCE_DIR, 'video');
const MANIFEST_PATH = path.join(EVIDENCE_DIR, 'manifest.json');
const CHAPTERS_PATH = path.join(VIDEO_DIR, 'DEMO-chapters.json');
const GALLERY_PATH = path.join(ACCEPTANCE_DIR, 'gallery.html');
const UI_MATRIX_PATH = path.join(ACCEPTANCE_DIR, 'ui-matrix.md');

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function main() {
  if (!fs.existsSync(MANIFEST_PATH)) {
    throw new Error(`Không tìm thấy ${MANIFEST_PATH}`);
  }

  const rawManifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const existingEntries = Array.isArray(rawManifest.entries) ? rawManifest.entries : [];

  // 1. Giữ lại các entry còn tệp thật trên đĩa và cập nhật sha256 mới nhất
  const validEntries = [];
  const missingEntries = [];
  const seenPaths = new Set();

  for (const entry of existingEntries) {
    const absPath = path.join(EVIDENCE_DIR, entry.relativePath);
    if (!fs.existsSync(absPath)) {
      missingEntries.push(entry.relativePath);
      continue;
    }
    if (seenPaths.has(entry.relativePath)) continue;
    seenPaths.add(entry.relativePath);

    validEntries.push({
      ...entry,
      sha256: sha256File(absPath),
    });
  }

  // 2. Quét toàn bộ PNG thực tế trong evidence/ để không bỏ sót tệp mồ côi
  const orphanPngs = [];
  for (const dirEntry of fs.readdirSync(EVIDENCE_DIR, { withFileTypes: true })) {
    if (!dirEntry.isDirectory()) continue;
    const sub = dirEntry.name;
    const subDir = path.join(EVIDENCE_DIR, sub);
    for (const f of fs.readdirSync(subDir)) {
      if (!f.toLowerCase().endsWith('.png')) continue;
      const rel = `${sub}/${f}`;
      if (!seenPaths.has(rel)) {
        orphanPngs.push(rel);
      }
    }
  }

  validEntries.sort((a, b) => a.relativePath.localeCompare(b.relativePath));

  // 3. Đọc danh sách video từ DEMO-chapters.json & kiểm tệp thật
  const chaptersRaw = fs.existsSync(CHAPTERS_PATH)
    ? JSON.parse(fs.readFileSync(CHAPTERS_PATH, 'utf8'))
    : { chapters: [] };
  const videos = [];
  const missingVideos = [];
  for (const ch of chaptersRaw.chapters ?? []) {
    const absVideo = path.join(VIDEO_DIR, ch.file);
    if (!fs.existsSync(absVideo)) {
      missingVideos.push(ch.file);
      continue;
    }
    const stat = fs.statSync(absVideo);
    videos.push({
      ...ch,
      sizeBytes: stat.size,
      relativePathFromEvidence: `../video/${ch.file}`,
      relativePathFromAcceptance: `video/${ch.file}`,
    });
  }

  const subsystemsPopulated = Array.from(new Set(validEntries.map((e) => e.subsystem))).sort();
  const generatedAt = new Date().toISOString();

  // 4. Ghi lại manifest.json đồng bộ
  const updatedManifest = {
    generatedAt,
    totalImages: validEntries.length,
    videoDirectory: '../video',
    chaptersManifest: '../video/DEMO-chapters.json',
    videos,
    subsystemsPopulated,
    entries: validEntries,
  };
  fs.writeFileSync(MANIFEST_PATH, `${JSON.stringify(updatedManifest, null, 2)}\n`, 'utf8');

  // 5. Cập nhật gallery.html giữ nguyên giao diện chuẩn & nhúng MANIFEST mới
  const galleryHtml = fs.readFileSync(GALLERY_PATH, 'utf8');
  let nextGallery = galleryHtml
    .replace(
      /<h1>[\s\S]*?<\/h1>/,
      '<h1>Thư viện Ảnh &amp; Video Minh chứng Tổng Nghiệm thu NT-6 (KH1–KH6)</h1>'
    )
    .replace(
      /<p>Trường THPT Phan Văn Hớn[\s\S]*?<\/p>/,
      '<p>Trường THPT Phan Văn Hớn · Chạy trực tiếp trên bản chính <code>http://127.0.0.1:5173 → 8080</code> (Flyway V1–V50 · KH1–KH6 + M13 · TT15/2026 &amp; TT22/TT89/2026) · Xem qua <code>/nghiem-thu/</code> hoặc mở tệp tĩnh</p>'
    )
    .replace(
      /<h2>Video Demo[\s\S]*?<\/h2>/,
      `<h2>Video Demo ${videos.length} bước nghiệm thu (KH3 + NT-6 KH5/KH6 + M13 16 vai trò · 1440×900 WebM, có chú thích tiếng Việt)</h2>`
    )
    .replace(
      /placeholder="Tìm theo mã ca[^"]*"/,
      'placeholder="Tìm theo mã ca (VD: AI-01, SDB-01, KTT-01, TS-04, KC-03, KTL-01, TN-01, TD-01, BC-01), URL, tên tệp..."'
    );

  const manifestPattern = /const MANIFEST = \{[\s\S]*?\};/;
  if (!manifestPattern.test(nextGallery)) {
    throw new Error('Không tìm thấy biến const MANIFEST trong gallery.html');
  }
  const serializedManifest = JSON.stringify(updatedManifest).replace(/<\//g, '<\\/');
  nextGallery = nextGallery.replace(manifestPattern, () => `const MANIFEST = ${serializedManifest};`);

  const chaptersPattern = /const CHAPTERS = \{[\s\S]*?\};/;
  if (chaptersPattern.test(nextGallery)) {
    const serializedChapters = JSON.stringify(chaptersRaw).replace(/<\//g, '<\\/');
    nextGallery = nextGallery.replace(
      chaptersPattern,
      () => `const CHAPTERS = ${serializedChapters};`
    );
  }
  nextGallery = nextGallery.replace(
    /video\/DEMO-01\.\.\d+\.webm/g,
    `video/DEMO-01..${String(videos.length).padStart(2, '0')}.webm`
  );

  fs.writeFileSync(GALLERY_PATH, nextGallery, 'utf8');

  // 6. Kiểm tra toàn vẹn ui-matrix.md (0 liên kết gãy, 0 ô ĐẠT trống ảnh/liên kết)
  const matrixText = fs.existsSync(UI_MATRIX_PATH) ? fs.readFileSync(UI_MATRIX_PATH, 'utf8') : '';
  const linkRegex = /\[[^\]]+\]\(([^)]+)\)/g;
  const brokenMatrixLinks = [];
  let totalMatrixLinks = 0;
  for (const m of matrixText.matchAll(linkRegex)) {
    const href = m[1].trim();
    if (/^https?:\/\//i.test(href) || href.startsWith('#')) continue;
    totalMatrixLinks += 1;
    const resolved = path.resolve(ACCEPTANCE_DIR, href);
    if (!fs.existsSync(resolved)) {
      brokenMatrixLinks.push(href);
    }
  }

  const datWithoutEvidence = [];
  const lines = matrixText.split(/\r?\n/);
  lines.forEach((line, idx) => {
    if (!line.trim().startsWith('|')) return;
    const cells = line.split('|').slice(1, -1);
    if (cells.length < 5) return;
    cells.forEach((cell, cIdx) => {
      if (/\*\*ĐẠT\b/.test(cell) && !/\[[^\]]+\]\([^)]+\)/.test(cell)) {
        datWithoutEvidence.push(`Dòng ${idx + 1}, cột ${cIdx + 1}: ${cell.trim()}`);
      }
    });
  });

  const vp1440 = validEntries.filter((e) => e.viewport?.width >= 1000).length;
  const vp390 = validEntries.filter((e) => e.viewport?.width <= 430).length;

  const summary = {
    totalImages: validEntries.length,
    desktop1440: vp1440,
    mobile390: vp390,
    subsystemsCount: subsystemsPopulated.length,
    subsystemsPopulated,
    totalVideos: videos.length,
    missingEntries,
    orphanPngs,
    missingVideos,
    totalMatrixLinks,
    brokenMatrixLinks,
    datWithoutEvidence,
  };

  console.log(JSON.stringify(summary, null, 2));

  if (
    missingEntries.length > 0 ||
    missingVideos.length > 0 ||
    brokenMatrixLinks.length > 0 ||
    datWithoutEvidence.length > 0
  ) {
    process.exitCode = 1;
  }
}

main();
