import { GALLERY_FILTERS, getGalleryList, getGalleryRawRatio, getGalleryThumbSrc, pauseGalleryAuto, restartGalleryAuto, setGalleryThumbsOpen } from "./gallery.js";
import { openLightbox } from "./lightbox.js";
import { escapeHtml, pad2, prefersReducedMotion } from "./utils.js";
import { lockPageScroll, state, unlockPageScroll } from "./state.js";
import { createLiquidHighlighter } from "./liquid.js";
import { UNLOCATED_PLACE, getPlaceLabel, initMapAlbum, refreshMapAlbum, renderMapAlbum, resizeMapAlbum, showMapAlbum } from "./map-album.js";

/* 全部相册墙：按时间分段 / 按分类 / 离线地图相册 + 原比例拼图瀑布流 */
const WALL_VIEWS = [
  { key: "time", label: "按时间" },
  { key: "category", label: "按分类" },
  { key: "map", label: "地图相册" }
];
let galleryWallModeHighlighter = null;
let galleryWallFilterHighlighter = null;
let wallTransitionToken = 0;
let wallTransitionTimer = null;
let wallTransitionEndTimer = null;
let galleryWallCloseTimer = null;
let galleryWallCloseOnEnd = null;
let galleryWallCloseShell = null;
let wallResizeRaf = 0;
const galleryWallThumbSeen = new Set();
const WALL_TRANSITION_OUT_MS = 150;
const WALL_CLOSE_FALLBACK_MS = 380;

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

