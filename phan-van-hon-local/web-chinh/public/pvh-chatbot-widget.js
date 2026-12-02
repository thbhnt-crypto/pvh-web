"use strict";

/**
 * Floating Chatbot Widget cho Cổng thông tin công khai Trường THPT Phan Văn Hớn
 * (`phan-van-hon-local/web-chinh/public/index.html`).
 *
 * - Giữ nguyên giao diện & tương tác của Floating Chatbot Widget (nút tròn kéo thả tự hít cạnh,
 *   cửa sổ chat bo góc 22px neo động theo vị trí nút nổi, hiệu ứng nảy spring, gợi ý nhanh,
 *   3 chấm đang gõ, thanh nhập hình viên thuốc).
 * - Kết nối trực tiếp API Trợ lý AI công khai (`/api/v1/public/ai/suggestions`, `/api/v1/public/ai/ask`).
 * - Khử XSS 100% qua `escapeHtml` và kiểm tra giao thức URL trích dẫn an toàn.
 */
(function initPvhFloatingChatbotWidget(globalScope) {
  var BLUE = "#1668FF";
  var LAUNCHER = 64;
  var MARGIN = 20;
  var GAP = 14;
  var WIN_W = 372;
  var WIN_H = 580;
  var DRAG_THRESHOLD = 5;
  var STORAGE_KEY = "pvh-chatbot-widget-pos";
  var DEFAULT_DISCLAIMER = "Trợ lý chỉ dùng dữ liệu bạn được phép xem";
  var DEFAULT_SUGGESTIONS = [
    "Thông tin tuyển sinh lớp 10 và các tổ hợp môn tự chọn?",
    "Địa chỉ và thông tin liên hệ của Trường THPT Phan Văn Hớn?",
    "Quy định mượn sách tại Thư viện nhà trường thế nào?",
    "Điều kiện xét danh hiệu Học sinh Xuất sắc theo Thông tư 22?"
  ];

  function escapeHtml(value) {
    if (value === null || value === undefined) return "";
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function sanitizeHref(rawUrl) {
    if (typeof rawUrl !== "string") return "/";
    var trimmed = rawUrl.trim();
    if (
      trimmed.indexOf("https://") === 0 ||
      trimmed.indexOf("http://") === 0 ||
      (trimmed.indexOf("/") === 0 && trimmed.indexOf("//") !== 0)
    ) {
      return escapeHtml(trimmed);
    }
    return "/";
  }

  function formatSafeMarkdown(rawText) {
    if (!rawText) return "";
    var escaped = escapeHtml(rawText).replace(/\r\n/g, "\n");
    var lines = escaped.split("\n");
    var html = [];
    var inList = false;

    function formatInline(line) {
      return line
        .replace(/`([^`\n]+)`/g, '<code class="pvh-chat-code">$1</code>')
        .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
        .replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, "$1<em>$2</em>");
    }

    for (var i = 0; i < lines.length; i++) {
      var trimmed = lines[i].trim();
      if (!trimmed) {
        if (inList) {
          html.push("</ul>");
          inList = false;
        }
        continue;
      }
      var bullet = /^(?:[-•*])\s+(.+)$/.exec(trimmed);
      if (bullet) {
        if (!inList) {
          html.push('<ul class="pvh-chat-list">');
          inList = true;
        }
        html.push("<li>" + formatInline(bullet[1]) + "</li>");
      } else {
        if (inList) {
          html.push("</ul>");
          inList = false;
        }
        var heading = /^#{1,4}\s+(.+)$/.exec(trimmed);
        if (heading) {
          html.push('<div class="pvh-chat-heading">' + formatInline(heading[1]) + "</div>");
        } else {
          html.push('<div class="pvh-chat-para">' + formatInline(trimmed) + "</div>");
        }
      }
    }
    if (inList) html.push("</ul>");
    return html.join("");
  }

  function getCookie(name) {
    if (!globalScope.document || !globalScope.document.cookie) return null;
    var match = globalScope.document.cookie.match(new RegExp("(^|;\\s*)(" + name + ")=([^;]*)"));
    return match ? decodeURIComponent(match[3]) : null;
  }

  function clamp(v, min, max) {
    return Math.min(Math.max(v, min), Math.max(min, max));
  }

  function viewport() {
    return {
      w: globalScope.innerWidth || 1280,
      h: globalScope.innerHeight || 800
    };
  }

  function clampPos(p) {
    var vp = viewport();
    return {
      x: clamp(p.x, MARGIN, vp.w - LAUNCHER - MARGIN),
      y: clamp(p.y, MARGIN, vp.h - LAUNCHER - MARGIN)
    };
  }

  function snapPos(p) {
    var vp = viewport();
    var centerX = p.x + LAUNCHER / 2;
    return clampPos({ x: centerX < vp.w / 2 ? MARGIN : vp.w - LAUNCHER - MARGIN, y: p.y });
  }

  function readSavedPos() {
    var vp = viewport();
    var fallback = snapPos({ x: vp.w - LAUNCHER - MARGIN - 8, y: vp.h - LAUNCHER - MARGIN - 8 });
    try {
      if (!globalScope.localStorage) return fallback;
      var saved = globalScope.localStorage.getItem(STORAGE_KEY);
      if (!saved) return fallback;
      var parsed = JSON.parse(saved);
      if (
        parsed &&
        typeof parsed.x === "number" &&
        typeof parsed.y === "number" &&
        Number.isFinite(parsed.x) &&
        Number.isFinite(parsed.y)
      ) {
        return snapPos(parsed);
      }
    } catch {
      // Bỏ qua lỗi bộ nhớ cục bộ
    }
    return fallback;
  }

  function bubbleIconSvg(size) {
    var s = size || 30;
    return (
      '<svg width="' +
      s +
      '" height="' +
      s +
      '" viewBox="0 0 32 32" fill="none" aria-hidden="true">' +
      '<path d="M16 4C9.37 4 4 8.92 4 15c0 3.13 1.43 5.95 3.72 7.95L6.6 27.4a.8.8 0 0 0 1.13.9l5.03-2.5c1.03.2 2.11.3 3.24.3 6.63 0 12-4.92 12-11S22.63 4 16 4Z" fill="white"/>' +
      '<circle cx="11.6" cy="13.4" r="1.6" fill="' +
      BLUE +
      '"/>' +
      '<circle cx="20.4" cy="13.4" r="1.6" fill="' +
      BLUE +
      '"/>' +
      '<path d="M11 17.6c1.2 1.7 3 2.6 5 2.6s3.8-.9 5-2.6" stroke="' +
      BLUE +
      '" stroke-width="2" stroke-linecap="round"/>' +
      "</svg>"
    );
  }

  function sendIconSvg() {
    return (
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
      '<path d="M4.4 11.1 19.2 4.3c.7-.3 1.4.4 1.1 1.1l-6.8 14.8c-.3.7-1.3.6-1.5-.1l-1.6-5.4a1 1 0 0 0-.6-.6L4.4 12.6c-.7-.2-.8-1.2 0-1.5Z" fill="currentColor"/>' +
      "</svg>"
    );
  }

  function closeIconSvg(size) {
    var s = size || 18;
    return (
      '<svg width="' +
      s +
      '" height="' +
      s +
      '" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
      '<path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>' +
      "</svg>"
    );
  }

  function avatarHtml(size) {
    var s = size || 28;
    return (
      '<div class="pvh-chat-avatar" style="width:' +
      s +
      "px;height:" +
      s +
      'px">' +
      bubbleIconSvg(Math.round(s * 0.55)) +
      "</div>"
    );
  }

  function ensureStylesInjected(doc) {
    if (doc.getElementById("pvh-floating-chatbot-style")) return;
    var style = doc.createElement("style");
    style.id = "pvh-floating-chatbot-style";
    style.textContent = [
      "@keyframes pvhChatMsgIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}",
      "@keyframes pvhChatDotBounce{0%,80%,100%{transform:translateY(0);opacity:.45}40%{transform:translateY(-4px);opacity:1}}",
      "#to-top{bottom:98px !important}",
      ".pvh-chat-window{position:fixed;z-index:980;display:flex;flex-direction:column;overflow:hidden;border-radius:22px;background:#fff;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;-webkit-font-smoothing:antialiased;box-shadow:0 24px 60px -12px rgba(15,33,77,.35),0 8px 20px -8px rgba(15,33,77,.18);box-sizing:border-box}",
      ".pvh-chat-window *,.pvh-chat-window *::before,.pvh-chat-window *::after{box-sizing:border-box}",
      ".pvh-chat-avatar{position:relative;display:grid;flex-shrink:0;place-items:center;border-radius:9999px;background:#1668ff}",
      ".pvh-chat-header{display:flex;width:100%;align-items:center;gap:12px;border-bottom:1px solid #f1f5f9;background:#fff;padding:14px 16px;flex-shrink:0}",
      ".pvh-chat-header-avatar-wrap{position:relative;flex-shrink:0}",
      ".pvh-chat-header-online-dot{position:absolute;right:0;bottom:0;width:12px;height:12px;border-radius:9999px;border:2px solid #fff;background:#22c55e}",
      ".pvh-chat-header-info{min-width:0;flex:1}",
      ".pvh-chat-header-title{margin:0;font-size:15px;line-height:1.25;font-weight:600;color:#0f172a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
      ".pvh-chat-header-status{margin:2px 0 0;font-size:12px;line-height:1.3;color:#64748b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
      ".pvh-chat-icon-btn{display:grid;width:36px;height:36px;place-items:center;border:0;border-radius:9999px;background:transparent;color:#64748b;cursor:pointer;padding:0;transition:background-color .15s ease,color .15s ease}",
      ".pvh-chat-icon-btn:hover{background:#f1f5f9;color:#1e293b}",
      ".pvh-chat-icon-btn:focus-visible{outline:none;box-shadow:0 0 0 2px rgba(22,104,255,.4)}",
      ".pvh-chat-body{flex:1;overflow-y:auto;overflow-x:hidden;background:#eef1f5;padding:18px 14px}",
      ".pvh-chat-date-label{margin:0 0 14px;text-align:center;font-size:11px;font-weight:500;letter-spacing:.05em;color:#94a3b8;text-transform:uppercase}",
      ".pvh-chat-messages{display:flex;flex-direction:column;gap:10px}",
      ".pvh-chat-row-bot{display:flex;align-items:flex-end;gap:8px;animation:pvhChatMsgIn 260ms ease-out}",
      ".pvh-chat-row-user{display:flex;justify-content:flex-end;animation:pvhChatMsgIn 260ms ease-out}",
      ".pvh-chat-avatar-slot{width:28px;flex-shrink:0}",
      ".pvh-chat-bubble-bot{max-width:82%;min-width:0;border-radius:16px;background:#fff;padding:10px 14px;font-size:13.5px;line-height:1.55;color:#1e293b;overflow-wrap:anywhere;box-shadow:0 1px 2px rgba(15,33,77,.06)}",
      ".pvh-chat-bubble-bot--grouped-top{border-top-left-radius:6px}",
      ".pvh-chat-bubble-bot--tail{border-bottom-left-radius:6px}",
      ".pvh-chat-bubble-bot--error{border:1px solid #fca5a5;background:#fef2f2;color:#991b1b}",
      ".pvh-chat-bubble-user{max-width:80%;min-width:0;border-radius:16px 16px 6px 16px;background:#1668ff;padding:10px 14px;font-size:13.5px;line-height:1.55;color:#fff;overflow-wrap:anywhere}",
      ".pvh-chat-heading{font-weight:700;color:#173b5b;margin:4px 0}",
      ".pvh-chat-para{margin:0 0 4px}",
      ".pvh-chat-para:last-child{margin-bottom:0}",
      ".pvh-chat-list{margin:4px 0;padding-left:18px}",
      ".pvh-chat-list li{margin-bottom:2px}",
      ".pvh-chat-code{background:#f1f5f9;padding:1px 4px;border-radius:4px;font-size:.9em}",
      ".pvh-chat-citations{margin-top:8px;padding-top:8px;border-top:1px dashed #cbd5e1}",
      ".pvh-chat-citations-title{font-size:11.5px;font-weight:600;color:#475569;margin-bottom:4px}",
      ".pvh-chat-citation-link{display:block;font-size:12px;font-weight:500;color:#1668ff;text-decoration:none;margin-top:3px}",
      ".pvh-chat-citation-link:hover{text-decoration:underline}",
      ".pvh-chat-auth-cta{display:inline-block;margin-top:8px;padding:5px 10px;border-radius:9999px;border:1px solid #1668ff;color:#1668ff;font-size:12px;font-weight:500;text-decoration:none}",
      ".pvh-chat-auth-cta:hover{background:#1668ff;color:#fff}",
      ".pvh-chat-typing-bubble{display:inline-flex;align-items:center;gap:5px;border-radius:16px 16px 16px 6px;background:#fff;padding:13px 16px;box-shadow:0 1px 2px rgba(15,33,77,.06)}",
      ".pvh-chat-typing-dot{width:6px;height:6px;border-radius:9999px;background:#94a3b8;animation:pvhChatDotBounce 1.1s infinite ease-in-out}",
      ".pvh-chat-quick-replies{margin-top:14px;padding-left:36px;display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px}",
      ".pvh-chat-quick-btn{border-radius:9999px;border:1.5px solid #1668ff;background:#fff;padding:7px 13px;font-size:13px;line-height:1.35;font-weight:500;color:#1668ff;text-align:left;cursor:pointer;max-width:100%;transition:background-color .15s ease,color .15s ease,transform .1s ease}",
      ".pvh-chat-quick-btn:hover:not(:disabled){background:#1668ff;color:#fff}",
      ".pvh-chat-quick-btn:focus-visible{outline:none;box-shadow:0 0 0 2px rgba(22,104,255,.4)}",
      ".pvh-chat-quick-btn:active:not(:disabled){transform:scale(.95)}",
      ".pvh-chat-quick-btn:disabled{opacity:.5;cursor:not-allowed}",
      ".pvh-chat-footer{display:block;width:100%;border-top:1px solid #f1f5f9;background:#fff;padding:12px 12px 10px;flex-shrink:0}",
      ".pvh-chat-form{display:flex;width:100%;align-items:center;gap:8px;border-radius:9999px;border:1px solid #e2e8f0;background:#fff;padding:5px 5px 5px 15px;transition:border-color .15s ease}",
      ".pvh-chat-form:focus-within{border-color:#1668ff}",
      ".pvh-chat-input{width:100%;min-width:0;flex:1 1 auto;border:0;background:transparent;font-family:inherit;font-size:13.5px;line-height:1.4;color:#1e293b;outline:none;padding:4px 0}",
      ".pvh-chat-input:focus-visible{outline:none}",
      ".pvh-chat-input::placeholder{color:#94a3b8}",
      ".pvh-chat-send-btn{display:grid;width:36px;height:36px;flex-shrink:0;place-items:center;border:0;border-radius:9999px;background:#1668ff;color:#fff;cursor:pointer;padding:0;text-decoration:none;transition:filter .15s ease,transform .1s ease,opacity .15s ease}",
      ".pvh-chat-send-btn:focus-visible{outline:none;box-shadow:0 0 0 2px rgba(22,104,255,.4)}",
      ".pvh-chat-send-btn:hover:not(:disabled){filter:brightness(1.1)}",
      ".pvh-chat-send-btn:active:not(:disabled){transform:scale(.9)}",
      ".pvh-chat-send-btn:disabled{opacity:.35;cursor:not-allowed}",
      ".pvh-chat-disclaimer{display:block;width:100%;margin:8px 0 0;text-align:center;font-size:11px;line-height:1.35;color:#94a3b8}",
      ".pvh-chat-launcher{position:fixed;z-index:990;display:grid;place-items:center;border:0;border-radius:9999px;background:#1668ff;padding:0;touch-action:none;user-select:none;-webkit-user-select:none}",
      ".pvh-chat-launcher:focus-visible{outline:none;box-shadow:0 0 0 4px rgba(22,104,255,.35)}",
      ".pvh-chat-launcher-icon{position:absolute;inset:0;display:grid;place-items:center;color:#fff;transition:opacity 300ms ease,transform 300ms ease;pointer-events:none}",
      ".pvh-chat-launcher-dot{position:absolute;top:2px;right:2px;width:16px;height:16px;border-radius:9999px;border:3px solid #fff;background:#22c55e;pointer-events:none}",
      "@media print{.pvh-chat-window,.pvh-chat-launcher{display:none !important}}"
    ].join("\n");
    doc.head.appendChild(style);
  }

  function mount(customDoc) {
    var doc = customDoc || globalScope.document;
    if (!doc || !doc.body || doc.getElementById("pvh-floating-chatbot-root")) return null;
    ensureStylesInjected(doc);

    var state = {
      open: false,
      hasOpened: false,
      dragging: false,
      busy: false,
      pos: readSavedPos(),
      suggestions: DEFAULT_SUGGESTIONS.slice(),
      disclaimer: DEFAULT_DISCLAIMER,
      turns: [],
      pendingQuestion: null,
      errorMsg: null
    };

    var drag = null;
    var suppressClick = false;

    var root = doc.createElement("div");
    root.id = "pvh-floating-chatbot-root";

    var win = doc.createElement("div");
    win.className = "pvh-chat-window";
    win.setAttribute("role", "dialog");
    win.setAttribute("data-testid", "floating-chatbot-window");
    win.setAttribute("aria-label", "Trợ lý AI Cổng thông tin");
    win.setAttribute("aria-hidden", "true");

    win.innerHTML =
      '<div class="pvh-chat-header">' +
      '<div class="pvh-chat-header-avatar-wrap">' +
      avatarHtml(42) +
      '<span class="pvh-chat-header-online-dot" aria-hidden="true"></span>' +
      "</div>" +
      '<div class="pvh-chat-header-info">' +
      '<p class="pvh-chat-header-title">Trợ lý AI Nhà trường</p>' +
      '<p class="pvh-chat-header-status">Trực tuyến · Cổng thông tin công khai</p>' +
      "</div>" +
      '<button type="button" class="pvh-chat-icon-btn" data-role="close" aria-label="Thu gọn khung chat" title="Thu gọn">' +
      closeIconSvg(18) +
      "</button>" +
      "</div>" +
      '<div class="pvh-chat-body" data-role="body" aria-live="polite"></div>' +
      '<div class="pvh-chat-footer">' +
      '<form class="pvh-chat-form" data-role="form">' +
      '<input type="text" class="pvh-chat-input" data-role="input" maxlength="1000" placeholder="Nhập câu hỏi của bạn..." aria-label="Câu hỏi cho trợ lý" />' +
      '<button type="submit" class="pvh-chat-send-btn" data-role="send" aria-label="Gửi câu hỏi" disabled>' +
      sendIconSvg() +
      "</button>" +
      "</form>" +
      '<p class="pvh-chat-disclaimer" data-role="disclaimer">' +
      escapeHtml(DEFAULT_DISCLAIMER) +
      "</p>" +
      "</div>";

    var launcher = doc.createElement("button");
    launcher.type = "button";
    launcher.className = "pvh-chat-launcher";
    launcher.setAttribute("data-testid", "floating-chatbot-launcher");
    launcher.setAttribute("aria-label", "Hỏi trợ lý nhà trường");
    launcher.setAttribute("aria-expanded", "false");
    launcher.innerHTML =
      '<span class="pvh-chat-launcher-icon" data-role="icon-bubble">' +
      bubbleIconSvg(30) +
      "</span>" +
      '<span class="pvh-chat-launcher-icon" data-role="icon-close">' +
      closeIconSvg(26) +
      "</span>" +
      '<span class="pvh-chat-launcher-dot" aria-hidden="true"></span>';

    root.appendChild(win);
    root.appendChild(launcher);
    doc.body.appendChild(root);

    var bodyEl = win.querySelector('[data-role="body"]');
    var formEl = win.querySelector('[data-role="form"]');
    var inputEl = win.querySelector('[data-role="input"]');
    var sendBtn = win.querySelector('[data-role="send"]');
    var closeBtn = win.querySelector('[data-role="close"]');
    var disclaimerEl = win.querySelector('[data-role="disclaimer"]');
    var iconBubble = launcher.querySelector('[data-role="icon-bubble"]');
    var iconClose = launcher.querySelector('[data-role="icon-close"]');

    function applyGeometry() {
      var vp = viewport();
      var winW = Math.min(WIN_W, Math.max(280, vp.w - MARGIN * 2));
      var centerX = state.pos.x + LAUNCHER / 2;
      var centerY = state.pos.y + LAUNCHER / 2;
      var openLeft = centerX > vp.w / 2;
      var openUp = centerY > vp.h / 2;
      var spaceV = openUp
        ? state.pos.y - GAP - MARGIN
        : vp.h - (state.pos.y + LAUNCHER + GAP) - MARGIN;
      var maxSafeH = Math.max(260, vp.h - MARGIN * 2);
      var winH = Math.min(maxSafeH, Math.max(320, Math.min(WIN_H, spaceV)));
      var winLeft = clamp(openLeft ? state.pos.x + LAUNCHER - winW : state.pos.x, MARGIN, vp.w - winW - MARGIN);
      var winTop = clamp(openUp ? state.pos.y - GAP - winH : state.pos.y + LAUNCHER + GAP, MARGIN, vp.h - winH - MARGIN);
      var originX = clamp(centerX - winLeft, 0, winW);
      var originY = clamp(centerY - winTop, 0, winH);

      win.style.left = winLeft + "px";
      win.style.top = winTop + "px";
      win.style.width = winW + "px";
      win.style.height = winH + "px";
      win.style.transformOrigin = originX + "px " + originY + "px";
      win.style.transform = state.open ? "scale(1)" : "scale(0.4)";
      win.style.opacity = state.open ? "1" : "0";
      win.style.pointerEvents = state.open ? "auto" : "none";
      win.style.visibility = state.open ? "visible" : "hidden";
      win.style.transition = state.dragging
        ? "none"
        : state.open
          ? "transform 340ms cubic-bezier(0.2, 0.9, 0.25, 1.15), opacity 220ms ease-out, visibility 0s"
          : "transform 220ms cubic-bezier(0.4, 0, 1, 1), opacity 180ms ease-in, visibility 0s 220ms";
      win.setAttribute("aria-hidden", state.open ? "false" : "true");

      launcher.style.left = state.pos.x + "px";
      launcher.style.top = state.pos.y + "px";
      launcher.style.width = LAUNCHER + "px";
      launcher.style.height = LAUNCHER + "px";
      launcher.style.cursor = state.dragging ? "grabbing" : "grab";
      launcher.style.transform = state.dragging ? "scale(1.08)" : "scale(1)";
      launcher.style.transition = state.dragging
        ? "transform 150ms ease, box-shadow 150ms ease"
        : "left 380ms cubic-bezier(0.2, 0.9, 0.3, 1.1), top 380ms cubic-bezier(0.2, 0.9, 0.3, 1.1), transform 150ms ease, box-shadow 150ms ease";
      launcher.style.boxShadow = state.dragging
        ? "0 22px 40px -8px rgba(22, 104, 255, 0.6), 0 10px 18px -6px rgba(15, 33, 77, 0.35)"
        : "0 14px 30px -6px rgba(22, 104, 255, 0.55), 0 6px 14px -4px rgba(15, 33, 77, 0.3)";
      launcher.setAttribute("aria-expanded", state.open ? "true" : "false");
      launcher.setAttribute("aria-label", state.open ? "Đóng trợ lý nhà trường" : "Hỏi trợ lý nhà trường");

      iconBubble.style.opacity = state.open ? "0" : "1";
      iconBubble.style.transform = state.open ? "rotate(-90deg) scale(0.5)" : "none";
      iconClose.style.opacity = state.open ? "1" : "0";
      iconClose.style.transform = state.open ? "none" : "rotate(90deg) scale(0.5)";
    }

    function updateSendState() {
      sendBtn.disabled = state.busy || !inputEl.value.trim();
      inputEl.disabled = state.busy;
    }

    function renderMessages() {
      var parts = [];
      parts.push('<p class="pvh-chat-date-label">Hôm nay</p>');
      parts.push('<div class="pvh-chat-messages">');

      parts.push(
        '<div class="pvh-chat-row-bot"><div class="pvh-chat-avatar-slot"></div><div class="pvh-chat-bubble-bot">Xin chào! 👋 Chào mừng bạn đến với Trợ lý AI Trường THPT Phan Văn Hớn.</div></div>'
      );
      parts.push(
        '<div class="pvh-chat-row-bot"><div class="pvh-chat-avatar-slot">' +
          avatarHtml(28) +
          '</div><div class="pvh-chat-bubble-bot pvh-chat-bubble-bot--grouped-top pvh-chat-bubble-bot--tail">Mình có thể hỗ trợ tra cứu tuyển sinh lớp 10, quy chế Thông tư 22, thư viện và thủ tục nhà trường. Bạn cần tìm hiểu gì hôm nay?</div></div>'
      );

      for (var i = 0; i < state.turns.length; i++) {
        var t = state.turns[i];
        parts.push(
          '<div class="pvh-chat-row-user"><div class="pvh-chat-bubble-user">' +
            escapeHtml(t.question) +
            "</div></div>"
        );
        var citationsHtml = "";
        if (Array.isArray(t.citations) && t.citations.length > 0) {
          citationsHtml += '<div class="pvh-chat-citations"><div class="pvh-chat-citations-title">Nguồn trích dẫn tham khảo</div>';
          for (var c = 0; c < t.citations.length; c++) {
            var cit = t.citations[c];
            citationsHtml +=
              '<a class="pvh-chat-citation-link" href="' +
              sanitizeHref(cit.url) +
              '" target="_blank" rel="noopener noreferrer">↗ ' +
              escapeHtml(cit.title || "Tài liệu tham khảo") +
              (cit.revision ? " (bản " + escapeHtml(cit.revision) + ")" : "") +
              "</a>";
          }
          citationsHtml += "</div>";
        }
        var authHtml = "";
        if (t.status === "AUTH_REQUIRED" || t.status === "PERSONAL_TOOL_REQUIRED") {
          authHtml = '<div><a class="pvh-chat-auth-cta" href="/login">Đăng nhập cổng nội bộ</a></div>';
        }
        parts.push(
          '<div class="pvh-chat-row-bot"><div class="pvh-chat-avatar-slot">' +
            avatarHtml(28) +
            '</div><div class="pvh-chat-bubble-bot pvh-chat-bubble-bot--tail">' +
            formatSafeMarkdown(t.answer) +
            citationsHtml +
            authHtml +
            "</div></div>"
        );
      }

      if (state.busy) {
        if (state.pendingQuestion) {
          parts.push(
            '<div class="pvh-chat-row-user"><div class="pvh-chat-bubble-user">' +
              escapeHtml(state.pendingQuestion) +
              "</div></div>"
          );
        }
        parts.push(
          '<div class="pvh-chat-row-bot" role="status"><div class="pvh-chat-avatar-slot">' +
            avatarHtml(28) +
            '</div><div class="pvh-chat-typing-bubble" aria-label="Trợ lý đang trả lời">' +
            '<span class="pvh-chat-typing-dot" style="animation-delay:0ms"></span>' +
            '<span class="pvh-chat-typing-dot" style="animation-delay:140ms"></span>' +
            '<span class="pvh-chat-typing-dot" style="animation-delay:280ms"></span>' +
            "</div></div>"
        );
      }

      if (state.errorMsg) {
        parts.push(
          '<div class="pvh-chat-row-bot" role="alert"><div class="pvh-chat-avatar-slot">' +
            avatarHtml(28) +
            '</div><div class="pvh-chat-bubble-bot pvh-chat-bubble-bot--tail pvh-chat-bubble-bot--error">' +
            escapeHtml(state.errorMsg) +
            "</div></div>"
        );
      }

      parts.push("</div>");

      var quickList = [];
      if (!state.busy && state.turns.length === 0) {
        quickList = state.suggestions.slice(0, 4);
      } else if (!state.busy && state.turns.length > 0) {
        var last = state.turns[state.turns.length - 1];
        if (Array.isArray(last.suggestedQuestions) && last.suggestedQuestions.length > 0) {
          quickList = last.suggestedQuestions.slice(0, 3);
        }
      }

      if (quickList.length > 0) {
        parts.push('<div class="pvh-chat-quick-replies">');
        for (var q = 0; q < quickList.length; q++) {
          parts.push(
            '<button type="button" class="pvh-chat-quick-btn" data-quick-idx="' +
              q +
              '">' +
              escapeHtml(quickList[q]) +
              "</button>"
          );
        }
        parts.push("</div>");
      }

      bodyEl.innerHTML = parts.join("");
      disclaimerEl.textContent = state.disclaimer;

      var quickBtns = bodyEl.querySelectorAll("[data-quick-idx]");
      for (var b = 0; b < quickBtns.length; b++) {
        (function (btn, text) {
          btn.addEventListener("click", function () {
            void askQuestion(text);
          });
        })(quickBtns[b], quickList[Number(quickBtns[b].getAttribute("data-quick-idx"))]);
      }

      if (typeof bodyEl.scrollTo === "function") {
        bodyEl.scrollTo({ top: bodyEl.scrollHeight, behavior: "smooth" });
      }
      updateSendState();
    }

    async function loadSuggestions() {
      try {
        var res = await globalScope.fetch("/api/v1/public/ai/suggestions", {
          method: "GET",
          headers: { Accept: "application/json" },
          credentials: "include"
        });
        if (!res.ok) return;
        var json = await res.json();
        var data = json && json.data ? json.data : json;
        if (data && Array.isArray(data.suggestions) && data.suggestions.length > 0) {
          state.suggestions = data.suggestions.filter(function (s) {
            return typeof s === "string" && s.trim();
          });
        }
        if (data && typeof data.disclaimer === "string" && data.disclaimer.trim()) {
          state.disclaimer = data.disclaimer.trim();
        }
        renderMessages();
      } catch {
        // Dùng danh sách gợi ý mặc định khi không kết nối được máy chủ
      }
    }

    async function askQuestion(rawText) {
      var q = String(rawText || "").trim();
      if (!q || state.busy) return;

      state.busy = true;
      state.pendingQuestion = q;
      state.errorMsg = null;
      inputEl.value = "";
      renderMessages();

      try {
        try {
          await globalScope.fetch("/api/v1/auth/csrf", {
            method: "GET",
            credentials: "include"
          });
        } catch {
          // Bỏ qua nếu prefetch CSRF tạm thời lỗi
        }

        var headers = {
          Accept: "application/json",
          "Content-Type": "application/json"
        };
        var xsrf = getCookie("XSRF-TOKEN");
        if (xsrf) {
          headers["X-XSRF-TOKEN"] = xsrf;
        }

        var res = await globalScope.fetch("/api/v1/public/ai/ask", {
          method: "POST",
          headers: headers,
          credentials: "include",
          body: JSON.stringify({ question: q })
        });

        var payload = null;
        try {
          payload = await res.json();
        } catch {
          payload = null;
        }

        if (!res.ok) {
          if (res.status === 429) {
            throw new Error("Bạn gửi câu hỏi quá nhanh. Vui lòng đợi vài giây rồi thử lại.");
          }
          throw new Error("Hệ thống trợ lý đang bận xử lý. Vui lòng thử lại sau ít giây.");
        }

        var data = payload && payload.data ? payload.data : payload;
        state.turns.push({
          question: q,
          answer: (data && typeof data.answer === "string" && data.answer) || "Chưa có câu trả lời phù hợp.",
          citations: data && Array.isArray(data.citations) ? data.citations : [],
          status: data && data.status ? data.status : undefined,
          suggestedQuestions: data && Array.isArray(data.suggestedQuestions) ? data.suggestedQuestions : []
        });
        if (state.turns.length > 10) {
          state.turns = state.turns.slice(-10);
        }
      } catch (err) {
        state.errorMsg =
          err && err.message && !/failed to fetch|networkerror/i.test(err.message)
            ? err.message
            : "Không thể kết nối tới Trợ lý AI nhà trường. Vui lòng thử lại sau.";
      } finally {
        state.busy = false;
        state.pendingQuestion = null;
        renderMessages();
      }
    }

    function setOpen(nextOpen) {
      state.open = Boolean(nextOpen);
      if (state.open && !state.hasOpened) {
        state.hasOpened = true;
        void loadSuggestions();
      }
      applyGeometry();
      if (state.open) {
        globalScope.setTimeout(function () {
          inputEl.focus();
        }, 260);
      }
    }

    function savePos() {
      try {
        if (globalScope.localStorage) {
          globalScope.localStorage.setItem(STORAGE_KEY, JSON.stringify(state.pos));
        }
      } catch {
        // ignore
      }
    }

    launcher.addEventListener("pointerdown", function (e) {
      if (e.button !== 0) return;
      if (typeof launcher.setPointerCapture === "function") {
        try {
          launcher.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      }
      drag = {
        startX: e.clientX,
        startY: e.clientY,
        originX: state.pos.x,
        originY: state.pos.y,
        moved: false
      };
    });

    launcher.addEventListener("pointermove", function (e) {
      if (!drag) return;
      var dx = e.clientX - drag.startX;
      var dy = e.clientY - drag.startY;
      if (!drag.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      if (!drag.moved) {
        drag.moved = true;
        state.dragging = true;
      }
      state.pos = clampPos({ x: drag.originX + dx, y: drag.originY + dy });
      applyGeometry();
    });

    function finishDrag() {
      if (!drag) return;
      var moved = drag.moved;
      drag = null;
      if (moved) {
        suppressClick = true;
        state.dragging = false;
        state.pos = snapPos(state.pos);
        savePos();
        applyGeometry();
        globalScope.setTimeout(function () {
          suppressClick = false;
        }, 0);
      }
    }

    launcher.addEventListener("pointerup", finishDrag);
    launcher.addEventListener("pointercancel", finishDrag);
    launcher.addEventListener("click", function () {
      if (suppressClick) {
        suppressClick = false;
        return;
      }
      setOpen(!state.open);
    });

    closeBtn.addEventListener("click", function () {
      setOpen(false);
    });

    inputEl.addEventListener("input", updateSendState);
    formEl.addEventListener("submit", function (e) {
      e.preventDefault();
      void askQuestion(inputEl.value);
    });

    globalScope.addEventListener("resize", function () {
      state.pos = snapPos(state.pos);
      applyGeometry();
    });

    globalScope.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && state.open) {
        setOpen(false);
      }
    });

    renderMessages();
    applyGeometry();
    return { setOpen: setOpen };
  }

  globalScope.PvhFloatingChatbotWidget = { mount: mount };

  if (globalScope.document && !globalScope.__PVH_DISABLE_CHATBOT_AUTOBOOT__) {
    if (globalScope.document.readyState === "loading") {
      globalScope.document.addEventListener("DOMContentLoaded", function () {
        mount();
      });
    } else {
      mount();
    }
  }
})(typeof window !== "undefined" ? window : globalThis);
