"use strict";

const official = "https://thptphanvanhon.hcm.edu.vn";
const categories = {
  home: ["Trang chủ", "Home"],
  allSchool: ["Tin mới của trường", "Latest school news"],
  archive: ["Thông báo tổng hợp", "Announcement archive"],
  invitations: ["Thư mời", "Invitations"],
  allDocuments: ["Văn bản điều hành", "Official documents"],
  photoLibrary: ["Thư viện ảnh", "Photo library"],
  unitOrganization: ["Cơ cấu tổ chức của đơn vị", "School organization"],
  weekly: ["Danh sách lịch công tác tuần", "Weekly schedule"],
  locationMap: ["Bản đồ vị trí", "Location map"],
  disclosures: ["Công khai cơ sở giáo dục", "Education institution disclosures"],
  publicReports: ["Thông tin ba công khai", "Public disclosures"],
  publicServices: ["Dịch vụ công – Thủ tục hành chính", "Public service lookup"],
  qa: ["Hỏi đáp", "Questions and answers"],
  qaPost: ["Đặt câu hỏi", "Ask a question"],
  feeds: ["RSS", "RSS feeds"],
  tv: ["Truyền hình giáo dục", "Education videos"],
  about: ["Giới thiệu", "About"],
  founding: ["Thành lập trường", "School history"],
  leadership: ["Ban Giám Hiệu", "School leadership"],
  organization: ["Cơ cấu tổ chức", "Organization"],
  strategy: ["Chiến lược phát triển", "Development strategy"],
  yearbook: ["Kỷ yếu THPT Phan Văn Hớn", "School yearbook"],
  news: ["Tin tức sự kiện", "News and events"],
  notices: ["Thông báo", "Announcements"],
  training: ["Tập huấn chuyên môn", "Teacher training"],
  health: ["Y tế", "School health"],
  admissions: ["Tuyển sinh lớp 10", "Grade 10 admissions"],
  cityAdmissions: ["Cổng thông tin tuyển sinh lớp 10 và công tác tổ chức thi của TP Hồ Chí Minh", "City admissions portal"],
  documents: ["Văn bản", "Documents"],
  calendar: ["Lịch công tác", "School calendar"],
  monthly: ["Lịch hoạt động tháng", "Monthly activities"],
  publicHours: ["Lịch tiếp công dân", "Public reception hours"],
  professional: ["Hoạt động chuyên môn", "Teaching and learning"],
  guidelines: ["Văn bản hướng dẫn", "Guidance documents"],
  video: ["Tin video", "Videos"],
  unions: ["Hoạt động đoàn thể", "Student and staff activities"],
  procedure: ["Thủ tục hành chính", "Administrative procedures"],
  culture: ["Không gian văn hóa Hồ Chí Minh", "Hồ Chí Minh cultural space"],
  grades: ["Tra cứu điểm", "Grade lookup"],
  schedule: ["Thời khóa biểu", "Timetable"],
  resources: ["Tài nguyên", "Resources"],
  facebook: ["Facebook THPT Phan Văn Hớn", "School Facebook"],
  legal: ["Công tác pháp chế", "Legal affairs"],
  prevention: ["Phòng chống ma túy, HIV/AIDS", "Drug and HIV/AIDS prevention"],
  awareness: ["Tuyên truyền học đường", "School awareness"],
  library: ["Thư viện số", "Digital library"],
  contact: ["Liên hệ", "Contact"],
};

const children = {
  about: ["founding", "leadership", "organization", "strategy", "yearbook"],
  notices: ["training", "health"],
  admissions: ["cityAdmissions"],
  calendar: ["monthly", "publicHours"],
  professional: ["guidelines"],
};

const sidebarOrder = ["about", "notices", "admissions", "calendar", "video", "procedure", "culture", "grades", "facebook", "awareness", "legal", "prevention"];
const sources = {
  archive:"/thongbao", invitations:"/thumoi", allDocuments:"/van-ban/vbplus/0/0/0/0", photoLibrary:"/Thuvienanh",
  unitOrganization:"/cocautochuc", weekly:"/DSLichCongTacTuan", locationMap:"/bando", disclosures:"/CongKhaiCoSoGiaoDuc",
  publicReports:"/bacongkhai", publicServices:"/Thutuchanhchinh", qa:"/Hoidap", qaPost:"/HoiDaPost.aspx", feeds:"/rss", tv:"/videocate",
  about: "/gioi-thieu/c/99749", founding: "/thanh-lap-truong/c/99762", leadership: "/ban-giam-hieu/c/99805",
  organization: "/co-cau-to-chuc/c/99763", strategy: "/chien-luoc-phat-trien/c/99806", yearbook: "/ky-yeu-thpt-phan-van-hon/c/99807",
  allSchool: "/rsskhoitruong.aspx?kt=1", news: "/tin-tuc-su-kien/c/99750", notices: "/thong-bao/c/99765", training: "/tap-huan-chuyen-mon/c/99783",
  health: "/y-te/c/100673", admissions: "/tuyen-sinh-lop-10/c/99766", cityAdmissions: "https://ts10.hcm.edu.vn/",
  documents: "/van-ban/vbplus/99751/0/0/0", calendar: "/lich-cong-tac/c/99753", monthly: "/lich-hoat-dong-thang/c/99964",
  publicHours: "/lich-tiep-cong-dan/c/100309", professional: "/hoat-dong-chuyen-mon/c/99754", guidelines: "/van-ban-huong-dan/c/99782",
  video: "/tin-video/c/99752", unions: "/hoat-dong-doan-the/c/99755", procedure: "/thu-tuc-hanh-chinh/c/99808",
  culture: "/khong-gian-van-hoa-ho-chi-minh/c/99809", grades: "/tra-cuu-diem/c/99810", schedule: "/thoi-khoa-bieu/c/99756",
  resources: "/tai-nguyen/c/99757", facebook: "/facebook-thpt-phan-van-hon/c/99811", legal: "/cong-tac-phap-che/c/99812",
  prevention: "/phong-chong-ma-tuy-hiv-aids/c/99813", awareness:"/tuyen-truyen-hoc-duong", library:"/thu-vien-so/", contact: "/lienhe",
};

const $ = (id) => document.getElementById(id);
const menuDialog = $("menu-dialog");
const articlePage = $("article-page");
const cacheKey = "school-portal-live-v3";
const articleIndex = new Map();
const refreshInterval = 180_000;
const departmentLabels = {
  "Thông báo":"Announcements", "Thư mời":"Invitations", "Văn bản":"Documents", "Tin tức":"News", "Nhắc việc":"Reminders",
};
const linkedServices = [
  ["/thongbao","Thông báo tổng hợp","Announcement archive"],
  ["/thumoi","Thư mời","Invitations"],
  ["/van-ban/vbplus/0/0/0/0","Văn bản điều hành","Official documents"],
  ["/rss","Kênh tin RSS","RSS feeds"],
  ["/Thuvienanh","Thư viện ảnh","Photo library"],
  ["/cocautochuc","Cơ cấu tổ chức của đơn vị","School organization"],
  ["/DSLichCongTacTuan","Lịch công tác tuần","Weekly schedule"],
  ["/Hoidap","Hỏi đáp","Questions and answers"],
  ["/bando","Bản đồ vị trí","Location map"],
  ["/Thutuchanhchinh","Tra cứu thủ tục hành chính","Public service lookup"],
  ["/CongKhaiCoSoGiaoDuc","Công khai cơ sở giáo dục","Education institution disclosures"],
  ["/bacongkhai","Thông tin ba công khai","Public disclosures"],
  ["/sodo","Sơ đồ website","Site map"],
];
const categoryNotes = {
  grades:["Trang Tra cứu điểm của trường hiện chỉ hiển thị tiêu đề chuyên mục.", "The school's grade lookup page currently displays only the section heading."],
  schedule:["Trang Thời khóa biểu của trường hiện chỉ hiển thị tiêu đề chuyên mục.", "The school's timetable page currently displays only the section heading."],
  cityAdmissions:["Cổng tuyển sinh lớp 10 và công tác tổ chức thi của TP.HCM.", "The official Ho Chi Minh City grade 10 admissions and examinations portal."],
  admissions:["Chuyên mục tuyển sinh của trường dẫn tới cổng tuyển sinh lớp 10 TP.HCM.", "The school links to the official city grade 10 admissions portal."],
  contact:["Trang gốc hiện chưa cập nhật thông tin liên hệ.", "The original website has not published contact information in this section."],
};
const labels = {
  menu:["Tất cả chuyên mục", "All sections"], categories:["Danh mục", "Sections"],
  focus:["Tiêu điểm", "In focus"], quick:["Tiện ích", "Quick links"],
  department:["Tin từ Sở GD&ĐT", "Education department news"], latest:["Tin mới của trường", "Latest school news"],
  viewAll:["Xem tất cả", "View all"], source:["Xem nguồn", "View source"], sitemap:["Sơ đồ chuyên mục", "Site map"],
  search:["Từ khóa tìm kiếm", "Search articles"], find:["Tìm nhanh chuyên mục…", "Find a section…"],
  welcome:["Chào mừng bạn đến với website Trường THPT Phan Văn Hớn", "Welcome to Phan Văn Hớn High School"],
  noResults:["Không tìm thấy bài phù hợp. Thử từ khóa khác.", "No matching articles. Try a different term."],
  noArticles:["Nguồn trường chưa có bài công khai trong mục này.", "The source has no publicly listed articles in this section."],
  seeOriginal:["Đọc toàn văn tại nguồn", "Read the original article"],
  noSection:["Không có chuyên mục phù hợp.", "No matching sections."],
  loading:["Đang tải từ nguồn chính thức…", "Loading from the official source…"],
  failed:["Nguồn hiện chưa phản hồi. Bạn có thể mở trực tiếp trang gốc.", "The source is unavailable. Open the original site to continue."],
  attachments:["Tệp đính kèm từ nguồn", "Original attachments"],
  refresh:["Làm mới tin", "Refresh news"],
  noImage:["Tin chưa có ảnh công khai", "No public cover image"],
};

const idToCategory = new Map(Object.entries(sources).flatMap(([key, href]) => {
  const section = href.match(/\/c\/(\d+)$/)?.[1];
  return section ? [[section,key]] : [];
}));
let slide = 0;
let category = "home";
let textSize = 100;
let lang = "vi";
let query = "";
let department = "Thông báo";
let live = null;
let articles = [];
let featured = [];
let listing = [];
let listingPhase = "loading";
let listingCached = false;
let listingFind = "";
let listingOrder = "new";
let listingType = "";
let listingService = null;
let listingView = null;
let listingFiltered = false;
let listingSources = [];
let listingCheckedAt = null;
let listingLimit = 12;
let serviceQuery = new URLSearchParams();
let listingToken = 0;
let syncing = false;
let swipeStart;
let suppressHeroClick = 0;
let articleToken = 0;
let articleTextSize = 100;
const documentPreviews = new Set();

function text(values) {
  return values[lang === "en" ? 1 : 0];
}

function fold(value) {
  return value.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").replaceAll("đ", "d");
}

function node(tag, className, content) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (content) element.textContent = content;
  return element;
}

function button(className, content) {
  const element = node("button", className, content);
  element.type = "button";
  return element;
}

function categoryButton(id, className = "", label = text(categories[id])) {
  const element = button(className, label);
  element.dataset.category = id;
  return element;
}

function sourceLink(url, label, className) {
  const element = node("a", className, label);
  element.href = new URL(url, official).href;
  element.target = "_blank";
  element.rel = "noopener";
  return element;
}

function portalLink(path, label, className = "") {
  const link = node("a", className, label);
  link.href = path;
  return link;
}

function portalArticleUrl(value) {
  const url = new URL(value, official);
  return url.origin === official && /\/(?:ct|ctfull|vbct|vbctmb)\/\d+\/\d+\/?$/.test(url.pathname)
    ? window.location.origin + url.pathname + url.search : url.href;
}

function portalQrImage(url) {
  if (typeof qrcode !== "function") return "";
  const code = qrcode(0, "M");
  code.addData(url);
  code.make();
  const cell = 6, margin = 4, count = code.getModuleCount();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = (count + margin * 2) * cell;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#092e4c";
  for (let row = 0; row < count; row++) for (let col = 0; col < count; col++) {
    if (code.isDark(row, col)) ctx.fillRect((col + margin) * cell, (row + margin) * cell, cell, cell);
  }
  return canvas.toDataURL("image/png");
}

function setPhoto(element, photo) {
  element.hidden = !photo;
  if (!photo) {
    element.removeAttribute("src");
    return;
  }
  element.referrerPolicy = "no-referrer";
  element.onerror = () => { element.hidden = true; };
  element.src = photo;
}

