import { GALLERY_FILTERS, getGalleryByFilter, getGalleryRawRatio, getGalleryThumbSrc, pauseGalleryAuto, restartGalleryAuto, setGalleryThumbsOpen } from "./gallery.js";
import { openLightbox } from "./lightbox.js";
import { escapeHtml, pad2, prefersReducedMotion } from "./utils.js";
import { lockPageScroll, state, unlockPageScroll } from "./state.js";
import { createLiquidHighlighter } from "./liquid.js";
let galleryWallHighlighter = null;
let galleryWallTransitionToken = 0;
let galleryWallTransitionTimer = null;
let galleryWallCloseTimer = null;
let galleryWallCloseOnEnd = null;
let galleryWallCloseShell = null;
const galleryWallThumbSeen = new Set();
const WALL_TRANSITION_OUT_MS = 150;
const WALL_CLOSE_FALLBACK_MS = 380;

/* 全部相册墙：原比例拼图瀑布流 + 独立分类 + 分离式毛玻璃进出场 */
export function getGalleryWallFilterLabel(key) {
  const found = GALLERY_FILTERS.find((f) => f.key === key);
  return found ? found.label : "全部";
}

export function getGalleryWallThumbSrc(item) {
  const thumb = getGalleryThumbSrc(item);
  return /(?:^|\/)photos\/thumbs\//.test(thumb) ? thumb : "";
}

export function getGalleryWallColumnCount() {
  if (window.innerWidth <= 640) return 2;
  if (window.innerWidth <= 1024) return 3;
  return 4;
}

export function getGalleryWallGap() {
  if (window.innerWidth <= 640) return 8;
  if (window.innerWidth <= 1024) return 10;
  return 12;
}

export function syncGalleryWallCurrent(index) {
  const grid = document.getElementById("gallery-wall-grid");
  if (!grid) return;
  grid.querySelectorAll(".gallery-wall-item").forEach((el) => {
    el.classList.toggle("is-current", Number(el.dataset.wallIndex) === Number(index));
  });
}

export function bindGalleryWallThumbnails(grid) {
  grid.querySelectorAll(".gallery-wall-item").forEach((btn) => {
    const img = btn.querySelector("img");
    if (!img) {
      btn.classList.add("is-failed");
      return;
    }
    const url = img.getAttribute("src") || "";
    const reveal = (instant) => {
      if (!img.isConnected || !img.naturalWidth) return;
      galleryWallThumbSeen.add(url);
      if (instant) btn.classList.add("is-instant");
      btn.classList.add("is-loaded");
    };
    const fail = () => {
      btn.classList.remove("is-loaded");
      btn.classList.add("is-failed");
      img.remove();
    };
    if (galleryWallThumbSeen.has(url)) {
      btn.classList.add("is-instant", "is-loaded");
      img.addEventListener("error", fail, { once: true });
      return;
    }
    if (img.complete && img.naturalWidth > 0) {
      reveal(true);
      return;
    }
    img.addEventListener("load", () => {
      if (typeof img.decode === "function") img.decode().then(() => reveal(false)).catch(() => reveal(false));
      else reveal(false);
    }, { once: true });
    img.addEventListener("error", fail, { once: true });
  });
}

