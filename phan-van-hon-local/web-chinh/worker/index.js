const school = "https://thptphanvanhon.hcm.edu.vn";
const schoolHost = new URL(school).hostname;
const rss = school + "/rsskhoitruong.aspx?kt=1";
const departmentTabs = { tab1:"Tin tức", tab2:"Thông báo", tab3:"Thư mời", tab4:"Văn bản", tab5:"Nhắc việc" };
const parentSections = {
  "99749": ["99762", "99805", "99763", "99806", "99807"],
  "99765": ["99783", "100673"],
  "99753": ["99964", "100309"],
  "99754": ["99782"],
};
const supplementedSections = {
  "/tin-tuc-su-kien/c/99750":"news",
  "/van-ban/vbplus/99751/0/0/0":"documents",
  "/van-ban/vbplus/0/0/0/0":"documents",
  "/tin-video/c/99752":"video",
  "/hoat-dong-doan-the/c/99755":"unions",
  "/tuyen-truyen-hoc-duong":"awareness",
  "/cong-tac-phap-che/c/99812":"legal",
  "/phong-chong-ma-tuy-hiv-aids/c/99813":"prevention",
  "/tuyen-sinh-lop-10/c/99766":"admissions",
  "/thumoi":"invitations",
  "/videocate":"video",
  "/khong-gian-van-hoa-ho-chi-minh/c/99809":"culture",
};
const linkPattern = /\/(?:ct|ctfull|vbct|vbctmb)\/(\d+)\/(\d+)\/?$/;
const entities = { amp:"&", lt:"<", gt:">", quot:'"', apos:"'", nbsp:" " };
const cache = new Map();
const wait = 180_000;

function decode(value = "") {
  return value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (match, name) => {
    if (name[0] !== "#") return entities[name] ?? match;
    const point = name[1].toLowerCase() === "x" ? Number.parseInt(name.slice(2), 16) : Number(name.slice(1));
    return point >= 0 && point <= 0x10ffff ? String.fromCodePoint(point) : match;
  });
}

function plain(value = "") {
  return decode(value.replace(/<[^>]*>/g, " ")).replace(/[\u200b\ufeff]/g, "").replace(/\s+/g, " ").trim().normalize("NFC");
}

function attrs(value) {
  return Object.fromEntries([...value.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+))/g)]
    .map(([, key, first, second, third]) => [key.toLowerCase(), decode(first ?? second ?? third)]));
}

function links(html) {
  return [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)].map((match) => {
    const attributes = attrs(match[1]);
    const image = match[2].match(/<img\b([^>]*)>/i);
    const picture = image ? attrs(image[1]) : {};
    return { href:attributes.href, title:attributes.title || plain(match[2]) || picture.alt, image:picture["data-src"] || picture.src };
  });
}

function urlFrom(value) {
  try {
    const url = new URL(value, school);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.port) return null;
    url.protocol = "https:";
    url.pathname = url.pathname.replace(/\/{2,}/g, "/");
    url.hash = "";
    return url;
  } catch {
    return null;
  }
}

function pictureUrl(value) {
  if (!value) return null;
  const url = urlFrom(value);
  const allowed = url && (url.hostname === schoolHost || url.hostname === "filethpt.hcm.shieldix.app" || url.hostname.endsWith(".hcm.edu.vn"));
  if (!allowed || !/\.(webp|png|jpe?g)(?:$|\/)/i.test(url.pathname)) return null;
  return url.href;
}

function documentUrl(value) {
  const url = value && urlFrom(value);
  if (!url) return null;
  const officialHost = url.hostname === schoolHost || url.hostname === "filethpt.hcm.shieldix.app" || url.hostname.endsWith(".hcm.edu.vn");
  return officialHost && (/\.(pdf|docx?|xlsx?)$/i.test(url.pathname) || (url.hostname === schoolHost && url.pathname.startsWith("/tai/"))) ? url.href : null;
}

function toSchoolArticle(link) {
  if (!link.href || !link.title) return null;
  const url = urlFrom(link.href);
  if (!url || url.hostname !== schoolHost) return null;
  const code = url.pathname.match(linkPattern);
  const title = link.title.replace(/\s*\d{1,2}:\d{2}\s*·\s*\d{1,2}\/\d{1,2}\/\d{4}\s*$/, "").trim();
  if (!code || title.length < 9 || /^(xem (chi tiết|thêm|tất cả)|tải (về|file)|đọc thêm)$/i.test(title)) return null;
  url.search = "";
  return { id:code[2], section:code[1], title, href:url.href, photo:pictureUrl(link.image), date:link.date || "", summary:link.summary || "" };
}

