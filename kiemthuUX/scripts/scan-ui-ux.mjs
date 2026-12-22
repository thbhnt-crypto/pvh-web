#!/usr/bin/env node
/**
 * scan-ui-ux.mjs — Bộ quét tĩnh mã nguồn giao diện (100% CHỈ-ĐỌC frontend/src)
 *
 * Sinh ra:
 *   - kiemthuUX/tai-lieu-dau-vao/static-scan/static-scan.md
 *   - kiemthuUX/tai-lieu-dau-vao/static-scan/static-scan.json
 *
 * Lưu ý: Tư liệu này CHỈ dành cho PHA 2 của Codex (sau khi đã xong Pha 1 Mù Code).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const kitRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(kitRoot, '..');
const frontendSrc = path.join(repoRoot, 'frontend', 'src');
const outDir = path.join(kitRoot, 'tai-lieu-dau-vao', 'static-scan');

fs.mkdirSync(outDir, { recursive: true });

function walkFiles(dir, result = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'test' || entry.name === '__tests__') continue;
      walkFiles(full, result);
    } else if (/\.(tsx|ts)$/.test(entry.name)) {
      if (/\.(test|spec)\.(tsx|ts)$/.test(entry.name)) continue;
      if (/^(fixtures|demoData|sgkGameData)\.ts$/.test(entry.name)) continue;
      result.push(full);
    }
  }
  return result;
}

const JARGON_GROUPS = [
  {
    id: 'algorithm',
    label: 'Thuật toán / Tối ưu hóa (dễ làm Giáo vụ đứng hình)',
    patterns: [
      /\bràng buộc mềm\b/i,
      /\bràng buộc cứng\b/i,
      /\bvi phạm cứng\b/i,
      /\btrọng số\b/i,
      /\bhạt giống\b/i,
      /\bseed\b/i,
      /\bsolver\b/i,
      /\bdry[- ]?run\b/i,
    ],
  },
  {
    id: 'internal_dev',
    label: 'Mã phân hệ / Tài liệu nội bộ dev lộ ra UI',
    patterns: [
      /\bPhân hệ M\d+\b/i,
      /\bKH[1-6]\b/,
      /\bNT-\d+\b/,
      /Kiểm tra nghiệm thu/i,
      /\bDEMO\b/,
      /\bM0[0-9]\b|\bM1[0-3]\b/,
    ],
  },
  {
    id: 'software_tech',
    label: 'Thuật ngữ kỹ thuật phần mềm / dữ liệu',
    patterns: [
      /\bCSV\b/,
      /\bJSON\b/,
      /\bAPI\b/,
      /\bUUID\b/,
      /\bRBAC\b/,
      /\bslug\b/i,
      /\bpayload\b/i,
      /\bconfig\b/i,
      /\btoken\b/i,
      /\bCSRF\b/i,
      /\bcache\b/i,
      /\bwebhook\b/i,
      /\brevision\b/i,
      /\bsnapshot\b/i,
      /\baudit\b/i,
      /\bpreviewToken\b/i,
      /\bscope\b/i,
      /\bgrant\b/i,
    ],
  },
  {
    id: 'raw_status_error',
    label: 'Trạng thái / Mã lỗi kỹ thuật lộ nguyên bản',
    patterns: [
      /\bHTTP\s*\d{3}\b/i,
      /\b(400|401|403|404|409|500|503)\b/,
      /\bnull\b/,
      /\bundefined\b/,
      /\bNaN\b/,
      /\btimeout\b/i,
      /\bException\b/,
      /\bIN_APP\b/,
      /\bPENDING_VERIFICATION\b/,
      /\bDRAFT\b|\bSUBMITTED\b|\bPUBLISHED\b|\bARCHIVED\b/,
    ],
  },
  {
    id: 'mixed_english',
    label: 'Pha trộn tiếng Anh trong giao diện tiếng Việt',
    patterns: [
      /\bQuiz\b/,
      /\bLab\b/,
      /\bDashboard\b/i,
      /\bPortal\b/i,
      /\bImport\b|\bExport\b/,
      /\bReset\b/i,
      /\bSubmit\b/i,
      /\bApprove\b/i,
      /\bMCQ\b|\bTRUE_FALSE\b|\bESSAY\b/,
      /\bPIN\b/,
      /\bOffline\b|\bOnline\b/i,
    ],
  },
  {
    id: 'unexplained_abbrev',
    label: 'Viết tắt chuyên ngành / thông tư (cần kiểm tra có Tooltip giải thích không)',
    patterns: [
      /\bTT22\b|\bTT\s*22\b/,
      /\bTT15\/2026\b|\bTT18\/2025\b|\bTT30\/2026\b|\bTTLT\s*13\/2016\b/,
      /\bCT\s*2018\b/,
      /\bBDTX\b/,
      /\bĐĐGtx\b|\bĐTBmhk\b|\bĐTBmcn\b|\bĐXTN\b/,
      /\bPPCT\b|\bSHDC\b|\bSHL\b/,
      /\bNB\/TH\/VD\/VDC\b/,
      /\bCSVC\b/,
      /\bGDKTPL\b|\bGDKT&PL\b/,
    ],
  },
];

// Trích chuỗi có khả năng hiển thị ra UI trên từng dòng (bỏ comment, import, type)
const UI_PROP_REGEX =
  /\b(?:label|title|placeholder|message|description|subTitle|emptyText|okText|cancelText|tooltip|extra|header|aria-label)\s*[:=]\s*(?:['"`]([^'"`\n]{2,180})['"`]|\{\s*['"`]([^'"`\n]{2,180})['"`]\s*\})/g;
const MESSAGE_CALL_REGEX =
  /\bmessage\.(?:success|error|warning|info)\s*\(\s*['"`]([^'"`\n]{2,180})['"`]/g;
const JSX_TEXT_REGEX = />\s*([^<>{}\n]{3,160}?)\s*</g;
const LABEL_MAP_VALUE_REGEX = /^\s*['"]?[A-Z0-9_*]+['"]?\s*:\s*['"]([^'"\n]{2,140})['"]\s*,?\s*$/;

function extractVisibleCandidates(line, isLabelFile) {
  const trimmed = line.trim();
  if (
    !trimmed ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('*') ||
    trimmed.startsWith('/*') ||
    trimmed.startsWith('import ') ||
    trimmed.startsWith('export type ') ||
    trimmed.startsWith('interface ') ||
    trimmed.startsWith('type ')
  ) {
    return [];
  }

  const found = new Set();

  for (const m of line.matchAll(UI_PROP_REGEX)) {
    const val = (m[1] || m[2] || '').trim();
    if (val) found.add(val);
  }
  for (const m of line.matchAll(MESSAGE_CALL_REGEX)) {
    const val = (m[1] || '').trim();
    if (val) found.add(val);
  }
  for (const m of line.matchAll(JSX_TEXT_REGEX)) {
    const val = (m[1] || '').trim();
    if (val && !/^[\s.,:;()\-–—/|&]+$/.test(val) && !/^[a-z0-9_.-]+$/i.test(val)) {
      found.add(val);
    } else if (val && /^[A-Z0-9_-]{3,}$/.test(val)) {
      found.add(val);
    }
  }
  if (isLabelFile) {
    const lm = line.match(LABEL_MAP_VALUE_REGEX);
    if (lm && lm[1]) found.add(lm[1].trim());
  }

  return Array.from(found);
}

function countPattern(content, regex) {
  const m = content.match(regex);
  return m ? m.length : 0;
}

const files = walkFiles(frontendSrc);
const jargonHits = [];
const screenComplexity = [];
const routes = [];
const menuLabels = [];

for (const absPath of files) {
  const relPath = path.relative(repoRoot, absPath).replace(/\\/g, '/');
  const content = fs.readFileSync(absPath, 'utf8');
  const lines = content.split(/\r?\n/);
  const isLabelFile = /(?:labels|Utils|DashboardLayout|PortalDashboardPage)\.(ts|tsx)$/.test(relPath);

  // 1. Extract routes
  if (relPath.endsWith('App.tsx') || relPath.endsWith('Routes.tsx')) {
    lines.forEach((line, idx) => {
      const rm = line.match(/<Route\b[^>]*path=\{?['"`]([^'"`{}]+)['"`]\}?/);
      if (rm) {
        routes.push({ file: relPath, line: idx + 1, path: rm[1] });
      }
    });
  }

  // 2. Extract DashboardLayout menu labels
  if (relPath.endsWith('DashboardLayout.tsx')) {
    lines.forEach((line, idx) => {
      const mm = line.match(/key:\s*['"]([^'"]+)['"].*label:\s*['"]([^'"]+)['"]/);
      if (mm) {
        menuLabels.push({ line: idx + 1, key: mm[1], label: mm[2] });
      }
    });
  }

  // 3. Scan UI-visible strings for jargon
  lines.forEach((line, idx) => {
    const candidates = extractVisibleCandidates(line, isLabelFile);
    for (const text of candidates) {
      for (const group of JARGON_GROUPS) {
        const matched = group.patterns.find((p) => p.test(text));
        if (matched) {
          jargonHits.push({
            group: group.id,
            groupLabel: group.label,
            file: relPath,
            line: idx + 1,
            text,
            matchedPattern: matched.source,
          });
          break;
        }
      }
    }
  });

  // 4. Cognitive overload heuristics for TSX screens/panels
  if (absPath.endsWith('.tsx')) {
    const sizeKb = Number((Buffer.byteLength(content, 'utf8') / 1024).toFixed(1));
    const buttons = countPattern(content, /<Button\b/g);
    const tables = countPattern(content, /<Table\b/g);
    const tabs = countPattern(content, /<Tabs\b/g);
    const formItems = countPattern(content, /<Form\.Item\b/g);
    const selects = countPattern(content, /<Select\b/g);
    const modals = countPattern(content, /<(?:Modal|Drawer)\b/g);
    const hasSteps = /<Steps\b/.test(content);
    const tooltips = countPattern(content, /<Tooltip\b/g);
    const empties = countPattern(content, /<Empty\b|emptyText/g);

    const overloadScore =
      Math.round(sizeKb) +
      buttons * 2 +
      tables * 6 +
      tabs * 5 +
      formItems * 1.5 +
      selects * 1.5 +
      modals * 4 -
      (hasSteps ? 8 : 0);

    screenComplexity.push({
      file: relPath,
      sizeKb,
      lines: lines.length,
      buttons,
      tables,
      tabs,
      formItems,
      selects,
      modals,
      hasSteps,
      tooltips,
      empties,
      overloadScore: Math.round(overloadScore),
    });
  }
}

// Deduplicate exact (file, line, text)
const seenHit = new Set();
const uniqueHits = jargonHits.filter((h) => {
  const k = `${h.file}:${h.line}:${h.text}`;
  if (seenHit.has(k)) return false;
  seenHit.add(k);
  return true;
});

screenComplexity.sort((a, b) => b.overloadScore - a.overloadScore);
const top25Screens = screenComplexity.slice(0, 25);

const byGroup = {};
for (const g of JARGON_GROUPS) {
  byGroup[g.id] = {
    label: g.label,
    count: 0,
    hits: [],
  };
}
for (const h of uniqueHits) {
  byGroup[h.group].count += 1;
  byGroup[h.group].hits.push(h);
}

const summary = {
  generatedAt: new Date().toISOString(),
  scannedFilesCount: files.length,
  tsxCount: screenComplexity.length,
  routesCount: routes.length,
  menuLabelsCount: menuLabels.length,
  jargonHitsCount: uniqueHits.length,
  jargonByGroupCount: Object.fromEntries(
    Object.entries(byGroup).map(([k, v]) => [k, v.count])
  ),
  top25Screens,
  jargonByGroup: byGroup,
  routes,
  menuLabels,
};

fs.writeFileSync(
  path.join(outDir, 'static-scan.json'),
  JSON.stringify(summary, null, 2),
  'utf8'
);

// Build readable Markdown report for Codex Phase 2
const md = [];
md.push('# Kết quả Quét Tĩnh Mã Nguồn Giao diện (`frontend/src`)');
md.push('');
md.push('> **LƯU Ý QUAN TRỌNG CHO CODEX:** Chỉ mở tệp này ở **PHA 2** (SAU KHI đã hoàn tất Pha 1 Mù Code trên Playwright MCP và lưu xong `luu-vet/nhat-ky-trai-nghiem-pha1.md`).');
md.push('');
md.push(`- **Thời điểm quét:** \`${summary.generatedAt}\``);
md.push(`- **Tổng tệp TS/TSX đã quét (bỏ test/fixtures):** **${summary.scannedFilesCount}** (trong đó **${summary.tsxCount}** tệp `.concat('`.tsx`)'));
md.push(`- **Tổng khai báo Route tìm thấy:** **${summary.routesCount}**`);
md.push(`- **Tổng chuỗi ứng viên thuật ngữ kỹ thuật/viết tắt trên UI:** **${summary.jargonHitsCount}**`);
md.push('');
md.push('---');
md.push('');
md.push('## 1. Top 25 Màn hình / Panel Có Nguy cơ Quá tải Nhận thức Cao nhất');
md.push('');
md.push('| # | Tệp nguồn | KB | Dòng | Button | Table | Tabs | Form.Item | Select | Modal/Drawer | Steps? | Tooltip | Empty | Điểm quá tải |');
md.push('|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|:---:|---:|---:|---:|');
top25Screens.forEach((s, i) => {
  md.push(
    `| ${i + 1} | \`${s.file}\` | ${s.sizeKb} | ${s.lines} | ${s.buttons} | ${s.tables} | ${s.tabs} | ${s.formItems} | ${s.selects} | ${s.modals} | ${s.hasSteps ? 'Có' : 'Không'} | ${s.tooltips} | ${s.empties} | **${s.overloadScore}** |`
  );
});

md.push('');
md.push('---');
md.push('');
md.push('## 2. Ứng viên Thuật ngữ Kỹ thuật / Nội bộ Lộ ra Giao diện (theo 6 nhóm)');
md.push('');
md.push('*(Codex cần đọc ngữ cảnh tệp để lọc bỏ chuỗi không hiển thị ra mắt người dùng nếu còn sót dương tính giả.)*');
md.push('');

for (const g of JARGON_GROUPS) {
  const bucket = byGroup[g.id];
  md.push(`### 2.${JARGON_GROUPS.indexOf(g) + 1}. ${bucket.label} (${bucket.count} ứng viên)`);
  md.push('');
  if (bucket.hits.length === 0) {
    md.push('_Không phát hiện ứng viên nào._');
    md.push('');
    continue;
  }
  md.push('| Tệp & Dòng | Chuỗi phát hiện |');
  md.push('|---|---|');
  // Limit per group in markdown to 120 rows; full list is always in static-scan.json
  const shown = bucket.hits.slice(0, 120);
  for (const h of shown) {
    const escaped = h.text.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
    md.push(`| \`${h.file}:${h.line}\` | ${escaped} |`);
  }
  if (bucket.hits.length > shown.length) {
    md.push(`| _...còn ${bucket.hits.length - shown.length} dòng nữa_ | _Xem đầy đủ trong \`static-scan.json\`_ |`);
  }
  md.push('');
}

fs.writeFileSync(path.join(outDir, 'static-scan.md'), md.join('\n'), 'utf8');

console.log(
  `[scan-ui-ux] Scanned ${summary.scannedFilesCount} files (${summary.tsxCount} tsx). ` +
    `Found ${summary.jargonHitsCount} UI jargon candidates across ${JARGON_GROUPS.length} groups.`
);
console.log(`[scan-ui-ux] Written: ${path.join(outDir, 'static-scan.md')}`);
console.log(`[scan-ui-ux] Written: ${path.join(outDir, 'static-scan.json')}`);