function setArticlePhoto(element, article) {
  element.hidden = false;
  element.referrerPolicy = "no-referrer";
  element.onerror = () => { element.hidden = true; };
  element.src = "/api/source-photo?" + new URLSearchParams({article:article.href});
  element.dataset.articleSource = article.href;
}

function renderSidebar() {
  $("sidebar").replaceChildren(...sidebarOrder.map((id) => {
    if (!children[id]) return categoryButton(id, "sidebar-link");
    const group = node("details", "sidebar-group");
    group.dataset.group = id;
    const links = node("div", "sidebar-children");
    if (id !== "about") links.append(categoryLink(id, "", text(labels.viewAll)));
    links.append(...children[id].map(child => child === "cityAdmissions" ? sourceLink(sources[child], text(categories[child])) : categoryLink(child)));
    const summary = node("summary", "", text(categories[id]));
    summary.setAttribute("aria-controls","sidebar-children-" + id);
    links.id = "sidebar-children-" + id;
    group.addEventListener("toggle", () => summary.setAttribute("aria-expanded",String(group.open)));
    group.addEventListener("pointerenter", event => {
      if (event.pointerType !== "mouse") return;
      for (const sibling of $("sidebar").querySelectorAll("details[open]")) sibling.open = sibling === group;
      group.open = true;
    });
    group.addEventListener("pointerleave", event => {
      if (event.pointerType === "mouse" && !group.contains(document.activeElement)) group.open = false;
    });
    group.addEventListener("focusout", event => {
      if (!group.contains(event.relatedTarget) && !group.matches(":hover")) group.open = false;
    });
    group.addEventListener("keydown", event => {
      if (event.key !== "Escape" || !group.open) return;
      event.preventDefault();
      group.open = false;
      summary.focus();
    });
    group.append(summary, links);
    return group;
  }));
  const founding = node("a", "", text(categories.founding));
  founding.href = sources.founding;
  founding.dataset.category = "founding";
  $("about-menu").replaceChildren(founding);
}

const operations = [
  ["Cơ sở dữ liệu ngành GD&ĐT", "https://csdl.hcm.edu.vn", "https://filethpt.hcm.shieldix.app/UploadImages/Advertising/cosodulieunganh2.jpg?w=800"],
  ["Hệ thống quản lý thư viện trường học", "https://quantri.thuvien.edu.vn/authen/login", "https://filethpt.hcm.shieldix.app/UploadImages/Advertising/vlib.png?w=800"],
];
const serviceTiles = [
  ["Cơ cấu tổ chức", "/cocautochuc", "▥"],
  ["Lịch công tác", "/lichcongtac", "▦"],
  ["Lịch công tác cán bộ", "/DSLichCongTacTuan", "▦"],
  ["Quản trị hệ thống", "https://media.hcm.edu.vn", "⚙"],
  ["Hỏi đáp", "/Hoidap", "☷"],
];
let portalMap;

function panel(title, categoryId) {
  const section = node("section", "panel home-widget");
  const header = node("h2", "panel-heading");
  if (categoryId) header.append(categoryButton(categoryId, "module-title", title));
  else header.textContent = title;
  section.append(header);
  return section;
}

function widgetArticle(article, useImage) {
  const entry = storyButton(article, "widget-story");
  if (useImage && article.photo) {
    const image = node("img", "");
    image.alt = "";
    image.loading = "lazy";
    setArticlePhoto(image, article);
    entry.append(image);
  }
  const summary = node("div", "widget-copy");
  summary.append(node("strong", "", article.title));
  if (article.date) summary.append(node("time", "date", article.date));
  entry.append(summary);
  return entry;
}

function categoryWidget(id, sections, limit, withPhoto = true) {
  const section = panel(text(categories[id]), id);
  const entries = articles.filter((row) => sections.includes(row.section)).slice(0,limit);
  section.append(...(entries.length ? entries.map((article) => widgetArticle(article, withPhoto)) : [
    node("p", "empty", text(live ? labels.noArticles : labels.loading)),
  ]));
  return section;
}

function renderHomepageModules() {
  const widgets = live?.widgets || {};
  const qrPanel = panel("Mã QR truy cập web");
  const homepageQr = portalQrImage(location.origin + "/");
  if (homepageQr) {
    const link = portalLink("/", "", "qr-link");
    const image = node("img", "");
    image.alt = "Mã QR mở trang chủ website này";
    image.src = homepageQr;
    image.dataset.destination = location.origin + "/";
    link.append(image);
    qrPanel.append(link);
  } else {
    qrPanel.append(portalLink("/", "Mở cổng thông tin trường", "news-row"));
  }
  $("left-modules").replaceChildren(
    categoryWidget("yearbook", ["99807"], 1),
    categoryWidget("procedure", ["99808"], 2),
    categoryWidget("facebook", ["99811"], 1),
    qrPanel,
  );
  $("middle-modules").replaceChildren(
    categoryWidget("calendar", ["99753","99964","100309"], 4),
    categoryWidget("professional", ["99754","99782"], 2),
  );
  const counts = panel("Thống kê truy cập");
  const list = node("dl", "visit-stats");
  list.id = "live-visit-stats";
  renderVisitStatsInto(list);
  counts.append(list);
  counts.append(node("p", "date", "Cập nhật theo lượt truy cập thực tế."));
  const software = panel("Phần mềm tác nghiệp");
  const softwareItems = node("div", "software-items");
  for (const [title, href, url] of operations) {
    const link = sourceLink(href, "", "software-link");
    const image = node("img", "");
    image.alt = title;
    image.loading = "lazy";
    setPhoto(image, url);
    link.append(image);
    softwareItems.append(link);
  }
  software.append(softwareItems);
  const tools = node("section", "panel home-widget service-links");
  tools.setAttribute("aria-label","Chức năng của đơn vị");
  for (const [label, path, glyph] of serviceTiles) {
    const link = browseItem({path,title:label});
    link.className = "service-link";
    const icon = node("span", "service-icon", glyph);
    icon.setAttribute("aria-hidden","true");
    link.append(icon);
    tools.append(link);
  }
  const most = panel("Đọc nhiều nhất");
  const entries = (widgets.mostRead || []).map((record, index) => {
    const row = articleIndex.get(record.id) || recordArticles([record])[0];
    const item = widgetArticle(row, false);
    const rank = node("span","popularity-rank",String(index + 1));
    rank.setAttribute("aria-label","Hạng " + (index + 1));
    item.append(rank);
    return item;
  });
  if (entries.length) most.append(...entries);
  else most.append(categoryButton("allSchool", "news-row", "Xem các bản tin của trường"));
  $("right-modules").replaceChildren(categoryWidget("health", ["100673"], 1),counts,software,tools,most);
}

function browseItem(record) {
  const url = new URL(record.path, official);
  if (url.origin === official) {
    if (url.pathname === "/") return categoryButton("home","",record.title);
    if (url.pathname.toLowerCase() === "/lichcongtac") return categoryButton("calendar","",record.title);
    if (url.pathname.toLowerCase() === "/timkiem") {
      const link = node("a","menu-source",record.title);
      link.href = "/Timkiem?key=";
      return link;
    }
    const categoryId = Object.keys(sources).find((key) => new URL(sources[key], official).href === url.href);
    if (categoryId) return categoryButton(categoryId,"",record.title);
    const known = linkedServices.find(([path]) => path === url.pathname || path === url.pathname + "/0");
    if (known) return portalLink(known[0], record.title, "menu-source");
    if (/\/(?:ct|ctfull|vbct|vbctmb)\/\d+\/\d+\/?$/.test(url.pathname)) return portalLink(url.pathname, record.title, "menu-source");
  }
  return sourceLink(record.path, record.title, "menu-source");
}

function renderPortalMap(value) {
  const target = $("menu-sitemap");
  if (!portalMap) return false;
  const term = fold(value);
  const groups = portalMap.groups.flatMap((group) => {
    const matches = group.items.filter(item => fold(item.title + " " + (item.parent || "")).includes(term));
    if (!matches.length) return [];
    const section = node("section", "sitemap-group");
    const grid = node("div", "menu-items");
    grid.append(...matches.map(browseItem));
    section.append(node("h3", "", group.title), grid);
    return [section];
  });
  const portalLinks = ["library","awareness"].filter(id => fold(text(categories[id])).includes(term));
  if (portalLinks.length) {
    const section=node("section","sitemap-group");
    const grid=node("div","menu-items");
    grid.append(...portalLinks.map(id => categoryLink(id)));
    section.append(node("h3","",lang==="en" ? "Learning resources" : "Tài nguyên học tập"),grid);
    groups.push(section);
  }
  target.replaceChildren(...(groups.length ? groups : [node("p", "empty", text(labels.noSection))]));
  return true;
}


function storyButton(article, className) {
  const element = button(className);
  element.dataset.article = article.id;
  return element;
}

function categoryTitle(article) {
  return text(categories[idToCategory.get(article.section) || "news"]);
}

function showSlide(index) {
  if (!featured.length) {
    $("hero-title").textContent = text(live ? labels.noArticles : labels.loading);
    $("hero-category").textContent = "Tin nhà trường";
    $("hero-story").disabled = true;
    $("previous").disabled = true;
    $("next").disabled = true;
    return;
  }
  const previousId = $("hero-story").dataset.article;
  const direction = index < slide ? -1 : 1;
  const destination = $("hero-photo");
  const previousPhoto = destination.getAttribute("src");
  slide = (index + featured.length) % featured.length;
  const article = featured[slide];
  destination.getAnimations().forEach(animation=>animation.cancel());
  $("hero-story").querySelector(".hero-outgoing")?.remove();
  if (previousId && previousId !== article.id && previousPhoto && article.photo &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const leaving = node("img","hero-outgoing");
    leaving.alt = "";
    leaving.setAttribute("aria-hidden","true");
    setPhoto(leaving,previousPhoto);
    destination.before(leaving);
    const timing = {duration:1000,easing:"cubic-bezier(.22,.61,.36,1)"};
    leaving.animate([{transform:"translateX(0)"},{transform:"translateX("+(-direction*100)+"%)"}],timing)
      .finished.then(()=>leaving.remove(),()=>leaving.remove());
    destination.animate([{transform:"translateX("+(direction*100)+"%)"},{transform:"translateX(0)"}],timing);
  }
  setArticlePhoto(destination, article);
  $("hero-category").textContent = categoryTitle(article);
  $("hero-title").textContent = article.title;
  $("hero-story").dataset.article = article.id;
  $("hero-story").disabled = false;
  $("previous").disabled = featured.length < 2;
  $("next").disabled = featured.length < 2;
  $("hero-story").setAttribute("aria-label", article.title);
  [...$("slide-dots").children].forEach((dot, position) => {
    dot.setAttribute("aria-current", String(position === slide));
  });
}

const siteStatsVisitorKey = "pvh_visitor_id";
const siteStatsTabsKey = "pvh_open_tabs";
const siteStatsTabId =
  (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : String(Date.now()) + "-" + Math.random().toString(16).slice(2));
let liveSiteStats = null;

function getSiteVisitorId() {
  try {
    let existing = localStorage.getItem(siteStatsVisitorKey);
    if (existing && /^[A-Za-z0-9_-]{16,64}$/.test(existing)) return existing;
    const created = globalThis.crypto?.randomUUID
      ? globalThis.crypto.randomUUID()
      : "v-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 14) + Math.random().toString(36).slice(2, 10);
    localStorage.setItem(siteStatsVisitorKey, created);
    return created;
  } catch {
    return siteStatsTabId;
  }
}

function readOpenSiteTabs() {
  const now = Date.now();
  try {
    const raw = JSON.parse(localStorage.getItem(siteStatsTabsKey) || "{}");
    const active = {};
    for (const [id, ts] of Object.entries(raw)) {
      if (typeof ts === "number" && now - ts < 90000) active[id] = ts;
    }
    return active;
  } catch {
    return {};
  }
}

function touchOpenSiteTab() {
  try {
    const active = readOpenSiteTabs();
    active[siteStatsTabId] = Date.now();
    localStorage.setItem(siteStatsTabsKey, JSON.stringify(active));
  } catch {}
}

function leaveOpenSiteTab() {
  let remaining = 0;
  try {
    const active = readOpenSiteTabs();
    delete active[siteStatsTabId];
    remaining = Object.keys(active).length;
    localStorage.setItem(siteStatsTabsKey, JSON.stringify(active));
  } catch {}
  if (remaining === 0 && navigator.sendBeacon) {
    const url = "/api/v1/public/site-stats/leave?visitorId=" + encodeURIComponent(getSiteVisitorId());
    navigator.sendBeacon(url);
  }
}

function formatSiteStatValue(value) {
  return new Intl.NumberFormat("en-US").format(Number(value) || 0);
}

