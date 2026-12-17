import { initLibraryShell } from "./library-shell.js";
import { createLiquidHighlighter } from "./liquid.js";
import { escapeHtml, prefersReducedMotion, fetchWithTimeout } from "./utils.js";

initLibraryShell();

const grid = document.getElementById("book-grid");
const countEl = document.getElementById("papers-count");
const filterEl = document.getElementById("paper-filter");
const filterPill = document.getElementById("paper-filter-pill");
const statusEl = document.getElementById("papers-status");
const focusTitle = document.getElementById("focus-title");
const focusNo = document.getElementById("focus-no");
const focusCategory = document.getElementById("focus-category");
const focusSummary = document.getElementById("focus-summary");
const focusTags = document.getElementById("focus-tags");
const focusChapters = document.getElementById("focus-chapters");
const focusChaptersCount = document.getElementById("focus-chapters-count");
const focusRead = document.getElementById("focus-read");
const focusSlug = document.getElementById("focus-slug");

const navCenter = document.getElementById("nav-center");
const navPill = document.getElementById("nav-glass-pill");
const mobileNav = document.getElementById("mobile-nav");
const mobileNavPill = document.getElementById("mobile-nav-pill");

if (navCenter && navPill) createLiquidHighlighter(navCenter, navPill, ".nav-link");
if (mobileNav && mobileNavPill) createLiquidHighlighter(mobileNav, mobileNavPill, ".mobile-nav-link");

let papers = [];
let activeCategory = "全部";
let focusedSlug = "";
let filterHighlighter = null;
const chapterCache = new Map();
const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");

function pad2(n) {
  return String(n).padStart(2, "0");
}

function formatDate(date) {
  return String(date || "").replaceAll("-", ".");
}

function safeAccent(value) {
  return /^#[0-9a-fA-F]{6}$/.test(String(value || "")) ? value : "var(--paper-accent)";
}

function setStatus(text) {
  if (!statusEl) return;
  statusEl.textContent = text || "";
  statusEl.hidden = !text;
}

function renderTags(tags) {
  if (!focusTags) return;
  focusTags.innerHTML = (Array.isArray(tags) ? tags : [])
    .map((tag) => `<span class="paper-tag">${escapeHtml(tag)}</span>`)
    .join("");
}

function setFocusPanel(paper, index) {
  if (!paper) return;
  focusedSlug = paper.slug;
  if (focusNo) focusNo.textContent = formatDate(paper.date || "");
  if (focusCategory) focusCategory.textContent = paper.category || "未分类";
  if (focusTitle) focusTitle.textContent = paper.title;
  if (focusSummary) focusSummary.textContent = paper.summary || "";
  renderTags(paper.tags);
  if (focusRead) {
    focusRead.href = `./paper.html?slug=${encodeURIComponent(paper.slug)}`;
    focusRead.textContent = "阅读全文";
  }
  grid.querySelectorAll(".book-card").forEach((card) => {
    card.classList.toggle("is-focused", card.dataset.slug === paper.slug);
  });
  loadChapters(paper);
}

async function loadChapters(paper) {
  if (!focusChapters || !paper) return;
  if (chapterCache.has(paper.slug)) {
    renderChapters(chapterCache.get(paper.slug));
    return;
  }
  focusChapters.innerHTML = '<li><span class="focus-chapter-no">··</span><span>读取章节目录…</span></li>';
  if (focusChaptersCount) focusChaptersCount.textContent = "—";
  try {
    const res = await fetchWithTimeout(`./${paper.contentFile}`, { cache: "no-cache" }, 12000);
    if (!res.ok) throw new Error("内容未找到");
    const data = await res.json();
    const sections = Array.isArray(data.sections) ? data.sections : [];
    chapterCache.set(paper.slug, sections);
    if (focusedSlug === paper.slug) renderChapters(sections);
  } catch {
    if (focusedSlug === paper.slug) {
      focusChapters.innerHTML = '<li><span class="focus-chapter-no">··</span><span>目录读取失败，可直接翻到正文查看</span></li>';
      if (focusChaptersCount) focusChaptersCount.textContent = "—";
    }
  }
}

function renderChapters(sections) {
  if (!focusChapters) return;
  if (focusChaptersCount) focusChaptersCount.textContent = `${pad2(sections.length)} 节`;
  focusChapters.innerHTML = sections
    .map((section) => {
      const no = escapeHtml(section.number || "");
      const title = escapeHtml(section.title || "");
      return `<li><span class="focus-chapter-no">${no}</span><span>${title}</span></li>`;
    })
    .join("");
}

function attachTilt(card) {
  let rect = null;
  let raf = 0;
  let lastX = 0;
  let lastY = 0;

  const canTilt = () => finePointer.matches && !prefersReducedMotion();

  const apply = () => {
    raf = 0;
    if (!rect || !canTilt()) return;
    const nx = Math.min(1, Math.max(0, (lastX - rect.left) / rect.width));
    const ny = Math.min(1, Math.max(0, (lastY - rect.top) / rect.height));
    card.style.setProperty("--book-rx", `${((0.5 - ny) * 4.2).toFixed(2)}deg`);
    card.style.setProperty("--book-ry", `${((nx - 0.5) * 4.8).toFixed(2)}deg`);
    card.style.setProperty("--glint-x", `${(nx * rect.width).toFixed(1)}px`);
    card.style.setProperty("--glint-y", `${(ny * rect.height).toFixed(1)}px`);
  };

  const reset = () => {
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
    rect = null;
    card.style.setProperty("--book-rx", "0deg");
    card.style.setProperty("--book-ry", "0deg");
  };

  card.addEventListener("pointerenter", (event) => {
    if (event.pointerType === "touch" || !canTilt()) return;
    rect = card.getBoundingClientRect();
  });
  card.addEventListener("pointermove", (event) => {
    if (event.pointerType === "touch" || !rect || !canTilt()) return;
    lastX = event.clientX;
    lastY = event.clientY;
    if (!raf) raf = requestAnimationFrame(apply);
  });
  card.addEventListener("pointerleave", reset);
  card.addEventListener("pointercancel", reset);
  card.addEventListener("blur", reset);
}

