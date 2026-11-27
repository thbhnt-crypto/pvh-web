/* Administration uses the same protected account session as the reader. */
(async () => {
  "use strict";
  const root = document.getElementById("admin-library");
  if (!root) return;
  function node(tag, cls, text) {
    const value = document.createElement(tag);
    if (cls) value.className = cls;
    if (text !== undefined) value.textContent = text;
    return value;
  }
  function button(text, cls = "btn btn-primary") {
    const value = node("button", cls, text);
    value.type = "button";
    return value;
  }
  function link(path, text) {
    const value = node("a", "", text);
    value.href = path;
    return value;
  }
  async function api(path, method = "GET", body) {
    const response = await fetch("/api/library" + path, {
      method, cache: "no-store", signal: AbortSignal.timeout(20000),
      headers: body === undefined ? {} : {"Content-Type": "application/json"},
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Chưa kết nối được quản trị.");
    return data;
  }
  const format = value => value ? new Date(value).toLocaleString("vi-VN") : "—";
  const status = node("p", "open-feedback");
  status.setAttribute("role", "status");
  const tabs = node("div", "admin-tabs");
  tabs.setAttribute("role", "tablist");
  const area = node("section", "admin-panel");
  let selected = "summary";
  let ticket = 0;
  let polling;
  const names = {summary: "Tổng quan", users: "Tài khoản", loans: "Phiếu mượn", contact: "Thông tin trường"};
  const controls = {};
  function table(headers, rows) {
    const wrap = node("div", "table-responsive");
    const value = node("table", "table admin-table");
    const heading = node("tr");
    for (const text of headers) heading.append(node("th", "", text));
    const head = node("thead", "table-light");
    head.append(heading);
    const body = node("tbody");
    for (const row of rows) {
      const tr = node("tr");
      for (const content of row) {
        const td = node("td");
        td.append(content instanceof Node ? content : document.createTextNode(String(content)));
        tr.append(td);
      }
      body.append(tr);
    }
    value.append(head, body);
    wrap.append(value);
    return wrap;
  }
  function pager(data, move) {
    const nav = node("nav", "d-flex flex-wrap align-items-center gap-2 mt-3");
    nav.setAttribute("aria-label", "Trang dữ liệu quản trị");
    const previous = button("Trang trước", "btn btn-sm btn-outline-primary");
    previous.disabled = data.skip === 0;
    previous.addEventListener("click", () => move(Math.max(0, data.skip - data.limit)));
    const next = button("Trang sau", "btn btn-sm btn-outline-primary");
    next.disabled = data.skip + data.limit >= data.total;
    next.addEventListener("click", () => move(data.skip + data.limit));
    const text = data.total ? (data.skip + 1) + "–" + Math.min(data.skip + data.limit, data.total) + " / " + data.total : "0 kết quả";
    nav.append(previous, node("span", "small text-muted", text), next);
    return nav;
  }
  async function recovery(user) {
    const modal = node("dialog", "school-recovery-dialog");
    const form = node("form");
    form.append(node("h2", "h5 text-primary", "Cấp mã khôi phục cho " + user.username));
    const label = node("label", "form-label d-block", "Mật khẩu quản trị hiện tại");
    const input = node("input", "form-control mt-2");
    input.type = "password";
    input.name = "currentPassword";
    input.autocomplete = "current-password";
    input.required = true;
    label.append(input);
    const feedback = node("p", "open-feedback mt-2");
    feedback.setAttribute("role", "status");
    const submit = button("Cấp mã");
    submit.type = "submit";
    const close = button("Đóng", "btn btn-outline-primary");
    close.addEventListener("click", () => modal.close());
    const actions = node("div", "d-flex gap-2 mt-3");
    actions.append(submit, close);
    form.append(label, feedback, actions);
    modal.append(form);
    document.body.append(modal);
    modal.addEventListener("close", () => modal.remove(), {once: true});
    form.addEventListener("submit", async event => {
      event.preventDefault();
      submit.disabled = true;
      try {
        const result = await api("/admin/users/" + user.id + "/recovery", "POST", {currentPassword: input.value});
        input.value = "";
        label.remove();
        submit.remove();
        feedback.replaceChildren(node("p", "", "Giữ mã riêng tư và chuyển cho đúng chủ tài khoản."),
          node("code", "school-recovery-code", result.recoveryCode));
      } catch (error) {
        feedback.textContent = error.message;
        submit.disabled = false;
      }
    });
    modal.showModal();
  }
  async function show(id, live = false) {
    selected = id;
    const current = ++ticket;
    clearTimeout(polling);
    Object.entries(controls).forEach(([key, value]) => value.setAttribute("aria-selected", String(key === id)));
    if (!live) {
      status.textContent = "";
      area.replaceChildren(node("p", "", "Đang tải…"));
    }
    try {
      if (id === "summary") {
        const data = await api("/admin/summary");
        if (current !== ticket) return;
        const stats = node("div", "admin-grid");
        for (const [value, label] of [[data.books, "Sách đọc GDL"], [data.textbooks || 0, "Sách giáo khoa THPT"], [data.users, "Tài khoản"],
          [data.loans.active, "Phiếu đang mượn"], [data.loans.expired, "Phiếu hết hạn"], [data.resources, "Học liệu THPT"]]) {
          const item = node("div", "admin-stat");
          item.append(node("strong", "", value), node("span", "", label));
          stats.append(item);
        }
        const sync = button(data.sync.running ? "Đang đồng bộ…" : "Đồng bộ sách và tin mới");
        sync.disabled = data.sync.running;
        sync.addEventListener("click", async () => {
          sync.disabled = true;
          try {
            await api("/admin/sync", "POST");
            status.textContent = "Đã bắt đầu kiểm tra nguồn.";
            show("summary", true);
          } catch (error) { status.textContent = error.message; sync.disabled = false; }
        });
        const checked = node("p", "admin-source-status", "Danh mục kiểm tra lúc " + format(data.catalogCheckedAt) +
          " · Tin giáo dục " + data.news.items.length + " bài" +
          (data.news.failures.length ? " · Một nguồn đang gián đoạn" : ""));
        area.replaceChildren(node("h2", "h5 text-primary", "Hoạt động thư viện"), stats, checked, sync);
        if (data.sync.running) polling = setTimeout(() => show("summary", true), 1800);
      } else if (id === "users") {
        const form = node("form", "d-flex flex-wrap gap-2 mb-3");
        const keyword = node("input", "form-control");
        keyword.placeholder = "Tìm tên tài khoản";
        keyword.setAttribute("aria-label", "Tên tài khoản");
        const search = button("Tìm kiếm");
        search.type = "submit";
        const result = node("div");
        form.append(keyword, search);
        area.replaceChildren(node("h2", "h5 text-primary", "Quản lý tài khoản"), form, result);
        let offset = 0;
        let requestId = 0;
        async function load() {
          const latest = ++requestId;
          const data = await api("/admin/users?" + new URLSearchParams({key: keyword.value, skip: String(offset)}));
          if (current !== ticket || latest !== requestId) return;
          const rows = data.users.map(user => {
            const action = button("Cấp mã khôi phục", "btn btn-sm btn-outline-primary");
            action.addEventListener("click", () => recovery(user));
            return [user.username, user.role === "admin" ? "Quản trị" : "Bạn đọc",
              format(user.created_at * 1000), user.active_loans, action];
          });
          result.replaceChildren(table(["Tên tài khoản", "Quyền", "Ngày tạo", "Đang mượn", "Thao tác"], rows),
            pager(data, value => { offset = value; load().catch(error => status.textContent = error.message); }));
          if (!rows.length) result.append(node("p", "text-muted", "Không có tài khoản phù hợp."));
        }
        form.addEventListener("submit", event => {
          event.preventDefault();
          offset = 0;
          load().catch(error => status.textContent = error.message);
        });
        await load();
      } else if (id === "loans") {
        const label = node("label", "form-label", "Trạng thái phiếu");
        const filter = node("select", "form-select mb-3");
        for (const [value, text] of [["all", "Tất cả"], ["active", "Đang mượn"], ["returned", "Đã trả"], ["expired", "Hết hạn"]]) {
          const option = node("option", "", text);
          option.value = value;
          filter.append(option);
        }
        label.append(filter);
        const list = node("div");
        area.replaceChildren(node("h2", "h5 text-primary", "Quản lý phiếu mượn"), label, list);
        let offset = 0;
        let requestId = 0;
        async function load() {
          const latest = ++requestId;
          const data = await api("/admin/loans?" + new URLSearchParams({status: filter.value, skip: String(offset)}));
          if (current !== ticket || latest !== requestId) return;
          const rows = data.loans.map(loan => {
            const state = {active: "Đang mượn", returned: "Đã trả", expired: "Hết hạn"}[loan.status];
            const action = node("span", "", "—");
            if (loan.status === "active") {
              const back = button("Ghi nhận trả", "btn btn-sm btn-outline-primary");
              back.addEventListener("click", async () => {
                back.disabled = true;
                try {
                  await api("/admin/loans/" + loan.id + "/return", "POST");
                  status.textContent = "Đã ghi nhận trả sách.";
                  await load();
                } catch (error) { status.textContent = error.message; back.disabled = false; }
              });
              action.replaceChildren(back);
            }
            return [loan.username, link("/sach/" + loan.postId, loan.title), state, format(loan.dueAt), action];
          });
          list.replaceChildren(table(["Bạn đọc", "Sách", "Trạng thái", "Hạn phiếu", "Thao tác"], rows),
            pager(data, value => { offset = value; load().catch(error => status.textContent = error.message); }));
          if (!rows.length) list.append(node("p", "text-muted", "Chưa có phiếu phù hợp."));
        }
        filter.addEventListener("change", () => {
          offset = 0;
          load().catch(error => status.textContent = error.message);
        });
        await load();
      } else {
        const data = await api("/admin/summary");
        if (current !== ticket) return;
        const form = node("form");
        form.id = "admin-contact-form";
        const grid = node("div", "row g-3");
        for (const [name, title] of [["address", "Địa chỉ"], ["phone", "Điện thoại"], ["email", "Email"],
          ["website", "Website"], ["contactUrl", "Trang liên hệ"], ["source", "Nguồn địa chỉ"], ["sourceTitle", "Tên nguồn"]]) {
          const field = node("label", name === "address" ? "col-12 form-label" : "col-md-6 form-label", title);
          const input = node("input", "form-control mt-1");
          input.name = name;
          input.value = data.contact[name] || "";
          if (name === "email") input.type = "email";
          else if (["website", "contactUrl", "source"].includes(name)) input.type = "url";
          input.maxLength = name === "address" ? 350 : 250;
          field.append(input);
          grid.append(field);
        }
        const submit = button("Lưu thông tin");
        submit.type = "submit";
        submit.classList.add("mt-3");
        form.append(grid, submit);
        form.addEventListener("submit", async event => {
          event.preventDefault();
          submit.disabled = true;
          try {
            await api("/admin/contact", "POST", Object.fromEntries(new FormData(form)));
            status.textContent = "Đã lưu. Chân trang thư viện sẽ dùng thông tin này.";
          } catch (error) { status.textContent = error.message; }
          finally { submit.disabled = false; }
        });
        area.replaceChildren(node("h2", "h5 text-primary", "Thông tin trường và nguồn trích dẫn"), form);
      }
    } catch (error) {
      if (current === ticket) {
        status.textContent = error.message;
        area.replaceChildren(link("/app/login?next=/quan-tri", "Đăng nhập bằng tài khoản quản trị"));
      }
    }
  }
  try {
    const {user} = await api("/session");
    if (!user || user.role !== "admin") {
      root.replaceChildren(node("p", "alert alert-info", "Trang này dành cho tài khoản quản trị thư viện."),
        link("/app/login?next=/quan-tri", "Đăng nhập quản trị"));
      return;
    }
    for (const [id, name] of Object.entries(names)) {
      const control = button(name, "");
      control.setAttribute("role", "tab");
      control.dataset.adminTab = id;
      control.addEventListener("click", () => show(id));
      controls[id] = control;
      tabs.append(control);
    }
    root.replaceChildren(tabs, status, area);
    await show("summary");
  } catch (error) { root.textContent = error.message; }
})();