function buildLiveStatsRows(stats) {
  if (!stats) {
    return [
      { label: "Tổng lượt truy cập", value: "…" },
      { label: "Đang online", value: "…" },
      { label: "Hôm nay", value: "…" },
      { label: "Hôm qua", value: "…" },
      { label: "Tuần này", value: "…" },
      { label: "Tuần trước", value: "…" },
      { label: "Tháng này", value: "…" },
      { label: "Tháng trước", value: "…" },
    ];
  }
  return [
    { label: "Tổng lượt truy cập", value: formatSiteStatValue(stats.totalVisits) },
    { label: "Đang online", value: formatSiteStatValue(stats.activeVisitors ?? 0) },
    { label: "Hôm nay", value: formatSiteStatValue(stats.todayVisits) },
    { label: "Hôm qua", value: formatSiteStatValue(stats.yesterdayVisits) },
    { label: "Tuần này", value: formatSiteStatValue(stats.thisWeekVisits) },
    { label: "Tuần trước", value: formatSiteStatValue(stats.lastWeekVisits) },
    { label: "Tháng này", value: formatSiteStatValue(stats.thisMonthVisits) },
    { label: "Tháng trước", value: formatSiteStatValue(stats.lastMonthVisits) },
  ];
}

function renderVisitStatsInto(listEl) {
  if (!listEl) return;
  const rows = [];
  for (const { label, value } of buildLiveStatsRows(liveSiteStats)) {
    const row = node("div", "");
    row.append(node("dt", "", label), node("dd", "", value));
    rows.push(row);
  }
  listEl.replaceChildren(...rows);
}

async function syncLiveSiteStats() {
  touchOpenSiteTab();
  const visitorId = getSiteVisitorId();
  try {
    const res = await fetch("/api/v1/public/site-stats/hit?visitorId=" + encodeURIComponent(visitorId), {
      method: "POST",
      headers: { "X-Visitor-Id": visitorId, Accept: "application/json" },
      credentials: "same-origin",
    });
    if (res.ok) {
      const payload = await res.json();
      if (payload?.data) {
        liveSiteStats = payload.data;
        renderVisitStatsInto(document.getElementById("live-visit-stats"));
        return;
      }
    }
  } catch {}
  try {
    const res = await fetch("/api/v1/public/site-stats", {
      headers: { Accept: "application/json" },
      credentials: "same-origin",
    });
    if (res.ok) {
      const payload = await res.json();
      if (payload?.data) {
        liveSiteStats = payload.data;
        renderVisitStatsInto(document.getElementById("live-visit-stats"));
      }
    }
  } catch {}
}

function renderHome() {
  $("slide-dots").replaceChildren(...featured.map((article, index) => {
    const dot = button("");
    dot.setAttribute("aria-label", article.title);
    dot.addEventListener("click", () => showSlide(index));
    return dot;
  }));
  showSlide(slide);
  $("featured").replaceChildren(...featured.map((article) => {
    const card = storyButton(article, "story-card");
    const picture = node("div", "story-picture");
    const image = node("img", "");
    image.alt = "";
    setArticlePhoto(image, article);
    picture.append(node("small", "", text(labels.noImage)), image);
    card.append(picture, node("span", "", article.title));
    return card;
  }));
  const focusSource = live?.widgets?.focus?.length
    ? live.widgets.focus.map((row) => articleIndex.get(row.id) || recordArticles([row])[0]) : articles.slice(0,8);
  const focus = focusSource.map((article) => {
    const entry = storyButton(article, "focus-item");
    entry.append(node("strong", "", article.title));
    if (article.date) entry.append(node("time", "date", article.date));
    return entry;
  });
  $("focus-news").replaceChildren(...(focus.length ? focus : [node("p", "empty", text(live ? labels.noArticles : labels.loading))]));
  const latest = articles.slice(3, 8).map(articleRow);
  $("latest-news").replaceChildren(...(latest.length ? latest : [node("p", "empty", text(live ? labels.noArticles : labels.loading))]));
  renderDepartment();
  renderHomepageModules();
  renderReadingNews();
}

function articleRow(article) {
  const entry = article.external ? sourceLink(article.href, "", "news-row article-row") : storyButton(article, "news-row article-row");
  if (article.photo) {
    const image = node("img", "row-photo");
    image.alt = "";
    image.loading = "lazy";
    setArticlePhoto(image, article);
    entry.append(image);
  }
  const copy = node("span", "row-copy");
  copy.append(node("strong", "", article.title), node("small", "", [article.date, article.sourceName || categoryTitle(article)].filter(Boolean).join(" · ")));
  if (article.documentNumber) copy.append(node("span", "file-count", article.documentNumber));
  if (article.fileCount) copy.append(node("span", "file-count", article.fileCount + " tệp đính kèm"));
  entry.append(copy);
  return entry;
}