function createBookCard(paper, index) {
  const card = document.createElement("a");
  card.className = "book-card";
  card.href = `./paper.html?slug=${encodeURIComponent(paper.slug)}`;
  card.dataset.slug = paper.slug;
  card.style.setProperty("--book-accent", safeAccent(paper.coverAccent));
  card.setAttribute("aria-label", `阅读《${paper.title}》`);

  card.innerHTML = `
    <span class="book-fiber" aria-hidden="true"></span>
    <span class="book-veil" aria-hidden="true"></span>
    <span class="book-glint" aria-hidden="true"></span>
    <span class="book-top">
      <span class="book-category">${escapeHtml(paper.category || "未分类")}</span>
    </span>
    <span class="book-cover">
      <span class="book-title">${escapeHtml(paper.title)}</span>
      <span class="book-subtitle">${escapeHtml(paper.subtitle || "")}</span>
    </span>
    <span class="book-summary">${escapeHtml(paper.summary || "")}</span>
    <span class="book-meta">
      <span>${escapeHtml(formatDate(paper.date))}</span>
    </span>
    <span class="book-cta">
      <span>阅读全文</span>
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M5 12h14M13 6l6 6-6 6"/>
      </svg>
    </span>
  `;

  card.addEventListener("pointerenter", () => setFocusPanel(paper, index));
  card.addEventListener("focus", () => setFocusPanel(paper, index));
  attachTilt(card);
  return card;
}

function renderBooks() {
  if (!grid) return;
  const indexed = papers.map((paper, index) => ({ paper, index }));
  const visible = indexed.filter(({ paper }) => activeCategory === "全部" || paper.category === activeCategory);
  grid.innerHTML = "";
  if (!visible.length) {
    const empty = document.createElement("div");
    empty.className = "papers-empty";
    empty.textContent = "这个分类下暂时没有文章。";
    grid.appendChild(empty);
  } else {
    visible.forEach(({ paper, index }) => grid.appendChild(createBookCard(paper, index)));
  }
  const note = document.createElement("div");
  note.className = "shelf-note";
  note.innerHTML = `
    <div class="shelf-note-kicker">写在前面</div>
    <div class="shelf-note-title">这里会写什么</div>
    <p class="shelf-note-text">做网站和小工具时留下的记录。有些是踩过的坑，有些是最后采用的做法，篇幅不长，尽量写清楚。</p>
  `;
  grid.appendChild(note);

  const first = visible[0];
  if (first) setFocusPanel(first.paper, first.index);
  if (countEl) countEl.textContent = `${pad2(visible.length)} / ${pad2(papers.length)} 册`;
  const totalEl = document.getElementById("papers-total");
  if (totalEl) totalEl.textContent = pad2(papers.length);
  const catCountEl = document.getElementById("papers-categories-count");
  if (catCountEl) catCountEl.textContent = pad2(new Set(papers.map((p) => p.category).filter(Boolean)).size);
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
    filterEl.appendChild(btn);
  });

  if (!filterHighlighter) {
    filterHighlighter = createLiquidHighlighter(filterEl, filterPill, ".filter-item");
  } else {
    filterHighlighter.refresh(true);
  }
  const activeBtn = filterEl.querySelector(".filter-item.active") || filterEl.querySelector(".filter-item");
  if (activeBtn && filterHighlighter) filterHighlighter.move(activeBtn, true);
}

if (filterEl) {
  filterEl.addEventListener("click", (event) => {
    const btn = event.target.closest(".filter-item");
    if (!btn) return;
    const category = btn.dataset.category || "全部";
    if (category === activeCategory) return;
    activeCategory = category;
    filterEl.querySelectorAll(".filter-item").forEach((el) => {
      el.classList.toggle("active", el === btn);
    });
    if (filterHighlighter) filterHighlighter.move(btn, false);
    renderBooks();
  });
}

async function loadPapers() {
  if (!grid) return;
  setStatus("正在读取文库…");
  try {
    const res = await fetchWithTimeout("./data/papers.json", { cache: "no-cache" }, 12000);
    if (!res.ok) throw new Error("文库索引未找到");
    const data = await res.json();
    papers = Array.isArray(data.papers) ? data.papers.filter((item) => item && item.slug) : [];
    if (!papers.length) {
      grid.innerHTML = '<div class="papers-empty">文库暂时为空。</div>';
      if (countEl) countEl.textContent = "00 / 00 册";
      setStatus("");
      return;
    }
    renderCategories();
    renderBooks();
    setStatus("");
  } catch {
    grid.innerHTML = '<div class="papers-empty">文库索引读取失败，请检查网络后再试。<button type="button" class="btn-paper" id="papers-retry">重新读取</button></div>';
    setStatus("");
    if (focusTitle) focusTitle.textContent = "暂时读不到文库";
    if (focusSummary) focusSummary.textContent = "文章索引没有成功加载，稍后可以再试一次。";
  }
}

if (grid) {
  grid.addEventListener("click", (event) => {
    const btn = event.target && event.target.closest ? event.target.closest("#papers-retry") : null;
    if (!btn) return;
    loadPapers();
  });
}

loadPapers();