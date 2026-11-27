import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const nodeBase = "http://127.0.0.1:8800";
const javaBase = "http://127.0.0.1:8180";
const baseline = "docs/baseline/2026-11-27/index.json";
const output = process.argv[2] || "backend/target/portal-parity";
const index = JSON.parse(await readFile(baseline, "utf8"));
const ignore = new Set([...index.timeVaryingFields, "views"]);
const listFields = new Set(["articles", "school", "items", "homeItems", "mostRead", "focus", "related", "relatedArticles"]);
const sha = (data) => createHash("sha256").update(data).digest("hex");

function type(value) {
  return value === null ? "null" : Array.isArray(value) ? "array" : typeof value;
}

function shape(value) {
  const kind = type(value);
  if (kind === "object") {
    return Object.fromEntries(Object.keys(value).filter((key) => !ignore.has(key)).sort()
      .map((key) => [key, shape(value[key])]));
  }
  if (kind === "array") {
    return [...new Set(value.map((item) => JSON.stringify(shape(item))))].sort();
  }
  return kind;
}

function add(differences, kind, path, details = {}) {
  differences.push({ kind, path, ...details });
}

const schoolBase = "https://thptphanvanhon.hcm.edu.vn/";
const signedPath = /^\/tai\/[a-z0-9_-]{32,}\/[a-z0-9_-]{32,}\/([^/]+)$/i;

function stableSignedDownload(value) {
  try {
    const url = new URL(value, schoolBase);
    if (url.origin === new URL(schoolBase).origin && signedPath.test(url.pathname)) {
      url.pathname = url.pathname.replace(signedPath, "/tai/[opaque]/[opaque]/$1");
      return url.href;
    }
  } catch {
    // Preserve addresses outside the verified download format.
  }
  return value;
}

function stableFileAddress(value, path) {
  if (/^\$\.files\[\d+\]\.href$/.test(path)) {
    return stableSignedDownload(value);
  }
  if (/^\$\.files\[\d+\]\.preview$/.test(path)) {
    try {
      const url = new URL(value);
      const original = url.searchParams.get("urlgoc");
      if (url.origin === new URL(schoolBase).origin && url.pathname.toLowerCase() === "/viewfilepdf" && original) {
        const stable = stableSignedDownload(original);
        if (stable !== original) url.searchParams.set("urlgoc", stable);
        return url.href;
      }
    } catch {
      // Leave invalid or unrecognized preview URLs visible in the comparison.
    }
  }
  return value;
}

function compare(node, java, path, differences, libraryShapeOnly = false) {
  if (path === "$.widgets.stats") return;
  const kind = type(node);
  if (kind !== type(java)) {
    add(differences, "type", path, { node: kind, java: type(java) });
    return;
  }
  if (kind === "object") {
    const left = Object.keys(node).filter((key) => !ignore.has(key)).sort();
    const right = Object.keys(java).filter((key) => !ignore.has(key)).sort();
    for (const field of left) {
      if (!right.includes(field)) {
        add(differences, "missing-field", path + "." + field);
      } else {
        compare(node[field], java[field], path + "." + field, differences, libraryShapeOnly);
      }
    }
    for (const field of right) {
      if (!left.includes(field)) add(differences, "extra-field", path + "." + field);
    }
    return;
  }
  if (kind === "array") {
    const field = path.split(".").at(-1);
    if (listFields.has(field)) {
      const link = (item) => item?.href || item?.url;
      const left = new Map(node.map((item) => [link(item), item]));
      const right = new Map(java.map((item) => [link(item), item]));
      if (libraryShapeOnly) {
        if (node.length && java.length) {
          if (JSON.stringify(shape(node)) !== JSON.stringify(shape(java))) {
            add(differences, "item-shape", path);
          }
        } else if (node.length || java.length) {
          add(differences, "unverified-item-shape", path, { node: node.length, java: java.length });
        }
        return;
      }
      const missing = [...left.keys()].filter((key) => !right.has(key)).length;
      const extra = [...right.keys()].filter((key) => !left.has(key)).length;
      if (missing || extra || node.length !== java.length) {
        add(differences, "article-links", path, { node: node.length, java: java.length, missing, extra });
      } else if (node.some((item, i) => link(item) !== link(java[i]))) {
        add(differences, "article-order", path, { shared: left.size });
      }
      let ordinal = 0;
      for (const [key, article] of left) {
        if (right.has(key)) compare(article, right.get(key), path + "[" + ordinal + "]", differences);
        ordinal++;
      }
      return;
    }
    if (node.length !== java.length && !libraryShapeOnly) {
      add(differences, "array-length", path, { node: node.length, java: java.length });
    }
    for (let i = 0; i < Math.min(node.length, java.length); i++) {
      compare(node[i], java[i], path + "[" + i + "]", differences, libraryShapeOnly);
    }
    return;
  }
  if (path === "$.prompt") {
    const formula = /^[1-9] \+ [1-9] = \?$/;
    if (!formula.test(node) || !formula.test(java)) add(differences, "prompt-format", path);
  } else if (!libraryShapeOnly && stableFileAddress(node, path) !== stableFileAddress(java, path)) {
    add(differences, "value", path);
  }
}