function renderDepartment() {
  $("department-tabs").replaceChildren(...Object.entries(departmentLabels).map(([section, english]) => {
    const tab = button("", lang === "vi" ? section : english);
    tab.setAttribute("aria-pressed", String(section === department));
    tab.addEventListener("click", () => {
      department = section;
      renderDepartment();
      $("department-tabs").querySelector('[aria-pressed="true"]')?.focus();
    });
    return tab;
  }));
  const entries = (live?.department?.[department] || []).map((row) => {
    const { title, date, href } = row;
    const isCmsLocal = Boolean(row.id && href && /\/ban-tin-truong\//.test(href));
    const entry = isCmsLocal ? localArticleLink(recordArticles([row])[0], "", "news-row") : sourceLink(href, "", "news-row");
    entry.append(node("span", "department-headline", title));
    entry.title = title;
    if (date) entry.append(node("small", "", date));
    return entry;
  });
  const section = $("department-news");
  section.style.setProperty("--department-rows", Math.max(1, Math.ceil(entries.length / 2)));
  section.replaceChildren(...(entries.length ? entries : [node("p", "empty", text(live ? labels.noArticles : labels.loading))]));
}

function renderMenu(value = "") {
  if (renderPortalMap(value)) {
    $("menu-items").replaceChildren();
    return;
  }
  const query = fold(value);
  const matching = Object.keys(categories).filter((id) => fold(text(categories[id])).includes(query))
    .map((id) => categoryButton(id));
  const links = linkedServices.flatMap(([href, vi, en]) => {
    const title = text([vi,en]);
    return fold(title).includes(query) ? [portalLink(href, title, "menu-source")] : [];
  });
  const items = [...matching, ...links];
  $("menu-items").replaceChildren(...(items.length ? items : [node("p", "empty", text(labels.noSection))]));
}

function localMatches(value) {
  const phrase = fold(value).replace(/\s+/g, " ");
  const pool = [...articleIndex.values()];
  const textOf = (article) => fold([article.title, article.summary].filter(Boolean).join(" "));
  const exact = pool.filter((article) => textOf(article).includes(phrase));
  if (exact.length) return exact;
  return pool.filter((article) => phrase.split(" ").every((word) => textOf(article).includes(word)));
}

const servicePages = {
  archive:{ description:"Thông báo, lịch công tác và văn bản chỉ đạo của nhà trường.", find:"Tìm trong thông báo", data:true },
  invitations:{ description:"Thư mời họp, hội nghị, tập huấn và sự kiện của nhà trường.", find:"Tìm trong thư mời", status:"Chưa có thư mời công khai.", data:true, other:"archive" },
  publicReports:{ description:"Thông tin công khai theo quy định.", find:"Tìm trong thông tin ba công khai", status:"Chưa có thông tin ba công khai.", data:true },
  photoLibrary:{ live:true, description:"Hình ảnh hoạt động của đơn vị theo từng chủ đề.", status:"Chưa có tập ảnh." },
  unitOrganization:{ live:true, status:"Đơn vị chưa cập nhật cơ cấu tổ chức." },
  locationMap:{ live:true, status:"Đơn vị chưa cập nhật bản đồ vị trí." },
  weekly:{ live:true, description:"Lọc lịch công tác theo năm học, tháng hoặc tuần.", status:"Lịch công tác tuần đang cập nhật.", form:"weekly" },
  disclosures:{ live:true, description:"Tra cứu danh sách cơ sở giáo dục công khai.", status:"Trang gốc hiện chưa có kết quả hiển thị.", form:"disclosures" },
  publicServices:{ live:true, description:"Tra cứu trình tự, thành phần hồ sơ và thời hạn giải quyết thủ tục hành chính.", status:"Chưa tìm thấy thủ tục phù hợp tại danh mục dịch vụ công.", form:"services" },
  contact:{ live:true },
  qa:{ live:true, description:"Gửi câu hỏi đến nhà trường và xem câu trả lời đã công khai.", status:"Chưa có câu hỏi công khai." },
  qaPost:{ description:"Gửi câu hỏi vào kênh tiếp nhận của bản dựng." },
  feeds:{ description:"Mở kênh XML gốc để theo dõi tin bằng trình đọc RSS." },
  tv:{ live:true, description:"Truyền hình giáo dục" },
};
const rssChannels = {"school":[["Kênh tin tức","/rsskhoitruong.aspx?kt=1"],["Kênh văn bản","/rsskhoitruong.aspx?kt=2"],["Kênh thông báo","/rsskhoitruong.aspx?kt=3"],["Kênh thư mời","/rsskhoitruong.aspx?kt=4"],["Kênh bài giảng eLearning","/rsskhoitruong.aspx?kt=6"]],"notice":[["Các phòng giáo dục","/rssphong.aspx?kt=tb"],["Khối trung học phổ thông","/rssthpt.aspx?kt=tb"],["Khối giáo dục thường xuyên","/rssgdtx.aspx?kt=tb"],["Trung tâm hướng nghiệp nghề","/rsshnn.aspx?kt=tb"],["Khối cao đẳng trug cấp","/rsscdtc.aspx?kt=tb"],["Khối bồi dưỡng giáo dục","/rssbdgd.aspx?kt=tb"],["Khối trung học cơ sở","/rssthcs.aspx?kt=tb"],["Khối tiểu học","/rssth.aspx?kt=tb"],["Khối mầm non","/rssmn.aspx?kt=tb"],["Khối trường công lập","/rssconglap.aspx?kt=tb"],["Khối trường dân lập và tư thục","/rssdanlap.aspx?kt=tb"],["Khối trường liên cấp","/rssliencap.aspx?kt=tb"],["Khối khác","/rsskk.aspx?kt=tb"]],"invitation":[["Các phòng giáo dục","/rssphong.aspx?kt=tm"],["Khối trung học phổ thông","/rssthpt.aspx?kt=tm"],["Khối giáo dục thường xuyên","/rssgdtx.aspx?kt=tm"],["Trung tâm hướng nghiệp nghề","/rsshnn.aspx?kt=tm"],["Khối cao đẳng trug cấp","/rsscdtc.aspx?kt=tm"],["Khối bồi dưỡng giáo dục","/rssbdgd.aspx?kt=tm"],["Khối trung học cơ sở","/rssthcs.aspx?kt=tm"],["Khối tiểu học","/rssth.aspx?kt=tm"],["Khối mầm non","/rssmn.aspx?kt=tm"],["Khối trường công lập","/rssconglap.aspx?kt=tm"],["Khối trường dân lập và tư thục","/rssdanlap.aspx?kt=tm"],["Khối trường liên cấp","/rssliencap.aspx?kt=tm"],["Khối khác","/rsskk.aspx?kt=tm"]]};

function questionForm() {
  const form = node("form","question-form");
  const controls = [
    ["fullName","Họ và tên","text","Nhập họ và tên",120,true],
    ["address","Địa chỉ","text","Nhập địa chỉ",250,true],
    ["email","Email","email","ten@vidu.vn",160,false],
    ["phone","Điện thoại","tel","Nhập số điện thoại",32,false],
    ["subject","Tiêu đề","text","Tóm tắt câu hỏi trong một dòng",200,true],
    ["content","Nội dung","textarea","Nhập nội dung câu hỏi",2500,true],
    ["code","Mã bảo vệ","text","Nhập kết quả phép tính",4,true],
  ];
  const status = node("p","question-status");
  status.role = "status";
  const captcha = node("span","question-challenge","Đang tạo mã…");
  captcha.setAttribute("aria-live","polite");
  const renew = button("", "Đổi mã");
  const submit = node("button","service-action","Gửi câu hỏi");
  submit.type = "submit";
  submit.disabled = true;
  const count = node("small","question-count","0 / 2500 ký tự");
  let token = "";
  let sending = false;
  let loading = false;
  for (const [name,title,type,placeholder,max,required] of controls) {
    const label = node("label","question-field");
    label.append(node("span","",title+(required?" *":"")));
    const input = node(type === "textarea" ? "textarea" : "input");
    if (type !== "textarea") input.type = type;
    input.name = name;
    input.placeholder = placeholder;
    input.required = required;
    input.maxLength = max;
    if (name === "content") {
      input.rows = 6;
      input.addEventListener("input",()=>{count.textContent=input.value.length+" / 2500 ký tự";});
    }
    if (name === "code") {
      input.inputMode = "numeric";
      input.autocomplete = "off";
      const bar = node("span","question-code");
      bar.append(captcha,renew);
      label.append(bar);
    }
    if (["subject","content","code"].includes(name)) label.classList.add("question-wide");
    label.append(input);
    if (name === "content") label.append(count);
    form.append(label);
  }
  const actions = node("div","question-actions question-wide");
  actions.append(categoryButton("qa","","Danh sách câu hỏi"),submit);
  form.append(actions,status);
  async function refreshCode() {
    if (sending || loading) return;
    loading = true;
    token = "";
    renew.disabled = submit.disabled = true;
    form.elements.code.value = "";
    captcha.textContent = "Đang tạo mã…";
    try {
      const challenge = await readJson("/api/questions/challenge");
      token = challenge.token;
      captcha.textContent = challenge.prompt;
    } catch { captcha.textContent = "Chưa tạo được mã. Bấm Đổi mã để thử lại."; }
    finally { loading = renew.disabled = false; submit.disabled = !token; }
  }
  renew.addEventListener("click",refreshCode);
  form.addEventListener("submit",async event=>{
    event.preventDefault();
    if (sending || !token) return;
    sending = submit.disabled = renew.disabled = true;
    status.textContent = "Đang gửi…";
    try {
      const response = await fetch("/api/questions",{method:"POST",headers:{"content-type":"application/json"},
        body:JSON.stringify({...Object.fromEntries(new FormData(form)),token}),signal:AbortSignal.timeout(10000)});
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      form.reset();
      count.textContent = "0 / 2500 ký tự";
      status.textContent = "Bản dựng đã tiếp nhận câu hỏi.";
    } catch(error) { status.textContent = error.message || "Chưa gửi được câu hỏi."; }
    finally { sending = false; await refreshCode(); }
  });
  refreshCode();
  return form;
}



function renderServiceTools(config, container) {
  if (config.description) container.append(node("p", "empty service-description", config.description));
  if (config.form === "weekly" && listingService?.relatedArticles?.length && !listingService.fields?.some(field => field.name === "nam" && field.options?.length > 1)) return;
  if (config.other) {
    const nav = node("nav","tabs category-tabs archive-tabs");
    nav.setAttribute("aria-label","Thông báo và thư mời");
    ["archive","invitations"].forEach((id,i)=>{
      const label = text(id === "archive" ? categories.notices : categories.invitations);
      const link = categoryLink(id,"",label);
      if (category === id) link.setAttribute("aria-current","page");
      if (listingView?.counts?.[i] !== undefined) link.append(node("span","category-count",listingView.counts[i]));
      nav.append(link);
    });
    container.append(nav);
  }
  if (category === "qa") {
    const facts = node("dl", "qa-counts");
    for (const {label,value} of listingService?.counts || []) {
      const pair = node("div","");
      pair.append(node("dt","",label),node("dd","",value));
      facts.append(pair);
    }
    container.append(facts, categoryButton("qaPost","service-action","Đặt câu hỏi"), node("h3", "service-subtitle", "Danh sách câu hỏi"));
  }
  if (category === "qaPost") container.append(questionForm());
  if (category === "feeds") {
    const labels = {school:"Kênh của trường", notice:"Thông báo từ Sở", invitation:"Thư mời từ Sở"};
    for (const [key, channels] of Object.entries(rssChannels)) {
      const block = node("section","rss-group");
      block.append(node("h3","",labels[key]), ...channels.map(([title,path])=>sourceLink(path,title,"news-row")));
      container.append(block);
    }
  }
  if (!config.form) return;
  const form = node("form","listing-filter");
  const field = (name,title) => {
    const options = listingService?.fields?.find((item)=>item.name===name)?.options || [];
    return selectField(name,title,options.length ? options : [["","Chưa có dữ liệu"]],serviceQuery.get(name) || "");
  };
  if (config.form === "weekly") {
    form.append(field("nam","Năm học"), field("thang","Tháng"), field("tuanthang","Tuần trong tháng"), field("tuannam","Tuần năm học"));
  } else if (config.form === "disclosures") {
    form.append(...[["phong","Xã phường"],["loaitruong","Loại hình trường"],["loaihinh","Loại hình"]].map(([id,title])=>field(id,title)));
  } else {
    form.append(...[["capdo","Cấp độ"],["id","Lĩnh vực"],["thamquyen","Thẩm quyền giải quyết"]].map(([id,title])=>field(id,title)));
  }
  const input = node("input","");
  input.type = "search";
  input.name = "key";
  input.value = serviceQuery.get("key") || "";
  input.maxLength = 120;
  input.placeholder = config.form === "weekly" ? "Nhập tên lịch công tác cần tìm" : "Nhập từ khóa tìm kiếm";
  input.setAttribute("aria-label", input.placeholder);
  const submit = node("button","","Tìm kiếm");
  submit.type = "submit";
  form.method = "GET";
  form.action = sources[category];
  form.append(input, submit);
  if (config.form === "services") {
    const number = node("input","");
    number.name="sohoso";
    number.placeholder="Nhập số hồ sơ";
    number.setAttribute("aria-label","Số hồ sơ");
    number.maxLength=120;
    number.value=serviceQuery.get("sohoso") || "";
    form.insertBefore(number,submit);
  }
  form.addEventListener("submit",(event)=>{
    event.preventDefault();
    serviceQuery=new URLSearchParams(new FormData(form));
    goTo(pathForCategory(category) + "?" + serviceQuery.toString());
    listingPhase = "loading";
    renderListing(false);
    openListing(false);
  });
  if (config.form === "weekly") form.addEventListener("change",(event)=>{
    if (event.target instanceof HTMLSelectElement) form.requestSubmit();
  });
  container.append(form);
}


const featuredCategories = new Set(["about","notices","calendar","monthly","publicHours","procedure"]);
const documentCategories = new Set(["documents","allDocuments"]);
const serviceHeadings = {
  documents:"Hệ thống văn bản", allDocuments:"Hệ thống văn bản", weekly:"Lịch công tác",
  contact:"Thông tin liên hệ", disclosures:"Công khai giáo dục", publicServices:"Dịch vụ công",
  search:"Tra cứu", qa:"Chuyên mục hỏi đáp",
};

function isContentListing(id) {
  return id === "allSchool" || id === "awareness" || /\/c\/\d+$/.test(sources[id] || "");
}

function setMainView(view) {
  const main=$("main");
  main.dataset.view = view;
  const aside = $("reading-sidebar-title").parentElement;
  aside.hidden = view !== "article";
  if (!aside.hidden) renderReadingNews();
}
const noticeSections = new Set(["99765","99783","100673"]);
const documentSections = new Set(["99751","99782"]);

function selectField(name, title, entries, current) {
  const label = node("label", "filter-field");
  label.append(node("span", "", title));
  const select = node("select", "");
  select.name = name;
  for (const [value, label] of entries) {
    const option = node("option", "", label);
    option.value = value;
    option.selected = value === current;
    select.append(option);
  }
  label.append(select);
  return label;
}

function createListingTools() {
  const container = $("listing-tools");
  container.replaceChildren();
  const service = servicePages[category] || (category === "contact" ? {} : null);
  if (service) renderServiceTools(service, container);
  if (category === "search") container.append(node("p","service-description","Tìm tin tức, văn bản, thông báo và thư mời đã đăng trên cổng thông tin."));
  if (listingPhase === "loading") return;
  if (!documentCategories.has(category) && category !== "search" && !service?.find) return;
  const form = node("form","listing-filter");
  {
    const input = node("input","");
    input.type = "search";
    input.name = "keyword";
    input.maxLength = 120;
    input.value = category === "search" ? query : listingFind;
    input.placeholder = category === "search" ? "Nhập từ khoá cần tìm…" : documentCategories.has(category) ? "Nhập số ký hiệu hoặc trích yếu" : service.find;
    input.setAttribute("aria-label",input.placeholder);
    form.append(input);
  }
  if (documentCategories.has(category)) {
    const defaults = [["","Tất cả"]];
    const params = new URLSearchParams(location.search);
    const options = (key) => [...defaults, ...[...new Set(listing.map(item => item[key]).filter(Boolean))]
      .sort((a,b) => a.localeCompare(b,"vi")).map(value => [value,value])];
    form.append(
      selectField("documentType","Loại văn bản",options("documentType"),params.get("loaiVanBan") || ""),
      selectField("publisher","Nguồn công bố",options("sourceName"),params.get("nguon") || ""),
      selectField("kind","Loại tài liệu",[...defaults,["99751","Văn bản"]],listingType),
    );
  } else if (category === "search") {
    form.append(selectField("kind","Loại tài liệu",[["","Tất cả"],["news","Tin tức"],["documents","Văn bản"],["notices","Thông báo"],["invitations","Thư mời"]],listingType));
  }
  const submit = node("button","","Tìm kiếm");
  submit.type = "submit";
  form.append(submit);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(form);
    listingFind = String(data.get("keyword") || "").trim();
    listingOrder = String(data.get("order") || "new");
    listingType = String(data.get("kind") || "");
    if (documentCategories.has(category)) {
      const next = listingType === "99751" ? "documents" : "allDocuments";
      const parameters = new URLSearchParams();
      if (listingFind) parameters.set("key", listingFind);
      if (data.get("documentType")) parameters.set("loaiVanBan", data.get("documentType"));
      if (data.get("publisher")) parameters.set("nguon", data.get("publisher"));
      category = next;
      goTo(pathForCategory(next) + (parameters.size ? "?" + parameters : ""));
      openListing();
      return;
    }
    if (category === "search") {
      query = listingFind;
      listingFind = "";
      $("query").value = query;
      goTo("/Timkiem?" + new URLSearchParams({key:query,loai:listingType}));
      openListing(false);
      return;
    }
    const params = new URLSearchParams(location.search);
    if (listingFind) params.set("key",listingFind); else params.delete("key");
    if (listingOrder === "old") params.set("sx","cu"); else params.delete("sx");
    if (listingType) params.set("loai",listingType); else params.delete("loai");
    goTo(location.pathname + (params.size ? "?" + params : ""));
    renderListing(false);
  });
  container.append(form);
}

function visibleListing() {
  if (isContentListing(category) && listingFiltered) return listing;
  const term = fold(listingFind);
  const params = new URLSearchParams(location.search);
  const documentType = params.get("loaiVanBan");
  const publisher = params.get("nguon");
  const topic = category === "awareness" ? params.get("chuDe") : "";
  const matched = listing.filter((item) => {
    if (topic && topic !== item.topic) return false;
    if (term && !fold([item.title, item.summary, item.documentNumber, item.sourceName, item.topic].filter(Boolean).join(" ")).includes(term)) return false;
    if (documentCategories.has(category)) {
      return (!documentType || item.documentType === documentType) && (!publisher || item.sourceName === publisher);
    }
    if (category !== "search" || !listingType) return true;
    if (listingType === "notices") return noticeSections.has(item.section);
    if (listingType === "documents") return documentSections.has(item.section) || item.href.includes("/vbct/");
    if (listingType === "invitations") return new URL(item.href).pathname.startsWith("/thu-moi/");
    return !noticeSections.has(item.section) && !documentSections.has(item.section);
  });
  return listingOrder === "old" ? matched.slice().reverse() : matched;
}

function highlightCategory(id) {
  document.querySelectorAll("[data-category]").forEach((element) => {
    if (element.dataset.category === id) element.setAttribute("aria-current", "page");
    else element.removeAttribute("aria-current");
  });
  for (const group of document.querySelectorAll(".sidebar-group")) {
    if (children[group.dataset.group]?.includes(id)) group.open = true;
  }
  const about = id === "about" || children.about.includes(id);
  if (about) $("about-label").setAttribute("aria-current","page");
  else $("about-label").removeAttribute("aria-current");
}

function changeContentFilters(keyword, order) {
  listingFind = keyword.trim().slice(0,120);
  listingOrder = order;
  listingLimit = 12;
  const params = new URLSearchParams(location.search);
  if (listingFind) params.set("key", listingFind); else params.delete("key");
  if (order === "old") params.set("sx","cu"); else params.delete("sx");
  goTo(location.pathname + (params.size ? "?" + params : ""));
  openListing(false, true);
}

