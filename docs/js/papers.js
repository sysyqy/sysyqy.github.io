import { initLibraryShell } from "./library-shell.js";
import { createLiquidHighlighter } from "./liquid.js";
import { escapeHtml, fetchWithTimeout } from "./utils.js";

initLibraryShell();

const listEl = document.getElementById("paper-list");
const filterEl = document.getElementById("paper-filter");
const filterPill = document.getElementById("paper-filter-pill");
const errorEl = document.getElementById("papers-error");

let papers = [];
let activeCategory = "全部";
let filterHighlighter = null;

const SKELETON_HTML = `
  <li class="paper-item paper-item-skeleton" aria-hidden="true">
    <div class="paper-row paper-row-skeleton">
      <span class="sk sk-no"></span>
      <span class="paper-row-body">
        <span class="sk sk-tag"></span>
        <span class="sk sk-title"></span>
        <span class="sk sk-line"></span>
        <span class="sk sk-meta"></span>
      </span>
    </div>
  </li>`;

function pad2(n) {
  return String(n).padStart(2, "0");
}

function formatDate(date) {
  return String(date || "").replaceAll("-", ".");
}

function readingLabel(paper) {
  const mins = Number(paper && paper.readMinutes);
  if (!Number.isFinite(mins) || mins <= 0) return "";
  return `约 ${Math.round(mins)} 分钟`;
}

function renderMeta(paper) {
  const parts = [formatDate(paper.date), readingLabel(paper)].filter(Boolean);
  return parts
    .map((part) => `<span>${escapeHtml(part)}</span>`)
    .join('<span class="meta-dot" aria-hidden="true">·</span>');
}

function setState(value) {
  window.__papersState = value;
  document.documentElement.dataset.papersState = value;
}

function createPaperItem(paper, originalIndex, order) {
  const item = document.createElement("li");
  item.className = "paper-item";
  item.style.setProperty("--enter-delay", `${Math.min(order, 6) * 55}ms`);
  const href = `./paper.html?slug=${encodeURIComponent(paper.slug)}`;
  const category = paper.category || "笔记";
  const summary = paper.summary || paper.subtitle || "";
  item.innerHTML = `
    <a class="paper-row" href="${href}" aria-label="阅读《${escapeHtml(paper.title || "")}》">
      <span class="paper-row-index" aria-hidden="true">${pad2(originalIndex + 1)}</span>
      <span class="paper-row-body">
        <span class="paper-row-kicker">${escapeHtml(category)}</span>
        <span class="paper-row-title">${escapeHtml(paper.title || "")}</span>
        ${summary ? `<span class="paper-row-summary">${escapeHtml(summary)}</span>` : ""}
        <span class="paper-row-meta">${renderMeta(paper)}</span>
      </span>
      <span class="paper-row-cta">
        <span>阅读</span>
        <span class="paper-row-arrow" aria-hidden="true">→</span>
      </span>
    </a>`;
  return item;
}

function renderList() {
  const indexed = papers.map((paper, index) => ({ paper, index }));
  const visible = indexed.filter(({ paper }) => activeCategory === "全部" || paper.category === activeCategory);

  listEl.hidden = false;
  listEl.removeAttribute("aria-busy");
  errorEl.hidden = true;
  errorEl.innerHTML = "";
  listEl.innerHTML = "";

  if (!visible.length) {
    const empty = document.createElement("li");
    empty.className = "paper-item paper-item-static";
    empty.innerHTML = '<div class="papers-empty">这个分类下暂时没有文章。</div>';
    listEl.appendChild(empty);
    return;
  }

  const fragment = document.createDocumentFragment();
  visible.forEach(({ paper, index }, order) => {
    fragment.appendChild(createPaperItem(paper, index, order));
  });
  listEl.appendChild(fragment);

  requestAnimationFrame(() => {
    listEl.querySelectorAll(".paper-item:not(.paper-item-static)").forEach((item) => {
      item.classList.add("is-ready");
    });
  });
}

function renderCategories() {
  if (!filterEl || !filterPill) return;
  const categories = [];
  papers.forEach((paper) => {
    if (paper.category && !categories.includes(paper.category)) categories.push(paper.category);
  });
  const all = ["全部", ...categories];

  filterEl.querySelectorAll(".filter-item").forEach((el) => el.remove());
  all.forEach((category) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `filter-item${category === activeCategory ? " active" : ""}`;
    btn.dataset.category = category;
    btn.textContent = category;
    btn.setAttribute("aria-pressed", category === activeCategory ? "true" : "false");
    filterEl.appendChild(btn);
  });

  if (!filterHighlighter) {
    filterHighlighter = createLiquidHighlighter(filterEl, filterPill, ".filter-item");
  }
  requestAnimationFrame(() => {
    filterHighlighter.refresh(true);
  });
}

function renderListError() {
  listEl.innerHTML = "";
  listEl.hidden = true;
  errorEl.hidden = false;
  errorEl.innerHTML = `
    <span>文库索引读取失败，请检查网络后再试。</span>
    <button type="button" class="btn-paper" id="papers-retry">重新读取</button>`;
}

function prefetchFirstArticle(paper) {
  if (!paper || !paper.contentFile) return;
  const run = () => {
    fetch(`./${paper.contentFile}`, { cache: "force-cache" }).catch(() => {});
  };
  if ("requestIdleCallback" in window) {
    window.requestIdleCallback(run, { timeout: 1500 });
  } else {
    window.setTimeout(run, 600);
  }
}

async function loadPapers() {
  if (!listEl) return;
  setState("loading");
  listEl.hidden = false;
  listEl.setAttribute("aria-busy", "true");
  listEl.innerHTML = SKELETON_HTML;
  errorEl.hidden = true;
  errorEl.innerHTML = "";

  try {
    const res = await fetchWithTimeout("./data/papers.json", { cache: "no-cache" }, 12000);
    if (!res.ok) throw new Error("文库索引未找到");
    const data = await res.json();
    papers = Array.isArray(data.papers) ? data.papers.filter((item) => item && item.slug) : [];
    if (!papers.length) {
      listEl.hidden = true;
      errorEl.hidden = false;
      errorEl.textContent = "文库暂时为空。";
      setState("ready");
      return;
    }
    renderCategories();
    renderList();
    prefetchFirstArticle(papers[0]);
    setState("ready");
  } catch {
    renderListError();
    setState("error");
  }
}

if (filterEl) {
  filterEl.addEventListener("click", (event) => {
    const btn = event.target && event.target.closest ? event.target.closest(".filter-item") : null;
    if (!btn) return;
    const category = btn.dataset.category || "全部";
    if (category === activeCategory) return;
    activeCategory = category;
    filterEl.querySelectorAll(".filter-item").forEach((el) => {
      const isActive = el === btn;
      el.classList.toggle("active", isActive);
      el.setAttribute("aria-pressed", isActive ? "true" : "false");
    });
    if (filterHighlighter) filterHighlighter.move(btn, false);
    renderList();
  });
}

if (errorEl) {
  errorEl.addEventListener("click", (event) => {
    const btn = event.target && event.target.closest ? event.target.closest("#papers-retry") : null;
    if (!btn) return;
    loadPapers();
  });
}

loadPapers();