function rssDate(value) {
  const match = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4}) (\d{1,2}):(\d{2}):\d{2} (AM|PM)$/i);
  if (!match) {
    const date = new Date(value);
    return Number.isNaN(date.valueOf()) ? "" : new Intl.DateTimeFormat("vi-VN", {
      timeZone:"Asia/Ho_Chi_Minh", dateStyle:"short", timeStyle:"short",
    }).format(date);
  }
  const [, month, day, year, hour, minute, meridiem] = match;
  const h = (Number(hour) % 12) + (meridiem.toUpperCase() === "PM" ? 12 : 0);
  return day.padStart(2,"0") + "/" + month.padStart(2,"0") + "/" + year + " " + String(h).padStart(2,"0") + ":" + minute;
}

function clip(value, limit = 22) {
  const words = plain(value).split(/\s+/).filter(Boolean);
  return words.slice(0, limit).join(" ") + (words.length > limit ? "…" : "");
}

function parseFeed(xml) {
  const value = (entry, name) => plain(entry.match(new RegExp("<" + name + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + name + ">", "i"))?.[1] || "");
  return [...xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)]
    .slice(0, 45)
    .map(([, entry]) => toSchoolArticle({
      href:value(entry, "link"),
      title:value(entry, "title"),
      date:rssDate(value(entry, "pubDate")),
      summary:clip(value(entry, "description")),
    }))
    .filter(Boolean);
}

function collectArticles(html, sections) {
  const found = new Map();
  for (const link of links(html)) {
    const entry = toSchoolArticle(link);
    if (!entry || (sections && !sections.includes(entry.section))) continue;
    const present = found.get(entry.id);
    if (!present) found.set(entry.id, entry);
    else if (!present.photo && entry.photo) present.photo = entry.photo;
  }
  return [...found.values()];
}