function makeCategorySearch() {
  const form = node("form","category-search-form");
  const input = node("input");
  input.type = "search";
  input.name = "key";
  input.maxLength = 120;
  input.placeholder = lang === "en" ? "Search this section" : "Tìm trong chuyên mục này";
  input.setAttribute("aria-label",input.placeholder);
  input.value = listingFind;
  const submit = node("button","","Tìm kiếm");
  submit.type = "submit";
  form.append(input,submit);
  form.addEventListener("submit",(event)=>{
    event.preventDefault();
    changeContentFilters(input.value,listingOrder);
  });
  return form;
}

function localArticleLink(article, label, className = "") {
  if (article.external) return sourceLink(article.href, label, className);
  const link = node("a",className,label);
  link.href = new URL(article.href).pathname;
  link.dataset.article = article.id;
  return link;
}

function listingCard(article, isFeature = false) {
  const card = node("article",isFeature ? "category-feature" : "category-card");
  const cover = localArticleLink(article,"","category-cover");
  cover.setAttribute("aria-label",article.title);
  const image = node("img");
  image.alt = "";
  image.decoding = "async";
  image.referrerPolicy = "no-referrer";
  if (!isFeature) image.loading = "lazy";
  image.src = "/api/source-photo?" + new URLSearchParams({article:article.href});
  image.addEventListener("error", () => {
    cover.remove();
    card.classList.add("category-text-only");
  }, {once:true});
  cover.append(image);
  if (isFeature) cover.append(node("span","feature-tag",lang === "en" ? "Latest" : "Tin mới nhất"));
  if (article.fileCount) cover.append(node("span","cover-file-count",article.fileCount + " tệp"));
  const copy = node("div","category-card-copy");
  const meta = node("p","category-meta");
  if (article.date) meta.append(node("time","",article.date));
  const section = idToCategory.get(article.section);
  if (article.sourceName) meta.append(node("span","category-meta-link",article.sourceName));
  else if (section) meta.append(categoryLink(section,"category-meta-link"));
  if (article.topic) meta.append(node("span","category-topic-label",article.topic));
  const heading = node("h3","category-story-title");
  heading.append(localArticleLink(article,article.title));
  const actions = node("div","category-actions");
  const actionLabel = article.external ? (category === "video" ? "Xem video tại nguồn" : "Xem tại nguồn") : (lang === "en" ? "Read article" : "Xem chi tiết");
  actions.append(localArticleLink(article,actionLabel,"category-read"));
  if (isFeature) {
    const share = button("category-share","Sao chép liên kết");
    const feedback = node("span","category-share-feedback");
    feedback.setAttribute("role","status");
    share.addEventListener("click",async()=>{
      try {
        await navigator.clipboard.writeText(portalArticleUrl(article.href));
        feedback.textContent = "Đã sao chép liên kết.";
      } catch {
        openArticleShare("links",article);
      }
    });
    actions.append(share,feedback);
  }
  copy.append(meta,heading);
  if (article.summary) copy.append(node("p","category-description",article.summary));
  copy.append(actions);
  card.append(cover,copy);
  return card;
}

function categoryLink(id, className = "", label = text(categories[id])) {
  const link = node("a",className,label);
  link.href = pathForCategory(id);
  link.dataset.category = id;
  return link;
}

function renderContentListing(visible, status) {
  const result = $("list-results");
  const keepSortFocus = result.contains(document.activeElement) && document.activeElement.matches(".category-results-bar select");
  const hasQuery = Boolean(listingFind);
  const features = listingOrder === "new" && !hasQuery;
  const defaultFeature = featuredCategories.has(category) ? visible[0]?.id : "";
  const featureId = listingView?.featuredId ?? defaultFeature;
  const hero = features && visible.find((item)=>item.id === featureId);
  const allowSearch = listingView?.search || visible.length || hasQuery || category === "allSchool";
  if (allowSearch && !$("category-search").firstElementChild) {
    $("category-search").append(makeCategorySearch());
  } else if (!allowSearch) {
    $("category-search").replaceChildren();
  }
  const input = $("category-search").querySelector("input");
  if (input && input !== document.activeElement) input.value = listingFind;
  const rows = [];
  if (listingSources.length) rows.push(renderOfficialSources());
  if (category === "awareness" && listing.some(article => article.topic)) {
    const options = node("nav","awareness-topics");
    options.setAttribute("aria-label","Chủ đề tuyên truyền");
    const active = new URLSearchParams(location.search).get("chuDe") || "";
    for (const topic of ["", ...new Set(listing.map(article => article.topic).filter(Boolean))]) {
      const choice = button("", topic || "Tất cả chủ đề");
      choice.dataset.topic = topic;
      choice.setAttribute("aria-pressed", String(topic === active));
      choice.addEventListener("click", () => {
        const target = new URL(location.href);
        if (topic) target.searchParams.set("chuDe", topic); else target.searchParams.delete("chuDe");
        goTo(target.pathname + target.search);
        listingLimit = 12;
        renderListing(false);
        [...document.querySelectorAll(".awareness-topics button")].find(item => item.dataset.topic === topic)?.focus();
      });
      options.append(choice);
    }
    rows.push(options);
  }
  if (hero) rows.push(listingCard(hero,true));
  if (visible.length || hasQuery) {
    const bar = node("div","category-results-bar");
    const heading = node("h3","",hasQuery ? "Kết quả tìm kiếm" : "Danh sách bản tin mới cập nhật");
    heading.append(node("span","category-count",visible.length + " bản tin"));
    bar.append(heading);
    if (listingView?.sort || (visible.length && !hasQuery)) {
      const sort = selectField("order","Sắp xếp theo",[["new","Mới nhất trước"],["old","Cũ nhất trước"]],listingOrder);
      sort.querySelector("select").addEventListener("change",(event)=>changeContentFilters(listingFind,event.target.value));
      bar.append(sort);
    }
    rows.push(bar);
  }
  const remaining = visible.filter((item)=>item.id !== hero?.id);
  if (remaining.length) {
    const cards = node("div","category-grid");
    const shown = listingSources.length ? remaining.slice(0,listingLimit) : remaining;
    cards.append(...shown.map((item)=>listingCard(item)));
    rows.push(cards);
    if (shown.length < remaining.length) {
      const more = button("official-more","Xem thêm bản tin");
      more.addEventListener("click", () => {
        const firstNewIndex = listingLimit;
        listingLimit += 12;
        renderContentListing(visible, status);
        result.querySelectorAll(".category-card .category-story-title a")[firstNewIndex]?.focus();
      });
      rows.push(more);
    }
  }
  if (status) rows.push(node("p","category-empty",status));
  result.replaceChildren(...rows);
  if (keepSortFocus) result.querySelector(".category-results-bar select")?.focus({preventScroll:true});
}

function renderOfficialSources() {
  const block = node("aside","official-sources");
  block.setAttribute("aria-label","Nguồn dữ liệu");
  const caption = node("p","official-sources-title","Nguồn chính thống");
  if (listingCheckedAt) {
    const time = new Intl.DateTimeFormat("vi-VN",{dateStyle:"short",timeStyle:"short",timeZone:"Asia/Ho_Chi_Minh"})
      .format(new Date(listingCheckedAt));
    caption.append(node("span","official-check-time", "Kiểm tra nguồn lúc " + time));
  }
  const links = node("ul","official-source-list");
  const seen = new Set();
  for (const source of listingSources) {
    if (seen.has(source.name) || !source.checkedAt) continue;
    seen.add(source.name);
    const item = node("li","");
    item.append(sourceLink(source.href,source.name));
    links.append(item);
  }
  block.append(caption,links);
  return block;
}

function renderContact(contact) {
  const card = node("section","official-contact");
  card.append(node("h3","",contact.name));
  const info = node("dl","");
  const row = (label, ...items) => {
    const detail = node("dd","");
    detail.append(...items);
    info.append(node("dt","",label),detail);
  };
  row("Địa chỉ", contact.address, sourceLink(contact.addressSource, contact.addressSourceName, "contact-source"));
  row("Website",portalLink("/","Trang chủ Trường THPT Phan Văn Hớn"));
  row("Kênh của trường",categoryLink("facebook","","Thông báo và hoạt động của trường"));
  if (contact.phone) {
    const phone = node("a","",contact.phone);
    phone.href = "tel:" + contact.phone.replace(/[^+\d]/g,"");
    row("Điện thoại",phone);
  }
  if (contact.email) {
    const email = node("a","",contact.email);
    email.href = "mailto:" + contact.email;
    row("Email",email);
  }
  card.append(info);
  if (!contact.phone || !contact.email) {
    const missing = !contact.phone && !contact.email ? "số điện thoại và email" : !contact.phone ? "số điện thoại" : "email";
    card.append(node("p","contact-note","Trang liên hệ của trường chưa công bố " + missing + "."));
  }
  return card;
}

function renderArchive(visible) {
  if (listingPhase === "loading") return [];
  const rows = [node("p","archive-count",visible.length + " bản tin")];
  let group;
  for (const item of visible) {
    const stamp = item.date?.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    const month = stamp ? "Tháng " + Number(stamp[2]) + "/" + stamp[3] : "";
    if (month && month !== group) rows.push(node("h3","archive-month",month));
    group = month;
    const article = articleRow(item);
    article.classList.add("archive-row");
    if (stamp) {
      const day = node("span","archive-date",stamp[1]);
      day.append(node("small","","Th" + Number(stamp[2]) + "/" + stamp[3]));
      article.prepend(day);
    }
    rows.push(article);
  }
  return rows;
}

function renderListing(focus = true) {
  const isSearch = category === "search";
  const content = isContentListing(category);
  const title = isSearch ? (lang === "en" ? "Search the portal" : "Tìm kiếm thông tin") :
    category === "archive" ? text(categories.notices) :
    category === "allDocuments" ? text(categories.documents) : text(categories[category]);
  document.title = (category === "home" ? "Trường THPT Phan Văn Hớn" : title) + " · Cổng thông tin điện tử";
  articlePage.hidden = true;
  document.body.classList.remove("reading-mode");
  $("home-content").hidden = category !== "home";
  $("browser-content").hidden = category === "home";
  setMainView(category === "home" ? "home" : content ? "category" : documentCategories.has(category) ? "documents" : "service");
  if (category === "home") {
    highlightCategory(category);
    return;
  }
  $("listing-title").textContent = title;
  $("listing-breadcrumb").hidden = !content;
  $("listing-crumb").textContent = title;
  $("listing-kicker").textContent = serviceHeadings[category] || "";
  $("listing-kicker").hidden = !serviceHeadings[category];
  const parent = Object.keys(children).find((id)=>children[id].includes(category));
  const root = parent || category;
  const childLinks = children[root];
  $("subcategories").replaceChildren(...(childLinks ? [
    categoryLink(root,"",lang === "en" ? "All" : "Tất cả"),
    ...childLinks.map((id)=>id === "cityAdmissions" ? sourceLink(sources[id],text(categories[id])) : categoryLink(id)),
  ] : []));
  highlightCategory(category);
  if (!content || focus) $("category-search").replaceChildren();
  const messages = {
    loading:labels.loading, failed:labels.failed, ready:categoryNotes[category] || (isSearch ? labels.noResults : labels.noArticles),
  };
  const status = $("listing-status");
  status.textContent = listingPhase === "loading" ? text(labels.loading) : listingCached ? "Đang hiển thị dữ liệu đã lưu từ nguồn." : listingSources.some(source => source.cached) ? "Một số nguồn tạm gián đoạn. Tin đã lưu vẫn được hiển thị." : "";
  status.hidden = !status.textContent;
  const visible = visibleListing();
  if (content) {
    $("listing-tools").replaceChildren();
    const empty = !visible.length && listingPhase !== "loading" ? text(listingPhase === "failed" ? labels.failed : listingFind ? labels.noResults : messages.ready) : "";
    renderContentListing(visible,empty);
    if (!visible.length && listingPhase === "ready" && !listingFind) {
      const nextSteps = {
        leadership:[["founding","Quyết định thành lập trường"],["yearbook","Tập thể sư phạm"]],
        organization:[["founding","Quyết định thành lập trường"],["contact","Thông tin liên hệ"]],
        strategy:[["calendar","Kế hoạch hoạt động đã công bố"]],
        grades:[["notices","Thông báo của trường"],["contact","Kênh liên hệ trường"]],
        schedule:[["notices","Thông báo của trường"],["calendar","Lịch công tác đã công bố"]],
        resources:[["library","Thư viện số"],["guidelines","Tài liệu chuyên môn"]],
        culture:[["awareness","Tuyên truyền học đường"]],
      };
      const actions = nextSteps[category];
      if (actions) {
        const follow = node("nav","section-next-steps");
        follow.setAttribute("aria-label","Thông tin liên quan đã công bố");
        follow.append(node("p","","Thông tin liên quan"));
        for (const [id,title] of actions) follow.append(categoryLink(id,"",title));
        $("list-results").append(follow);
      }
    }
  } else {
    createListingTools();
    const isArchive = category === "archive" || category === "invitations";
    const rows = isArchive ? renderArchive(visible) : visible.map(articleRow);
    if (listingService?.relatedArticles?.length) {
      const related = node("section","published-related");
      related.append(node("h3","",listingService.relatedTitle));
      related.append(...recordArticles(listingService.relatedArticles).map(articleRow));
      rows.push(related);
    }
    if (listingSources.length) rows.unshift(renderOfficialSources());
    if (category === "contact" && listingService?.contact) rows.push(renderContact(listingService.contact));
    if (isSearch && query && listingPhase === "ready") {
      rows.unshift(node("p","archive-count",visible.length + " kết quả cho “" + query + "”"));
    }
    if (documentCategories.has(category) && listingPhase !== "loading") {
      $("listing-tools").querySelector("form")?.append(node("p","listing-count","Tìm thấy " + visible.length + " văn bản"));
    }
    if (!visible.length && !listingService?.contact && !["feeds","qaPost","tv"].includes(category) && listingPhase !== "loading") {
      const state = listingPhase === "ready" ? listingService?.empty || servicePages[category]?.status : "";
      const message = isSearch && !query ? "Nhập từ khoá hoặc chọn loại tài liệu để tìm kiếm." :
        documentCategories.has(category) && listingPhase === "ready" ? "Hệ thống tìm thấy 0 văn bản" :
        listingService?.relatedArticles?.length ? "Trường chưa công bố lịch theo tuần. Các kế hoạch đã đăng được liệt kê bên trên." :
        state || text((listingFind || listingType) && listingPhase === "ready" ? labels.noResults : messages[listingPhase]);
      if (isSearch && !query) {
        const prompt = node("section","empty search-prompt");
        prompt.append(node("h3","","Bạn muốn tìm gì?"),node("p","",message));
        rows.push(prompt);
      } else {
        rows.push(node("p","empty",message));
      }
    }
    $("list-results").replaceChildren(...rows);
  }
  if (focus) {
    $("listing-title").focus({preventScroll:true});
    $("main").scrollIntoView({block:"start"});
  }
}

