"use strict";

/**
 * M10-A (`k1-public-widget.js`) — Thành phần hiển thị mục "Tuyển sinh lớp 10" (K1) trên trang chủ HTML
 * (`phan-van-hon-local/web-chinh/public/index.html`).
 *
 * Khớp 100% hợp đồng `GET /api/v1/public/admission/news` (TS-09):
 * 1. Tự động gọi `/api/v1/public/admission/news` lấy danh sách thông báo, lịch tuyển sinh, chỉ tiêu, điểm chuẩn (`ANNOUNCEMENT, SCHEDULE, QUOTA, CUTOFF`).
 * 2. Dẫn rõ nguồn chính thức (`sourceName`, `sourceUrl`), thời điểm công bố (`publishedAt`) & thời điểm lấy dữ liệu (`fetchedAt`).
 * 3. Lưu bản chụp gần nhất vào `localStorage`; khi mất mạng hoặc lỗi API, tự động hiển thị bản đã lưu kèm nhãn ngoại tuyến rõ ràng.
 * 4. Khử XSS 100% qua `escapeHtml` và kiểm tra giao thức URL an toàn (`https://`, `http://`, `/`).
 * 5. Tuyệt đối không chứa dữ liệu cá nhân thí sinh hay mã tra cứu; dẫn sang `/tuyen-sinh/xac-nhan-nhap-hoc`.
 */
