/* The guide hub explains the real reader and account flows. */
(() => {
  const tabs = [...document.querySelectorAll("[data-guide-step]")];
  function selectStep(index, focus = false) {
    const selected = (index + tabs.length) % tabs.length;
    tabs.forEach((tab, i) => {
      tab.setAttribute("aria-selected", String(i === selected));
      tab.tabIndex = i === selected ? 0 : -1;
      document.getElementById(tab.getAttribute("aria-controls")).hidden = i !== selected;
    });
    if (focus) tabs[selected].focus();
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => selectStep(index));
    tab.addEventListener("keydown", event => {
      let next;
      if (["ArrowRight", "ArrowDown"].includes(event.key)) next = index + 1;
      if (["ArrowLeft", "ArrowUp"].includes(event.key)) next = index - 1;
      if (event.key === "Home") next = 0;
      if (event.key === "End") next = tabs.length - 1;
      if (next !== undefined) { event.preventDefault(); selectStep(next, true); }
    });
  });
  const input = document.getElementById("guide-search");
  const topics = [...document.querySelectorAll("[data-guide-topic]")];
  const fold = value => value.toLowerCase().replaceAll("đ", "d").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  input?.addEventListener("input", () => {
    const words = fold(input.value).trim().split(/\s+/).filter(Boolean);
    let count = 0;
    topics.forEach(topic => {
      const matches = words.every(word => fold(topic.dataset.search).includes(word));
      topic.hidden = !matches;
      if (matches) count++;
    });
    document.getElementById("guide-empty").hidden = count !== 0;
    document.getElementById("guide-search-status").textContent = count + " chủ đề phù hợp";
  });
})();