async function readJson(url) {
  const response = await fetch(url, { cache:"no-store", signal:AbortSignal.timeout(16000) });
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

function recordArticles(records) {
  return records.map((entry) => {
    const article = { ...articleIndex.get(entry.id), ...entry };
    article.title = article.title?.normalize("NFC");
    if (!entry.photo && articleIndex.has(entry.id)) article.photo = articleIndex.get(entry.id).photo;
    if (!entry.date && articleIndex.has(entry.id)) article.date = articleIndex.get(entry.id).date;
    articleIndex.set(article.id, article);
    return article;
  });
}

async function openListing(focus = true, movedFilter = false) {
  const ticket = ++listingToken;
  const target = category;
  const value = query;
  if (focus) {
    articleToken++;
    listingCached = false;
    const params = new URLSearchParams(location.search);
    listingFind = target === "search" ? "" : params.get("key") || "";
    listingOrder = params.get("sx") === "cu" ? "old" : "new";
    listingType = target === "documents" ? "99751" : params.get("loai") || "";
    listingService = null;
    listingView = null;
    listingFiltered = false;
    listingSources = [];
    listingCheckedAt = null;
    listingLimit = 12;
    serviceQuery = new URLSearchParams(location.search);
    listing = target === "search" && value ? localMatches(value) : [];
    listingPhase = "loading";
    if (target !== "qaPost") renderListing();
  }
  if (target === "search" && !value) {
    listing = [];
    listingPhase = "ready";
    renderListing(focus);
    return;
  }
  if (target === "home") return;
  if (target === "allSchool") {
    listing = articles;
    listingPhase = live ? "ready" : "loading";
    renderListing(false);
    return;
  }
  if (target === "cityAdmissions" || (servicePages[target] && !servicePages[target].data && !servicePages[target].live)) {
    listingPhase = "ready";
    renderListing(false);
    return;
  }
  if (movedFilter) {
    $("listing-status").textContent = text(labels.loading);
    $("listing-status").hidden = false;
  }
  try {
    const params = new URLSearchParams({url:sources[target] || ""});
    if (isContentListing(target)) {
      if (listingFind) params.set("key",listingFind);
      if (listingOrder === "old") params.set("sx","cu");
    }
    const address = target === "search"
      ? "/api/search?q=" + encodeURIComponent(value)
      : servicePages[target]?.live ? "/api/service?path=" + encodeURIComponent(sources[target]) + "&" + serviceQuery.toString()
      : "/api/category?" + params.toString();
    const payload = await readJson(address);
    if (ticket !== listingToken) return;
    listingCached = !!payload.cached;
    listingService = servicePages[target]?.live ? payload : null;
    listingView = payload.view || null;
    listingFiltered = !!payload.filtered;
    listingSources = payload.sources || [];
    listingCheckedAt = payload.checkedAt || null;
    const accepted = recordArticles(payload.articles || []);
    if (payload.kind === "article" && payload.article) {
      const [entry] = recordArticles([payload.article]);
      listingPhase = "ready";
      listing = [entry];
      const targetPath = new URL(entry.href).pathname;
      if (location.pathname !== targetPath) history.replaceState(history.state,"",targetPath);
      await showArticle(entry.id, payload.detail, focus);
      return;
    }
    listing = target === "search" ? [...new Map([...localMatches(value), ...accepted].map((article) => [article.id,article])).values()] : accepted;
    listingPhase = "ready";
  } catch {
    if (ticket !== listingToken) return;
    if (movedFilter) listingFiltered = false;
    listingPhase = "failed";
  }
  renderListing(false);
}

const articleExplanations = {
  "578128":[
    ["Kênh thông tin của trường", "Nhà trường giới thiệu trang Facebook để phụ huynh, học sinh, giáo viên và cộng đồng tiện theo dõi các hoạt động."],
    ["Thông tin được cập nhật", "Trang đăng thông báo, kế hoạch, hoạt động giáo dục, phong trào, sự kiện và các nội dung của nhà trường. Dùng liên kết Facebook của bài gốc để theo dõi các thông báo mới."],
  ],
  "576682":[
    ["Phạm vi hướng dẫn", "Thông báo hướng dẫn chuyển trường, tiếp nhận học sinh Việt Nam về từ nước ngoài, tiếp nhận học sinh nước ngoài, xin học lại và bảo lưu kết quả học tập."],
    ["Trường hợp chuyển trường", "Bài thông báo nêu các trường hợp như thay đổi nơi cư trú cùng cha mẹ hoặc người giám hộ, hoàn cảnh gia đình đặc biệt khó khăn, hoặc có lý do chính đáng cần chuyển trường."],
    ["Chuẩn bị hồ sơ", "Hồ sơ cơ bản gồm đơn, thông tin tổng hợp đánh giá quá trình rèn luyện và học tập, cùng kế hoạch giáo dục cá nhân nếu áp dụng với học sinh khuyết tật."],
    ["Biểu mẫu và văn bản", "Phần tài liệu bên dưới có hai mẫu Word dành cho chuyển trường trong TP.HCM và chuyển đi tỉnh hoặc thành phố khác, cùng hai tệp PDF hướng dẫn và thông báo."],
  ],
  "575987":[
    ["Nộp đơn tại trường", "Phụ huynh hoặc người giám hộ có thể mang đơn đến trường và nộp cho giáo viên chủ nhiệm hoặc giám thị."],
    ["Nộp qua hệ thống vắng hoặc trễ", "Phụ huynh, người giám hộ hoặc giáo viên chủ nhiệm mở hệ thống theo liên kết hay mã QR của thông báo. Khi gửi hồ sơ, đính kèm ảnh đơn có chữ ký hoặc tệp đơn được ký số bởi phụ huynh hoặc người giám hộ."],
    ["Nộp qua Vietschool", "Phụ huynh hoặc người giám hộ dùng chức năng xin phép nghỉ hoặc đi học trễ trong Vietschool theo hướng dẫn của trường. Hồ sơ cũng cần đơn đã ký."],
    ["Mẫu đơn và hướng dẫn", "Mở hai tài liệu bên dưới để xem mẫu đơn Word và hướng dẫn PDF. Đường dẫn hệ thống vắng hoặc trễ được đăng trong bài gốc."],
  ],
};



function renderArticleFiles(files) {
  for (const address of documentPreviews) URL.revokeObjectURL(address);
  documentPreviews.clear();
  $("article-files").replaceChildren();
  if (!files.length) return;
  const title = node("h3", "", text(labels.attachments) + " · " + files.length);
  const list = node("ul", "files");
  for (const [index,file] of files.entries()) {
    const item = node("li", "attachment");
    item.append(sourceLink(file.href, file.title, "attachment-name"));
    if (file.pdf || file.preview || file.officePreview) {
      const box = node("details", "document-preview");
      box.append(node("summary", "", file.officePreview ? "Xem trước Word" : "Xem trước PDF"));
      box.addEventListener("toggle", async () => {
        if (!box.open || box.dataset.loaded) return;
        box.dataset.loaded = "true";
        const frame = node("iframe", "");
        frame.title = "Xem trước " + file.title;
        frame.referrerPolicy = "no-referrer";
        if (file.officePreview) {
          frame.src = file.officePreview;
          box.append(frame,sourceLink(file.officePreview,"Mở trình xem Word","preview-source"));
          return;
        }
        const status = node("p","preview-status","Đang mở tệp PDF…");
        box.append(status);
        const article = $("article-source").href;
        try {
          const response = await fetch("/api/document?article=" + encodeURIComponent(article) + "&index=" + index, {signal:AbortSignal.timeout(16000)});
          if (!response.ok || !response.headers.get("content-type")?.includes("application/pdf")) throw new Error("PDF unavailable");
          const address = URL.createObjectURL(await response.blob());
          if (!box.isConnected) { URL.revokeObjectURL(address); return; }
          documentPreviews.add(address);
          frame.src = address;
          status.remove();
          box.append(frame);
        } catch {
          status.textContent = "Mở trình xem của trường để đọc tệp này.";
        }
        if (box.isConnected) box.append(sourceLink(file.preview || file.href, "Mở PDF trên cổng gốc", "preview-source"));
      });
      item.append(box);
    }
    list.append(item);
  }
  $("article-files").append(title, list);
}

function updateArticleImage(photo, title) {
  setPhoto($("article-photo"), photo);
  $("article-photo").alt = title;
  $("article-image-button").hidden = !photo;
}

function renderReadingNews() {
  if ($("reading-sidebar-title").parentElement.hidden) return;
  const index = $("article-page").dataset.article;
  const items = (live?.widgets?.focus?.length ? live.widgets.focus : articles).filter((item)=>item.id !== index);
  const visible = items.slice(0,6).map((raw,i)=>{
    const item = articleIndex.get(raw.id) || raw;
    const link = localArticleLink(item,"","reading-story");
    if (item.photo) {
      const image = node("img");
      image.alt = "";
      image.loading = "lazy";
      setPhoto(image,item.photo);
      link.append(image);
    }
    const copy = node("span","reading-story-copy");
    copy.append(node("strong","",item.title));
    if (item.date) copy.append(node("time","",item.date));
    link.append(copy);
    if (i === 0) link.classList.add("lead-story");
    return link;
  });
  $("reading-news").replaceChildren(...visible);
}

function stopReading() {
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  $("article-read").textContent = "Nghe văn bản";
  $("article-read").setAttribute("aria-pressed", "false");
  $("article-stop").disabled = true;
}

let articleQr = "";
function updateArticleSharing(url, qr = "") {
  const address = portalArticleUrl(url);
  articleQr = portalQrImage(address);
  $("article-qr").hidden = !articleQr;
  $("article-facebook").href = "https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(address);
}

function appendInlineRichText(element, content) {
  const parts = String(content || "").split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*)/);
  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      element.append(node("strong", "", part.slice(2, -2)));
    } else if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      element.append(node("em", "", part.slice(1, -1)));
    } else {
      element.append(document.createTextNode(part));
    }
  }
}

function renderRichContent(container, content) {
  if (!content || typeof content !== "string") return;
  let currentList = null;
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) {
      currentList = null;
      continue;
    }
    if (line.startsWith("- ")) {
      if (!currentList) {
        currentList = node("ul", "article-rich-list");
        container.append(currentList);
      }
      const item = node("li", "");
      appendInlineRichText(item, line.slice(2));
      currentList.append(item);
      continue;
    }
    currentList = null;
    if (line.startsWith("### ")) {
      const heading = node("h4", "");
      appendInlineRichText(heading, line.slice(4));
      container.append(heading);
    } else if (line.startsWith("## ")) {
      const heading = node("h3", "");
      appendInlineRichText(heading, line.slice(3));
      container.append(heading);
    } else if (line.startsWith("> ")) {
      const quote = node("blockquote", "article-quote");
      appendInlineRichText(quote, line.slice(2));
      container.append(quote);
    } else {
      const paragraph = node("p", "");
      appendInlineRichText(paragraph, line);
      container.append(paragraph);
    }
  }
}

