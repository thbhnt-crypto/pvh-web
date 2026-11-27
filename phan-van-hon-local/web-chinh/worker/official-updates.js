// Fixed public source list. External posts keep the publisher's link and attribution.
const officialSources = {
  schoolNews: ["Trường THPT Phan Văn Hớn", "https://thptphanvanhon.hcm.edu.vn/rsskhoitruong.aspx?kt=1"],
  schoolDocuments: ["Trường THPT Phan Văn Hớn", "https://thptphanvanhon.hcm.edu.vn/rsskhoitruong.aspx?kt=2"],
  city: ["Sở GD&ĐT TP.HCM và các đơn vị trực thuộc", "https://thptphanvanhon.hcm.edu.vn/"],
  cityDocuments: ["Sở GD&ĐT TP.HCM và các đơn vị trực thuộc", "https://thptphanvanhon.hcm.edu.vn/tinsogd/rss/vb"],
  ministry: ["Cục Quản lý chất lượng · Bộ GD&ĐT", "https://vqa.moet.gov.vn/vi/news/rss/"],
  nguyenDu: ["Trường THPT Nguyễn Du", "https://thptnguyendu.hcm.edu.vn/tin-video/c/62774"],
  namSaiGon: ["Trường TH, THCS và THPT Nam Sài Gòn", "https://thptnamsaigon.hcm.edu.vn/tin-video/c/71884/1"],
  namSaiGonYouth: ["Đoàn trường Nam Sài Gòn", "https://thptnamsaigon.hcm.edu.vn/doan-truong/c/100335"],
  youth: ["Trung ương Đoàn TNCS Hồ Chí Minh", "https://doanthanhnien.vn/danh-muc/chuyen-muc-938"],
  youthCity: ["Thành Đoàn TP.HCM", "https://dtn01.myportal.vn/tin-tuc/chuyen-muc/phong-trao-chuong-trinh-3963"],
  schoolSafety: ["Phòng Học sinh, sinh viên · Sở GD&ĐT TP.HCM", "https://hssv.hcm.edu.vn/"],
  truongChinhLaw: ["Trường THPT Trường Chinh", "https://thpttruongchinh.hcm.edu.vn/nam-hoc-2026-2027/c/100060"],
  healthEducation: ["Trung tâm Kiểm soát bệnh tật TP.HCM", "https://hcdc.vn/category/van-de-suc-khoe/hivaids/"],
  culture: ["Trang thông tin điện tử Hồ Chí Minh", "https://hochiminh.vn/tin-tuc"],
};
const updateFeeds = {
  news: ["schoolNews", "city:news", "ministry"],
  documents: ["schoolDocuments", "city:documents", "cityDocuments"],
  video: ["nguyenDu", "namSaiGon"],
  unions: ["namSaiGonYouth", "youth", "youthCity"],
  awareness: ["schoolSafety", "truongChinhLaw", "healthEducation", "city:awareness", "namSaiGonYouth"],
  legal: ["truongChinhLaw", "schoolSafety", "city:awareness"],
  prevention: ["healthEducation", "schoolSafety", "city:awareness"],
  admissions: ["schoolNews", "city:news", "ministry"],
  invitations: ["city:invitations"],
  culture: ["culture"],
};
const relevantEducation = /THPT|học sinh|phổ thông|tuyển sinh|tốt nghiệp|học đường|nhà giáo|giáo viên|thi cử|hướng nghiệp|Olympic|trường học|giáo dục trung học/i;
const relevantYouth = /THPT|học sinh|học đường|đoàn trường|trường học|học bổng|tình nguyện trẻ|thanh niên|thanh thiếu niên|nhà giáo/i;
const officialUpdateCache = new Map();
const officialUpdateInterval = 180_000;

function officialLink(value, base, allowedHost) {
  try {
    if (!value) return null;
    const parsed = new URL(value, base);
    if (!["https:", "http:"].includes(parsed.protocol) || parsed.username || parsed.password || parsed.port || !allowedHost(parsed.hostname)) return null;
    parsed.protocol = "https:";
    parsed.pathname = parsed.pathname.replace(/\/{2,}/g, "/");
    parsed.hash = "";
    return parsed;
  } catch {
    return null;
  }
}