export function layoutGalleryWallColumns(grid, items) {
  const cols = getGalleryWallColumnCount();
  const gap = getGalleryWallGap();
  const scrollEl = document.getElementById("gallery-wall-scroll");
  const gridWidth = Math.max(240, grid.clientWidth || ((scrollEl ? scrollEl.clientWidth : 0) || 800) - 6);
  const colWidth = Math.max(80, (gridWidth - gap * (cols - 1)) / cols);
  const heights = new Array(cols).fill(0);
  const buckets = Array.from({ length: cols }, () => []);
  items.forEach((item, idx) => {
    const ratio = Math.max(0.1, getGalleryRawRatio(item));
    let best = 0;
    for (let c = 1; c < cols; c += 1) {
      if (heights[c] < heights[best] - 0.5) best = c;
    }
    heights[best] += colWidth / ratio + gap;
    const title = item.title || "未命名作品";
    const thumbSrc = getGalleryWallThumbSrc(item);
    const imgHtml = thumbSrc
      ? `<img src="${escapeHtml(thumbSrc)}" alt="${escapeHtml(title)}" loading="lazy" decoding="async" draggable="false" />`
      : "";
    buckets[best].push(`
      <button type="button" class="gallery-wall-item" data-wall-index="${idx}" style="--wall-ratio:${ratio.toFixed(6)};" aria-label="查看第 ${idx + 1} 张：${escapeHtml(title)}">
        ${imgHtml}
        <span class="gallery-wall-num" aria-hidden="true">${pad2(idx + 1)}</span>
      </button>
    `);
  });
  const columnsHtml = buckets.map((cards, i) => `<div class="gallery-wall-column" data-wall-col="${i}">${cards.join("")}</div>`).join("");
  grid.innerHTML = `<div class="gallery-wall-columns" style="--wall-cols:${cols};--wall-gap:${gap}px">${columnsHtml}</div>`;
  bindGalleryWallThumbnails(grid);
}

export function commitGalleryWallGrid(items, options = {}) {
  const grid = document.getElementById("gallery-wall-grid");
  if (!grid) return;
  const countEl = document.getElementById("gallery-wall-count");
  state.galleryWallItems = items;
  if (countEl) countEl.textContent = `${items.length} 张`;
  grid.classList.remove("is-leaving", "is-entering");
  layoutGalleryWallColumns(grid, items);
  syncGalleryWallCurrent(state.lightboxSource === "wall" && state.lightboxOpen ? state.lightboxIndex : -1);
  const scrollEl = document.getElementById("gallery-wall-scroll");
  if (scrollEl) scrollEl.scrollTop = 0;
  if (options.animateIn && !prefersReducedMotion()) {
    void grid.offsetWidth;
    grid.classList.add("is-entering");
    const token = galleryWallTransitionToken;
    clearTimeout(galleryWallTransitionTimer);
    galleryWallTransitionTimer = setTimeout(() => {
      if (token === galleryWallTransitionToken) grid.classList.remove("is-entering");
    }, 280);
  }
}

export function renderGalleryWallGrid(options = {}) {
  commitGalleryWallGrid(getGalleryByFilter(state.galleryWallFilter), options);
}

export function animateGalleryWallFilterChange() {
  const grid = document.getElementById("gallery-wall-grid");
  if (!grid) return;
  const token = ++galleryWallTransitionToken;
  clearTimeout(galleryWallTransitionTimer);
  grid.classList.remove("is-entering");
  if (prefersReducedMotion()) {
    commitGalleryWallGrid(getGalleryByFilter(state.galleryWallFilter));
    return;
  }
  grid.classList.add("is-leaving");
  galleryWallTransitionTimer = setTimeout(() => {
    if (token !== galleryWallTransitionToken || !state.galleryWallOpen) return;
    commitGalleryWallGrid(getGalleryByFilter(state.galleryWallFilter), { animateIn: true });
  }, WALL_TRANSITION_OUT_MS);
}

export function selectGalleryWallFilter(key, btn) {
  if (key === state.galleryWallFilter) return;
  state.galleryWallFilter = key;
  const host = document.getElementById("gallery-wall-filters");
  if (host) {
    host.querySelectorAll(".gallery-filter").forEach((b) => {
      const active = (b.dataset.wallFilter || "all") === key;
      b.classList.toggle("active", active);
      b.setAttribute("aria-selected", active ? "true" : "false");
      b.tabIndex = active ? 0 : -1;
    });
  }
  if (galleryWallHighlighter && btn) galleryWallHighlighter.move(btn, false);
  animateGalleryWallFilterChange();
}

