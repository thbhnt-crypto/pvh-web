/* Interactions for the school's public books and its own reading accounts. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);

  function make(tag, className, text) {
    const item = document.createElement(tag);
    if (className) item.className = className;
    if (text) item.textContent = text;
    return item;
  }

  function button(label, className = "btn btn-primary") {
    const item = make("button", className, label);
    item.type = "button";
    return item;
  }

  function link(path, label, className = "") {
    const item = make("a", className, label);
    item.href = path;
    return item;
  }

  async function api(path, method = "GET", data) {
    const response = await fetch("/api/library" + path, {
      method, credentials: "same-origin", cache: "no-store",
      headers: data === undefined ? {} : {"Content-Type": "application/json"},
      body: data === undefined ? undefined : JSON.stringify(data),
      signal: AbortSignal.timeout(18000),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(result.error || "Thư viện đang gián đoạn. Hãy thử lại.");
      error.status = response.status;
      throw error;
    }
    return result;
  }

  function recoveryDialog(code) {
    const modal = make("dialog", "school-recovery-dialog");
    const heading = make("h2", "h4 text-primary", "Lưu mã khôi phục");
    const description = make("p", "", "Mã này dùng một lần để lấy lại tài khoản khi quên mật khẩu. Hãy giữ ở nơi riêng tư.");
    const value = make("code", "school-recovery-code", code);
    const download = button("Tải mã về máy", "btn btn-outline-primary");
    download.addEventListener("click", () => {
      const text = "Thư viện THPT Phan Văn Hớn\nMã khôi phục dùng một lần: " + code + "\n";
      const address = URL.createObjectURL(new Blob([text], {type: "text/plain;charset=utf-8"}));
      const anchor = link(address, "");
      anchor.download = "ma-khoi-phuc-thu-vien.txt";
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(address), 10000);
    });
    const next = button("Tiếp tục");
    next.dataset.recoveryContinue = "";
    next.addEventListener("click", () => modal.close());
    const actions = make("div", "d-flex flex-wrap gap-2 mt-3");
    actions.append(download, next);
    modal.append(heading, description, value, actions);
    document.body.append(modal);
    modal.showModal();
    return new Promise(resolve => modal.addEventListener("close", () => { modal.remove(); resolve(); }, {once: true}));
  }

  const safeNext = value => /^\/(?:sach\/\d{1,10}|doc-sach\/\d{1,10}|app|tai-khoan\/bao-mat|quan-tri)$/.test(value || "") ? value : "/app";

  async function borrow(bookId, trigger, status) {
    trigger.disabled = true;
    status.textContent = "Đang mở phiếu mượn…";
    try {
      await api("/loans", "POST", {postId: bookId});
      location.assign("/doc-sach/" + bookId);
    } catch (error) {
      if (error.status === 401) {
        location.assign("/app/login?" + new URLSearchParams({next: "/sach/" + bookId, borrow: String(bookId)}));
      } else {
        trigger.disabled = false;
        status.textContent = error.message;
      }
    }
  }

  document.querySelectorAll("[data-borrow]").forEach(trigger => {
    const status = document.querySelector(".open-feedback");
    trigger.addEventListener("click", () => borrow(Number(trigger.dataset.borrow), trigger, status));
    if (new URLSearchParams(location.search).get("borrow") === trigger.dataset.borrow) {
      borrow(Number(trigger.dataset.borrow), trigger, status);
    }
  });

  document.querySelectorAll("[data-download-epub]").forEach(trigger => {
    trigger.addEventListener("click", async () => {
      const status = document.querySelector(".open-feedback");
      trigger.disabled = true;
      status.textContent = "Đang chuẩn bị tệp EPUB…";
      try {
        const response = await fetch("/api/library/books/" + trigger.dataset.downloadEpub + "/epub",
          {cache: "no-store", signal: AbortSignal.timeout(120000)});
        if (!response.ok) {
          const message = await response.json().catch(() => ({}));
          throw new Error(message.error || "Chưa tải được tệp EPUB. Hãy thử lại.");
        }
        if (!response.headers.get("Content-Type")?.includes("application/epub+zip")) {
          throw new Error("Tệp tải về chưa đúng định dạng EPUB.");
        }
        const file = await response.blob();
        const address = URL.createObjectURL(file);
        const anchor = document.createElement("a");
        anchor.href = address;
        anchor.download = "gdl-" + trigger.dataset.downloadEpub + ".epub";
        anchor.click();
        setTimeout(() => URL.revokeObjectURL(address), 60000);
        status.textContent = "Đã tải tệp EPUB.";
      } catch (error) {
        status.textContent = error.name === "TimeoutError" ? "Nguồn đang phản hồi chậm. Hãy thử tải lại." : error.message;
      } finally {
        trigger.disabled = false;
      }
    });
  });

  const login = $("open-login");
  if (login) {
    let register = false;
    const submit = login.querySelector('button[type="submit"]');
    const toggle = $("open-register");
    const password = login.querySelector('[name="password"]');
    login.querySelector(".dlib-input-password-icon")?.addEventListener("click", () => {
      password.type = password.type === "password" ? "text" : "password";
    });
    toggle.addEventListener("click", () => {
      register = !register;
      submit.textContent = register ? "Đăng ký tài khoản" : "Đăng nhập";
      toggle.textContent = register ? "Tôi đã có tài khoản" : "Tạo tài khoản";
      password.autocomplete = register ? "new-password" : "current-password";
      $("login-status").textContent = "";
    });
    if (new URLSearchParams(location.search).get("tao") === "1") toggle.click();
    login.querySelectorAll("[data-location]").forEach(control => control.addEventListener("click", () => {
      location.assign(control.dataset.location);
    }));
    login.addEventListener("submit", async event => {
      event.preventDefault();
      submit.disabled = true;
      toggle.disabled = true;
      $("login-status").textContent = "Đang xác nhận…";
      const data = new FormData(login);
      try {
        const result = await api(register ? "/register" : "/login", "POST", {
          username: data.get("username"), password: data.get("password"),
        });
        if (result.recoveryCode) await recoveryDialog(result.recoveryCode);
        const query = new URLSearchParams(location.search);
        const next = safeNext(query.get("next"));
        const borrowed = query.get("borrow");
        location.assign(next + (borrowed && next === "/sach/" + borrowed ? "?borrow=" + borrowed : ""));
      } catch (error) {
        $("login-status").textContent = error.message;
        submit.disabled = false;
        toggle.disabled = false;
      }
    });
  }

  async function account() {
    const target = $("open-account");
    if (!target) return;
    try {
      const {user} = await api("/session");
      if (!user) {
        const box = make("div", "card border-0 shadow-sm p-4");
        box.append(make("p", "", "Đăng nhập để xem sách đang mượn và lịch sử đọc."),
          link("/app/login?next=/app", "Đăng nhập / Tạo tài khoản", "btn btn-primary align-self-start"));
        target.replaceChildren(box);
        return;
      }
      const {loans} = await api("/loans");
      const status = make("p", "open-feedback");
      status.setAttribute("role", "status");
      const heading = make("div", "d-flex align-items-center justify-content-between mb-3 gap-2");
      const logout = button("Đăng xuất", "btn btn-outline-primary");
      logout.addEventListener("click", async () => {
        logout.disabled = true;
        try {
          await api("/logout", "POST");
          location.assign("/");
        } catch (error) {
          status.textContent = error.message;
          logout.disabled = false;
        }
      });
      const actions = make("div", "d-flex flex-wrap gap-2");
      actions.append(link("/tai-khoan/bao-mat", "Bảo mật tài khoản", "btn btn-outline-primary"));
      if (user.role === "admin") actions.append(link("/quan-tri", "Quản trị thư viện", "btn btn-primary"));
      actions.append(logout);
      heading.append(make("p", "m-0", "Tài khoản · " + user.username), actions);
      const format = value => new Intl.DateTimeFormat("vi-VN", {dateStyle: "medium"}).format(value);
      const groups = [["Đang mượn", loans.filter(loan => loan.status === "active")],
        ["Lịch sử mượn", loans.filter(loan => loan.status !== "active")]];
      const panels = groups.map(([name, items]) => {
        const section = make("section", "card border-0 shadow-sm p-3 p-md-4 mb-4");
        section.append(make("h2", "h5 text-primary", name));
        if (!items.length) section.append(make("p", "text-muted mb-0", "Chưa có lượt mượn."));
        for (const loan of items) {
          const row = make("article", "open-loan");
          const cover = make("img", "open-account-cover");
          cover.src = "/api/library/books/" + loan.postId + "/cover";
          cover.alt = loan.title;
          cover.referrerPolicy = "no-referrer";
          const copy = make("div", "open-loan-copy");
          const title = make("h3", "h6");
          title.append(link("/sach/" + loan.postId, loan.title));
          copy.append(title, make("p", "small text-muted mb-0", "Mượn " + format(loan.borrowedAt) + " · " +
            (loan.status === "active" ? "Hạn " + format(loan.dueAt) :
              (loan.status === "returned" ? "Đã trả " : "Hết hạn ") + format(loan.closedAt))));
          row.append(cover, copy);
          if (loan.status === "active") {
            const actions = make("div", "open-account-actions");
            const back = button("Trả sách", "btn btn-outline-primary");
            back.addEventListener("click", async () => {
              back.disabled = true;
              try {
                await api("/loans/" + loan.id + "/return", "POST");
                account();
              } catch (error) {
                status.textContent = error.message;
                back.disabled = false;
              }
            });
            actions.append(link("/doc-sach/" + loan.postId, "Đọc tiếp", "btn btn-primary"), back);
            row.append(actions);
          }
          section.append(row);
        }
        return section;
      });
      target.replaceChildren(heading, status, ...panels);
    } catch (error) {
      target.textContent = error.message;
    }
  }

  async function read() {
    const target = $("open-reader");
    if (!target) return;
    const bookId = Number(target.dataset.book);
    const status = $("read-status");
    const next = $("read-next");
    const previous = $("read-prev");
    const select = $("read-page");
    let loan = null;
    try {
      const data = await api("/books/" + bookId + "/content");
      try {
        loan = (await api("/loans")).loans.find(row => row.status === "active" && row.postId === bookId);
      } catch {}
      const pages = data.pages;
      let position = Math.max(0, Math.min(loan?.page || 0, pages.length - 1));
      let saving = false;
      pages.forEach((page, index) => {
        const option = make("option", "", "Trang " + (index + 1));
        option.value = index;
        select.append(option);
      });
      function controls() {
        previous.disabled = saving || position === 0;
        next.disabled = saving || position === pages.length - 1;
        select.disabled = saving;
      }
      function paint() {
        const content = pages[position].blocks.map(block => {
          if (block.type === "text") return make("div", "reading-text", block.value);
          if (block.type === "audio") {
            const player = make("audio", "reading-audio");
            player.controls = true;
            player.preload = "none";
            player.src = block.src;
            player.setAttribute("aria-label", "Âm thanh của trang sách");
            const wrapper = make("div", "reading-audio-block");
            const unavailable = make("p", "small text-muted", "Tệp âm thanh ở nguồn hiện chưa truy cập được. Bạn vẫn có thể đọc chữ và xem hình trên trang này.");
            unavailable.hidden = true;
            player.addEventListener("error", () => { player.hidden = true; unavailable.hidden = false; });
            wrapper.append(player, unavailable);
            return wrapper;
          }
          const figure = make("figure");
          const image = make("img");
          image.src = block.src;
          image.alt = block.alt || "Minh họa trong sách";
          image.referrerPolicy = "no-referrer";
          const missing = make("p", "small text-muted", "Hình minh họa đang tải lại từ nguồn.");
          missing.hidden = true;
          image.addEventListener("error", () => { image.hidden = true; missing.hidden = false; });
          figure.append(image, missing);
          return figure;
        });
        $("read-sheet").replaceChildren(...content);
        select.value = position;
        $("read-count").textContent = (position + 1) + " / " + pages.length;
        controls();
      }
      async function flip(value) {
        if (saving || value < 0 || value >= pages.length || value === position) return;
        position = value;
        saving = Boolean(loan);
        paint();
        if (!loan) return;
        status.textContent = "Đang lưu vị trí…";
        try {
          await api("/loans/" + loan.id + "/progress", "POST", {page: position});
          status.textContent = "Đã lưu trang " + (position + 1) + ".";
        } catch (error) {
          status.textContent = error.message;
        } finally {
          saving = false;
          controls();
        }
      }
      previous.addEventListener("click", () => flip(position - 1));
      next.addEventListener("click", () => flip(position + 1));
      select.addEventListener("change", () => flip(Number(select.value)));
      target.addEventListener("keydown", event => {
        if (event.target === select || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
        event.preventDefault();
        flip(position + (event.key === "ArrowRight" ? 1 : -1));
      });
      status.textContent = (data.cached ? "Đang đọc bản đã lưu. " : "") +
        (loan ? "Vị trí đọc được lưu cùng lượt mượn." : "Mượn sách để lưu vị trí đọc trong tài khoản.");
      paint();
    } catch (error) {
      status.textContent = error.message;
      next.disabled = previous.disabled = select.disabled = true;
    }
  }

  async function security() {
    const target = $("account-security");
    if (!target) return;
    const session = await api("/session");
    if (!session.user) {
      target.replaceChildren(link("/app/login?next=/tai-khoan/bao-mat", "Đăng nhập để quản lý tài khoản", "btn btn-primary"));
      return;
    }
    for (const [id, path] of [["change-password-form", "/change-password"], ["recovery-code-form", "/recovery-code"]]) {
      const form = $(id);
      form.addEventListener("submit", async event => {
        event.preventDefault();
        const submit = form.querySelector("button[type=submit]");
        const status = form.querySelector("[role=status]");
        submit.disabled = true;
        status.textContent = "Đang xử lý…";
        try {
          const result = await api(path, "POST", Object.fromEntries(new FormData(form)));
          form.reset();
          status.textContent = result.changed ? "Đã đổi mật khẩu và kết thúc các phiên đăng nhập cũ." : "Đã tạo mã mới.";
          if (result.recoveryCode) await recoveryDialog(result.recoveryCode);
        } catch (error) { status.textContent = error.message; }
        finally { submit.disabled = false; }
      });
    }
  }

  const resetForm = $("reset-password-form");
  resetForm?.addEventListener("submit", async event => {
    event.preventDefault();
    const submit = resetForm.querySelector("button[type=submit]");
    const status = resetForm.querySelector("[role=status]");
    submit.disabled = true;
    status.textContent = "Đang kiểm tra…";
    try {
      await api("/reset-password", "POST", Object.fromEntries(new FormData(resetForm)));
      resetForm.reset();
      status.textContent = "Đã đặt lại mật khẩu. Bạn có thể đăng nhập bằng mật khẩu mới.";
    } catch (error) { status.textContent = error.message; }
    finally { submit.disabled = false; }
  });

  account();
  read();
  security().catch(error => {
    if ($("account-security")) $("account-security").textContent = error.message;
  });
})();