function renderArticleVideos(container, videos) {
  if (!Array.isArray(videos) || !videos.length) return;
  const embedPattern = /^https:\/\/www\.youtube(?:-nocookie)?\.com\/embed\/[A-Za-z0-9_-]{11}$/;
  for (const video of videos) {
    if (!video || typeof video.embedUrl !== "string" || !embedPattern.test(video.embedUrl)) continue;
    const figure = node("figure", "body-video");
    const frameWrap = node("div", "video-frame");
    const iframe = node("iframe", "");
    iframe.src = video.embedUrl;
    iframe.title = video.caption || "Video hoạt động nhà trường";
    iframe.loading = "lazy";
    iframe.allowFullscreen = true;
    iframe.referrerPolicy = "strict-origin-when-cross-origin";
    iframe.setAttribute("allow", "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture");
    frameWrap.append(iframe);
    figure.append(frameWrap);
    if (video.caption) figure.append(node("figcaption", "", video.caption));
    if (typeof video.url === "string" && video.url.startsWith("https://")) {
      figure.append(sourceLink(video.url, "Mở video trên YouTube", "video-open-link"));
    }
    container.append(figure);
  }
}

async function showArticle(id, supplied, scroll = true) {
  const article = articleIndex.get(id);
  if (!article) return;
  const ticket = ++articleToken;
  stopReading();
  articlePage.hidden = false;
  $("home-content").hidden = true;
  $("browser-content").hidden = true;
  document.body.classList.add("reading-mode");
  document.title = article.title + " · Trường THPT Phan Văn Hớn";
  $("article-title").textContent = article.title;
  $("article-date").textContent = article.date || "";
  $("article-date").hidden = !article.date;
  $("article-summary").textContent = article.summary || text(labels.loading);
  $("article-source").href = article.href;
  $("article-source").hidden = false;
  articlePage.dataset.href = article.href;
  updateArticleSharing(article.href);
  $("article-views").hidden = true;
  $("article-body").replaceChildren();
  $("article-source").textContent = text(labels.seeOriginal);
  $("article-files").replaceChildren();
  $("article-links").replaceChildren();
  $("copy-status").textContent = "";
  updateArticleImage(article.photo, article.title);
  articlePage.dataset.article = id;
  articlePage.dataset.loaded = "false";
  articlePage.dataset.path = location.pathname;
  const parent = idToCategory.get(article.section) || "allSchool";
  highlightCategory(parent);
  $("article-parent").dataset.category = parent;
  $("article-parent").textContent = text(categories[parent]);
  setMainView(new URL(article.href).pathname.includes("/ctfull/") ? "full-article" : "article");
  $("article-related").replaceChildren();
  if (scroll) {
    $("article-title").focus({preventScroll:true});
    $("main").scrollIntoView({block:"start"});
  }
  try {
    const details = supplied || await readJson("/api/article?url=" + encodeURIComponent(article.href));
    if (ticket !== articleToken || articlePage.hidden) return;
    if (details.href) {
      const canonical = new URL(details.href,official);
      const record = canonical.pathname.match(/\/(?:ct|ctfull|vbct|vbctmb)\/(\d+)\/(\d+)\/?$/);
      if (canonical.origin === official && record?.[1] === article.section && record[2] === id) {
        article.href = canonical.href;
        if (location.pathname !== canonical.pathname) history.replaceState(history.state,"",canonical.pathname);
        articlePage.dataset.path = canonical.pathname;
        setMainView(canonical.pathname.includes("/ctfull/") ? "full-article" : "article");
      }
    }
    articlePage.dataset.href = article.href;
    $("article-source").href = article.href;
    $("article-source").hidden = Boolean(details.cms);
    $("article-title").textContent = details.title || article.title;
    const date = details.date || article.date;
    $("article-date").textContent = date || "";
    $("article-date").hidden = !date;
    updateArticleImage(details.cms ? details.photo : (details.photo || article.photo), details.title || article.title);
    updateArticleSharing(article.href,details.qr);
    $("article-views").textContent = details.views || "";
    $("article-views").hidden = !details.views;
    const fromSource = recordArticles(details.related || []);
    const related = (fromSource.length ? fromSource : [...articleIndex.values()].filter((entry)=>entry.section === article.section))
      .filter((entry)=>entry.id !== id).slice(0,6);
    if (related.length) {
      const grid = node("div","category-grid related-grid");
      grid.append(...related.map((entry)=>listingCard(entry)));
      $("article-related").replaceChildren(node("h3","","Tin tức liên quan"),grid);
    }
    const explanation = articleExplanations[id] || [];
    $("article-summary").textContent = explanation.length ? "" : details.summary || article.summary || "";
    for (const [heading,body] of explanation) {
      $("article-body").append(node("h3","",heading),node("p","",body));
    }
    if (details.content) {
      renderRichContent($("article-body"), details.content);
    }
    for (const photo of details.images || []) {
      const shownCover = details.cms ? [details.photo] : [details.photo, article.photo];
      if (shownCover.includes(photo.src)) continue;
      const preview = button("body-photo","");
      const image = node("img");
      image.alt = photo.alt || "Ảnh trong bài viết";
      setPhoto(image,photo.src);
      preview.append(image);
      preview.addEventListener("click",()=>openArticleImage(image));
      if (photo.caption) {
        const figure = node("figure", "body-figure");
        figure.append(preview, node("figcaption", "", photo.caption));
        $("article-body").append(figure);
      } else {
        $("article-body").append(preview);
      }
    }
    renderArticleVideos($("article-body"), details.videos || []);
    const files = details.files || [];
    renderArticleFiles(files);
    $("article-links").replaceChildren(...(details.contentLinks || []).map((link) => sourceLink(link.href, link.title, "news-row")));
    if (!explanation.length && !details.content && !details.summary && !article.summary && !files.length && !details.photo && !article.photo && !(details.videos?.length)) {
      $("article-summary").textContent = "Xem thông tin đầy đủ tại bài đăng gốc của trường.";
    }
    articlePage.dataset.loaded = "true";
  } catch {
    if (ticket === articleToken && !articlePage.hidden) {
      articlePage.dataset.loaded = "error";
      $("article-summary").textContent = text(labels.failed);
    }
  }
}

function applyNews(payload) {
  const old = featured[slide]?.id;
  live = live && payload.partial ? {
    ...payload, school:payload.school.length >= live.school.length ? payload.school : live.school,
    department:Object.keys(payload.department).length ? payload.department : live.department,
    widgets:Object.keys(payload.widgets || {}).length ? payload.widgets : live.widgets,
  } : payload;
  articles = recordArticles(live.school);
  featured = articles.slice(0, 3);
  slide = Math.max(0, featured.findIndex((article) => article.id === old));
  renderHome();
  if (category === "allSchool" && articlePage.hidden) openListing(false);
}

function updateSyncStatus(payload, cached = false) {
  const value = new Date(payload.checkedAt);
  const date = new Intl.DateTimeFormat("vi-VN", {
    day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit",timeZone:"Asia/Ho_Chi_Minh",
  }).format(value);
  $("sync-status").textContent = (cached ? "Dữ liệu đã lưu lúc " : "Kiểm tra nguồn lúc ") + date + (payload.partial ? " · Một nguồn đang gián đoạn" : "");
}

async function refreshNews() {
  if (syncing) return;
  syncing = true;
  $("sync-button").disabled = true;
  try {
    const payload = await readJson("/api/home");
    const schoolChanged = !live || JSON.stringify(payload.school || []) !== JSON.stringify(live.school || []);
    if (payload.cached) {
      if (!live) {
        let last;
        try { last = JSON.parse(localStorage.getItem(cacheKey)); } catch {}
        applyNews(last?.checkedAt > payload.checkedAt && last.school?.length ? last : payload);
      } else if (schoolChanged && payload.school?.length) {
        applyNews(payload);
      }
      updateSyncStatus(live, true);
    } else {
      if (!live || payload.checkedAt !== live.checkedAt || schoolChanged) applyNews(payload);
      updateSyncStatus(payload);
      try { localStorage.setItem(cacheKey, JSON.stringify(live)); } catch {}
    }
  } catch {
    if (!live) {
      try {
        const saved = localStorage.getItem(cacheKey);
        if (saved) applyNews(JSON.parse(saved));
        else applyNews(await readJson("/snapshot.json"));
      } catch {}
    }
    if (live) updateSyncStatus(live, true);
    else $("sync-status").textContent = text(labels.failed);
  } finally {
    syncing = false;
    $("sync-button").disabled = false;
  }
}

function setLanguage(value) {
  lang = value;
  document.documentElement.lang = lang;
  document.querySelectorAll("[data-translate]").forEach((element) => {
    element.textContent = text(labels[element.dataset.translate]);
  });
  document.querySelectorAll(".main-nav > :is(button,a)[data-category]:not(.home-button)").forEach((element) => {
    element.textContent = text(categories[element.dataset.category]);
  });
  $("about-label").textContent = text(categories.about);
  $("language-label").textContent = lang === "vi" ? "Tiếng Việt" : "English";
  $("language-flag").src = official + "/Images/co/" + lang + ".svg";
  $("query").placeholder = text(labels.search);
  $("query").setAttribute("aria-label", text(labels.search));
  $("menu-query").placeholder = text(labels.find);
  $("language-picker").open = false;
  renderSidebar();
  renderHome();
  if (!articlePage.hidden) showArticle(articlePage.dataset.article, undefined, false);
  else renderListing(false);
}

function pathForCategory(id) {
  if (id === "home") return "/";
  if (id === "allSchool") return "/tin-moi";
  if (id === "cityAdmissions") return sources.cityAdmissions;
  return sources[id] || "/";
}

function goTo(path) {
  if (location.pathname + location.search !== path) history.pushState(null,"",path);
}

function openMenu() {
  $("menu-query").value = "";
  renderMenu();
  if (!menuDialog.open) menuDialog.showModal();
  $("menu-query").focus();
}

async function readRoute() {
  if (menuDialog.open) menuDialog.close();
  const ticket = ++listingToken;
  articleToken++;
  const path = location.pathname;
  if (/^\/thu-vien-so(?:\/|$)/.test(path)) {
    // Old portal history entries at library URLs need a fresh document.
    location.replace(location.href);
    return;
  }
  const articlePath = path.match(/\/(?:ct|ctfull|vbct|vbctmb)\/(\d+)\/(\d+)\/?$/);
  if (articlePath) {
    const href = new URL(path, official).href;
    const [, section,id] = articlePath;
    const entry = articleIndex.get(id);
    if (entry) {
      showArticle(id);
      return;
    }
    $("home-content").hidden = true;
    $("browser-content").hidden = true;
    articlePage.hidden = true;
    setMainView(path.includes("/ctfull/") ? "full-article" : "article");
    try {
      const data = await readJson("/api/article?url=" + encodeURIComponent(href));
      if (location.pathname !== path || ticket !== listingToken) return;
      if (!articleIndex.has(id)) recordArticles([{id,section,href,title:data.title||"Bài viết của nhà trường",photo:data.photo,summary:data.summary}]);
      showArticle(id,data);
    } catch {
      category = "home";
      openListing();
      const message = $("sync-status");
      message.textContent = "Mở bài trên cổng gốc để xem thông tin mới nhất.";
      message.append(document.createTextNode(" "),sourceLink(href,"Bài viết gốc"));
    }
    return;
  }
  articlePage.hidden = true;
  stopReading();
  if (path.toLowerCase() === "/timkiem") {
    query = new URLSearchParams(location.search).get("key")?.slice(0,120).trim() || "";
    $("query").value = query;
    category = "search";
    openListing();
    return;
  }
  category = path.toLowerCase() === "/lichcongtac" ? "calendar" : Object.keys(categories).find((id) => id !== "cityAdmissions" && pathForCategory(id).toLowerCase() === path.toLowerCase()) || "home";
  openListing();
  if (path === "/sodo") openMenu();
}

window.addEventListener("popstate", readRoute);