export function renderGalleryWallFilters() {
  const host = document.getElementById("gallery-wall-filters");
  if (!host) return;
  host.innerHTML = `<span class="liquid-thumb gallery-filter-pill" id="gallery-wall-filter-pill" aria-hidden="true"></span>` + GALLERY_FILTERS.map((f) => {
    const active = state.galleryWallFilter === f.key;
    return `<button type="button" class="gallery-filter ${active ? "active" : ""}" role="tab" aria-selected="${active}" tabindex="${active ? 0 : -1}" data-wall-filter="${escapeHtml(f.key)}">${escapeHtml(f.label)}</button>`;
  }).join("");
  const pill = host.querySelector("#gallery-wall-filter-pill");
  galleryWallHighlighter = createLiquidHighlighter(host, pill, ".gallery-filter");
  host.querySelectorAll(".gallery-filter").forEach((btn) => {
    btn.addEventListener("click", () => selectGalleryWallFilter(btn.dataset.wallFilter || "all", btn));
  });
  if (host.dataset.wallFilterKeysBound !== "1") {
    host.dataset.wallFilterKeysBound = "1";
    host.addEventListener("keydown", (e) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
      const btn = e.target && e.target.closest ? e.target.closest(".gallery-filter") : null;
      if (!btn) return;
      const buttons = Array.from(host.querySelectorAll(".gallery-filter"));
      const current = buttons.indexOf(btn);
      if (current < 0) return;
      e.preventDefault();
      let next = current;
      if (e.key === "ArrowLeft") next = (current - 1 + buttons.length) % buttons.length;
      else if (e.key === "ArrowRight") next = (current + 1) % buttons.length;
      else if (e.key === "Home") next = 0;
      else if (e.key === "End") next = buttons.length - 1;
      const target = buttons[next];
      if (!target) return;
      target.focus();
      target.click();
    });
  }
}

export function setGalleryBackgroundInert(inert) {
  [".topbar-wrap", ".page", ".footer", "#to-top"].forEach((sel) => {
    const el = document.querySelector(sel);
    if (el) el.inert = Boolean(inert);
  });
}

export function cancelGalleryWallClose() {
  if (galleryWallCloseTimer !== null) {
    clearTimeout(galleryWallCloseTimer);
    galleryWallCloseTimer = null;
  }
  if (galleryWallCloseShell && galleryWallCloseOnEnd) {
    galleryWallCloseShell.removeEventListener("transitionend", galleryWallCloseOnEnd);
  }
  galleryWallCloseShell = null;
  galleryWallCloseOnEnd = null;
}

export function openGalleryWall() {
  const wall = document.getElementById("gallery-wall");
  if (!wall || state.galleryWallOpen) return;
  cancelGalleryWallClose();
  state.galleryWallOpen = true;
  state.galleryWallFilter = "all";
  state.galleryWallItems = [];
  setGalleryThumbsOpen(false);
  pauseGalleryAuto();
  galleryWallTransitionToken += 1;
  clearTimeout(galleryWallTransitionTimer);
  lockPageScroll("gallery-wall");
  wall.inert = false;
  wall.setAttribute("aria-hidden", "false");
  setGalleryBackgroundInert(true);
  renderGalleryWallFilters();
  renderGalleryWallGrid();
  void wall.offsetWidth;
  wall.classList.add("open");
  requestAnimationFrame(() => {
    if (galleryWallHighlighter) galleryWallHighlighter.refresh(true);
    if (!state.galleryWallOpen) return;
    const closeBtn = document.getElementById("gallery-wall-close");
    if (closeBtn) {
      try { closeBtn.focus({ preventScroll: true }); } catch (err) { closeBtn.focus(); }
    }
  });
}