async function fetchOfficialSource(source) {
  let url = new URL(source);
  const host = url.hostname;
  const signal = AbortSignal.timeout(7500);
  for (let hops = 0; hops < 3; hops++) {
    const response = await fetch(url, { redirect:"manual", signal, headers:{ accept:"text/html, application/rss+xml, text/xml" } });
    if ([301,302,303,307,308].includes(response.status)) {
      const next = officialLink(response.headers.get("location"), url, value => value === host);
      await response.body?.cancel();
      if (!next) throw new Error("Chuyển hướng ngoài nguồn đã xác minh");
      url = next;
      continue;
    }
    if (!response.ok || !response.body) throw new Error("Nguồn không trả nội dung");
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let size = 0;
    let html = "";
    try {
      for (;;) {
        const {value, done} = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 1_800_000) {
          await reader.cancel();
          throw new Error("Nguồn vượt dung lượng đọc");
        }
        html += decoder.decode(value, {stream:true});
      }
    } finally {
      reader.releaseLock();
    }
    html += decoder.decode();
    if (/Your support ID is:|<title>\s*Just a moment/i.test(html)) throw new Error("Nguồn yêu cầu xác minh");
    return html;
  }
  throw new Error("Nguồn chuyển hướng nhiều lần");
}

function listedDate(value) {
  const parts = value.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\D{0,8}(\d{1,2}):(\d{2}))?/);
  if (!parts) return "";
  const [, day, month, year, hour, minute] = parts;
  const stamp = day.padStart(2,"0") + "/" + month.padStart(2,"0") + "/" + year;
  return hour ? stamp + " " + hour.padStart(2,"0") + ":" + minute : stamp;
}

function updateDateKey(value = "") {
  const parts = value.match(/^(\d\d)\/(\d\d)\/(\d{4})(?: (\d\d):(\d\d))?$/);
  return parts ? parts[3] + parts[2] + parts[1] + (parts[4] || "00") + (parts[5] || "00") : "";
}

function officialArticle(url, title, date, source, photo) {
  return {
    id: url.hostname + url.pathname,
    href: url.href,
    title: title.trim().normalize("NFC"),
    date,
    photo: photo || "",
    sourceName: source,
    external: true,
  };
}

function awarenessTopic(title) {
  const text = title.normalize("NFC");
  if (/ma t[uú]y|ma tuý|HIV|AIDS|chất gây nghiện|thuốc lá/i.test(text)) return "Ma túy, HIV/AIDS";
  if (/giao thông|an toàn đến trường|qua đường/i.test(text)) return "An toàn giao thông";
  if (/an toàn mạng|trên không gian mạng|trực tuyến.*lừa đảo|không một mình|bắt nạt mạng|an ninh mạng/i.test(text)) return "An toàn mạng";
  if (/bạo lực học đường|bắt nạt|phòng cháy|cứu nạn/i.test(text)) return "An toàn trường học";
  if (/pháp luật|pháp chế|phiên tòa|trợ giúp pháp lý/i.test(text)) return "Phổ biến pháp luật";
  return "";
}

