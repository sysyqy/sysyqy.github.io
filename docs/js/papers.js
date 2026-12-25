import { initLibraryShell } from "./library-shell.js?v=20261225b";
import { createLiquidHighlighter } from "./liquid.js";
import { escapeHtml, fetchWithTimeout } from "./utils.js";

initLibraryShell();

const gridEl = document.getElementById("book-grid");
const toolbarEl = document.getElementById("papers-toolbar");
const filterEl = document.getElementById("paper-filter");
const filterPill = document.getElementById("paper-filter-pill");
const errorEl = document.getElementById("papers-error");

let papers = [];
let activeCategory = "全部";
let filterHighlighter = null;

const SKELETON_HTML = `
  <li class="book-item book-item-skeleton" aria-hidden="true">
    <span class="book-card book-card-skeleton">
      <span class="book-top">
        <span class="sk sk-no"></span>
        <span class="sk sk-tag"></span>
      </span>
      <span class="book-cover">
        <span class="sk sk-title"></span>
        <span class="sk sk-line"></span>
        <span class="sk sk-line"></span>
        <span class="sk sk-line short"></span>
      </span>
      <span class="book-meta"><span class="sk sk-meta"></span></span>
    </span>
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
    .join('<span class="book-meta-dot" aria-hidden="true"></span>');
}

function setState(value) {
  window.__papersState = value;
  document.documentElement.dataset.papersState = value;
}

function createBookItem(paper, originalIndex, order, isSingle = false) {
  const item = document.createElement("li");
  item.className = "book-item";
  item.style.setProperty("--enter-delay", `${Math.min(order, 6) * 70}ms`);
  const href = `./paper.html?slug=${encodeURIComponent(paper.slug)}`;
  const summary = paper.summary || paper.subtitle || "";
  const highlights = isSingle && Array.isArray(paper.highlights) ? paper.highlights.slice(0, 6) : [];
  const outlineHtml = highlights.length
    ? `<span class="book-outline" aria-hidden="true">
        <span class="book-outline-label">章节概览</span>
        ${highlights.map((h, i) => `<span class="book-outline-item"><span class="book-outline-no">${pad2(i + 1)}</span><span>${escapeHtml(String(h || ""))}</span></span>`).join("")}
      </span>`
    : "";
  item.innerHTML = `
    <a class="book-card" href="${href}" aria-label="阅读《${escapeHtml(paper.title || "")}》">
      <span class="book-fiber" aria-hidden="true"></span>
      <span class="book-veil" aria-hidden="true"></span>
      <span class="book-top">
        <span class="book-no">${pad2(originalIndex + 1)}</span>
      </span>
      <span class="book-cover">
        <span class="book-title">${escapeHtml(paper.title || "")}</span>
      </span>
      ${summary ? `<span class="book-summary">${escapeHtml(summary)}</span>` : ""}
      ${outlineHtml}
      <span class="book-meta">${renderMeta(paper)}</span>
      <span class="book-cta">
        <span>阅读</span>
        <span class="book-cta-arrow" aria-hidden="true">→</span>
      </span>
    </a>`;
  return item;
}

function renderShelf() {
  const indexed = papers.map((paper, index) => ({ paper, index }));
  const visible = indexed.filter(({ paper }) => activeCategory === "全部" || paper.category === activeCategory);

  gridEl.hidden = false;
  gridEl.removeAttribute("aria-busy");
  errorEl.hidden = true;
  errorEl.innerHTML = "";
  gridEl.innerHTML = "";

  if (!visible.length) {
    const empty = document.createElement("li");
    empty.className = "book-item book-item-static";
    empty.innerHTML = '<div class="papers-empty">这个分类下暂时没有文章。</div>';
    gridEl.appendChild(empty);
    return;
  }

  const isSingle = visible.length === 1 && Array.isArray(visible[0].paper.highlights) && visible[0].paper.highlights.length > 0;
  gridEl.classList.toggle("is-single", isSingle);
  const fragment = document.createDocumentFragment();
  visible.forEach(({ paper, index }, order) => {
    fragment.appendChild(createBookItem(paper, index, order, isSingle));
  });
  gridEl.appendChild(fragment);

  requestAnimationFrame(() => {
    gridEl.querySelectorAll(".book-item:not(.book-item-static)").forEach((item) => {
      item.classList.add("is-ready");
    });
  });
}

function renderCategories() {
  if (!filterEl || !filterPill || !toolbarEl) return;
  const categories = [];
  papers.forEach((paper) => {
    if (paper.category && !categories.includes(paper.category)) categories.push(paper.category);
  });

  // 文章较少时不显示冗余筛选条，书架保持干净平衡
  const hideToolbar = categories.length < 2 || papers.length <= 2;
  toolbarEl.hidden = hideToolbar;
  if (hideToolbar) return;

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

function renderShelfError() {
  gridEl.innerHTML = "";
  gridEl.hidden = true;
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
  if (!gridEl) return;
  setState("loading");
  gridEl.hidden = false;
  gridEl.setAttribute("aria-busy", "true");
  gridEl.innerHTML = SKELETON_HTML;
  errorEl.hidden = true;
  errorEl.innerHTML = "";

  try {
    const res = await fetchWithTimeout("./data/papers.json", { cache: "no-cache" }, 12000);
    if (!res.ok) throw new Error("文库索引未找到");
    const data = await res.json();
    papers = Array.isArray(data.papers) ? data.papers.filter((item) => item && item.slug) : [];
    if (!papers.length) {
      gridEl.hidden = true;
      errorEl.hidden = false;
      errorEl.textContent = "文库暂时为空。";
      setState("ready");
      return;
    }
    renderCategories();
    renderShelf();
    prefetchFirstArticle(papers[0]);
    setState("ready");
  } catch {
    renderShelfError();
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
    renderShelf();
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