async function request(address, method, body) {
  const response = await fetch(address, {
    method, redirect: "manual", signal: AbortSignal.timeout(45_000),
    ...(body ? { body: JSON.stringify(body), headers: { "content-type": "application/json", origin: new URL(address).origin } } : {}),
  });
  const mime = (response.headers.get("content-type") || "").split(";")[0];
  const bytes = Buffer.from(await response.arrayBuffer());
  const headers = Object.fromEntries(["cache-control", "x-content-type-options", "x-image-source", "x-article-source"]
    .map((name) => [name, response.headers.get(name)]));
  return {
    status: response.status, mime, headers, bytes: bytes.length,
    body: mime === "application/json" && method !== "HEAD" ? JSON.parse(bytes.toString("utf8")) : null,
    digest: mime !== "application/json" && bytes.length ? sha(bytes) : null,
  };
}

async function check(item) {
  const path = item.path;
  const method = item.method || "GET";
  const isLibrary = item.group === "library";
  const javaPath = isLibrary ? "/api/v1/portal/library-news" : path.replace(/^\/api\//, "/api/v1/portal/");
  const row = { method, path, differences: [] };
  const left = request(nodeBase + path, method, item.body);
  const right = request(javaBase + javaPath, method, item.body);
  const [node, java] = await Promise.allSettled([left, right]);
  if (node.status !== "fulfilled" || java.status !== "fulfilled") {
    row.differences.push({ kind: "request", node: node.status, java: java.status });
    return row;
  }
  const a = node.value;
  const b = java.value;
  row.node = { status: a.status, mime: a.mime, bytes: a.bytes, sha256: a.digest };
  row.java = { status: b.status, mime: b.mime, bytes: b.bytes, sha256: b.digest };
  if (a.status !== b.status) add(row.differences, "status", "$");
  if (a.mime !== b.mime) add(row.differences, "content-type", "$");
  if (!isLibrary && a.mime !== "application/json" && a.digest !== b.digest) {
    add(row.differences, "sha256", "$");
  }
  if (!isLibrary) {
    for (const [header, value] of Object.entries(a.headers)) {
      if (a.status === 405 && a.mime === "text/plain" && value === null) continue;
      if (value !== b.headers[header]) add(row.differences, "header", header);
    }
  }
  if (a.body !== null && b.body !== null) {
    if (path === "/api/questions/challenge" && method === "GET") {
      const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
      if (!uuid.test(a.body.token) || !uuid.test(b.body.token)) {
        add(row.differences, "token-format", "$.token");
      }
    }
    compare(a.body, b.body, "$", row.differences, isLibrary);
  }
  return row;
}

async function batch(cases) {
  const results = [];
  for (let i = 0; i < cases.length; i += 5) {
    const group = await Promise.all(cases.slice(i, i + 5).map(check));
    results.push(...group);
    for (const row of group) {
      const endpoint = new URL(nodeBase + row.path).pathname;
      console.log(row.method, endpoint, row.node?.status ?? "ERR", row.java?.status ?? "ERR", row.differences.length);
    }
  }
  return results;
}

const core = index.api.filter((item) => item.group === "portal");
const library = index.api.filter((item) => item.path === "/thu-vien-so/api/news");
const probes = [
  { path: "/api/search", method: "HEAD" },
  { path: "/api/source-photo", method: "HEAD" },
  ...core.filter((item) => /^\/api\/(document|source-photo)\?/.test(item.path)).map((item) => ({ ...item, method: "HEAD" })),
  { path: "/api/questions", method: "GET" },
  { path: "/api/questions", method: "POST", body: {} },
  { path: "/api/questions/challenge", method: "HEAD" },
  { path: "/api/home", method: "PUT" },
];
const startedAt = new Date().toISOString();
const results = await batch(core);
const libraryResults = await batch(library);
const extra = await batch(probes);
const pass = (rows) => rows.filter((row) => !row.differences.length).length;
const summary = { startedAt, completedAt: new Date().toISOString(), nodeBase, javaBase, baseline,
  portalCount: core.length, portalPassed: pass(results), libraryPassed: pass(libraryResults), probesPassed: pass(extra),
  results, library: libraryResults, probes: extra };
await mkdir(output, { recursive: true });
await writeFile(join(output, "parity.json"), JSON.stringify(summary, null, 2) + "\n");

const rows = [...results, ...libraryResults, ...extra];
const markdown = [
  "# Đối chiếu API Node và Java",
  "",
  "Gọi cùng lúc từng cặp tại 8800 và 8180. Đối chiếu HTTP, kiểu nội dung, header liên quan, SHA-256 của tệp, cấu trúc và trường JSON.",
  "Mảng tin so theo link, thứ tự và trường của bài chung. Tin thư viện chỉ so cấu trúc. Thử thách kiểm mẫu UUID và phép tính.",
  "Bỏ các giá trị biến động theo danh mục chuẩn, số lượt xem và thống kê truy cập.",
    "Hai lượt đọc trang bài gốc xác nhận các đoạn ký trong /tai đổi trong hai liên kết cả tải và xem trước. Phép so giữ hostname, tên tệp, urlpdf và trường còn lại.",
  "Với 405 text, so các header mà Node gửi. Spring thêm header chống suy đoán kiểu và cache mặc định.",
  "",
  "Chạy " + summary.startedAt + " (UTC). Nhóm portal trong index có " + core.length + " đường dẫn.",
  "",
  "- Trang chính " + pass(results) + "/" + results.length + " khớp.",
  "- Tin thư viện " + pass(libraryResults) + "/" + libraryResults.length + " khớp cấu trúc.",
  "- Method bổ sung " + pass(extra) + "/" + extra.length + " khớp.",
  "",
  "| Ca | Node | Java | Đối chiếu |",
  "|---|---|---|---|",
  ...rows.map((row) => "| " + row.method + " " + row.path + " | " + (row.node?.status ?? "ERR") + " | "
    + (row.java?.status ?? "ERR") + " | " + (row.differences.length
      ? [...new Set(row.differences.map((difference) => difference.kind + " " + difference.path.replace(/\[\d+\]/g, "[]")))].slice(0, 5).join(", ")
      : "Khớp") + " |"),
  "",
  "JSON chi tiết ghi đường dẫn và loại sai khác. Mẫu này không lưu body hoặc token thực.",
  "",
].join("\n");
await writeFile(join(output, "parity.md"), markdown);
console.log("Portal:", pass(results) + "/" + results.length, "Library:", pass(libraryResults) + "/" + libraryResults.length,
  "Extra:", pass(extra) + "/" + extra.length);
if (pass(results) !== core.length || pass(libraryResults) !== libraryResults.length || pass(extra) !== probes.length) {
  process.exitCode = 1;
}