export function bindGalleryWallThumbnails(root) {
  if (!root) return;
  root.querySelectorAll(".gallery-wall-item").forEach((btn) => {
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

function itemDateKey(item) {
  return String((item && item.takenAt) || "");
}

function sortByTakenDesc(items) {
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const da = itemDateKey(a.item);
      const db = itemDateKey(b.item);
      if (da && db && da !== db) return db.localeCompare(da);
      if (da && !db) return -1;
      if (!da && db) return 1;
      return a.index - b.index;
    })
    .map((x) => x.item);
}

function matchesPlace(item, place) {
  if (!place || place === "all") return true;
  if (place === UNLOCATED_PLACE) {
    return !item || !item.location || !Array.isArray(item.coords) || item.coords.length < 2;
  }
  const loc = String((item && item.location) || "");
  if (Array.isArray(place)) return place.includes(loc);
  return loc === place;
}

function getWallItems() {
  const all = getGalleryList();
  let items = all;
  if (state.galleryWallView === "category" && state.galleryWallFilter !== "all") {
    items = all.filter((it) => it && it.category === state.galleryWallFilter);
  } else if (state.galleryWallView === "map" && state.galleryWallPlace !== "all") {
    items = all.filter((it) => it && matchesPlace(it, state.galleryWallPlace));
  }
  return sortByTakenDesc(items);
}

function buildWallGroups(items) {
  if (state.galleryWallView === "time") {
    const groups = [];
    const byKey = new Map();
    items.forEach((item) => {
      const taken = String((item && item.takenAt) || "").trim();
      const match = taken.match(/^(\d{4})-(\d{2})/);
      const month = match ? Number(match[2]) : 0;
      const valid = Boolean(match && month >= 1 && month <= 12);
      const key = valid ? `${match[1]}-${match[2]}` : "unknown";
      const label = valid ? `${match[1]} 年 ${month} 月` : "未标日期";
      let group = byKey.get(key);
      if (!group) {
        group = { key, label, count: 0, entries: [], showHead: true };
        byKey.set(key, group);
        groups.push(group);
      }
      group.entries.push(item);
      group.count += 1;
    });
    return groups;
  }
  if (state.galleryWallView === "map") {
    const label = getPlaceLabel(state.galleryWallPlace);
    return [{
      key: "map-place",
      label,
      count: items.length,
      entries: items,
      showHead: state.galleryWallPlace !== "all"
    }];
  }
  return [{
    key: "category",
    label: getGalleryWallFilterLabel(state.galleryWallFilter),
    count: items.length,
    entries: items,
    showHead: false
  }];
}

function buildColumnsHtml(entries, colCount, gap, colWidth) {
  const heights = new Array(colCount).fill(0);
  const buckets = Array.from({ length: colCount }, () => []);
  entries.forEach(({ item, wallIndex }) => {
    const ratio = Math.max(0.1, getGalleryRawRatio(item));
    let best = 0;
    for (let c = 1; c < colCount; c += 1) {
      if (heights[c] < heights[best] - 0.5) best = c;
    }
    heights[best] += colWidth / ratio + gap;
    const title = (item && item.title) || "未命名作品";
    const thumbSrc = getGalleryWallThumbSrc(item);
    const taken = String((item && item.takenAt) || "").trim();
    const dateLabel = /^\d{4}-\d{2}-\d{2}/.test(taken) ? taken.slice(0, 10).replace(/-/g, ".") : "";
    const locationLabel = String((item && item.location) || "").trim();
    const meta = [locationLabel, dateLabel].filter(Boolean).join(" · ");
    const imgHtml = thumbSrc
      ? `<img src="${escapeHtml(thumbSrc)}" alt="${escapeHtml(title)}" loading="lazy" decoding="async" draggable="false" />`
      : "";
    buckets[best].push(`
      <button type="button" class="gallery-wall-item${meta ? " has-meta" : ""}" data-wall-index="${wallIndex}" style="--wall-ratio:${ratio.toFixed(6)};" aria-label="查看第 ${wallIndex + 1} 张：${escapeHtml(meta || title)}">
        ${imgHtml}
        ${meta ? `<span class="gallery-wall-meta" aria-hidden="true">${escapeHtml(meta)}</span>` : ""}
        <span class="gallery-wall-num" aria-hidden="true">${pad2(wallIndex + 1)}</span>
      </button>
    `);
  });
  return buckets.map((cards, i) => `<div class="gallery-wall-column" data-wall-col="${i}">${cards.join("")}</div>`).join("");
}

export function layoutGalleryWallSections(grid, groups) {
  if (!grid) return;
  const cols = getGalleryWallColumnCount();
  const gap = getGalleryWallGap();
  const scrollEl = document.getElementById("gallery-wall-scroll");
  const gridWidth = Math.max(240, grid.clientWidth || ((scrollEl ? scrollEl.clientWidth : 0) || 800) - 6);
  const colWidth = Math.max(80, (gridWidth - gap * (cols - 1)) / cols);
  const indexMap = new Map();
  state.galleryWallItems.forEach((item, idx) => {
    if (!indexMap.has(item)) indexMap.set(item, idx);
  });
  const html = groups.map((group) => {
    const entries = group.entries.map((item) => ({ item, wallIndex: indexMap.get(item) ?? 0 }));
    const columnsHtml = entries.length
      ? `<div class="gallery-wall-columns" style="--wall-cols:${cols};--wall-gap:${gap}px">${buildColumnsHtml(entries, cols, gap, colWidth)}</div>`
      : `<div class="gallery-wall-empty">这个地点暂时没有照片</div>`;
    const headHtml = group.showHead
      ? `<div class="gallery-wall-group-head">
          <h4 class="gallery-wall-group-title">${escapeHtml(group.label)}</h4>
          <span class="gallery-wall-group-count num">${group.count} 张</span>
          <span class="gallery-wall-group-rule" aria-hidden="true"></span>
        </div>`
      : "";
    return `<section class="gallery-wall-group" data-wall-group="${escapeHtml(group.key)}">${headHtml}${columnsHtml}</section>`;
  }).join("");
  grid.innerHTML = html;
  bindGalleryWallThumbnails(grid);
}

function updateWallCount(items) {
  const countEl = document.getElementById("gallery-wall-count");
  if (!countEl) return;
  const total = getGalleryList().length;
  const filtered = (state.galleryWallView === "category" && state.galleryWallFilter !== "all")
    || (state.galleryWallView === "map" && state.galleryWallPlace !== "all");
  countEl.textContent = filtered ? `${items.length} / ${total} 张` : `${items.length} 张`;
}

function renderCurrentWall(options = {}) {
  const grid = document.getElementById("gallery-wall-grid");
  if (!grid) return;
  const items = getWallItems();
  state.galleryWallItems = items;
  updateWallCount(items);
  grid.classList.remove("is-leaving", "is-entering");
  layoutGalleryWallSections(grid, buildWallGroups(items));
  syncGalleryWallCurrent(state.lightboxSource === "wall" && state.lightboxOpen ? state.lightboxIndex : -1);
  if (!options.keepScroll) {
    const scrollEl = document.getElementById("gallery-wall-scroll");
    if (scrollEl) scrollEl.scrollTop = 0;
  }
  if (options.animateIn && !prefersReducedMotion()) {
    void grid.offsetWidth;
    grid.classList.add("is-entering");
    const token = wallTransitionToken;
    clearTimeout(wallTransitionEndTimer);
    wallTransitionEndTimer = setTimeout(() => {
      if (token === wallTransitionToken) grid.classList.remove("is-entering");
    }, 280);
  }
}

function refreshWallHighlighters(instant = false) {
  if (galleryWallModeHighlighter) galleryWallModeHighlighter.refresh(instant);
  const filtersHost = document.getElementById("gallery-wall-filters");
  if (galleryWallFilterHighlighter && filtersHost && !filtersHost.hidden) {
    galleryWallFilterHighlighter.refresh(instant);
  }
  if (state.galleryWallView === "map") refreshMapAlbum();
}

function animateWallChange(commit, options = {}) {
  const grid = document.getElementById("gallery-wall-grid");
  const map = document.getElementById("gallery-map-panel");
  const token = ++wallTransitionToken;
  clearTimeout(wallTransitionTimer);
  clearTimeout(wallTransitionEndTimer);
  if (!grid || prefersReducedMotion()) {
    if (grid) grid.classList.remove("is-leaving", "is-entering");
    if (map) map.classList.remove("is-leaving", "is-entering");
    commit();
    return;
  }
  const mapWasVisible = Boolean(map && !map.hidden && options.animateMap);
  grid.classList.remove("is-entering");
  grid.classList.add("is-leaving");
  if (mapWasVisible) {
    map.classList.remove("is-entering");
    map.classList.add("is-leaving");
  }
  wallTransitionTimer = setTimeout(() => {
    if (token !== wallTransitionToken || !state.galleryWallOpen) return;
    commit();
    grid.classList.remove("is-leaving");
    void grid.offsetWidth;
    grid.classList.add("is-entering");
    if (map) {
      map.classList.remove("is-leaving");
      if (options.animateMap && !map.hidden) {
        map.classList.remove("is-entering");
        void map.offsetWidth;
        map.classList.add("is-entering");
      }
    }
    wallTransitionEndTimer = setTimeout(() => {
      if (token !== wallTransitionToken) return;
      grid.classList.remove("is-entering");
      if (map) map.classList.remove("is-entering");
    }, 290);
  }, WALL_TRANSITION_OUT_MS);
}

function bindTablistKeyboard(host, selector) {
  if (!host || host.dataset.wallKeysBound === "1") return;
  host.dataset.wallKeysBound = "1";
  host.addEventListener("keydown", (e) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    const btn = e.target && e.target.closest ? e.target.closest(selector) : null;
    if (!btn) return;
    const buttons = Array.from(host.querySelectorAll(selector));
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

export function renderGalleryWallModes() {
  const host = document.getElementById("gallery-wall-modes");
  if (!host) return;
  host.innerHTML = `<span class="liquid-thumb gallery-filter-pill" id="gallery-wall-mode-pill" aria-hidden="true"></span>` + WALL_VIEWS.map((view) => {
    const active = state.galleryWallView === view.key;
    return `<button type="button" class="gallery-filter ${active ? "active" : ""}" role="tab" aria-selected="${active}" tabindex="${active ? 0 : -1}" data-wall-view="${view.key}">${escapeHtml(view.label)}</button>`;
  }).join("");
  const pill = host.querySelector("#gallery-wall-mode-pill");
  galleryWallModeHighlighter = createLiquidHighlighter(host, pill, ".gallery-filter");
  host.querySelectorAll(".gallery-filter").forEach((btn) => {
    btn.addEventListener("click", () => selectWallView(btn.dataset.wallView || "time"));
  });
  bindTablistKeyboard(host, ".gallery-filter");
}

export function renderGalleryWallFilters() {
  const host = document.getElementById("gallery-wall-filters");
  if (!host) return;
  host.hidden = state.galleryWallView !== "category";
  host.innerHTML = `<span class="liquid-thumb gallery-filter-pill" id="gallery-wall-filter-pill" aria-hidden="true"></span>` + GALLERY_FILTERS.map((f) => {
    const active = state.galleryWallFilter === f.key;
    return `<button type="button" class="gallery-filter ${active ? "active" : ""}" role="tab" aria-selected="${active}" tabindex="${active ? 0 : -1}" data-wall-filter="${escapeHtml(f.key)}">${escapeHtml(f.label)}</button>`;
  }).join("");
  const pill = host.querySelector("#gallery-wall-filter-pill");
  galleryWallFilterHighlighter = createLiquidHighlighter(host, pill, ".gallery-filter");
  host.querySelectorAll(".gallery-filter").forEach((btn) => {
    btn.addEventListener("click", () => selectGalleryWallFilter(btn.dataset.wallFilter || "all", btn));
  });
  bindTablistKeyboard(host, ".gallery-filter");
  if (!host.hidden) {
    requestAnimationFrame(() => {
      if (galleryWallFilterHighlighter && !host.hidden) galleryWallFilterHighlighter.refresh(true);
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

export function selectWallView(key) {
  if (!WALL_VIEWS.some((v) => v.key === key) || state.galleryWallView === key) return;
  state.galleryWallView = key;
  state.galleryWallFilter = "all";
  state.galleryWallPlace = "all";
  const modesHost = document.getElementById("gallery-wall-modes");
  if (modesHost) {
    modesHost.querySelectorAll(".gallery-filter").forEach((btn) => {
      const active = btn.dataset.wallView === key;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
      btn.tabIndex = active ? 0 : -1;
    });
    if (galleryWallModeHighlighter) {
      const activeBtn = modesHost.querySelector(".gallery-filter.active");
      if (activeBtn) galleryWallModeHighlighter.move(activeBtn, false);
    }
  }
  renderGalleryWallFilters();
  animateWallChange(() => {
    showMapAlbum(key === "map");
    if (key === "map") {
      renderMapAlbum(getGalleryList(), state.galleryWallPlace, { fit: true });
    }
    renderCurrentWall({ animateIn: true });
    requestAnimationFrame(() => refreshWallHighlighters());
  }, { animateMap: true });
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
  if (galleryWallFilterHighlighter && btn) galleryWallFilterHighlighter.move(btn, false);
  animateWallChange(() => renderCurrentWall({ animateIn: true }));
}

function handleMapPlaceSelect(place) {
  if (state.galleryWallView !== "map") return;
  const next = place || "all";
  const same = next === state.galleryWallPlace
    || (Array.isArray(next) && Array.isArray(state.galleryWallPlace) && next.length === state.galleryWallPlace.length && next.every((v, i) => v === state.galleryWallPlace[i]));
  if (same) return;
  state.galleryWallPlace = next;
  renderMapAlbum(getGalleryList(), next);
  animateWallChange(() => renderCurrentWall({ animateIn: true }));
}

function scrollWallItemIntoView(item) {
  if (!item) return;
  const scroller = document.getElementById("gallery-wall-scroll");
  if (!scroller) return;
  const top = Math.max(0, item.offsetTop - Math.max(16, scroller.clientHeight * 0.18));
  scroller.scrollTop = top;
}

export function openGalleryWall(options = {}) {
  const wall = document.getElementById("gallery-wall");
  if (!wall || state.galleryWallOpen) return;
  cancelGalleryWallClose();
  state.galleryWallOpen = true;
  const nextView = WALL_VIEWS.some((v) => v.key === options.view) ? options.view : "time";
  state.galleryWallView = nextView;
  state.galleryWallFilter = options.filter && GALLERY_FILTERS.some((f) => f.key === options.filter) ? options.filter : "all";
  state.galleryWallPlace = options.place || "all";
  state.galleryWallItems = [];
  setGalleryThumbsOpen(false);
  pauseGalleryAuto();
  wallTransitionToken += 1;
  clearTimeout(wallTransitionTimer);
  clearTimeout(wallTransitionEndTimer);
  lockPageScroll("gallery-wall");
  wall.inert = false;
  wall.setAttribute("aria-hidden", "false");
  setGalleryBackgroundInert(true);
  renderGalleryWallModes();
  renderGalleryWallFilters();
  showMapAlbum(state.galleryWallView === "map");
  if (state.galleryWallView === "map") {
    renderMapAlbum(getGalleryList(), state.galleryWallPlace, { fit: true });
  }
  renderCurrentWall();
  void wall.offsetWidth;
  wall.classList.add("open");
  requestAnimationFrame(() => {
    refreshWallHighlighters(true);
    if (!state.galleryWallOpen || state.lightboxOpen || options.skipFocus) return;
    const closeBtn = document.getElementById("gallery-wall-close");
    if (closeBtn) {
      try { closeBtn.focus({ preventScroll: true }); } catch (err) { closeBtn.focus(); }
    }
  });
}

export function openGalleryFromTimeline(src) {
  const all = getGalleryList();
  if (!all.some((it) => it && it.src === src)) return;
  if (state.galleryWallOpen) return;
  openGalleryWall({ view: "time", skipFocus: true });
  const idx = state.galleryWallItems.findIndex((it) => it && it.src === src);
  if (idx < 0) return;
  const target = document.querySelector(`#gallery-wall-grid .gallery-wall-item[data-wall-index="${idx}"]`);
  if (target) scrollWallItemIntoView(target);
  openLightbox(idx, { source: "wall", list: state.galleryWallItems });
}

export function closeGalleryWall() {
  const wall = document.getElementById("gallery-wall");
  if (!wall || !state.galleryWallOpen) return;
  if (state.lightboxOpen) return;
  state.galleryWallOpen = false;
  clearTimeout(wallTransitionTimer);
  clearTimeout(wallTransitionEndTimer);
  wallTransitionToken += 1;
  const grid = document.getElementById("gallery-wall-grid");
  if (grid) grid.classList.remove("is-leaving", "is-entering");
  const map = document.getElementById("gallery-map-panel");
  if (map) map.classList.remove("is-leaving", "is-entering");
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
    showMapAlbum(false);
    if (galleryWallModeHighlighter) galleryWallModeHighlighter.refresh(true);
    if (galleryWallFilterHighlighter) galleryWallFilterHighlighter.refresh(true);
    state.galleryWallItems = [];
    state.galleryWallFilter = "all";
    state.galleryWallPlace = "all";
    state.galleryWallView = "time";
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
  openBtn.addEventListener("click", () => openGalleryWall());
  wall.querySelectorAll("[data-gallery-wall-close]").forEach((el) => {
    el.addEventListener("click", closeGalleryWall);
  });
  if (closeBtn) closeBtn.addEventListener("click", closeGalleryWall);
  initMapAlbum({ onPlaceSelect: handleMapPlaceSelect });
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
  window.addEventListener("resize", () => {
    if (!state.galleryWallOpen) return;
    cancelAnimationFrame(wallResizeRaf);
    wallResizeRaf = requestAnimationFrame(() => {
      if (!state.galleryWallOpen) return;
      const currentGrid = document.getElementById("gallery-wall-grid");
      if (!currentGrid || state.galleryWallItems.length === 0) return;
      clearTimeout(wallTransitionTimer);
      wallTransitionToken += 1;
      currentGrid.classList.remove("is-leaving", "is-entering");
      const scrollEl = document.getElementById("gallery-wall-scroll");
      const prevScroll = scrollEl ? scrollEl.scrollTop : 0;
      const groups = buildWallGroups(state.galleryWallItems);
      layoutGalleryWallSections(currentGrid, groups);
      syncGalleryWallCurrent(state.lightboxSource === "wall" && state.lightboxOpen ? state.lightboxIndex : -1);
      if (scrollEl) scrollEl.scrollTop = prevScroll;
      resizeMapAlbum();
      refreshWallHighlighters(true);
    });
  });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      if (state.galleryWallOpen) refreshWallHighlighters(true);
    }).catch(() => {});
  }
}