function collectDepartment(html) {
  const result = {};
  const tabs = [...html.matchAll(/<div\b[^>]*\bid\s*=\s*["'](tab[1-5])["'][^>]*>/gi)];
  for (const [index, tab] of tabs.entries()) {
    const body = html.slice(tab.index + tab[0].length, tabs[index + 1]?.index);
    result[departmentTabs[tab[1]]] = [...body.matchAll(/<p\b[^>]*class=["'][^"']*\blistitem\b[^"']*["'][^>]*>([\s\S]*?)<\/p>/gi)]
      .slice(0, 10)
      .flatMap(([, row]) => {
        const link = links(row)[0];
        const url = link?.href && urlFrom(link.href);
        if (!link?.title || !url?.hostname.endsWith(".hcm.edu.vn") || url.hostname === schoolHost || !linkPattern.test(url.pathname)) return [];
        const date = plain(row.match(/<span\b[^>]*class=["'][^"']*\btime\b[^"']*["'][^>]*>([\s\S]*?)<\/span>/i)?.[1] || "");
        return [{ title:link.title, date, href:url.href }];
      });
  }
  return result;
}

function homeWidgets(html) {
  const headers = [...html.matchAll(/<div\b[^>]*class=["'][^"']*\bqihome_tieudebg\b[^"']*["'][^>]*>/gi)];
  const blocks = headers.map((header, index) => html.slice(header.index, headers[index + 1]?.index));
  const find = (name) => blocks.find((block) => plain(block.slice(0,500)).toLowerCase().startsWith(name.toLowerCase())) || "";
  const counts = plain(find("Thống kê truy cập"));
  const names = ["Tổng lượt truy cập","Đang online","Hôm nay","Hôm qua","Tuần này","Tuần trước","Tháng này","Tháng trước"];
  const stats = names.flatMap((label) => {
    const match = counts.match(new RegExp(label + "\\s+([0-9.,]+)", "i"));
    return match ? [{ label, value:match[1] }] : [];
  });
  const recent = collectArticles(find("Đọc nhiều nhất")).slice(0,6);
  const dataUri = find("Mã QRCODE truy cập web").match(/data:image\/png;base64,[A-Za-z0-9+/=]+/i)?.[0];
  const qr = dataUri && dataUri.length < 8000 ? dataUri : "";
  const focus = collectArticles(find("Tiêu điểm")).slice(0,8);
  return { stats, mostRead:recent, qr, focus };
}

async function fetchText(url, accept) {
  const controller = new AbortController();
  const abort = setTimeout(() => controller.abort(), 8000);
  try {
    for (let count = 0; count < 3; count++) {
      const response = await fetch(url, {
        headers:{ accept },
        signal:controller.signal,
        redirect:"manual",
      });
      if ([301,302,303,307,308].includes(response.status)) {
        const location = response.headers.get("location");
        const next = location && urlFrom(new URL(location, url).href);
        if (!next || next.hostname !== schoolHost) throw new Error("Nguồn chuyển sang tên miền khác");
        url = next.href;
        continue;
      }
      if (!response.ok) throw new Error("Nguồn trả HTTP " + response.status);
      const text = await response.text();
      if (/Your support ID is:|<title>\s*Just a moment/i.test(text)) throw new Error("Nguồn yêu cầu xác minh");
      return text;
    }
    throw new Error("Nguồn chuyển hướng nhiều lần");
  } finally {
    clearTimeout(abort);
  }
}

function meta(html, key) {
  for (const match of html.matchAll(/<meta\b([^>]+)>/gi)) {
    const values = attrs(match[1]);
    if ((values.property || values.name)?.toLowerCase() === key) return values.content || "";
  }
  return "";
}

function fragments(html, selector) {
  const found = [];
  for (const match of html.matchAll(/<(div|article|span|time|figure|section|p|h1|h2|h3|a|form)\b([^>]*)>/gi)) {
    const values = attrs(match[2]);
    const selected = selector.startsWith("#") ? values.id === selector.slice(1) : (values.class || "").split(/\s+/).includes(selector);
    if (!selected) continue;
    const tags = new RegExp("</?" + match[1] + "\\b[^>]*>", "gi");
    tags.lastIndex = match.index + match[0].length;
    let depth = 1;
    let token;
    while ((token = tags.exec(html))) {
      depth += token[0].startsWith("</") ? -1 : 1;
      if (depth) continue;
      found.push(html.slice(match.index, tags.lastIndex));
      break;
    }
  }
  return found;
}

function articleDate(html) {
  const cardDate = /<html\b/i.test(html) ? "" : html.match(/<time\b[^>]*>[\s\S]*?<\/time>/i)?.[0];
  const date = plain(fragments(html, "qi-ctt-ngay")[0] || cardDate || "");
  const parts = date.match(/(\d{1,2})\/(\d{1,2})\/(\d{4}).*?(\d{1,2}:\d{2})/);
  return parts ? parts[1].padStart(2,"0") + "/" + parts[2].padStart(2,"0") + "/" + parts[3] + " " + parts[4] : date;
}

function parseArticle(html) {
  const documents = new Map();
  for (const { href, title } of links(html)) {
    const fileUrl = documentUrl(href);
    if (!fileUrl || documents.has(fileUrl)) continue;
    const filename = decodeURIComponent(new URL(fileUrl).pathname.split("/").pop());
    documents.set(fileUrl, { title:title && !/^(tải về|xem trước)$/i.test(title) ? title : filename, href:fileUrl });
  }
  const previewLinks = new Map();
  const officePreviews = [];
  for (const [, attributes] of html.matchAll(/<iframe\b([^>]+)>/gi)) {
    const address = urlFrom(attrs(attributes).src || "");
    if (address?.hostname === "view.officeapps.live.com" && address.pathname === "/op/embed.aspx" && documentUrl(address.searchParams.get("src"))) {
      officePreviews.push(address.href);
    }
    if (address?.hostname !== schoolHost || address.pathname.toLowerCase() !== "/viewfilepdf") continue;
    const filename = address.searchParams.get("urlpdf")?.split("/").pop();
    if (filename) previewLinks.set(filename,address.href);
  }
  const visibleFiles = [...documents.values()].slice(0,8);
  const previews = [...previewLinks.values()];
  const pdfCount = visibleFiles.filter((file) => /\.pdf$/i.test(new URL(file.href).pathname)).length;
  const wordCount = visibleFiles.filter((file) => /\.docx?$/i.test(new URL(file.href).pathname)).length;
  let wordOffset = 0;
  let pdfOffset = 0;
  const files = visibleFiles.map((file) => {
    const filename = decodeURIComponent(new URL(file.href).pathname.split("/").pop());
    if (/\.docx?$/i.test(filename)) {
      const preview = officePreviews[wordOffset++];
      return wordCount === officePreviews.length && preview ? { ...file, officePreview:preview } : file;
    }
    if (!/\.pdf$/i.test(filename)) return file;
    const position = pdfOffset++;
    const preview = previewLinks.get(filename) || (pdfCount === previews.length ? previews[position] : undefined);
    return { ...file, preview, pdf:true };
  });
  const body = fragments(html, "qicontentdetail")[0] || "";
  const cover = fragments(html, "figure-img")[0] || "";
  const sourceImages = [...(cover + body).matchAll(/<img\b([^>]+)>/gi)].map(([, tag]) => {
    const values = attrs(tag);
    return { src:pictureUrl(values.src), alt:values.alt || "" };
  }).filter((image) => image.src);
  const summary = clip(meta(html, "og:description") || meta(html, "description") || plain(body));
  const photo = sourceImages[0]?.src || pictureUrl(meta(html, "og:image"));
  const contentLinks = links(body).flatMap((link) => {
    const address = link.href && urlFrom(link.href);
    return address && link.title && !documentUrl(link.href) ? [{ title:link.title, href:address.href }] : [];
  }).slice(0, 12);
  const qr = [...html.matchAll(/<a\b([^>]+)>/gi)].map(([,tag])=>attrs(tag))
    .find((a)=>a.class?.split(/\s+/).includes("qi-qr-nho"))?.href;
  const views = plain(html.match(/<span\b[^>]*class=["'][^"']*qi-ctt-(?:luot|xem)[^"']*["'][^>]*>[\s\S]*?<\/span>/i)?.[0] || "");
  const related = collectArticles(fragments(html,"qi-tlq-the").join("\n")).slice(0,8);
  return { title:meta(html,"og:title"), href:meta(html,"og:url"), date:articleDate(html), photo, summary, views, related,
    qr:qr?.length < 12000 && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(qr) ? qr : "",
    files, images:[...new Map(sourceImages.map((image) => [image.src,image])).values()], contentLinks };
}

async function loadArticle(url) {
  return parseArticle(await fetchText(url, "text/html"));
}

async function loadHome() {
  const [feed, page] = await Promise.allSettled([fetchText(rss, "application/rss+xml,text/xml"), fetchText(school + "/", "text/html")]);
  if (feed.status === "rejected" && page.status === "rejected") {
    throw new Error("RSS: " + feed.reason?.message + " · Trang chủ: " + page.reason?.message);
  }
  const homeLinks = page.status === "fulfilled" ? collectArticles(page.value) : [];
  const photoById = new Map(homeLinks.map((item) => [item.id, item.photo]));
  const schoolNews = feed.status === "fulfilled" ? parseFeed(feed.value) : [];
  const records = schoolNews.length ? schoolNews : homeLinks.slice(0,18);
  const missing = records.slice(0,3).filter((item) => !photoById.get(item.id));
  await Promise.all(missing.map(async (item) => {
    try {
      const details = await memo("article:" + item.href, () => loadArticle(item.href));
      if (details.photo) photoById.set(item.id, details.photo);
    } catch {}
  }));
  return {
    checkedAt:new Date().toISOString(),
    school:records.map((item) => ({ ...item, photo:photoById.get(item.id) || item.photo })),
    department:page.status === "fulfilled" ? collectDepartment(page.value) : {},
    widgets:page.status === "fulfilled" ? homeWidgets(page.value) : {},
    sources:{ school:schoolNews.length ? rss : school + "/", department:school + "/" },
    partial:feed.status === "rejected" || page.status === "rejected",
  };
}

async function loadCategory(url) {
  const html = await fetchText(url, "text/html");
  const sourcePath = new URL(url).pathname;
  const section = sourcePath.match(/\/c\/(\d+)\/?$/)?.[1];
  const documents = sourcePath.match(/\/vbplus\/(\d+)\//)?.[1];
  const archive = /\/(thongbao|thumoi|bacongkhai)$/i.test(sourcePath);
  // Some categories redirect directly to their sole article.
  const direct = toSchoolArticle({ href:meta(html,"og:url"), title:meta(html,"og:title"), image:meta(html,"og:image") });
  if (direct && (!section || direct.section === section)) {
    const detail = parseArticle(html);
    return { kind:"article", article:{ ...direct, date:detail.date, photo:detail.photo }, detail,
      articles:[{ ...direct, date:detail.date, photo:detail.photo }], checkedAt:new Date().toISOString() };
  }
  const feature = fragments(html,"qi-cm-nb")[0];
  const cards = [...(feature ? [feature] : []), ...fragments(html,"qi-tlq-the"), ...fragments(html,"qi-tb-the")];
  const listingHtml = cards.join("\n");
  const allowedSections = section ? [section, ...(parentSections[section] || [])] : undefined;
  const articles = archive ? collectArticles(listingHtml) : section ? collectArticles(listingHtml, allowedSections) :
    documents ? collectArticles(html).filter((article) => /\/vbct(?:mb)?\//.test(article.href) && (documents === "0" || article.section === documents)) : [];
  for (const card of cards) {
    const item = articles.find((article) => links(card).some((link) => link.href && new URL(link.href,school).pathname === new URL(article.href).pathname));
    if (!item) continue;
    const image = card.match(/<img\b([^>]+)>/i);
    item.photo ||= image && pictureUrl(attrs(image[1]).src);
    item.date ||= articleDate(card);
    if (archive) {
      const when = plain(fragments(card,"qi-tb-gio")[0]);
      const stamp = when.match(/(\d{1,2}:\d{2})[^\d]+(\d{1,2}\/\d{1,2}\/\d{4})/);
      if (stamp) item.date = stamp[2] + " " + stamp[1];
    }
    item.fileCount = Number(plain(card).match(/(\d+)\s+tệp/)?.[1] || 0);
    item.summary ||= plain(fragments(card,"qi-tlq-tomtat")[0] || fragments(card,"qi-cm-nb-tomtat")[0]);
  }
  const view = section ? {
    featuredId:feature ? collectArticles(feature, allowedSections)[0]?.id || "" : "",
    search:html.includes('class="qi-cm-tim"'),
    sort:html.includes('class="qi-cm-xep"'),
  } : archive ? {
    counts:fragments(html,"qi-tb-so").map((fragment)=>plain(fragment)),
  } : null;
  return { kind:"listing", articles, view, checkedAt:new Date().toISOString() };
}

const publicServices = {
  "/DSLichCongTacTuan":["nam","thang","tuanthang","tuannam","key"],
  "/Thutuchanhchinh":["capdo","id","thamquyen","key","sohoso"],
  "/CongKhaiCoSoGiaoDuc":["key","phong","loaitruong","loaihinh"],
  "/Hoidap":[], "/Thuvienanh":[], "/cocautochuc":[], "/bando":[], "/lienhe":[], "/videocate":[],
};

async function loadService(url) {
  const html = await fetchText(url,"text/html");
  const body = fragments(html,"#MainContent")[0] || html;
  const fields = [...body.matchAll(/<select\b([^>]*)>([\s\S]*?)<\/select>/gi)].map(([,tag,content]) => ({
    name:attrs(tag).name,
    options:[...content.matchAll(/<option\b([^>]*)>([\s\S]*?)<\/option>/gi)].map(([,option,label]) => [attrs(option).value || "",plain(label)]),
  })).filter((field) => publicServices[new URL(url).pathname]?.includes(field.name));
  const counts = fragments(body,"qi-hd__o-so").map((item) => ({
    label:plain(item.match(/<span\b[^>]*>([\s\S]*?)<\/span>/i)?.[1] || ""),
    value:plain(item.match(/<b\b[^>]*>([\s\S]*?)<\/b>/i)?.[1] || ""),
  }));
  const empty = ["qi-lh-trong","qi-hd__khong","qi-dv-cu-rong"].flatMap((name) => fragments(body,name)).map(plain).find(Boolean);
  const mainText = plain(body.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,""));
  const message = empty || mainText.match(/Đơn vị chưa cập nhật[^.]{0,100}\.|Chưa có tập ảnh[^.]{0,100}\.|Không tìm thấy (?:kết quả nào|thủ tục phù hợp)|Đang cập nhật/)?.[0] || "";
  return { fields, counts, articles:collectArticles(body), empty:message, checkedAt:new Date().toISOString() };
}

async function memo(key, load) {
  const previous = cache.get(key);
  if (previous && previous.expires > Date.now()) return previous.value;
  const value = await load();
  if (cache.size >= 100) cache.delete(cache.keys().next().value);
  cache.set(key, { expires:Date.now() + wait, value });
  return value;
}

function json(value, status = 200) {
  return Response.json(value, { status, headers:{ "cache-control":"no-store", "x-content-type-options":"nosniff" } });
}

let snapshotData;

function snapshot() {
  snapshotData ??= files["/snapshot.json"] ? JSON.parse(files["/snapshot.json"][1]) : {};
  return snapshotData;
}

function searchSnapshot(query) {
  const fold = (value) => value.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").replaceAll("đ", "d");
  const search = fold(query);
  const data = snapshot();
  const all = [...new Map([...(data.school || []), ...Object.values(data.categories || {}).flatMap((group) => group.articles)]
    .map((item) => [item.id, item])).values()];
  return all.filter((item) => fold(item.title).includes(search)).slice(0, 32);
}

async function questions(request, url, db) {
  if (!db) return json({ error:"Kênh tiếp nhận của bản dựng chưa được cấu hình." },503);
  if (url.pathname === "/api/questions/challenge" && request.method === "GET") {
    const values = crypto.getRandomValues(new Uint8Array(2));
    const left = 1 + values[0] % 9;
    const right = 1 + values[1] % 9;
    const token = crypto.randomUUID();
    const now = Date.now();
    await db.prepare("DELETE FROM question_challenges WHERE expires < ?").bind(now).run();
    await db.prepare("INSERT INTO question_challenges VALUES (?, ?, ?)").bind(token,String(left+right),now+600000).run();
    return json({ token, prompt:left+" + "+right+" = ?" });
  }
  if (url.pathname !== "/api/questions" || request.method !== "POST") return json({error:"Thao tác không hợp lệ"},405);
  if (request.headers.get("origin") !== url.origin || !request.headers.get("content-type")?.startsWith("application/json") || request.headers.get("sec-fetch-site") === "cross-site") {
    return json({error:"Yêu cầu gửi câu hỏi không hợp lệ."},403);
  }
  let input;
  try {
    const reader = request.body.getReader();
    const decoder = new TextDecoder();
    let raw = "";
    let length = 0;
    for (;;) {
      const {value,done} = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > 16384) { await reader.cancel(); return json({error:"Nội dung quá dài."},413); }
      raw += decoder.decode(value,{stream:true});
    }
    input = JSON.parse(raw + decoder.decode());
  } catch { return json({error:"Dữ liệu câu hỏi không hợp lệ."},400); }
  const fields = { fullName:120, address:250, email:160, phone:32, subject:200, content:2500, code:4, token:36 };
  const values = {};
  for (const [name,max] of Object.entries(fields)) {
    const value = typeof input?.[name] === "string" ? input[name].trim() : "";
    if (value.length > max) return json({error:"Một số trường vượt quá độ dài cho phép."},400);
    values[name] = value;
  }
  if (!values.fullName || !values.address || !values.subject || !values.content || !values.code || !values.token) {
    return json({error:"Điền đầy đủ các trường bắt buộc."},400);
  }
  if ((values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) ||
      (values.phone && !/^[0-9+(). -]{6,32}$/.test(values.phone))) {
    return json({error:"Kiểm tra lại email hoặc số điện thoại."},400);
  }
  const result = await db.prepare(`INSERT OR IGNORE INTO questions
    (id, created_at, full_name, address, email, phone, subject, content)
    SELECT token, ?, ?, ?, ?, ?, ?, ? FROM question_challenges
    WHERE token = ? AND answer = ? AND expires >= ?`)
    .bind(new Date().toISOString(), values.fullName, values.address, values.email, values.phone,
      values.subject, values.content, values.token, values.code, Date.now()).run();
  if (!result.meta?.changes) return json({error:"Mã bảo vệ sai, đã dùng hoặc đã hết hạn. Hãy đổi mã."},400);
  return json({id:values.token},201);
}

async function response(request, env) {
  const url = new URL(request.url);
  if (url.pathname === "/api/source-photo") {
    if (!["GET","HEAD"].includes(request.method)) return new Response("Method not allowed",{status:405});
    const article = publicArticleAddress(url.searchParams.get("article"));
    if (!article) return json({error:"Bài nguồn không hợp lệ"},400);
    const photo = await publishedPhoto(article);
    if (!photo) return new Response(null,{status:404,headers:{"cache-control":"public, max-age=60"}});
    return new Response(request.method === "HEAD" ? null : photo.bytes,{headers:{
      "content-type":photo.type, "cache-control":"public, max-age=180", "x-content-type-options":"nosniff",
      "x-image-source":encodeURI(photo.source), "x-article-source":encodeURI(article.href),
    }});
  }
  if (url.pathname.startsWith("/api/library/")) {
    try { return await handleLibraryApi(request,url,env?.DB); }
    catch(error) {
      console.error("Thư viện số:",error?.message || "Thao tác thất bại");
      return json({error:"Thư viện đang gián đoạn. Vui lòng thử lại."},503);
    }
  }
  if (url.pathname === "/api/questions" || url.pathname === "/api/questions/challenge") return questions(request,url,env?.DB);
  if (!["GET","HEAD"].includes(request.method)) return new Response("Method not allowed", { status:405 });
  if (url.pathname === "/api/home") {
    try {
      return json(await memo("home", loadHome));
    } catch (error) {
      const copy = cache.get("home")?.value || snapshot();
      if (!copy.school?.length) throw error;
      const { checkedAt, school:headlines, department, widgets, sources } = copy;
      return json({ checkedAt, school:headlines, department, widgets, sources, cached:true });
    }
  }
  if (url.pathname === "/api/service") {
    const path = url.searchParams.get("path");
    if (!Object.hasOwn(publicServices,path)) return json({error:"Chức năng không hợp lệ"},400);
    if (path === "/videocate") {
      const updates = await officialUpdateSection("video");
      return json({articles:updates.articles,sources:updates.sources,
        checkedAt:updates.sources.map(source => source.checkedAt).filter(Boolean).sort().at(-1) || null});
    }
    if (path === "/lienhe") {
      const contact = await memo("school:contact", loadVerifiedSchoolContact);
      return json({contact, checkedAt:contact.checkedAt || null, articles:[]});
    }
    if (path === "/DSLichCongTacTuan") {
      const [weekly, calendar] = await Promise.all([
        memo("service:weekly", () => loadService(school + path)).catch(() => snapshot().services?.[path] || {}),
        memo("category:" + school + "/lich-cong-tac/c/99753", () => loadCategory(school + "/lich-cong-tac/c/99753")).catch(() => snapshot().categories?.[school + "/lich-cong-tac/c/99753"] || {}),
      ]);
      return json({...weekly, relatedArticles:calendar.articles || [], relatedTitle:"Kế hoạch và lịch hoạt động nhà trường đã công bố"});
    }
    const target = new URL(path,school);
    for (const name of publicServices[path]) {
      const value = url.searchParams.get(name)?.trim().slice(0,120);
      if (value) target.searchParams.set(name,value);
    }
    try {
      return json(await memo("service:"+target.href,()=>loadService(target.href)));
    } catch(error) {
      const copy = snapshot().services?.[path];
      if (!copy) throw error;
      return json({...copy,cached:true});
    }
  }
  if (url.pathname === "/api/document") {
    const article = urlFrom(url.searchParams.get("article") || "");
    const index = Number(url.searchParams.get("index"));
    if (!article || article.hostname !== schoolHost || !linkPattern.test(article.pathname) || !Number.isInteger(index) || index < 0 || index > 7) {
      return json({ error:"Tài liệu không hợp lệ" }, 400);
    }
    const detail = await loadArticle(article.href);
    const document = detail.files[index];
    if (!document || !/\.pdf$/i.test(new URL(document.href).pathname)) return json({ error:"Không có tệp PDF này" },404);
    const response = await fetch(document.href, { headers:{accept:"application/pdf"}, signal:AbortSignal.timeout(12000) });
    const destination = new URL(response.url || document.href);
    if (!response.ok || !documentUrl(destination.href)) return json({ error:"Nguồn tài liệu chưa phản hồi" },502);
    const bytes = await response.arrayBuffer();
    const header = new TextDecoder().decode(bytes.slice(0,5));
    if (header !== "%PDF-") return json({ error:"Nguồn không trả về PDF" },502);
    return new Response(bytes,{headers:{"content-type":"application/pdf","cache-control":"private, max-age=180","x-content-type-options":"nosniff"}});
  }
  if (url.pathname === "/api/search") {
    const query = url.searchParams.get("q")?.trim().slice(0, 120);
    if (!query) return json({ articles:[] });
    const search = new URL("/Timkiem", school);
    search.searchParams.set("key", query);
    try {
      const found = await memo("search:" + query, async () => collectArticles(await fetchText(search.href, "text/html")).slice(0, 32));
      return json({ articles:found });
    } catch (error) {
      if (!snapshot().checkedAt) throw error;
      return json({ articles:searchSnapshot(query), cached:true, checkedAt:snapshot().checkedAt });
    }
  }
  if (url.pathname === "/api/category" || url.pathname === "/api/article") {
    const source = urlFrom(url.searchParams.get("url") || "");
    const article = url.pathname === "/api/article";
    const categoryPattern = /^\/(?:[a-z0-9-]+\/c\/\d+|van-ban\/vbplus\/\d+\/0\/0\/0|tuyen-truyen-hoc-duong|lienhe|thongbao|thumoi|bacongkhai)\/?$/i;
    if (!source || source.hostname !== schoolHost || source.search || !(article ? linkPattern.test(source.pathname) : categoryPattern.test(source.pathname))) {
      return json({ error:"Đường dẫn nguồn không hợp lệ" }, 400);
    }
    const baseline = source.href;
    const section = !article && /\/c\/\d+\/?$/.test(source.pathname);
    const supplement = !article && supplementedSections[source.pathname.replace(/\/$/, "")];
    if (supplement) {
      const [local, updates] = await Promise.all([
        supplement === "awareness" ? {} : memo("category:" + baseline, () => loadCategory(baseline)).catch(() => snapshot().categories?.[baseline] || {}),
        officialUpdateSection(supplement),
      ]);
      const articles = joinOfficialArticles(local.articles || [], updates.articles);
      if (supplement === "documents") {
        for (const entry of articles) Object.assign(entry, officialDocumentFields(entry.title));
      }
      if (["awareness","legal","prevention"].includes(supplement)) {
        for (const entry of articles) entry.topic ||= awarenessTopic(entry.title);
      }
      return json({kind:"listing", articles, view:{...local.view, search:true, sort:true}, sources:updates.sources,
        checkedAt:updates.sources.map(source => source.checkedAt).filter(Boolean).sort().at(-1) || local.checkedAt || null,
        cached:updates.sources.every(source => source.cached)});
    }
    if (section) {
      const keyword = url.searchParams.get("key")?.trim().slice(0,120);
      if (keyword) source.searchParams.set("key",keyword);
      if (url.searchParams.get("sx") === "cu") source.searchParams.set("sx","cu");
    }
    try {
      const data = await memo((article ? "article:" : "category:") + source.href, () => article ? loadArticle(source.href) : loadCategory(source.href));
      return json(section && source.search ? { ...data, filtered:true } : data);
    } catch (error) {
      const copy = (article ? snapshot().details : snapshot().categories)?.[baseline];
      if (!copy) throw error;
      return json({ ...copy, cached:true, checkedAt:copy.checkedAt || snapshot().checkedAt });
    }
  }
  const page = /^\/(?:[a-z0-9-]+\/c\/\d+|van-ban\/vbplus\/\d+\/0\/0\/0|tuyen-truyen-hoc-duong\/?|lienhe|lichcongtac|Timkiem|sodo|tin-moi|thongbao|thumoi|bacongkhai|Thuvienanh|cocautochuc|DSLichCongTacTuan|Hoidap|HoiDaPost\.aspx|bando|CongKhaiCoSoGiaoDuc|Thutuchanhchinh|videocate|rss)?$/i.test(url.pathname);
  const articlePage = linkPattern.test(url.pathname);
  const file = files[page || articlePage ? "/index.html" : url.pathname];
  if (!file) return new Response("Không tìm thấy trang", { status:404 });
  const [type, content] = file;
  const binary = type.startsWith("image/") || type === "font/woff2";
  const body = request.method === "HEAD" ? null : binary ? Uint8Array.from(atob(content), ch => ch.charCodeAt(0)) : content;
  const cacheType = binary ? "public, max-age=3600" : "no-cache";
  return new Response(body, { headers:{ "content-type":type, "cache-control":cacheType, "x-content-type-options":"nosniff" } });
}

export default {
  async fetch(request, env) {
    try {
      return await response(request, env);
    } catch (error) {
      console.error("Đầu đọc tin:", error?.message || String(error));
      return json({ error:"Nguồn dữ liệu tạm thời chưa phản hồi" }, 502);
    }
  },
};