export function closeGalleryWall() {
  const wall = document.getElementById("gallery-wall");
  if (!wall || !state.galleryWallOpen) return;
  if (state.lightboxOpen) return;
  state.galleryWallOpen = false;
  clearTimeout(galleryWallTransitionTimer);
  galleryWallTransitionToken += 1;
  const grid = document.getElementById("gallery-wall-grid");
  if (grid) grid.classList.remove("is-leaving", "is-entering");
  wall.classList.remove("open");
  cancelGalleryWallClose();
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    cancelGalleryWallClose();
    if (state.galleryWallOpen) return;
    wall.setAttribute("aria-hidden", "true");
    wall.inert = true;
    if (galleryWallHighlighter) galleryWallHighlighter.refresh(true);
    state.galleryWallItems = [];
    state.galleryWallFilter = "all";
    setGalleryBackgroundInert(false);
    unlockPageScroll("gallery-wall");
    const entry = document.getElementById("gallery-wall-open");
    if (entry) {
      try { entry.focus({ preventScroll: true }); } catch (err) { entry.focus(); }
    }
    restartGalleryAuto();
  };
  const shell = wall.querySelector(".gallery-wall-shell");
  if (shell && !prefersReducedMotion()) {
    const onEnd = (e) => {
      if (e.target === shell && e.propertyName === "transform") finish();
    };
    galleryWallCloseShell = shell;
    galleryWallCloseOnEnd = onEnd;
    shell.addEventListener("transitionend", onEnd);
    galleryWallCloseTimer = setTimeout(finish, WALL_CLOSE_FALLBACK_MS);
  } else {
    galleryWallCloseTimer = setTimeout(finish, 0);
  }
}

export function initGalleryWall() {
  const openBtn = document.getElementById("gallery-wall-open");
  const wall = document.getElementById("gallery-wall");
  const closeBtn = document.getElementById("gallery-wall-close");
  const grid = document.getElementById("gallery-wall-grid");
  if (!openBtn || !wall) return;
  openBtn.addEventListener("click", openGalleryWall);
  wall.querySelectorAll("[data-gallery-wall-close]").forEach((el) => {
    el.addEventListener("click", closeGalleryWall);
  });
  if (closeBtn) closeBtn.addEventListener("click", closeGalleryWall);
  if (grid) {
    grid.addEventListener("click", (e) => {
      const btn = e.target.closest(".gallery-wall-item");
      if (!btn) return;
      const idx = Number(btn.dataset.wallIndex) || 0;
      openLightbox(idx, { source: "wall", list: state.galleryWallItems });
    });
  }
  document.addEventListener("keydown", (e) => {
    if (!state.galleryWallOpen || state.lightboxOpen) return;
    if (e.key === "Escape") {
      e.preventDefault();
      closeGalleryWall();
      return;
    }
    if (e.key !== "Tab") return;
    const focusables = Array.from(wall.querySelectorAll('button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'))
      .filter((el) => !el.hidden && el.getClientRects().length > 0);
    if (!focusables.length) {
      e.preventDefault();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey) {
      if (document.activeElement === first || !wall.contains(document.activeElement)) {
        e.preventDefault();
        last.focus();
      }
    } else if (document.activeElement === last || !wall.contains(document.activeElement)) {
      e.preventDefault();
      first.focus();
    }
  });
  let wallResizeRaf = 0;
  window.addEventListener("resize", () => {
    if (!state.galleryWallOpen) return;
    if (galleryWallHighlighter) galleryWallHighlighter.refresh(true);
    cancelAnimationFrame(wallResizeRaf);
    wallResizeRaf = requestAnimationFrame(() => {
      if (!state.galleryWallOpen) return;
      const currentGrid = document.getElementById("gallery-wall-grid");
      if (!currentGrid) return;
      clearTimeout(galleryWallTransitionTimer);
      galleryWallTransitionToken += 1;
      currentGrid.classList.remove("is-leaving", "is-entering");
      const scrollEl = document.getElementById("gallery-wall-scroll");
      const prevScroll = scrollEl ? scrollEl.scrollTop : 0;
      layoutGalleryWallColumns(currentGrid, getGalleryByFilter(state.galleryWallFilter));
      syncGalleryWallCurrent(state.lightboxSource === "wall" && state.lightboxOpen ? state.lightboxIndex : -1);
      if (scrollEl) scrollEl.scrollTop = prevScroll;
    });
  });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      if (state.galleryWallOpen && galleryWallHighlighter) galleryWallHighlighter.refresh(true);
    }).catch(() => {});
  }
}
