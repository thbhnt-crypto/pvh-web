/* Theme motion and live news updates, with reduced-motion support. */
(() => {
  "use strict";
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const hero = document.querySelector(".school-slideshow");
  if (hero) {
    const slides = [...hero.querySelectorAll("[data-slide]")];
    const dots = [...hero.querySelectorAll("[data-slide-to]")];
    const pause = document.getElementById("slide-pause");
    let selected = 0;
    let paused = false;
    let touchStart;
    function show(number) {
      selected = (number + slides.length) % slides.length;
      slides.forEach((slide, index) => {
        const active = index === selected;
        slide.classList.toggle("active", active);
        slide.setAttribute("aria-hidden", String(!active));
        slide.querySelectorAll("a").forEach(link => link.tabIndex = active ? 0 : -1);
      });
      dots.forEach((dot, index) => dot.setAttribute("aria-pressed", String(index === selected)));
    }
    dots.forEach(dot => dot.addEventListener("click", () => show(Number(dot.dataset.slideTo))));
    hero.querySelectorAll("[data-slide-step]").forEach(control => {
      control.addEventListener("click", () => show(selected + Number(control.dataset.slideStep)));
    });
    pause.addEventListener("click", () => {
      paused = !paused;
      pause.setAttribute("aria-pressed", String(paused));
      pause.textContent = paused ? "Tiếp tục" : "Tạm dừng";
    });
    hero.addEventListener("keydown", event => {
      if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
      event.preventDefault();
      show(selected + (event.key === "ArrowRight" ? 1 : -1));
    });
    hero.addEventListener("pointerdown", event => {
      if (event.button !== 0 || event.target.closest("a,button")) return;
      touchStart = {x:event.clientX,y:event.clientY,id:event.pointerId};
      if (event.pointerType === "mouse") hero.setPointerCapture(event.pointerId);
    });
    hero.addEventListener("pointerup", event => {
      if (!touchStart || touchStart.id !== event.pointerId) return;
      const dx = event.clientX - touchStart.x;
      const dy = event.clientY - touchStart.y;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) show(selected + (dx < 0 ? 1 : -1));
      touchStart = undefined;
    });
    hero.addEventListener("pointercancel", () => {touchStart = undefined;});
    setInterval(() => {
      if (!paused && !reduced.matches && document.visibilityState === "visible" && !hero.matches(":hover, :focus-within")) {
        show(selected + 1);
      }
    }, 6000);
    show(0);
  }

  const observer = !reduced.matches && "IntersectionObserver" in window ? new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      }
    });
  }, {threshold: .07}) : null;
  function animate(scope) {
    if (!observer) return;
    scope.querySelectorAll(".quicklink-block__item,.library-link,.school-about-row,.school-guide-card,.school-support-visual,.block-blog > div,.book-item").forEach((item, index) => {
      if (item.classList.contains("school-reveal")) return;
      item.classList.add("school-reveal");
      item.style.transitionDelay = ((index % 4) * 55) + "ms";
      observer.observe(item);
    });
  }
  animate(document);
  reduced.addEventListener("change", () => {
    if (reduced.matches) {
      document.querySelectorAll(".school-reveal").forEach(item => {
        item.classList.add("is-visible");
        observer?.unobserve(item);
      });
    }
  });

  const help = document.getElementById("school-help-toggle");
  const panel = document.getElementById("school-help-panel");
  help?.addEventListener("click", () => {
    panel.hidden = !panel.hidden;
    help.setAttribute("aria-expanded", String(!panel.hidden));
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && panel && !panel.hidden) {
      panel.hidden = true;
      help.setAttribute("aria-expanded", "false");
      help.focus();
    }
  });

  const grid = document.getElementById("school-news-grid");
  let updating = false;
  let knownVersion;
  function create(tag, className, label) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (label) node.textContent = label;
    return node;
  }
  function card(item) {
    const outer = create("div", "mb-4 mt-3 col-12 " + (grid.dataset.newsMode === "home" ? "col-md-3" : "col-md-6 col-lg-4"));
    outer.dataset.newsId = item.id;
    const anchor = create("a", "border-0 card w-100 text-decoration-none library box-solid");
    anchor.href = "/tin-thpt/" + item.id;
    const frame = create("div", "img");
    const image = create("img", "card-img-top");
    if (item.photo) image.src = "/api/news/" + item.id + "/image";
    image.alt = item.title;
    image.loading = "lazy";
    image.referrerPolicy = "no-referrer";
    image.addEventListener("error", () => {
      frame.remove();
    }, {once: true});
    frame.append(image);
    const body = create("div", "card-body");
    body.append(create("h2", "card-heading", item.title),
      create("p", "school-news-source", item.sourceName), create("time", "school-news-date", item.date));
    if (item.photo) anchor.append(frame);
    anchor.append(body);
    outer.append(anchor);
    return outer;
  }
  async function updateNews() {
    if (!grid || updating || document.visibilityState !== "visible") return;
    updating = true;
    try {
      const response = await fetch("/api/news", {cache: "no-store", signal: AbortSignal.timeout(10000)});
      if (!response.ok) return;
      const data = await response.json();
      if (!Array.isArray(data.items) || !data.items.length) return;
      const mode = grid.dataset.newsMode;
      const filtered = mode === "activity" ? data.items.filter(item =>
        /học sinh|Olympic|hướng nghiệp|hội thi|học tập|tuyển sinh|thi tốt nghiệp|trí tuệ nhân tạo|văn hóa/i.test(item.title)) : data.items;
      const page = Math.max(1,Number(grid.dataset.newsPage) || 1);
      const visible = mode === "home" ? data.homeItems || filtered.slice(0,8) : filtered.slice((page-1)*30,page*30);
      const version = data.checkedAt + ":" + visible.map(item => item.id).join(",");
      if (version !== knownVersion) {
        const existing = [...grid.querySelectorAll("[data-news-id]")].map(item => item.dataset.newsId).join(",");
        if (existing !== visible.map(item => item.id).join(",")) {
          grid.replaceChildren(...visible.map(card));
          animate(grid);
        }
        knownVersion = version;
      }
      const status = document.getElementById("school-news-status");
      if (status) {
        const checked = new Date(data.checkedAt * 1000).toLocaleString("vi-VN");
        status.textContent = "Kiểm tra nguồn lúc " + checked + (data.failures?.length ? " · Một nguồn đang gián đoạn" : "");
      }
    } catch {
      // Existing headlines remain available while a source is temporarily unreachable.
    } finally {
      updating = false;
    }
  }
  setInterval(updateNews, 180000);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") updateNews(); });
  updateNews();

  document.querySelectorAll(".book img,.book-item img,.school-news-cover,.blog img").forEach(image => {
    image.addEventListener("error", () => {
      if (image.closest(".blog .img")) image.closest(".img").remove();
      else image.hidden = true;
    }, {once: true});
  });
})();