document.addEventListener("click", (event) => {
  const trigger = event.target.closest("button[data-category],a[data-category],button[data-article],a[data-article],button[data-open],button[data-lang]");
  if (!(trigger instanceof HTMLButtonElement || trigger instanceof HTMLAnchorElement)) return;
  if (trigger.dataset.category === "library") {
    if (trigger instanceof HTMLButtonElement) location.assign(pathForCategory("library"));
    return;
  }
  if (trigger instanceof HTMLAnchorElement) {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
  }
  if (trigger.dataset.article && (trigger.id !== "hero-story" || performance.now() > suppressHeroClick)) {
    const item = articleIndex.get(trigger.dataset.article);
    if (item) {
      listingToken++;
      const back = location.pathname + location.search;
      const path = new URL(item.href).pathname;
      if (path !== location.pathname) history.pushState({articleBack:back},"",path);
      showArticle(item.id);
    }
  }
  if (trigger.dataset.lang) setLanguage(trigger.dataset.lang);
  if (trigger.dataset.open === "menu") {
    openMenu();
  }
  if (trigger.dataset.category) {
    stopReading();
    category = trigger.dataset.category;
    if (category === "cityAdmissions") {
      category = "admissions";
      window.open(sources.cityAdmissions,"_blank","noopener");
      return;
    }
    goTo(pathForCategory(category));
    if (menuDialog.open) menuDialog.close();
    setAboutMenu(false);
    openListing();
    if (category === "home") window.scrollTo(0, 0);
  }
});

$("search-form").addEventListener("submit", (event) => {
  event.preventDefault();
  query = $("query").value.trim();
  category = "search";
  goTo("/Timkiem?key=" + encodeURIComponent(query));
  openListing();
});
$("menu-query").addEventListener("input", (event) => renderMenu(event.target.value.trim()));
$("hero").addEventListener("pointerdown", (event) => {
  if (event.pointerType === "touch") swipeStart = {x:event.clientX,y:event.clientY};
});
$("hero").addEventListener("pointerup", (event) => {
  if (!swipeStart) return;
  const offset = event.clientX - swipeStart.x;
  const vertical = event.clientY - swipeStart.y;
  swipeStart = undefined;
  if (Math.abs(offset) < 35 || Math.abs(offset) < Math.abs(vertical)) return;
  suppressHeroClick = performance.now() + 400;
  showSlide(slide + (offset < 0 ? 1 : -1));
});
$("hero").addEventListener("pointercancel", () => { swipeStart = undefined; });
$("previous").addEventListener("click", () => showSlide(slide - 1));
$("next").addEventListener("click", () => showSlide(slide + 1));
$("hero").addEventListener("keydown", (event) => {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  showSlide(slide + (event.key === "ArrowLeft" ? -1 : 1));
});
$("shrink").addEventListener("click", () => setTextSize(textSize - 5));
$("grow").addEventListener("click", () => setTextSize(textSize + 5));
$("sync-button").addEventListener("click", refreshNews);
$("copy-article").addEventListener("click", async () => {
  const link = portalArticleUrl(articlePage.dataset.href || $("article-source").href);
  try {
    await navigator.clipboard.writeText(link);
    $("copy-status").textContent = "Đã sao chép";
  } catch {
    $("copy-status").textContent = link;
  }
});


function resizeArticle(delta) {
  articleTextSize = Math.max(90, Math.min(145, articleTextSize + delta));
  $("article-content").style.setProperty("--article-text-size", articleTextSize + "%");
}
$("article-smaller").addEventListener("click", () => resizeArticle(-5));
$("article-larger").addEventListener("click", () => resizeArticle(5));
$("article-reset").addEventListener("click", () => {
  articleTextSize = 100;
  resizeArticle(0);
});
$("article-font").addEventListener("change", (event) => {
  $("article-content").style.setProperty("--article-font", event.target.value);
});
let articleSpacing = 1.6;
let articleContrast = 1;
for (const [id,delta] of [["article-spacing-up",.2],["article-spacing-down",-.2]]) {
  $(id).addEventListener("click",()=>{
    articleSpacing = Math.max(1.2,Math.min(2.4,articleSpacing + delta));
    $("article-content").style.setProperty("--article-spacing",articleSpacing.toFixed(1));
  });
}
for (const [id,delta] of [["article-contrast-up",.15],["article-contrast-down",-.15]]) {
  $(id).addEventListener("click",()=>{
    articleContrast = Math.max(1,Math.min(1.6,articleContrast + delta));
    articlePage.classList.toggle("high-contrast",articleContrast > 1);
    $("article-content").style.setProperty("--article-contrast",articleContrast.toFixed(2));
  });
}
$("article-print").addEventListener("click", () => window.print());
$("article-read").addEventListener("click", () => {
  if (!("speechSynthesis" in window)) {
    $("copy-status").textContent = "Trình duyệt chưa hỗ trợ đọc văn bản.";
    return;
  }
  if ($("article-read").getAttribute("aria-pressed") === "true") return stopReading();
  const voice = new SpeechSynthesisUtterance(["article-title","article-summary","article-body"].map(id=>$(id).innerText).join(". "));
  voice.lang = "vi-VN";
  voice.onend = stopReading;
  voice.onerror = stopReading;
  $("article-read").setAttribute("aria-pressed","true");
  $("article-stop").disabled = false;
  speechSynthesis.speak(voice);
});
function openArticleImage(image) {
  $("enlarged-image").src = image.src;
  $("enlarged-image").alt = image.alt;
  $("original-image").href = image.src;
  $("image-dialog").showModal();
}
$("article-stop").addEventListener("click",stopReading);
$("article-image-button").addEventListener("click",()=>openArticleImage($("article-photo")));

function setTextSize(value) {
  textSize = Math.max(90, Math.min(120, value));
  document.documentElement.style.fontSize = textSize + "%";
  $("shrink").disabled = textSize === 90;
  $("grow").disabled = textSize === 120;
}

function updateTime() {
  const date = new Date();
  const formatted = new Intl.DateTimeFormat("vi-VN", {
    weekday:"long", day:"2-digit", month:"2-digit", year:"numeric",
    hour:"2-digit", minute:"2-digit", timeZone:"Asia/Ho_Chi_Minh",
  }).format(date);
  $("now").dateTime = date.toISOString();
  $("now").textContent = formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

$("to-top").addEventListener("click", () => window.scrollTo({top:0,behavior:"smooth"}));
const topMenu = document.querySelector(".sticky-tools");
function updatePinnedHeader() {
  $("to-top").hidden = scrollY < 380;
  topMenu.classList.toggle("is-pinned", topMenu.getBoundingClientRect().top <= 1 && scrollY > 100);
}
window.addEventListener("scroll",updatePinnedHeader,{passive:true});
const navDropdown = document.querySelector(".nav-dropdown");
function setAboutMenu(open) {
  navDropdown.classList.toggle("is-open",open);
  $("about-label").setAttribute("aria-expanded",String(open));
}
navDropdown.addEventListener("pointerenter",(event) => { if (event.pointerType === "mouse") setAboutMenu(true); });
navDropdown.addEventListener("pointerleave",(event) => {
  if (event.pointerType === "mouse") setAboutMenu(false);
});
navDropdown.addEventListener("focusin",()=>setAboutMenu(true));
navDropdown.addEventListener("focusout",(event)=>{
  if (!navDropdown.contains(event.relatedTarget)) setAboutMenu(false);
});
document.addEventListener("click", (event) => {
  if (!navDropdown.contains(event.target)) setAboutMenu(false);
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") setAboutMenu(false);
});
readJson("/portal-map.json").then((data) => {
  portalMap = data;
  if (menuDialog.open) renderMenu($("menu-query").value.trim());
}).catch(() => {});

updateTime();
setInterval(updateTime, 30_000);
setLanguage("vi");
readRoute();

async function refreshAuthHeader() {
  const loginLink = document.querySelector(".top-login");
  if (!loginLink) return;
  try {
    const response = await fetch("/api/v1/auth/me", {
      credentials: "same-origin",
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return;
    const payload = await response.json();
    const user = payload && payload.success !== false ? payload.data || payload : null;
    const displayName = String(user?.fullName || user?.username || "").trim();
    if (!displayName) return;
    loginLink.textContent = `Xin chào, ${displayName} · Cổng nội bộ`;
    loginLink.setAttribute("href", "/portal");
    loginLink.setAttribute("title", `${displayName} — Mở Cổng nội bộ`);
  } catch {
    // Giữ nguyên nút Đăng nhập · Cổng nội bộ khi chưa xác thực hoặc lỗi mạng.
  }
}
refreshAuthHeader();
function refreshActive() {
  if (document.visibilityState !== "visible") return;
  refreshNews();
  if (category === "qaPost") return;
  if (!articlePage.hidden) return;
  if (document.activeElement?.closest("#listing-tools,.category-search-form,.category-results-bar")) return;
  if (category !== "home" && category !== "allSchool") openListing(false);
}

try {
  const last = JSON.parse(localStorage.getItem(cacheKey));
  if (last?.checkedAt && last.school?.length) {
    applyNews(last);
    updateSyncStatus(last, true);
  }
} catch {}
readJson("/snapshot.json").then((payload) => {
  if (live?.checkedAt >= payload.checkedAt) return;
  applyNews(payload);
  updateSyncStatus(payload, true);
}).catch(() => {});
refreshNews();
syncLiveSiteStats();
setInterval(syncLiveSiteStats, 30000);
window.addEventListener("pagehide", leaveOpenSiteTab);
setInterval(() => {
  const hero = $("hero");
  if (category === "home" && featured.length > 1 && document.visibilityState === "visible" &&
      articlePage.hidden && !menuDialog.open && !hero.matches(":hover, :focus-within") &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches) showSlide(slide + 1);
}, 5000);
setInterval(refreshActive, refreshInterval);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    refreshActive();
    syncLiveSiteStats();
  }
});

function openArticleShare(mode, entry) {
  const article = portalArticleUrl(entry?.href || articlePage.dataset.href || $("article-source").href);
  if (!article) return;
  const shareQr = entry ? "" : articleQr;
  const location = encodeURIComponent(article);
  const title = encodeURIComponent(entry?.title || $("article-title").textContent);
  const items = $("share-actions");
  const picture = $("share-qr");
  items.replaceChildren();
  $("share-status").textContent = "";
  $("share-title").textContent = mode === "qr" ? "Mã QR bài viết" : mode === "zalo" ? "Chia sẻ qua Zalo" : "Các cách chia sẻ khác";
  $("share-help").textContent = mode === "zalo" ? "Quét mã bằng Zalo hoặc sao chép liên kết vào cuộc trò chuyện." : "";
  picture.hidden = mode === "links" || !shareQr;
  if (!picture.hidden) {
    picture.src = shareQr;
    const download = node("a","service-action","Tải ảnh QR");
    download.href = shareQr;
    download.download = "ma-qr-bai-viet.png";
    items.append(download);
    if (navigator.clipboard?.write && "ClipboardItem" in window) {
      const copy = button("","Sao chép ảnh QR");
      copy.addEventListener("click",async()=>{
        try {
          const bytes = Uint8Array.from(atob(shareQr.split(",")[1]),character=>character.charCodeAt(0));
          const png = new Blob([bytes],{type:"image/png"});
          await navigator.clipboard.write([new ClipboardItem({"image/png":png})]);
          $("share-status").textContent = "Đã sao chép ảnh QR.";
        } catch { $("share-status").textContent = "Hãy tải ảnh QR để chia sẻ."; }
      });
      items.append(copy);
    }
  }
  const copy = button("","Sao chép liên kết");
  copy.addEventListener("click",async()=>{
    try { await navigator.clipboard.writeText(article); $("share-status").textContent = "Đã sao chép liên kết."; }
    catch { $("share-status").textContent = article; }
  });
  items.append(copy);
  if (mode === "links") {
    for (const [name,url] of [
      ["Facebook","https://www.facebook.com/sharer/sharer.php?u="+location],
      ["X","https://twitter.com/intent/tweet?text="+title+"&url="+location],
      ["WhatsApp","https://api.whatsapp.com/send?text="+title+"%20"+location],
      ["Reddit","https://www.reddit.com/submit?url="+location+"&title="+title],
      ["VK","https://vk.com/share.php?url="+location],
      ["OK.ru","https://connect.ok.ru/offer?url="+location],
      ["Pinterest","https://www.pinterest.com/pin/create/button/?url="+location],
      ["Blogger","https://www.blogger.com/blog-this.g?u="+location+"&n="+title],
      ["Tumblr","https://www.tumblr.com/widgets/share/tool?canonicalUrl="+location+"&title="+title],
      ["Mix","https://mix.com/add?url="+location],
      ["Email","mailto:?subject="+title+"&body="+location],
    ]) items.append(sourceLink(url,name,"service-action"));
    const zalo = button("","Zalo");
    zalo.addEventListener("click",()=>openArticleShare("zalo",entry));
    items.append(zalo);
  }
  if (!$("share-dialog").open) $("share-dialog").showModal();
}
$("article-more-share").addEventListener("click",()=>openArticleShare("links"));
$("article-zalo").addEventListener("click",()=>openArticleShare("zalo"));
$("article-qr").addEventListener("click",()=>openArticleShare("qr"));