(function initPvhK1AdmissionsWidget(globalScope) {
  var CACHE_KEY = "pvh-k1-admissions-news-cache-v1";
  var DEFAULT_API_URL = "/api/v1/public/admission/news";
  var LOOKUP_PORTAL_URL = "/tuyen-sinh/xac-nhan-nhap-hoc";

  var TYPE_LABELS = {
    ANNOUNCEMENT: "Thông báo",
    SCHEDULE: "Lịch tuyển sinh",
    QUOTA: "Chỉ tiêu",
    CUTOFF: "Điểm chuẩn"
  };

  function escapeHtml(value) {
    if (value === null || value === undefined) return "";
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function sanitizeHref(rawUrl, fallback) {
    if (typeof rawUrl !== "string") return fallback;
    var trimmed = rawUrl.trim();
    if (
      trimmed.indexOf("https://") === 0 ||
      trimmed.indexOf("http://") === 0 ||
      (trimmed.indexOf("/") === 0 && trimmed.indexOf("//") !== 0)
    ) {
      return escapeHtml(trimmed);
    }
    return fallback;
  }

  function formatViDateTime(isoString) {
    if (!isoString) return "Đang cập nhật";
    var d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return String(isoString);
    return d.toLocaleString("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  function resolveTypeLabel(item) {
    if (item && typeof item.typeLabel === "string" && item.typeLabel.trim() && !/^[A-Z0-9_]+$/.test(item.typeLabel.trim())) {
      return item.typeLabel.trim();
    }
    var key = item && item.type ? String(item.type).toUpperCase() : "";
    return TYPE_LABELS[key] || "Tin tuyển sinh";
  }

  function unwrapNewsArray(payload) {
    if (Array.isArray(payload)) return payload;
    if (payload && typeof payload === "object") {
      if (Array.isArray(payload.data)) return payload.data;
      if (payload.data && typeof payload.data === "object" && Array.isArray(payload.data.items)) {
        return payload.data.items;
      }
      if (Array.isArray(payload.items)) return payload.items;
    }
    return [];
  }

  function readCachedData() {
    try {
      if (!globalScope.localStorage) return null;
      var raw = globalScope.localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : null;
    } catch {
      return null;
    }
  }

  function writeCachedData(items) {
    try {
      if (!globalScope.localStorage || !Array.isArray(items) || items.length === 0) return;
      globalScope.localStorage.setItem(CACHE_KEY, JSON.stringify(items));
    } catch {
      // Bỏ qua lỗi đầy bộ nhớ trình duyệt
    }
  }

  function ensureStylesInjected(doc) {
    if (doc.getElementById("pvh-k1-admissions-style")) return;
    var style = doc.createElement("style");
    style.id = "pvh-k1-admissions-style";
    style.textContent = [
      ".pvh-k1-panel { margin-top: .75rem; }",
      ".pvh-k1-body { padding: .75rem .9rem .9rem; display: grid; gap: .75rem; }",
      ".pvh-k1-summary-bar { display: flex; flex-wrap: wrap; gap: .5rem; align-items: center; justify-content: space-between; background: var(--soft, #eff5fa); border: 1px solid var(--line, #d9e5ee); border-radius: 8px; padding: .6rem .75rem; font-size: .9rem; }",
      ".pvh-k1-cta { display: inline-flex; align-items: center; gap: .35rem; background: var(--blue, #1154a2); color: #fff !important; text-decoration: none; font-weight: 700; font-size: .86rem; padding: .42rem .75rem; border-radius: 6px; }",
      ".pvh-k1-cta:hover { background: #08346b; }",
      ".pvh-k1-badge-offline { display: inline-block; background: #fff7ed; color: #9a3412; border: 1px solid #fdba74; border-radius: 4px; padding: .12rem .45rem; font-size: .78rem; font-weight: 700; }",
      ".pvh-k1-badge-live { display: inline-block; background: #ecfdf5; color: #166534; border: 1px solid #86efac; border-radius: 4px; padding: .12rem .45rem; font-size: .78rem; font-weight: 700; }",
      ".pvh-k1-type-tag { display: inline-block; background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; border-radius: 4px; padding: .08rem .4rem; font-size: .75rem; font-weight: 700; margin-right: .35rem; }",
      ".pvh-k1-list { margin: 0; padding-left: 0; list-style: none; display: grid; gap: .55rem; font-size: .9rem; }",
      ".pvh-k1-item { border: 1px solid var(--line, #d9e5ee); border-radius: 6px; padding: .55rem .7rem; background: #fff; }",
      ".pvh-k1-item a { font-weight: 700; text-decoration: none; color: var(--blue, #1154a2); }",
      ".pvh-k1-item a:hover { text-decoration: underline; }",
      ".pvh-k1-summary-text { margin: .3rem 0 0; font-size: .84rem; color: #334155; }",
      ".pvh-k1-meta { color: var(--muted, #506580); font-size: .78rem; margin-top: .25rem; }",
      ".pvh-k1-footer { display: flex; flex-wrap: wrap; justify-content: space-between; gap: .45rem; font-size: .8rem; color: var(--muted, #506580); border-top: 1px solid var(--line, #d9e5ee); padding-top: .55rem; }"
    ].join("\n");
    doc.head.appendChild(style);
  }

  function ensureContainer(doc) {
    var existing = doc.getElementById("pvh-k1-admissions-root");
    if (existing) return existing;

    var middleModules = doc.getElementById("middle-modules");
    var section = doc.createElement("section");
    section.id = "pvh-k1-admissions-root";
    section.className = "panel pvh-k1-panel";
    section.setAttribute("aria-labelledby", "pvh-k1-admissions-heading");

    if (middleModules && middleModules.parentNode) {
      middleModules.parentNode.insertBefore(section, middleModules.nextSibling);
      return section;
    }

    var homeContent = doc.getElementById("home-content");
    if (homeContent) {
      homeContent.appendChild(section);
      return section;
    }

    return null;
  }

  function renderData(container, items, options) {
    if (!container) return;
    var newsList = Array.isArray(items) ? items : [];
    var isOfflineFallback = Boolean(options && options.fromLocalCache);
    var latestFetchedAt = newsList.length > 0 ? newsList[0].fetchedAt : null;
    var primarySourceName =
      (newsList.length > 0 && newsList[0].sourceName) || "Sở GD&ĐT TP.HCM (ts10.hcm.edu.vn)";
    var primarySourceUrl = sanitizeHref(
      newsList.length > 0 ? newsList[0].sourceUrl : "",
      "https://ts10.hcm.edu.vn/"
    );

    var itemsHtml = newsList.length
      ? '<ul class="pvh-k1-list" aria-label="Tin công bố tuyển sinh lớp 10">' +
        newsList
          .slice(0, 8)
          .map(function (item) {
            var itemHref = sanitizeHref(item.sourceUrl, "https://ts10.hcm.edu.vn/");
            var typeText = resolveTypeLabel(item);
            var yearText = item.year ? " (" + escapeHtml(item.year) + ")" : "";
            var pubText = item.publishedAt ? "Công bố: " + escapeHtml(formatViDateTime(item.publishedAt)) : "";
            var srcText = item.sourceName ? "Nguồn: " + escapeHtml(item.sourceName) : "";
            var metaParts = [srcText, pubText].filter(Boolean).join(" · ");
            return (
              '<li class="pvh-k1-item">' +
              '<div><span class="pvh-k1-type-tag">' +
              escapeHtml(typeText) +
              escapeHtml(yearText) +
              "</span>" +
              '<a href="' +
              itemHref +
              '" target="_blank" rel="noopener noreferrer">' +
              escapeHtml(item.title) +
              "</a></div>" +
              (item.summary
                ? '<p class="pvh-k1-summary-text">' + escapeHtml(item.summary) + "</p>"
                : "") +
              (metaParts ? '<div class="pvh-k1-meta">' + metaParts + "</div>" : "") +
              "</li>"
            );
          })
          .join("") +
        "</ul>"
      : '<p class="pvh-k1-meta">Đang cập nhật thông báo tuyển sinh lớp 10 mới nhất từ Sở GD&amp;ĐT TP.HCM.</p>';

    var statusBadgeHtml = isOfflineFallback
      ? '<span class="pvh-k1-badge-offline">Đang hiển thị bản lưu gần nhất (ngoại tuyến)</span>'
      : '<span class="pvh-k1-badge-live">Đã đồng bộ nguồn công khai Sở GD&amp;ĐT</span>';

    container.innerHTML =
      '<div class="section-header">' +
      '<h2 id="pvh-k1-admissions-heading" class="panel-heading">Tuyển sinh lớp 10</h2>' +
      '<a href="https://ts10.hcm.edu.vn/" target="_blank" rel="noopener noreferrer">Cổng ts10.hcm.edu.vn</a>' +
      "</div>" +
      '<div class="pvh-k1-body">' +
      '<div class="pvh-k1-summary-bar">' +
      "<div><strong>Thông tin công bố chính thức</strong> · Thông báo, lịch thi, chỉ tiêu &amp; điểm chuẩn lớp 10</div>" +
      '<a class="pvh-k1-cta" href="' +
      LOOKUP_PORTAL_URL +
      '">Xác nhận nhập học &amp; Chọn tổ hợp</a>' +
      "</div>" +
      itemsHtml +
      '<div class="pvh-k1-footer">' +
      '<span>Nguồn: <a href="' +
      primarySourceUrl +
      '" target="_blank" rel="noopener noreferrer">' +
      escapeHtml(primarySourceName) +
      "</a> · Cập nhật: <time>" +
      escapeHtml(formatViDateTime(latestFetchedAt)) +
      "</time></span>" +
      statusBadgeHtml +
      "</div>" +
      "</div>";
  }

  async function mount(customOptions) {
    var doc = (customOptions && customOptions.document) || globalScope.document;
    if (!doc) return null;
    ensureStylesInjected(doc);

    var container = (customOptions && customOptions.container) || ensureContainer(doc);
    if (!container) return null;

    var apiUrl =
      (customOptions && customOptions.apiUrl) ||
      container.getAttribute("data-api-url") ||
      DEFAULT_API_URL;

    try {
      var res = await globalScope.fetch(apiUrl, {
        method: "GET",
        headers: { Accept: "application/json" }
      });
      if (!res.ok) {
        throw new Error("HTTP " + res.status);
      }
      var raw = await res.json();
      var items = unwrapNewsArray(raw);
      writeCachedData(items);
      renderData(container, items, { fromLocalCache: false });
      return { source: "network", data: items };
    } catch {
      var cached = readCachedData();
      if (cached) {
        renderData(container, cached, { fromLocalCache: true });
        return { source: "cache", data: cached };
      }
      container.innerHTML =
        '<div class="section-header"><h2 id="pvh-k1-admissions-heading" class="panel-heading">Tuyển sinh lớp 10</h2></div>' +
        '<div class="pvh-k1-body"><p class="pvh-k1-meta">Tạm thời chưa kết nối được nguồn tin tuyển sinh công khai. Phụ huynh trúng tuyển có thể truy cập trực tiếp <a href="' +
        LOOKUP_PORTAL_URL +
        '">Cổng xác nhận nhập học bằng Mã tra cứu</a>.</p></div>';
      return { source: "empty", data: [] };
    }
  }

  var api = {
    CACHE_KEY: CACHE_KEY,
    DEFAULT_API_URL: DEFAULT_API_URL,
    escapeHtml: escapeHtml,
    renderData: renderData,
    mount: mount
  };

  globalScope.PvhK1AdmissionsWidget = api;

  if (globalScope.document && !globalScope.__PVH_DISABLE_K1_AUTOBOOT__) {
    if (globalScope.document.readyState === "loading") {
      globalScope.document.addEventListener("DOMContentLoaded", function () {
        void mount();
      });
    } else {
      void mount();
    }
  }
})(typeof window !== "undefined" ? window : globalThis);
