// Ghi "bản chuẩn" của trang chính + thư viện (phan-van-hon-local) để đối chiếu khi chuyển backend sang Java
// và khi dựng lại thư viện bằng React. Kế hoạch 1 mục 4.0; Kế hoạch 3 tiêu chí TH-02..TH-04.
//
// Chạy (bản chính đang chạy ở 5173):
//   node infra/scripts/capture-baseline.mjs                 # JSON API + ảnh chụp
//   node infra/scripts/capture-baseline.mjs --api-only      # chỉ JSON API
// Biến môi trường: BASELINE_BASE (mặc định http://127.0.0.1:5173), BASELINE_OUT (mặc định docs/baseline/<ngày>).
// Chỉ gọi GET; không gửi biểu mẫu, không đăng nhập, không ghi dữ liệu vào hệ thống.

import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const base = (process.env.BASELINE_BASE || 'http://127.0.0.1:5173').replace(/\/$/, '');
const day = new Date().toISOString().slice(0, 10);
const out = path.resolve(root, process.env.BASELINE_OUT || `docs/baseline/${day}`);
const apiOnly = process.argv.includes('--api-only');
const school = 'https://thptphanvanhon.hcm.edu.vn';
const timeVarying = new Set(['checkedAt', 'fetchedAt', 'cached', 'expires', 'token', 'now', 'generatedAt']);

// ---------- tiện ích ----------
const slug = (s) => s.replace(/^https?:\/\/[^/]+/, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 120) || 'root';
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

function shape(value, depth = 0) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return value.length ? { array: value.length, of: shape(value[0], depth + 1) } : { array: 0 };
  if (typeof value === 'object') {
    if (depth > 6) return 'object';
    return Object.fromEntries(Object.keys(value).sort().map((k) => [k, timeVarying.has(k) ? `${typeof value[k]} (thay đổi theo thời gian)` : shape(value[k], depth + 1)]));
  }
  return typeof value;
}

const records = [];
async function capture(group, pathAndQuery, note = '') {
  const url = base + pathAndQuery;
  const started = Date.now();
  let entry;
  try {
    const res = await fetch(url, { redirect: 'manual', headers: { accept: 'application/json, */*' }, signal: AbortSignal.timeout(90_000) });
    const buf = Buffer.from(await res.arrayBuffer());
    const type = res.headers.get('content-type') || '';
    entry = {
      group, note, request: { method: 'GET', path: pathAndQuery },
      response: {
        status: res.status, contentType: type, bytes: buf.length, ms: Date.now() - started,
        location: res.headers.get('location') || undefined, cacheControl: res.headers.get('cache-control') || undefined,
      },
      fetchedAt: new Date().toISOString(),
    };
    if (type.includes('json')) {
      const json = JSON.parse(buf.toString('utf8'));
      entry.shape = shape(json);
      entry.body = json;
    } else {
      entry.bodySha256 = sha256(buf);
    }
  } catch (error) {
    entry = { group, note, request: { method: 'GET', path: pathAndQuery }, error: String(error), fetchedAt: new Date().toISOString() };
  }
  const file = `${group}--${slug(pathAndQuery)}.json`;
  await writeFile(path.join(out, 'api', file), JSON.stringify(entry, null, 2), 'utf8');
  records.push({ file, group, path: pathAndQuery, status: entry.response?.status ?? 'ERROR', bytes: entry.response?.bytes ?? 0, note });
  console.log(`${String(entry.response?.status ?? 'ERR').padEnd(4)} ${pathAndQuery}`);
  return entry;
}

const firstMatch = (obj, test) => {
  const stack = [obj];
  while (stack.length) {
    const v = stack.pop();
    if (typeof v === 'string' && test(v)) return v;
    if (v && typeof v === 'object') stack.push(...Object.values(v));
  }
  return null;
};