function schoolSafetyNews(html, source, base) {
  const origin = new URL(base);
  const records = new Map();
  for (const chunk of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const values = attrs(chunk[1]);
    const title = (values.title || plain(chunk[2])).trim();
    const url = officialLink(values.href, origin, host => host === origin.hostname);
    const match = url?.pathname.match(linkPattern);
    if (!match || title.length < 20 || !awarenessTopic(title)) continue;
    const photo = attrs(chunk[2].match(/<img\b([^>]+)>/i)?.[1] || "").src;
    const image = officialLink(photo, origin, host => host.endsWith(".hcm.edu.vn") || host === "filethpt.hcm.shieldix.app");
    const near = html.slice(chunk.index + chunk[0].length, chunk.index + chunk[0].length + 650);
    const published = near.match(/class=["'][^"']*(?:qidate|qitime|\btime\b)[^"']*["'][^>]*>([^<]*)</i)?.[1];
    const previous = records.get(match[2]);
    const date = listedDate(published || "") || previous?.date || "";
    records.set(match[2], officialArticle(url, title, date, source, image && pictureUrl(image.href) || previous?.photo));
  }
  return [...records.values()].slice(0, 14);
}

function publicHealthEntries(html, source, base) {
  return fragments(html,"entry").flatMap(card => {
    const article = links(fragments(card,"entry__title")[0] || "")[0];
    const url = officialLink(article?.href, base, host => host === "hcdc.vn" || host === "www.hcdc.vn");
    if (!url || !/^\/[^/]+\.html$/i.test(url.pathname) || !article.title) return [];
    const imageAttrs = attrs(card.match(/<img\b([^>]+)>/i)?.[1] || "");
    const cover = officialLink(imageAttrs["data-src"] || imageAttrs.src, base, host => host === "hcdc.vn" || host === "www.hcdc.vn");
    const date = listedDate(plain(card.match(/\d{1,2}:\d{2}\s*-\s*\d{1,2}\/\d{1,2}\/\d{4}/)?.[0] || ""));
    return [officialArticle(url, article.title, date, source, cover?.href)];
  }).slice(0, 12);
}

function cultureEntries(html, source, base) {
  const found = new Map();
  for (const [,tag,body] of html.matchAll(/<a\b([^>]+)>([\s\S]*?)<\/a>/gi)) {
    const attributes = attrs(tag);
    const url = officialLink(attributes.href,base,host => host === "hochiminh.vn");
    const title = attributes.title || plain(body);
    if (!url || !/^\/[\w-]+\/[\w-]+(?:\.html|-\d+)$/.test(url.pathname) || title.length < 20 || title === "Xem chi tiết") continue;
    url.search = "";
    const img = attrs(body.match(/<img\b([^>]+)>/i)?.[1] || "");
    const image = publishedImageAddress(img["data-original"] || img["data-src"],base);
    const previous = found.get(url.href);
    found.set(url.href,officialArticle(url,title,previous?.date || "",source,image?.href || previous?.photo));
  }
  return [...found.values()].slice(0,15);
}

async function attachOfficialCovers(articles) {
  const limit = Math.min(6, articles.length);
  for (let start=0; start<limit; start+=3) {
    await Promise.all(articles.slice(start, Math.min(limit, start+3)).map(async article => {
      if (article.photo) return;
      try {
        const html = await memo("official:cover:" + article.href, () => fetchOfficialSource(article.href));
        const cover = extractPublishedPhoto(html, article.href);
        if (cover) {
          article.photo = cover.href;
          article.photoSource = article.href;
        }
      } catch {
        // Text-only source posts remain text-only.
      }
    }));
  }
  return articles;
}

function ministryUpdates(xml, source, base) {
  if (!/<(?:rss|channel)\b/i.test(xml)) throw new Error("Nguồn RSS không hợp lệ");
  const field = (row, name) => decode(row.match(new RegExp("<" + name + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + name + ">", "i"))?.[1] || "").trim();
  return [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].flatMap(([, row]) => {
    const title = plain(field(row,"title"));
    const url = officialLink(field(row,"link"), base, host => host === "vqa.moet.gov.vn");
    if (!url || !url.pathname.startsWith("/vi/news/") || !relevantEducation.test(title)) return [];
    const photo = links(field(row,"description"))[0]?.image || attrs(field(row,"description").match(/<img\b([^>]+)>/i)?.[1] || "").src;
    const image = officialLink(photo, base, host => host === "vqa.moet.gov.vn");
    return [officialArticle(url, title, listedDate(rssDate(field(row,"pubDate"))), source, image?.href)];
  });
}

function schoolSectionUpdates(html, source, base, sectionPrefix) {
  const origin = new URL(base);
  return [...fragments(html,"qi-cm-nb"), ...fragments(html,"qi-tlq-the")].flatMap(card => {
    const headline = card.match(/<h[1-4]\b[^>]*>([\s\S]*?)<\/h[1-4]>/i)?.[1] || "";
    const article = links(headline)[0];
    const url = officialLink(article?.href, origin, host => host === origin.hostname);
    if (!url || !url.pathname.startsWith(sectionPrefix) || !linkPattern.test(url.pathname) || !article.title) return [];
    const cover = links(card).find(link => link.image)?.image;
    const image = officialLink(cover, origin, host => host.endsWith(".hcm.edu.vn") || host === "filethpt.hcm.shieldix.app");
    return [officialArticle(url, article.title, listedDate(plain(card.match(/<time\b[^>]*>[\s\S]*?<\/time>/i)?.[0] || "")), source, image && pictureUrl(image.href))];
  }).slice(0, 14);
}

function cityDocuments(html, source, base) {
  return [...html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].flatMap(([, row]) => {
    const document = links(row).find(link => /\/vbct(?:mb)?\//i.test(link.href || ""));
    const url = officialLink(document?.href, base, host => host.endsWith(".hcm.edu.vn") || host === "hcm.edu.vn");
    if (!url || !document.title || /mầm non|nhà trẻ/i.test(document.title)) return [];
    const date = [...row.matchAll(/\b\d{1,2}\/\d{1,2}\/\d{4}(?:\s+\d{1,2}:\d{2})?/g)].at(-1)?.[0] || "";
    return [officialArticle(url, document.title, listedDate(date), source)];
  });
}

function youthUpdates(html, source, base) {
  const origin = new URL(base);
  const city = origin.hostname === "dtn01.myportal.vn";
  const posts = new Map();
  for (const match of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const [, tag, body] = match;
    const values = attrs(tag);
    const url = officialLink(values.href, origin, host => host === origin.hostname);
    if (!url || !(city ? /^\/tin-tuc\/[^/]+$/ : /^\/chi-tiet\/[\w-]+-\d+$/).test(url.pathname)) continue;
    const header = body.match(/<h[2-6]\b[^>]*>([\s\S]*?)<\/h[2-6]>/i)?.[1];
    const title = plain(header || values.title || body);
    if (!title || title.length > 235 || !relevantYouth.test(title)) continue;
    const photo = attrs(body.match(/<img\b([^>]+)>/i)?.[1] || "").src;
    const image = officialLink(photo, origin, host => host === origin.hostname || (city && host === "government.cdn.myaloha.com.vn"));
    const snippet = html.slice(match.index, match.index + match[0].length + 230);
    const date = listedDate(plain(snippet));
    const previous = posts.get(url.href);
    if (!previous || (image && !previous.photo)) posts.set(url.href, officialArticle(url, title, date || previous?.date || "", source, image?.href));
  }
  return [...posts.values()].slice(0, 12);
}

async function loadOfficialFeed(key) {
  const [id, mode] = key.split(":");
  const [source, url] = officialSources[id];
  const html = id === "city" ? await memo("official:city-home", () => fetchOfficialSource(url)) : await fetchOfficialSource(url);
  if (id === "ministry") return ministryUpdates(html, source, url);
  if (id === "schoolNews" || id === "schoolDocuments") {
    if (!/<(?:rss|channel)\b/i.test(html)) throw new Error("Nguồn RSS không hợp lệ");
    return parseFeed(html).map(article => ({...article, sourceName:source}));
  }
  if (id === "cityDocuments") return cityDocuments(html, source, url);
  if (id === "nguyenDu" || id === "namSaiGon") return schoolSectionUpdates(html, source, url, "/tin-video/");
  if (id === "namSaiGonYouth") return schoolSectionUpdates(html, source, url, "/doan-truong/");
  if (id === "truongChinhLaw") return schoolSectionUpdates(html, source, url, "/nam-hoc-2026-2027/");
  if (id === "schoolSafety") return schoolSafetyNews(html, source, url);
  if (id === "healthEducation") return publicHealthEntries(html, source, url);
  if (id === "culture") return cultureEntries(html, source, url);
  if (id === "youth" || id === "youthCity") return youthUpdates(html, source, url);
  const department = collectDepartment(html);
  const newsRows = [...(department["Tin tức"] || []), ...(department["Thông báo"] || [])];
  const rows = mode === "documents" ? department["Văn bản"] : mode === "invitations" ? department["Thư mời"] :
    mode === "awareness" ? [...newsRows, ...(department["Văn bản"] || [])] : newsRows;
  const articles = (rows || []).filter(article => {
    if (mode === "documents") return officialDocumentFields(article.title).documentType || /\/vbct(?:mb)?\//.test(article.href);
    if (mode === "awareness") return awarenessTopic(article.title);
    if (mode === "invitations") return relevantEducation.test(article.title);
    return relevantEducation.test(article.title);
  })
    .map(article => officialArticle(new URL(article.href), article.title, listedDate(article.date), source));
  return mode === "news" ? attachOfficialCovers(articles) : articles;
}

function seededOfficialData(key) {
  const seed = files["/official-updates.json"];
  return seed ? JSON.parse(seed[1]).feeds?.[key] : null;
}

function officialFeed(key) {
  const previous = officialUpdateCache.get(key);
  if (previous && previous.expires > Date.now()) return previous.promise;
  const promise = loadOfficialFeed(key).then(articles => {
    if (!articles.length && key !== "schoolDocuments") throw new Error("Nguồn không có bản tin phù hợp");
    return {articles, checkedAt:new Date().toISOString(), cached:false};
  }).catch(async () => {
    const last = await previous?.promise || seededOfficialData(key);
    return {articles:last?.articles || [], checkedAt:last?.checkedAt || null, cached:true};
  });
  officialUpdateCache.set(key, {promise, expires:Date.now() + officialUpdateInterval});
  return promise;
}

async function officialUpdateSection(section) {
  const keys = updateFeeds[section];
  const feeds = Object.fromEntries(await Promise.all(keys.map(async id => [id, await officialFeed(id)])));
  let articles = joinOfficialArticles([], Object.values(feeds).flatMap(feed => feed.articles));
  if (["awareness","legal","prevention"].includes(section)) {
    articles = articles.map(article => ({...article, topic:awarenessTopic(article.title) ||
      (article.sourceName === officialSources.healthEducation[0] ? "Ma túy, HIV/AIDS" :
        article.sourceName === officialSources.truongChinhLaw[0] ? "Phổ biến pháp luật" : "")}));
    articles = articles.filter(article => section === "legal" ? article.topic === "Phổ biến pháp luật" :
      section === "prevention" ? article.topic === "Ma túy, HIV/AIDS" : article.topic);
  }
  if (section === "admissions") articles = articles.filter(article => /lớp\s*10|tuyển sinh.*THPT|tuyển sinh.*phổ thông/i.test(article.title));
  const sources = keys.map(key => {
    const [name, href] = officialSources[key.split(":")[0]];
    return {name, href, checkedAt:feeds[key].checkedAt, cached:feeds[key].cached};
  });
  return {articles, sources, feeds};
}

function joinOfficialArticles(local, updates) {
  const records = new Map();
  for (const entry of [...updates, ...local]) {
    const previous = records.get(entry.href);
    records.set(entry.href, {...previous, ...entry, date:entry.date || previous?.date || "",
      photo:entry.photo || previous?.photo || "", sourceName:entry.sourceName || previous?.sourceName || schoolSourceName});
  }
  return [...records.values()].sort((a,b) => updateDateKey(b.date).localeCompare(updateDateKey(a.date)));
}

const schoolSourceName = "Trường THPT Phan Văn Hớn";
const verifiedSchoolContact = {
  name:schoolSourceName,
  address:"Khu tái định cư 38ha, phường Đông Hưng Thuận, Thành phố Hồ Chí Minh",
  addressSource:"https://ttbc-hcm.gov.vn/tp-hcm-chinh-thuc-thanh-lap-5-truong-thpt-cong-lap-moi-1021399.html",
  addressSourceName:"Trung tâm Báo chí TP.HCM",
  website:"https://thptphanvanhon.hcm.edu.vn/",
  contactPage:"https://thptphanvanhon.hcm.edu.vn/lienhe",
  schoolChannel:"https://thptphanvanhon.hcm.edu.vn/facebook-thpt-phan-van-hon/kenh-thong-tin-chinh-thuc-truong-thpt-phan-van-hon/ct/99811/578128",
};

async function loadVerifiedSchoolContact() {
  const contact = {...verifiedSchoolContact};
  try {
    const source = await fetchOfficialSource(contact.contactPage);
    const main = fragments(source, "#MainContent")[0] || "";
    const phone = main.match(/href=["']tel:(\+?[0-9 .()-]{7,24})["']/i)?.[1];
    const email = main.match(/href=["']mailto:([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})["']/i)?.[1];
    if (phone) contact.phone = phone;
    if (email) contact.email = email;
    contact.checkedAt = new Date().toISOString();
  } catch {
    // The verified address and channels remain available when the contact page is down.
  }
  return contact;
}

function officialDocumentFields(title) {
  const types = ["Công văn", "Thông tư", "Nghị định", "Quyết định", "Kế hoạch", "Thông báo", "Hướng dẫn", "Chỉ thị", "Nghị quyết"];
  const type = types.find(label => title.toLowerCase().startsWith(label.toLowerCase())) || "";
  const number = title.match(/\b\d{1,8}(?:\/\d{4})?\/[\p{L}Đ-]{2,35}/u)?.[0] || "";
  return {documentType:type, documentNumber:number};
}

function publicArticleAddress(value) {
  const url = officialLink(value, school, host => host === "hcm.edu.vn" || host.endsWith(".hcm.edu.vn") ||
    ["vqa.moet.gov.vn","doanthanhnien.vn","dtn01.myportal.vn","hcdc.vn","www.hcdc.vn","hochiminh.vn"].includes(host));
  if (!url || url.search) return null;
  if (url.hostname === "hcm.edu.vn" || url.hostname.endsWith(".hcm.edu.vn")) return linkPattern.test(url.pathname) ? url : null;
  if (url.hostname === "vqa.moet.gov.vn") return /^\/vi\/news\/[\w/-]+\.html$/.test(url.pathname) ? url : null;
  if (url.hostname === "doanthanhnien.vn") return /^\/chi-tiet\/[\w-]+-\d+$/.test(url.pathname) ? url : null;
  if (url.hostname === "dtn01.myportal.vn") return /^\/tin-tuc\/[\w-]+$/.test(url.pathname) ? url : null;
  if (url.hostname === "hochiminh.vn") return /^\/[\w-]+\/[\w-]+(?:\.html|-\d+)$/.test(url.pathname) ? url : null;
  return /^\/[^/]+\.html$/.test(url.pathname) ? url : null;
}

function publishedImageAddress(value, article) {
  const image = officialLink(value, article, host => host === "hcm.edu.vn" || host.endsWith(".hcm.edu.vn") ||
    ["filethpt.hcm.shieldix.app","vqa.moet.gov.vn","doanthanhnien.vn","dtn01.myportal.vn","government.cdn.myaloha.com.vn","hcdc.vn","www.hcdc.vn","i.ytimg.com","cdn.tienphong.vn","hochiminh.vn"].includes(host));
  if (!image || !/\.(?:png|jpe?g|webp|gif|avif)(?:$|\/)/i.test(image.pathname) || /(?:^|[\/_-])logo|\/icons?\/|favicon/i.test(image.pathname)) return null;
  if (image.hostname === "i.ytimg.com" && !/^\/vi\/[A-Za-z0-9_-]{11}\/hqdefault\.jpg$/.test(image.pathname)) return null;
  return image;
}

function extractPublishedPhoto(html, article) {
  const primary = [...fragments(html,"figure-img"), ...fragments(html,"qicontentdetail"), ...fragments(html,"entry-content")].join("");
  const photos = [...primary.matchAll(/<img\b([^>]+)>/gi)].map(([,tag]) => {
    const attributes = attrs(tag);
    return attributes["data-src"] || attributes.src;
  });
  for (const [,tag] of html.matchAll(/<img\b([^>]+)>/gi)) {
    const attributes = attrs(tag);
    if (attributes.class?.split(/\s+/).includes("cms-photo")) photos.push(attributes["data-src"] || attributes.src);
  }
  for (const value of [...photos, meta(html,"og:image")]) {
    const url = publishedImageAddress(value, article);
    if (url) return url;
  }
  for (const [,tag] of html.matchAll(/<iframe\b([^>]+)>/gi)) {
    const embed = officialLink(attrs(tag).src, article, host => ["youtube.com","www.youtube.com","www.youtube-nocookie.com"].includes(host));
    const id = embed?.pathname.match(/^\/embed\/([A-Za-z0-9_-]{11})$/)?.[1];
    if (id) return new URL("https://i.ytimg.com/vi/" + id + "/hqdefault.jpg");
  }
  return null;
}

const publishedPhotoCache = new Map();

async function fetchPublishedImage(address) {
  let url = new URL(address);
  if (url.hostname === "filethpt.hcm.shieldix.app") {
    url.searchParams.set("w","800");
    url.searchParams.set("format","jpg");
  }
  const signal = AbortSignal.timeout(7000);
  for (let hop=0; hop<3; hop++) {
    const response = await fetch(url, {redirect:"manual", signal, headers:{accept:"image/*"}});
    if ([301,302,303,307,308].includes(response.status)) {
      const next = publishedImageAddress(response.headers.get("location"), url);
      await response.body?.cancel();
      if (!next) throw new Error("Ảnh nguồn chuyển hướng không hợp lệ");
      url = next;
      continue;
    }
    if (!response.ok || !response.body) throw new Error("Ảnh nguồn chưa truy cập được");
    const reader = response.body.getReader();
    const chunks = [];
    let length = 0;
    try {
      for (;;) {
        const {done,value} = await reader.read();
        if (done) break;
        length += value.byteLength;
        if (length > 5_000_000) {
          await reader.cancel();
          throw new Error("Ảnh vượt dung lượng");
        }
        chunks.push(value);
      }
    } finally { reader.releaseLock(); }
    const bytes = new Uint8Array(length);
    let offset=0;
    for (const chunk of chunks) { bytes.set(chunk,offset); offset+=chunk.byteLength; }
    const jpg = bytes[0] === 255 && bytes[1] === 216;
    const png = bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71;
    const gif = new TextDecoder().decode(bytes.slice(0,4)) === "GIF8";
    const webp = new TextDecoder().decode(bytes.slice(0,4)) === "RIFF" && new TextDecoder().decode(bytes.slice(8,12)) === "WEBP";
    const avif = new TextDecoder().decode(bytes.slice(4,8)) === "ftyp" && ["avif","avis"].includes(new TextDecoder().decode(bytes.slice(8,12)));
    if (!jpg && !png && !gif && !webp && !avif) throw new Error("Nguồn chưa trả ảnh hợp lệ");
    return {bytes, type:jpg ? "image/jpeg" : png ? "image/png" : gif ? "image/gif" : avif ? "image/avif" : "image/webp", source:url.href};
  }
  throw new Error("Ảnh nguồn chuyển hướng quá nhiều lần");
}

async function publishedPhoto(article) {
  const saved = publishedPhotoCache.get(article.href);
  if (saved && saved.expires > Date.now()) return saved.promise;
  const promise = (async () => {
    const markup = await memo("official:photo-page:" + article.href, () => fetchOfficialSource(article.href));
    const image = extractPublishedPhoto(markup,article);
    if (!image) return null;
    const result = await fetchPublishedImage(image);
    const entry = publishedPhotoCache.get(article.href);
    if (entry) entry.size = result.bytes.byteLength;
    let total = [...publishedPhotoCache.values()].reduce((bytes,item) => bytes + (item.size || 0),0);
    for (const [key,item] of publishedPhotoCache) {
      if (total <= 24_000_000) break;
      if (key === article.href || !item.size) continue;
      total -= item.size;
      publishedPhotoCache.delete(key);
    }
    return result;
  })().catch(() => saved?.promise || null);
  if (publishedPhotoCache.size >= 40) publishedPhotoCache.delete(publishedPhotoCache.keys().next().value);
  publishedPhotoCache.set(article.href,{expires:Date.now()+officialUpdateInterval,promise});
  return promise;
}