// ---------- API ----------
async function captureApis() {
  await mkdir(path.join(out, 'api'), { recursive: true });
  const enc = encodeURIComponent;

  // Trang chính (web-chinh/worker/index.js)
  await capture('portal', '/api/home');
  const categories = [
    '/tin-tuc-su-kien/c/99750', '/van-ban/vbplus/99751/0/0/0', '/van-ban/vbplus/0/0/0/0', '/tin-video/c/99752',
    '/hoat-dong-doan-the/c/99755', '/tuyen-truyen-hoc-duong', '/cong-tac-phap-che/c/99812', '/phong-chong-ma-tuy-hiv-aids/c/99813',
    '/tuyen-sinh-lop-10/c/99766', '/thumoi', '/khong-gian-van-hoa-ho-chi-minh/c/99809', // 10 chuyên mục gộp nguồn ngoài
    '/gioi-thieu/c/99749', '/lienhe', '/thongbao', '/bacongkhai', // chuyên mục chỉ từ trang trường
  ];
  let article = null; let documentArticle = null;
  for (const c of categories) {
    const e = await capture('portal', `/api/category?url=${enc(school + c)}`, 'chuyên mục');
    const isSchoolArticle = (v) => v.startsWith(school) && /\/(ct|ctfull|vbct|vbctmb)\/\d+\/\d+\/?$/.test(v);
    if (!article && c.startsWith('/tin-tuc')) article = firstMatch(e.body, isSchoolArticle);
    // Văn bản có tệp đính kèm của trường dùng đường dẫn /vbct/ hoặc /vbctmb/.
    documentArticle ||= firstMatch(e.body, (v) => isSchoolArticle(v) && /\/vbct(mb)?\//.test(v));
  }
  documentArticle ||= article;
  await capture('portal', `/api/category?url=${enc(school + '/tin-tuc-su-kien/c/99750')}&key=${enc('tuyển sinh')}`, 'chuyên mục có từ khóa');
  await capture('portal', `/api/category?url=${enc('https://example.com/x')}`, 'lỗi: nguồn không hợp lệ');
  if (article) {
    await capture('portal', `/api/article?url=${enc(article)}`, 'bài viết');
    await capture('portal', `/api/source-photo?article=${enc(article)}&index=0`, 'ảnh bài viết (nhị phân)');
  }
  if (documentArticle) await capture('portal', `/api/document?article=${enc(documentArticle)}&index=0`, 'tệp văn bản');
  for (const q of ['tuyển sinh', 'học sinh', 'zzzkhongcoketqua']) await capture('portal', `/api/search?q=${enc(q)}`, 'tìm kiếm');
  for (const p of ['/DSLichCongTacTuan', '/Thutuchanhchinh', '/CongKhaiCoSoGiaoDuc', '/Hoidap', '/Thuvienanh', '/cocautochuc', '/bando', '/lienhe', '/videocate']) {
    await capture('portal', `/api/service?path=${enc(p)}`, 'dịch vụ');
  }
  await capture('portal', '/api/service?path=%2Fkhonghople', 'lỗi: dịch vụ không hợp lệ');
  await capture('portal', '/api/questions/challenge', 'mã chống spam (token đổi mỗi lần)');

  // Thư viện (thu-vien-so/server.py, library_backend.api) qua cầu nối /thu-vien-so/
  const catalog = await capture('library', '/thu-vien-so/api/library/catalog');
  for (const q of ['toan', 'voi', '']) await capture('library', `/thu-vien-so/api/library/search?q=${enc(q)}`, 'tìm sách');
  const book = catalog.body?.books?.[0];
  if (book?.postId) {
    await capture('library', `/thu-vien-so/api/library/books/${book.postId}`, 'chi tiết sách');
    await capture('library', `/thu-vien-so/api/library/books/${book.postId}/content`, 'nội dung đọc');
    await capture('library', `/thu-vien-so/api/library/books/${book.postId}/cover`, 'ảnh bìa (nhị phân)');
  }
  let textbookId = null;
  for (const grade of [10, 11, 12]) {
    const t = await capture('library', `/thu-vien-so/api/textbooks/catalog?grade=${grade}`, 'SGK');
    textbookId ||= firstMatch(t.body, (v) => /^\d{6,14}$/.test(v)) || t.body?.books?.[0]?.id || t.body?.items?.[0]?.id || null;
  }
  if (textbookId) await capture('library', `/thu-vien-so/api/textbooks/books/${textbookId}/content`, 'nội dung SGK');
  const resources = await capture('library', '/thu-vien-so/api/resources/catalog', 'học liệu OpenStax');
  const resourceSlug = resources.body?.books?.[0]?.id;
  if (resourceSlug) await capture('library', `/thu-vien-so/api/resources/${resourceSlug}/cover`, 'bìa học liệu (nhị phân)');
  await capture('library', '/thu-vien-so/api/news', 'tin thư viện');
  await capture('library', '/thu-vien-so/api/status');
  await capture('library', '/thu-vien-so/api/library/session', 'phiên (chưa đăng nhập)');
  await capture('library', '/thu-vien-so/api/library/loans', 'phiếu mượn (chưa đăng nhập)');
  await capture('library', '/thu-vien-so/api/library/books/999999999', 'lỗi: sách không tồn tại');

  return { article };
}

// ---------- Ảnh chụp ----------
async function captureScreens(found) {
  const require = createRequire(path.join(root, 'frontend/package.json'));
  const { chromium } = require('@playwright/test');
  await mkdir(path.join(out, 'screens'), { recursive: true });
  const browser = await chromium.launch({ channel: 'msedge' });
  const viewports = { desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844, isMobile: true, hasTouch: true } };
  const pages = [
    ['portal', '/'], ['portal', '/lienhe'], ['portal', '/tin-tuc-su-kien/c/99750'], ['portal', '/van-ban/vbplus/99751/0/0/0'],
    ['portal', '/tin-video/c/99752'], ['portal', '/tuyen-sinh-lop-10/c/99766'], ['portal', '/gioi-thieu/c/99749'], ['portal', '/tuyen-truyen-hoc-duong'],
    ['library', '/thu-vien-so/'], ['library', '/thu-vien-so/gioi-thieu'], ['library', '/thu-vien-so/huong-dan'],
    ['library', '/thu-vien-so/tra-cuu-truc-tuyen'], ['library', '/thu-vien-so/sach-giao-khoa'], ['library', '/thu-vien-so/tai-lieu-thpt'],
    ['library', '/thu-vien-so/app'], ['library', '/thu-vien-so/app/login'], ['library', '/thu-vien-so/quan-tri'],
    ['library', '/thu-vien-so/danh-muc/tin-tuc-su-kien'], ['library', '/thu-vien-so/hoat-dong-thu-vien'],
  ];
  if (found.article) pages.push(['portal', new URL(found.article).pathname]);
  const shots = [];
  for (const [vpName, vp] of Object.entries(viewports)) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: !!vp.isMobile, hasTouch: !!vp.hasTouch, reducedMotion: 'reduce', locale: 'vi-VN' });
    const page = await context.newPage();
    const extra = [];
    if (vpName === 'desktop') {
      // Dò thêm trang chi tiết từ chính giao diện: chi tiết sách mở, chi tiết SGK, một trang hướng dẫn con.
      for (const [from, selector] of [['/thu-vien-so/tra-cuu-truc-tuyen', 'a[href*="/tra-cuu-truc-tuyen/"]'], ['/thu-vien-so/sach-giao-khoa', 'a[href*="/sach-giao-khoa/"]'], ['/thu-vien-so/huong-dan', 'a[href*="/huong-dan/"]']]) {
        try {
          await page.goto(base + from, { waitUntil: 'domcontentloaded', timeout: 60_000 });
          const href = await page.locator(selector).first().getAttribute('href', { timeout: 10_000 });
          if (href) extra.push(['library', new URL(href, base).pathname]);
        } catch { /* trang không có liên kết phù hợp */ }
      }
      pages.push(...extra);
    }
    for (const [group, p] of pages) {
      const file = `${vpName}--${group}--${slug(p)}.png`;
      const requests = new Set();
      const onRequest = (r) => { try { requests.add(new URL(r.url()).host); } catch { /* bỏ qua */ } };
      page.on('request', onRequest);
      let status = null; let error;
      try {
        const res = await page.goto(base + p, { waitUntil: 'networkidle', timeout: 60_000 }).catch(async () => page.goto(base + p, { waitUntil: 'load', timeout: 60_000 }));
        status = res?.status() ?? null;
        await page.waitForTimeout(800);
        await page.screenshot({ path: path.join(out, 'screens', file), fullPage: true });
      } catch (e) { error = String(e); }
      page.off('request', onRequest);
      shots.push({ viewport: vpName, group, path: p, file, status, title: await page.title().catch(() => ''), externalHosts: [...requests].filter((h) => !h.startsWith('127.0.0.1')).sort(), error });
      console.log(`${vpName.padEnd(7)} ${String(status ?? 'ERR').padEnd(4)} ${p}`);
    }
    await context.close();
  }
  await browser.close();
  return shots;
}

// ---------- chạy ----------
await mkdir(out, { recursive: true });
const found = await captureApis();
const shots = apiOnly ? [] : await captureScreens(found);
const index = { base, capturedAt: new Date().toISOString(), timeVaryingFields: [...timeVarying], api: records, screens: shots };
await writeFile(path.join(out, 'index.json'), JSON.stringify(index, null, 2), 'utf8');
const failed = records.filter((r) => r.status === 'ERROR').length + shots.filter((s) => s.error).length;
console.log(`\nXong: ${records.length} API, ${shots.length} ảnh → ${path.relative(root, out)} (${failed} lỗi)`);
