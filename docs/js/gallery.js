import { openLightbox } from "./lightbox.js";
import { createImagePreloadCache, escapeHtml, pad2, prefersReducedMotion } from "./utils.js";
import { DEFAULT_CONTENT, state } from "./state.js";
import { createLiquidHighlighter } from "./liquid.js";
/* 摄影集：纯 2D 原比例水平长廊 + 液态玻璃分类/控制条 + 胶片缩略图 + 全屏毛玻璃灯箱 */
export const GALLERY_FILTERS = [
  { key: "all", label: "全部" },
  { key: "鸟类摄影", label: "鸟类摄影" },
  { key: "风光人文", label: "风光人文" }
];

export let galleryFilterHighlighter = null;

export let galleryThumbsOpen = false;
export let galleryThumbsSuppressClick = false;
export let galleryDragActive = false;
export let galleryHovered = false;
export let galleryFocused = false;
export let galleryInView = false;
export let galleryPointerGestureAt = -1000;
export let galleryAutoTimer = null;
export let galleryWheelAcc = 0;
export let galleryWheelDir = 0;
export let galleryWheelLockUntil = 0;
export let galleryWheelResetTimer = null;
export const GALLERY_AUTO_DELAY = 4500;
export const GALLERY_PRELOAD_MAX = 24;
export let galleryTrackX = 0;
export let gallerySideLoadToken = 0;
export let gallerySideLoadTimers = [];
let galleryWrapToken = 0;
let galleryWrapTimer = 0;
let galleryWrapTarget = -1;
let galleryWrapEndHandler = null;
let galleryWrapClone = null;
let galleryMediaArmed = false;
let gallerySectionObserver = null;
/* 性能缓存：卡片/缩略图元素索引、已挂图的卡片集合、激活卡片与卡片几何缓存。
   189 张空卡片如果每切换一张都 querySelectorAll 遍历一遍，主线程全花在无效 DOM 读写上 */
let galleryShotEls = new Map();
let galleryCloneEls = [];
let galleryThumbEls = new Map();
let galleryMounted = new Set();
let galleryActiveIdx = -1;
let galleryThumbActiveIdx = -1;
let galleryShotLefts = [];
let galleryShotWidths = [];
const galleryDecodedUrls = new Set();

function clearGalleryWrapHandlers() {
  clearTimeout(galleryWrapTimer);
  galleryWrapTimer = 0;
  if (galleryWrapEndHandler) {
    const track = document.getElementById("gallery-track");
    if (track) track.removeEventListener("transitionend", galleryWrapEndHandler);
    galleryWrapEndHandler = null;
  }
}

function stopGalleryWrapState() {
  clearGalleryWrapHandlers();
  if (galleryWrapClone) galleryWrapClone.classList.remove("is-wrap-active");
  const track = document.getElementById("gallery-track");
  if (track) track.classList.remove("is-wrapping");
  galleryWrapClone = null;
  galleryWrapTarget = -1;
  galleryWrapToken += 1;
}

function cancelGalleryWrapSnap(snapToReal = true) {
  if (galleryWrapTarget < 0) {
    clearGalleryWrapHandlers();
    return;
  }
  const targetIdx = galleryWrapTarget;
  stopGalleryWrapState();
  if (!snapToReal) return;
  const items = state.galleryList || [];
  state.galleryIndex = targetIdx;
  syncGalleryShotClasses(items, targetIdx);
  if (galleryMediaArmed) syncGalleryShotWindow(items, targetIdx);
  centerGalleryStage(targetIdx, false);
  if (galleryMediaArmed) scheduleGalleryNeighbors();
}

export function armGalleryMedia() {
  if (galleryMediaArmed) return;
  galleryMediaArmed = true;
  if (gallerySectionObserver) {
    gallerySectionObserver.disconnect();
    gallerySectionObserver = null;
  }
  const items = state.galleryList || [];
  if (!items.length) return;
  syncGalleryShotWindow(items, state.galleryIndex);
  scheduleGalleryNeighbors();
  restartGalleryAuto();
}

const galleryPreloadLru = createImagePreloadCache(GALLERY_PRELOAD_MAX);

export function preloadGalleryImage(src) {
  return galleryPreloadLru.preload(src);
}

export function isGalleryPreloadedReady(src) {
  return galleryPreloadLru.isReady(src);
}

export function releasePreloadImage(img) {
  galleryPreloadLru.release(img);
}

export function clearGalleryPreloadCache() {
  cancelGallerySideLoads();
  galleryPreloadLru.clear();
}

export function isCompactGallery() {
  return window.matchMedia("(max-width: 640px), (pointer: coarse)").matches;
}

export function getGalleryWindowRadius() {
  return isCompactGallery() ? 4 : 5;
}

export function getGalleryPreloadRadius() {
  return isCompactGallery() ? 6 : 7;
}

export function getGalleryCloneCount(n) {
  const total = Math.max(0, Number(n) || 0);
  return total > 1 ? Math.min(5, total - 1) : 0;
}

export function getGalleryList() {
  const c = state.content || DEFAULT_CONTENT;
  return Array.isArray(c.gallery) && c.gallery.length > 0 ? c.gallery : DEFAULT_CONTENT.gallery;
}

export function getGalleryByFilter(filterKey) {
  const list = getGalleryList();
  if (!filterKey || filterKey === "all") return list;
  return list.filter((it) => it.category === filterKey);
}

export function getFilteredGallery() {
  return getGalleryByFilter(state.galleryFilter);
}

export function getGalleryRawRatio(item) {
  const w = Number(item && item.w) || 0;
  const h = Number(item && item.h) || 0;
  return w > 0 && h > 0 ? w / h : 4 / 3;
}

export function getGalleryThumbSrc(item) {
  const src = String(item && item.src || "").trim();
  if (!src) return "";
  if (/^(?:\.\/)?photos\/thumbs\//.test(src)) return src.replace(/^\.\//, "");
  return src.replace(/^(?:\.\/)?photos\//, "photos/thumbs/");
}

export function getGalleryImageSrc(item) {
  return getGalleryThumbSrc(item) || String(item && item.src || "").trim();
}


export function isGalleryVisibleNow() {
  const sec = document.getElementById("gallery");
  if (!sec) return false;
  const rect = sec.getBoundingClientRect();
  return rect.bottom > window.innerHeight * 0.1 && rect.top < window.innerHeight * 0.9;
}

export function isGalleryAutoBlocked() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
  if (document.hidden) return true;
  if (state.lightboxOpen || state.galleryWallOpen) return true;
  if (galleryThumbsOpen || galleryDragActive) return true;
  if (galleryHovered || galleryFocused) return true;
  if (!galleryInView) return true;
  return !isGalleryVisibleNow();
}

export function stopGalleryAuto() {
  if (galleryAutoTimer !== null) {
    clearTimeout(galleryAutoTimer);
    galleryAutoTimer = null;
  }
}

export function pauseGalleryAuto() {
  stopGalleryAuto();
}

export function restartGalleryAuto() {
  stopGalleryAuto();
  if (!galleryMediaArmed) return;
  if (isGalleryAutoBlocked()) return;
  if ((state.galleryList || []).length < 2) return;
  galleryAutoTimer = setTimeout(() => {
    galleryAutoTimer = null;
    if (isGalleryAutoBlocked()) return;
    stepGallery(1);
  }, GALLERY_AUTO_DELAY);
}

export function syncGalleryFilterButtons() {
  const host = document.getElementById("gallery-filters");
  if (!host) return;
  host.querySelectorAll(".gallery-filter").forEach((btn) => {
    const active = (btn.dataset.filter || "all") === state.galleryFilter;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", active ? "true" : "false");
    btn.tabIndex = active ? 0 : -1;
  });
}

export function renderGalleryFilters() {
  const host = document.getElementById("gallery-filters");
  if (!host) return;
  const needsBuild = host.dataset.filterBuilt !== "1" || !host.querySelector(".gallery-filter");
  if (needsBuild) {
    host.dataset.filterBuilt = "1";
    host.innerHTML = `<span class="liquid-thumb gallery-filter-pill" id="gallery-filter-pill" aria-hidden="true"></span>` + GALLERY_FILTERS.map((f) => {
      const active = state.galleryFilter === f.key;
      return `<button type="button" class="gallery-filter ${active ? "active" : ""}" role="tab" aria-selected="${active}" tabindex="${active ? 0 : -1}" data-filter="${escapeHtml(f.key)}">${escapeHtml(f.label)}</button>`;
    }).join("");
    const pill = host.querySelector("#gallery-filter-pill");
    galleryFilterHighlighter = createLiquidHighlighter(host, pill, ".gallery-filter");
  }
  if (host.dataset.filterKeysBound !== "1") {
    host.dataset.filterKeysBound = "1";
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
  syncGalleryFilterButtons();

  host.querySelectorAll(".gallery-filter").forEach((btn) => {
    if (btn.dataset.filterBound === "1") return;
    btn.dataset.filterBound = "1";
    btn.addEventListener("click", () => {
      const key = btn.dataset.filter || "all";
      if (key === state.galleryFilter) return;
      armGalleryMedia();
      state.galleryFilter = key;
      state.galleryIndex = 0;
      setGalleryThumbsOpen(false);
      syncGalleryFilterButtons();
      if (galleryFilterHighlighter) galleryFilterHighlighter.move(btn, false);
      buildGalleryStage();
      updateGalleryStage({ animate: false });
    });
  });

  const activeBtn = host.querySelector(".gallery-filter.active");
  if (galleryFilterHighlighter && activeBtn) {
    requestAnimationFrame(() => {
      if (galleryFilterHighlighter) galleryFilterHighlighter.refresh(true);
    });
  }
}

export function renderGalleryThumbs(items) {
  const trackEl = document.getElementById("gallery-thumbs-track");
  if (!trackEl) return;
  trackEl.scrollLeft = 0;
  galleryThumbEls.clear();
  trackEl.innerHTML = items.map((item, idx) => {
    const title = item.title || "未命名作品";
    const thumbSrc = getGalleryThumbSrc(item) || String(item.src || "").trim();
    return `
      <button type="button" class="gallery-thumb" data-index="${idx}" role="option" aria-selected="false" aria-label="查看第 ${idx + 1} 张：${escapeHtml(title)}">
        <img data-src="${escapeHtml(thumbSrc)}" alt="" draggable="false" loading="lazy" decoding="async" />
      </button>
    `;
  }).join("");
  Array.from(trackEl.children).forEach((btn, idx) => galleryThumbEls.set(idx, btn));
}

/* 缩略图平时不挂图，打开缩略图带时才补 src，避免后台 189 张缩略图和主图抢解码 */
function fillGalleryThumbsSrc() {
  galleryThumbEls.forEach((btn) => {
    const img = btn.querySelector("img");
    if (img && !img.getAttribute("src") && img.dataset.src) img.src = img.dataset.src;
  });
}

export function createGalleryShot(item, idx) {
  const title = item.title || "未命名作品";
  const el = document.createElement("button");
  el.type = "button";
  el.className = "gallery-shot";
  el.dataset.index = String(idx);
  el.setAttribute("aria-label", `查看作品：${title}`);
  el.setAttribute("aria-hidden", "true");
  el.tabIndex = -1;
  const year = item.year || (typeof item.takenAt === "string" ? item.takenAt.slice(0, 4) : "");
  const location = typeof item.location === "string" ? item.location.trim() : "";
  const meta = [year, location].filter(Boolean).join(" · ");
  if (meta) {
    const caption = document.createElement("span");
    caption.className = "gallery-shot-caption";
    caption.setAttribute("aria-hidden", "true");
    caption.textContent = meta;
    el.appendChild(caption);
  }
  return el;
}

export function getGalleryMetrics() {
  const stage = document.getElementById("gallery-stage");
  const width = stage ? stage.clientWidth : window.innerWidth;
  const cs = stage ? getComputedStyle(stage) : null;
  const readPx = (name, fallback) => {
    const raw = cs ? parseFloat(cs.getPropertyValue(name)) : NaN;
    return Number.isFinite(raw) && raw > 0 ? raw : fallback;
  };
  const compact = isCompactGallery();
  const baseH = readPx("--shot-h", compact ? 188 : 320);
  const minW = readPx("--shot-min-w", compact ? 56 : 84);
  const maxW = Math.min(readPx("--shot-max-w", compact ? 292 : 760), Math.max(minW, width * 0.86));
  return { baseH, minW, maxW };
}

export function computeGalleryShotSize(item, metrics) {
  const ar = getGalleryRawRatio(item);
  // 竖图给更高的卡片高度，否则在横排里又窄又小
  let h = ar < 1 ? Math.min(metrics.baseH * 1.25, 400) : metrics.baseH;
  let w = h * ar;
  if (w > metrics.maxW) {
    w = metrics.maxW;
    h = w / ar;
  }
  if (w < metrics.minW) {
    w = metrics.minW;
    h = w / ar;
  }
  return {
    w: Math.round(w * 100) / 100,
    h: Math.round(h * 100) / 100
  };
}

export function applyGalleryShotSizes(items) {
  const track = document.getElementById("gallery-track");
  if (!track) return;
  const metrics = getGalleryMetrics();
  const gapRaw = parseFloat(getComputedStyle(track).gap);
  const gap = Number.isFinite(gapRaw) && gapRaw > 0 ? gapRaw : 0;
  const cloneCount = getGalleryCloneCount(items.length);
  galleryShotWidths = [];
  galleryShotLefts = [];
  items.forEach((item, idx) => {
    const el = galleryShotEls.get(idx);
    if (!item || !el) return;
    const size = computeGalleryShotSize(item, metrics);
    el.style.width = `${size.w.toFixed(2)}px`;
    el.style.height = `${size.h.toFixed(2)}px`;
    galleryShotWidths[idx] = size.w;
  });
  /* 克隆节点必须和对应真实卡片同宽同高，否则首尾与回绕过渡都会偏位 */
  galleryCloneEls.forEach((clone) => {
    const idx = Number(clone.dataset.index);
    const item = items[idx];
    if (!item) return;
    const size = computeGalleryShotSize(item, metrics);
    clone.style.width = `${size.w.toFixed(2)}px`;
    clone.style.height = `${size.h.toFixed(2)}px`;
  });
  /* 直接读取真实 DOM 偏移与宽度，避免 188 张卡片亚像素累加误差导致回绕落位抖动 */
  items.forEach((item, idx) => {
    const el = galleryShotEls.get(idx);
    if (!item || !el) return;
    galleryShotLefts[idx] = el.offsetLeft;
    galleryShotWidths[idx] = el.offsetWidth;
  });
}

export function createGalleryShotImage(item) {
  const img = document.createElement("img");
  img.alt = item.title || "";
  img.draggable = false;
  img.decoding = "async";
  img.className = "gallery-shot-img";
  img.setAttribute("draggable", "false");
  return img;
}

export function setGalleryImagePriority(img, active) {
  img.loading = "eager";
  img.setAttribute("fetchpriority", active ? "high" : "low");
}


export function cancelGallerySideLoads() {
  gallerySideLoadToken += 1;
  gallerySideLoadTimers.forEach((timer) => clearTimeout(timer));
  gallerySideLoadTimers = [];
}

export function releaseGalleryShotImage(card) {
  const img = card.querySelector("img");
  if (!img) {
    card.classList.remove("is-loaded");
    card.classList.add("is-idle");
    return;
  }
  img.onload = null;
  img.onerror = null;
  img.removeAttribute("src");
  img.removeAttribute("srcset");
  img.remove();
  card.classList.remove("is-loaded");
  card.classList.add("is-idle");
}

export function attachGalleryImageReady(card, img, url, instant) {
  if (img.dataset.srcUrl !== url || !img.getAttribute("src")) {
    img.dataset.srcUrl = url;
    img.src = url;
  }
  if (img.complete && img.naturalWidth > 0) {
    galleryDecodedUrls.add(url);
    img.classList.toggle("is-instant", Boolean(instant));
    img.classList.add("is-ready");
    card.classList.add("is-loaded");
    return true;
  }
  return false;
}

export function loadGalleryActiveImage(card, item, isActive = true) {
  const img = card.querySelector("img");
  if (!img) return;
  const url = getGalleryImageSrc(item);
  if (!url) return;
  setGalleryImagePriority(img, isActive);
  if (img.dataset.srcUrl === url) {
    if (img.complete && img.naturalWidth > 0) {
      galleryDecodedUrls.add(url);
      img.classList.add("is-ready");
      card.classList.add("is-loaded");
      return;
    }
    if (img.getAttribute("src")) return;
  }
  if (isGalleryPreloadedReady(url) || galleryDecodedUrls.has(url)) {
    if (attachGalleryImageReady(card, img, url, true)) return;
  }
  img.dataset.srcUrl = url;
  img.classList.remove("is-ready", "is-instant");
  card.classList.remove("is-loaded", "is-image-failed");
  let handled = false;
  const reveal = () => {
    if (handled) return;
    if (!img.isConnected || img.dataset.srcUrl !== url || !img.naturalWidth) return;
    handled = true;
    card.classList.remove("is-image-failed");
    const finish = () => {
      if (!img.isConnected || img.dataset.srcUrl !== url) return;
      galleryDecodedUrls.add(url);
      img.classList.remove("is-instant");
      img.classList.add("is-ready");
      card.classList.remove("is-image-failed");
      if (!isActive) {
        card.classList.add("is-loaded");
      } else {
        setTimeout(() => {
          if (img.isConnected && img.classList.contains("is-ready")) card.classList.add("is-loaded");
        }, 260);
      }
      if (card.classList.contains("is-active")) scheduleGalleryNeighbors();
    };
    if (typeof img.decode === "function") {
      img.decode().then(finish).catch(finish);
    } else {
      finish();
    }
  };
  let retried = false;
  const fail = () => {
    if (!img.isConnected || img.dataset.srcUrl !== url) return;
    if (!retried) {
      retried = true;
      setTimeout(() => {
        if (!img.isConnected || img.dataset.srcUrl !== url || img.classList.contains("is-ready")) return;
        img.removeAttribute("src");
        img.addEventListener("error", fail, { once: true });
        img.src = url;
        if (img.complete && img.naturalWidth > 0) reveal();
      }, 1200);
      return;
    }
    img.removeAttribute("src");
    img.classList.remove("is-ready", "is-instant");
    card.classList.remove("is-loaded");
    card.classList.add("is-image-failed");
    if (card.classList.contains("is-active")) setTimeout(scheduleGalleryNeighbors, 80);
  };
  img.addEventListener("load", reveal, { once: true });
  img.addEventListener("error", fail, { once: true });
  img.src = url;
  if (img.complete && img.naturalWidth > 0) reveal();
}

/* 滑动窗口预挂载：回绕过渡期同时保留回绕视觉窗口与目标真实窗口，确保克隆槽与邻图 0 帧无卸载不闪动 */
export function syncGalleryShotWindow(items, cur) {
  const n = items.length;
  if (!n) return;
  const radius = getGalleryWindowRadius();
  const cloneCount = getGalleryCloneCount(n);
  const leftEdge = cur < cloneCount;
  const rightEdge = cur >= n - cloneCount;
  const isWrapping = galleryWrapTarget >= 0 && Boolean(galleryWrapClone);
  const wrapPos = isWrapping ? Number(galleryWrapClone.dataset.clonePos) : NaN;
  const hasWrapPos = isWrapping && Number.isFinite(wrapPos);

  const desired = new Set();
  const order = [0];
  for (let d = 1; d <= radius; d += 1) order.push(d, -d);
  order.forEach((delta) => {
    desired.add(((cur + delta) % n + n) % n);
  });
  if (hasWrapPos) {
    order.forEach((delta) => {
      const virtualIdx = wrapPos + delta;
      if (virtualIdx >= 0 && virtualIdx < n) desired.add(virtualIdx);
      else desired.add(((virtualIdx % n) + n) % n);
    });
  }
  cancelGallerySideLoads();

  galleryShotEls.forEach((card, idx) => {
    const item = items[idx];
    if (!item) return;
    if (!desired.has(idx)) {
      if (galleryMounted.has(idx)) {
        releaseGalleryShotImage(card);
        galleryMounted.delete(idx);
      }
      return;
    }
    let img = card.querySelector("img");
    if (!img) {
      img = createGalleryShotImage(item);
      card.appendChild(img);
    }
    card.classList.remove("is-idle");
    const active = idx === cur;
    setGalleryImagePriority(img, active);
    loadGalleryActiveImage(card, item, active);
    galleryMounted.add(idx);
  });

  galleryCloneEls.forEach((card) => {
    const idx = Number(card.dataset.index) || 0;
    const item = items[idx];
    if (!item) return;
    const side = card.dataset.clone;
    const pos = Number(card.dataset.clonePos);
    const edgeCovered = (side === "prev" && leftEdge) || (side === "next" && rightEdge);
    const inTargetWindow = Number.isFinite(pos) && pos >= cur - radius && pos <= cur + radius;
    const inWrapWindow = hasWrapPos && Number.isFinite(pos) && pos >= wrapPos - radius && pos <= wrapPos + radius;
    const isWrapClone = isWrapping && card === galleryWrapClone;
    if (!edgeCovered && !inTargetWindow && !inWrapWindow && !isWrapClone) {
      releaseGalleryShotImage(card);
      return;
    }
    let img = card.querySelector("img");
    if (!img) {
      img = createGalleryShotImage(item);
      card.appendChild(img);
    }
    card.classList.remove("is-idle");
    setGalleryImagePriority(img, isWrapClone);
    loadGalleryActiveImage(card, item, isWrapClone);
  });
}

export function syncGalleryShotClasses(items, cur) {
  const n = items.length;
  const radius = getGalleryWindowRadius();
  const wrapActive = galleryWrapTarget >= 0 && Boolean(galleryWrapClone);

  /* 只在激活卡片变化时切 is-active / aria-current，其余空槽保持建卡时的隐藏状态 */
  if (galleryActiveIdx !== cur) {
    const prevCard = galleryShotEls.get(galleryActiveIdx);
    if (prevCard) {
      prevCard.classList.remove("is-active");
      prevCard.removeAttribute("aria-current");
      prevCard.tabIndex = -1;
      prevCard.setAttribute("aria-hidden", "true");
    }
    galleryActiveIdx = cur;
  }
  const curCard = galleryShotEls.get(cur);
  if (curCard) {
    curCard.classList.add("is-active");
    curCard.setAttribute("aria-current", "true");
    curCard.tabIndex = 0;
    curCard.setAttribute("aria-hidden", "false");
  }

  /* 只有挂进窗口的卡片需要更新 aria-hidden；没挂图的空槽不碰 */
  const visible = new Set([cur]);
  for (let d = 1; d <= radius; d += 1) {
    visible.add(((cur + d) % n + n) % n);
    visible.add(((cur - d) % n + n) % n);
  }
  galleryMounted.forEach((idx) => {
    if (idx === cur) return;
    const el = galleryShotEls.get(idx);
    if (el) el.setAttribute("aria-hidden", visible.has(idx) ? "false" : "true");
  });

  galleryCloneEls.forEach((el) => {
    const active = wrapActive && el === galleryWrapClone;
    el.classList.toggle("is-active", active);
    el.setAttribute("aria-hidden", active ? "false" : "true");
    if (active) el.setAttribute("aria-current", "true");
    else el.removeAttribute("aria-current");
    el.tabIndex = -1;
  });
}

/* 用轨道内卡片的真实 offsetLeft / offsetWidth 把当前照片中心对到舞台正中 */
export function centerGalleryStage(cur, animate = true) {
  const stage = document.getElementById("gallery-stage");
  const track = document.getElementById("gallery-track");
  if (!stage || !track) return;
  const cachedLeft = galleryShotLefts[cur];
  const cachedWidth = galleryShotWidths[cur];
  let targetX;
  if (Number.isFinite(cachedLeft) && Number.isFinite(cachedWidth) && cachedWidth > 0) {
    /* 几何在 build/resize 时缓存好，切换时不再读 offsetLeft / offsetWidth 触发强制布局 */
    targetX = stage.clientWidth / 2 - (cachedLeft + cachedWidth / 2);
  } else {
    const shot = track.querySelector(`.gallery-shot:not(.gallery-clone)[data-index="${cur}"]`);
    if (!shot) return;
    targetX = stage.clientWidth / 2 - (shot.offsetLeft + shot.offsetWidth / 2);
  }
  galleryTrackX = targetX;
  const value = `translate3d(${targetX.toFixed(2)}px, 0, 0)`;
  if (animate && !prefersReducedMotion()) {
    track.classList.remove("no-transition");
    track.style.transform = value;
  } else {
    track.classList.add("no-transition");
    track.style.transform = value;
    const token = galleryWrapToken;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (token !== galleryWrapToken) return;
        if (stage.classList.contains("is-dragging")) return;
        if (galleryWrapTarget >= 0) return;
        track.classList.remove("no-transition");
      });
    });
  }
}

export function getGalleryLiveTranslateX(track) {
  const value = getComputedStyle(track).transform;
  if (!value || value === "none") return galleryTrackX;
  try {
    const matrix = new DOMMatrixReadOnly(value);
    return Number.isFinite(matrix.m41) ? matrix.m41 : galleryTrackX;
  } catch {
    return galleryTrackX;
  }
}

/* 不等待主图，立即按窗口预热前后 8 张缩略图；已由卡片直接挂载的交给 img.decode() 处理 */
export function scheduleGalleryNeighbors() {
  cancelGallerySideLoads();
  const token = gallerySideLoadToken;
  const items = state.galleryList || [];
  const n = items.length;
  if (!n) return;
  const cur = state.galleryIndex;
  const radius = getGalleryPreloadRadius();
  const preloadOrder = [];
  for (let d = 1; d <= radius; d += 1) preloadOrder.push(d, -d);
  preloadOrder.forEach((delta, step) => {
    const idx = ((cur + delta) % n + n) % n;
    const item = items[idx] || {};
    const url = getGalleryImageSrc(item);
    if (!url) return;
    const mounted = galleryMounted.has(idx) ? galleryShotEls.get(idx) : null;
    const mountedImg = mounted ? mounted.querySelector("img") : null;
    if (mountedImg && mountedImg.dataset.srcUrl === url && mountedImg.getAttribute("src")) return;
    const timer = setTimeout(() => {
      if (token !== gallerySideLoadToken) return;
      preloadGalleryImage(url).then((ok) => {
        if (token !== gallerySideLoadToken) return;
        if (!ok || !isGalleryPreloadedReady(url)) return;
        const card = galleryMounted.has(idx) ? galleryShotEls.get(idx) : null;
        if (!card || !card.isConnected) return;
        const liveImg = card.querySelector("img");
        if (!liveImg || liveImg.classList.contains("is-ready")) return;
        attachGalleryImageReady(card, liveImg, url, true);
      });
    }, step * 8);
    gallerySideLoadTimers.push(timer);
  });
}

export function buildGalleryStage() {
  const track = document.getElementById("gallery-track");
  if (!track) return;
  const stage = document.getElementById("gallery-stage");
  const items = getFilteredGallery();
  cancelGalleryWrapSnap(false);
  state.galleryList = items;
  if (state.galleryIndex >= items.length) state.galleryIndex = 0;
  if (state.galleryIndex < 0) state.galleryIndex = Math.max(0, items.length - 1);
  cancelGallerySideLoads();
  if (stage) stage.classList.remove("is-dragging");
  track.classList.add("no-transition");
  track.querySelectorAll("img").forEach((img) => {
    img.onload = null;
    img.onerror = null;
    img.removeAttribute("src");
    img.removeAttribute("srcset");
  });
  track.replaceChildren();
  track.style.transform = "translate3d(0px, 0, 0)";
  galleryTrackX = 0;
  galleryShotEls.clear();
  galleryCloneEls = [];
  galleryThumbEls.clear();
  galleryMounted.clear();
  galleryActiveIdx = -1;
  galleryThumbActiveIdx = -1;
  galleryShotLefts = [];
  galleryShotWidths = [];
  const fragment = document.createDocumentFragment();
  const makeClone = (item, idx, side, pos) => {
    const clone = createGalleryShot(item, idx);
    clone.classList.add("gallery-clone", `gallery-clone-${side}`);
    clone.dataset.clone = side;
    clone.dataset.clonePos = String(pos);
    clone.setAttribute("aria-hidden", "true");
    clone.setAttribute("aria-label", `${side === "prev" ? "左侧相邻作品" : "右侧相邻作品"}：${item.title || "未命名作品"}`);
    clone.tabIndex = -1;
    galleryCloneEls.push(clone);
    return clone;
  };
  const cloneCount = getGalleryCloneCount(items.length);
  for (let j = cloneCount; j >= 1; j -= 1) {
    const idx = items.length - j;
    fragment.appendChild(makeClone(items[idx], idx, "prev", -j));
  }
  items.forEach((item, idx) => {
    const shot = createGalleryShot(item, idx);
    galleryShotEls.set(idx, shot);
    fragment.appendChild(shot);
  });
  for (let j = 0; j < cloneCount; j += 1) {
    fragment.appendChild(makeClone(items[j], j, "next", items.length + j));
  }
  track.appendChild(fragment);
  renderGalleryThumbs(items);
  applyGalleryShotSizes(items);
}

export function scrollActiveThumbIntoView() {
  const trackEl = document.getElementById("gallery-thumbs-track");
  if (!trackEl) return;
  const active = trackEl.querySelector(".gallery-thumb.active");
  if (!active) return;
  const trackRect = trackEl.getBoundingClientRect();
  const activeRect = active.getBoundingClientRect();
  const scale = trackEl.offsetWidth ? trackRect.width / trackEl.offsetWidth : 1;
  const delta = (activeRect.left + activeRect.width / 2 - (trackRect.left + trackRect.width / 2)) / (scale || 1);
  const target = trackEl.scrollLeft + delta;
  trackEl.scrollTo({ left: Math.max(0, target), behavior: prefersReducedMotion() ? "auto" : "smooth" });
}

export function updateGalleryThumbsActive(cur) {
  if (galleryThumbActiveIdx !== cur) {
    const prevBtn = galleryThumbEls.get(galleryThumbActiveIdx);
    if (prevBtn) {
      prevBtn.classList.remove("active");
      prevBtn.setAttribute("aria-selected", "false");
    }
    galleryThumbActiveIdx = cur;
  }
  const btn = galleryThumbEls.get(cur);
  if (btn) {
    btn.classList.add("active");
    btn.setAttribute("aria-selected", "true");
  }
  if (galleryThumbsOpen) {
    requestAnimationFrame(scrollActiveThumbIntoView);
  }
}

export function setGalleryThumbsOpen(open) {
  const thumbs = document.getElementById("gallery-thumbs");
  const statusBtn = document.getElementById("gallery-status");
  const sec = document.getElementById("gallery");
  if (!thumbs || !statusBtn) return;
  const next = Boolean(open);
  if (galleryThumbsOpen === next) return;
  galleryThumbsOpen = next;
  if (next) {
    armGalleryMedia();
    fillGalleryThumbsSrc();
  }
  thumbs.classList.toggle("open", next);
  thumbs.setAttribute("aria-hidden", next ? "false" : "true");
  statusBtn.setAttribute("aria-expanded", next ? "true" : "false");
  if (sec) sec.classList.toggle("is-thumbs-open", next);
  if (next) {
    pauseGalleryAuto();
    requestAnimationFrame(() => {
      scrollActiveThumbIntoView();
      setTimeout(scrollActiveThumbIntoView, 80);
    });
  } else {
    restartGalleryAuto();
  }
}

export function updateGalleryStage(options = {}) {
  const animate = options.animate !== false;
  const skipCenter = options.skipCenter === true;
  const track = document.getElementById("gallery-track");
  const statusBtn = document.getElementById("gallery-status");
  const statusText = document.getElementById("gallery-status-text");
  if (!track) return;
  const items = state.galleryList || [];
  const n = items.length;
  if (!n) {
    track.replaceChildren();
    cancelGallerySideLoads();
    const status = state.contentStatus || "ready";
    const emptyLabel = status === "loading" ? "正在读取作品…" : status === "error" ? "作品读取失败" : "暂无作品";
    if (statusText && statusText.textContent !== emptyLabel) statusText.textContent = emptyLabel;
    if (statusBtn) statusBtn.setAttribute("aria-label", emptyLabel);
    ["gallery-prev", "gallery-next"].forEach((id) => {
      const b = document.getElementById(id);
      if (b) b.disabled = true;
    });
    updateGalleryThumbsActive(-1);
    pauseGalleryAuto();
    return;
  }
  state.galleryIndex = ((state.galleryIndex % n) + n) % n;
  const cur = state.galleryIndex;
  syncGalleryShotClasses(items, cur);
  if (galleryMediaArmed) syncGalleryShotWindow(items, cur);
  if (!skipCenter) centerGalleryStage(cur, animate);
  const label = state.galleryFilter === "all" ? "全部" : state.galleryFilter;
  const text = `${label} · ${pad2(cur + 1)} / ${pad2(n)}`;
  if (statusText && statusText.textContent !== text) {
    statusText.textContent = text;
    statusText.classList.remove("is-changing");
    requestAnimationFrame(() => {
      requestAnimationFrame(() => statusText.classList.add("is-changing"));
    });
  }
  if (statusBtn) {
    statusBtn.setAttribute("aria-label", `${text}，点击${galleryThumbsOpen ? "收起" : "展开"}缩略图`);
  }
  ["gallery-prev", "gallery-next"].forEach((id) => {
    const b = document.getElementById(id);
    if (b) b.disabled = n < 2;
  });
  updateGalleryThumbsActive(cur);
  if (galleryMediaArmed) {
    scheduleGalleryNeighbors();
    restartGalleryAuto();
  }
}

function animateGalleryWrap(cloneEl, targetIdx, animate) {
  const stage = document.getElementById("gallery-stage");
  const track = document.getElementById("gallery-track");
  if (!stage || !track || !cloneEl) {
    state.galleryIndex = targetIdx;
    updateGalleryStage({ animate: false });
    return;
  }
  if (!animate || prefersReducedMotion()) {
    state.galleryIndex = targetIdx;
    updateGalleryStage({ animate: false });
    return;
  }
  clearGalleryWrapHandlers();
  galleryWrapToken += 1;
  const token = galleryWrapToken;
  galleryWrapTarget = targetIdx;
  galleryWrapClone = cloneEl;
  state.galleryIndex = targetIdx;
  track.classList.add("is-wrapping");
  cloneEl.classList.add("is-wrap-active");
  updateGalleryStage({ animate: false, skipCenter: true });
  const cloneX = stage.clientWidth / 2 - (cloneEl.offsetLeft + cloneEl.offsetWidth / 2);
  galleryTrackX = cloneX;
  track.classList.remove("no-transition");
  track.style.transform = `translate3d(${cloneX.toFixed(2)}px, 0, 0)`;
  const snap = () => {
    if (token !== galleryWrapToken) return;
    clearGalleryWrapHandlers();
    const clone = galleryWrapClone;
    const target = galleryWrapTarget;
    galleryWrapClone = null;
    galleryWrapTarget = -1;
    galleryWrapToken += 1;
    const snapToken = galleryWrapToken;
    const items = state.galleryList || [];
    state.galleryIndex = target;
    track.classList.add("is-snapping");
    if (clone) clone.classList.remove("is-wrap-active");
    syncGalleryShotClasses(items, target);
    syncGalleryShotWindow(items, target);
    centerGalleryStage(target, false);
    void track.offsetWidth;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (snapToken !== galleryWrapToken) return;
        track.classList.remove("is-snapping", "is-wrapping");
      });
    });
    scheduleGalleryNeighbors();
  };
  galleryWrapEndHandler = (ev) => {
    if (ev.target !== track || ev.propertyName !== "transform") return;
    snap();
  };
  track.addEventListener("transitionend", galleryWrapEndHandler);
  galleryWrapTimer = setTimeout(snap, 520);
}

export function setGalleryIndex(next, options = {}) {
  const n = (state.galleryList || []).length;
  if (!n) return;
  armGalleryMedia();
  const raw = Number(next) || 0;
  const target = ((raw % n) + n) % n;
  const animate = options.animate !== false;
  if (galleryWrapTarget >= 0) {
    const interrupted = galleryWrapTarget;
    const track = document.getElementById("gallery-track");
    const stage = document.getElementById("gallery-stage");
    const items = state.galleryList || [];
    stopGalleryWrapState();
    state.galleryIndex = interrupted;
    if (track) track.classList.add("is-snapping");
    syncGalleryShotClasses(items, interrupted);
    syncGalleryShotWindow(items, interrupted);
    if (track) {
      const shot = track.querySelector(`.gallery-shot:not(.gallery-clone)[data-index="${interrupted}"]`);
      if (shot) {
        const centerX = (stage ? stage.clientWidth : 0) / 2 - (shot.offsetLeft + shot.offsetWidth / 2);
        galleryTrackX = centerX;
        track.classList.add("no-transition");
        track.style.transform = `translate3d(${centerX.toFixed(2)}px, 0, 0)`;
        void track.offsetWidth;
        track.classList.remove("is-snapping");
        if (animate && !prefersReducedMotion()) track.classList.remove("no-transition");
      } else {
        track.classList.remove("is-snapping");
      }
    }
  }
  const cur = ((state.galleryIndex % n) + n) % n;
  const cloneCount = getGalleryCloneCount(n);
  if (n > 1 && animate && !prefersReducedMotion() && !options.skipWrap && cur !== target) {
    let wrapClonePos = null;
    if (raw >= n && raw < n + cloneCount) {
      wrapClonePos = raw;
    } else if (raw < 0 && raw >= -cloneCount) {
      wrapClonePos = raw;
    } else if (cur === n - 1 && target === 0) {
      wrapClonePos = n;
    } else if (cur === 0 && target === n - 1) {
      wrapClonePos = -1;
    }
    if (wrapClonePos !== null) {
      const track = document.getElementById("gallery-track");
      const selector = wrapClonePos >= n
        ? `.gallery-clone-next[data-clone-pos="${wrapClonePos}"]`
        : `.gallery-clone-prev[data-clone-pos="${wrapClonePos}"]`;
      const clone = track ? track.querySelector(selector) : null;
      if (clone) {
        animateGalleryWrap(clone, target, true);
        return;
      }
    }
  }
  state.galleryIndex = target;
  updateGalleryStage(options);
}

export function stepGallery(dir) {
  const n = (state.galleryList || []).length;
  if (n < 2) return;
  setGalleryIndex(state.galleryIndex + dir);
}

export function renderGallery() {
  const list = getGalleryList();
  const openLabel = document.getElementById("gallery-wall-open-label");
  if (openLabel) openLabel.textContent = `全部相册 · ${list.length}`;
  const sig = JSON.stringify(list);
  if (state.renderSigs.gallery === sig) return;
  state.renderSigs.gallery = sig;
  clearGalleryPreloadCache();
  if (!GALLERY_FILTERS.some((f) => f.key === state.galleryFilter)) state.galleryFilter = "all";
  state.galleryIndex = 0;
  setGalleryThumbsOpen(false);
  renderGalleryFilters();
  buildGalleryStage();
  updateGalleryStage({ animate: false });
}

export function initGallery() {
  const sec = document.getElementById("gallery");
  const stage = document.getElementById("gallery-stage");
  const prev = document.getElementById("gallery-prev");
  const next = document.getElementById("gallery-next");
  const track = document.getElementById("gallery-track");
  const statusBtn = document.getElementById("gallery-status");
  const thumbsTrack = document.getElementById("gallery-thumbs-track");
  if (!stage || !track) return;
  if (prev) prev.addEventListener("click", () => stepGallery(-1));
  if (next) next.addEventListener("click", () => stepGallery(1));

  if (statusBtn) {
    statusBtn.addEventListener("click", () => {
      setGalleryThumbsOpen(!galleryThumbsOpen);
    });
  }

  document.addEventListener("pointerdown", () => {
    galleryPointerGestureAt = performance.now();
  }, true);

  if (sec) {
    sec.addEventListener("pointerenter", (e) => {
      if (e.pointerType === "mouse") {
        galleryHovered = true;
        pauseGalleryAuto();
      }
    });
    sec.addEventListener("pointerleave", (e) => {
      if (e.pointerType === "mouse" || !e.pointerType) {
        galleryHovered = false;
        restartGalleryAuto();
      }
    });
    sec.addEventListener("focusin", () => {
      const fromPointer = performance.now() - galleryPointerGestureAt < 350;
      galleryFocused = !fromPointer;
      if (galleryFocused) pauseGalleryAuto();
      else restartGalleryAuto();
    });
    sec.addEventListener("focusout", (e) => {
      if (e.relatedTarget && sec.contains(e.relatedTarget)) return;
      galleryFocused = false;
      restartGalleryAuto();
    });
  }

  const maybeArmFromObserver = (entry) => {
    if (!entry || !entry.isIntersecting) return;
    const projectsGrid = document.getElementById("projects-grid");
    const projectsEmpty = Boolean(projectsGrid && !projectsGrid.children.length);
    if (window.scrollY < 40 && projectsEmpty) return;
    armGalleryMedia();
  };
  galleryInView = isGalleryVisibleNow();
  if (typeof IntersectionObserver !== "undefined" && sec) {
    gallerySectionObserver = new IntersectionObserver((entries) => {
      maybeArmFromObserver(entries[entries.length - 1]);
    }, { rootMargin: "220px 0px" });
    gallerySectionObserver.observe(sec);
    const observer = new IntersectionObserver((entries) => {
      const entry = entries[entries.length - 1];
      galleryInView = Boolean(entry && entry.isIntersecting);
      if (galleryInView) {
        maybeArmFromObserver(entry);
        restartGalleryAuto();
      } else {
        pauseGalleryAuto();
      }
    }, { threshold: 0.12 });
    observer.observe(sec);
  } else {
    armGalleryMedia();
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pauseGalleryAuto();
    else restartGalleryAuto();
  });

  let drag = null;
  let suppressTimer = 0;

  const activateGalleryShot = (shot) => {
    if (!shot) return;
    armGalleryMedia();
    const idx = Number(shot.dataset.index) || 0;
    if (shot.classList.contains("gallery-clone")) {
      const clonePos = Number(shot.dataset.clonePos);
      if (Number.isFinite(clonePos)) {
        animateGalleryWrap(shot, idx, true);
        return;
      }
    }
    if (shot.classList.contains("is-active") || idx === state.galleryIndex) {
      openLightbox(idx);
    } else if (idx !== state.galleryIndex) {
      setGalleryIndex(idx);
    }
  };

  track.addEventListener("click", (e) => {
    const shot = e.target.closest(".gallery-shot");
    if (!shot) return;
    if (state.gallerySuppressClick) {
      state.gallerySuppressClick = false;
      return;
    }
    activateGalleryShot(shot);
  });

  const finishDrag = (e, cancelled = false) => {
    if (!drag) return;
    if (e && e.pointerId !== undefined && e.pointerId !== drag.id) return;
    const current = drag;
    drag = null;
    galleryDragActive = false;
    const stageEl = document.getElementById("gallery-stage");
    const trackEl = document.getElementById("gallery-track");
    if (current.captured && stageEl && stageEl.hasPointerCapture && stageEl.hasPointerCapture(current.id)) {
      try { stageEl.releasePointerCapture(current.id); } catch (err) { /* 已释放则忽略 */ }
    }
    if (stageEl) stageEl.classList.remove("is-dragging");
    if (!trackEl) return;
    const dx = current.dx || 0;
    const moved = current.moved;
    if (!moved) {
      if (!cancelled && current.sourceShot && current.sourceShot.isConnected) {
        activateGalleryShot(current.sourceShot);
        state.gallerySuppressClick = true;
        clearTimeout(suppressTimer);
        suppressTimer = setTimeout(() => { state.gallerySuppressClick = false; }, 260);
      }
      restartGalleryAuto();
      return;
    }
    state.gallerySuppressClick = true;
    clearTimeout(suppressTimer);
    suppressTimer = setTimeout(() => { state.gallerySuppressClick = false; }, 260);
    if (cancelled) {
      updateGalleryStage({ animate: true });
      return;
    }
    const threshold = Math.min(64, Math.max(38, (stageEl ? stageEl.clientWidth : 320) * 0.045));
    const curW = galleryShotWidths[state.galleryIndex] || 320;
    const stepPx = Math.max(120, curW + 28);
    let stepCount = 0;
    if (Math.abs(dx) >= threshold) {
      stepCount = Math.round(-dx / stepPx);
      if (stepCount === 0) stepCount = dx < 0 ? 1 : -1;
      stepCount = Math.max(-4, Math.min(4, stepCount));
    }
    const nextIndex = state.galleryIndex + stepCount;
    if (nextIndex === state.galleryIndex) {
      updateGalleryStage({ animate: true });
      return;
    }
    setGalleryIndex(nextIndex, { animate: true });
  };

  stage.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (state.lightboxOpen || state.galleryWallOpen) return;
    if (!(state.galleryList || []).length) return;
    cancelGalleryWrapSnap(true);
    if (drag) finishDrag(null, true);
    pauseGalleryAuto();
    const sourceShot = e.target && e.target.closest ? e.target.closest(".gallery-shot") : null;
    let captured = false;
    try {
      stage.setPointerCapture(e.pointerId);
      captured = true;
    } catch (err) {
      captured = false;
    }
    drag = {
      id: e.pointerId,
      pointerType: e.pointerType || "mouse",
      sourceShot,
      startX: e.clientX,
      startY: e.clientY,
      dx: 0,
      moved: false,
      baseX: galleryTrackX,
      captured
    };
    galleryDragActive = true;
    stage.classList.add("is-dragging");
  });

  const onStagePointerMove = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (e.pointerType === "mouse" && e.buttons === 0) {
      finishDrag(e, true);
      return;
    }
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy)) {
      drag.moved = true;
      drag.baseX = getGalleryLiveTranslateX(track);
    }
    if (!drag.moved) return;
    drag.dx = dx;
    track.style.transform = `translate3d(${(drag.baseX + dx).toFixed(2)}px, 0, 0)`;
  };
  window.addEventListener("pointermove", onStagePointerMove, { passive: true });

  window.addEventListener("pointerup", (e) => finishDrag(e, false), { passive: true });
  window.addEventListener("pointercancel", (e) => finishDrag(e, true), { passive: true });
  window.addEventListener("blur", () => finishDrag(null, true));
  stage.addEventListener("lostpointercapture", (e) => {
    if (drag && e.pointerId === drag.id) finishDrag(e, true);
  });

  // 只拦截明确横向的触控板双指滑，避免误伤网页纵向滚动
  stage.addEventListener("wheel", (e) => {
    if (e.ctrlKey) return;
    if (state.lightboxOpen || state.galleryWallOpen) return;
    /* 监听器挂在 stage 上，冒泡到这里的事件本来就落在 stage 子元素内；
       可见性用 IntersectionObserver 维护的 galleryInView，不在滚轮事件里强制读布局 */
    if (!galleryInView) return;
    let deltaX = e.deltaX;
    let deltaY = e.deltaY;
    if (e.deltaMode === 1) {
      deltaX *= 16;
      deltaY *= 16;
    } else if (e.deltaMode === 2) {
      deltaX *= window.innerHeight;
      deltaY *= window.innerHeight;
    }
    if (Math.abs(deltaX) <= 8 || Math.abs(deltaX) <= Math.abs(deltaY) * 2.8) return;
    e.preventDefault();
    const now = performance.now();
    if (now < galleryWheelLockUntil) return;
    const dir = deltaX > 0 ? 1 : -1;
    if (galleryWheelAcc && dir !== galleryWheelDir) {
      galleryWheelAcc = 0;
    }
    galleryWheelDir = dir;
    galleryWheelAcc += deltaX;
    clearTimeout(galleryWheelResetTimer);
    galleryWheelResetTimer = setTimeout(() => {
      galleryWheelAcc = 0;
      galleryWheelDir = 0;
    }, 160);
    if (Math.abs(galleryWheelAcc) >= 30) {
      galleryWheelAcc = 0;
      galleryWheelDir = 0;
      galleryWheelLockUntil = now + 240;
      stepGallery(dir);
    }
  }, { passive: false });

  // 缩略图选图带
  if (thumbsTrack) {
    thumbsTrack.addEventListener("click", (e) => {
      const btn = e.target.closest(".gallery-thumb");
      if (!btn) return;
      if (galleryThumbsSuppressClick) {
        galleryThumbsSuppressClick = false;
        return;
      }
      const idx = Number(btn.dataset.index) || 0;
      setGalleryIndex(idx);
      setGalleryThumbsOpen(false);
    });

    thumbsTrack.addEventListener("wheel", (e) => {
      if (thumbsTrack.scrollWidth <= thumbsTrack.clientWidth + 1) return;
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (!delta) return;
      e.preventDefault();
      thumbsTrack.scrollLeft += delta;
    }, { passive: false });

    let thumbDrag = null;
    thumbsTrack.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      if (thumbsTrack.scrollWidth <= thumbsTrack.clientWidth + 1) return;
      thumbDrag = {
        id: e.pointerId,
        startX: e.clientX,
        startScroll: thumbsTrack.scrollLeft,
        moved: false
      };
      thumbsTrack.classList.add("dragging");
    });
    thumbsTrack.addEventListener("pointermove", (e) => {
      if (!thumbDrag || e.pointerId !== thumbDrag.id) return;
      const dx = e.clientX - thumbDrag.startX;
      if (!thumbDrag.moved && Math.abs(dx) > 4) {
        thumbDrag.moved = true;
        try { thumbsTrack.setPointerCapture(e.pointerId); } catch (err) { /* 忽略捕获失败 */ }
      }
      if (!thumbDrag.moved) return;
      thumbsTrack.scrollLeft = thumbDrag.startScroll - dx;
    });
    const endThumbDrag = (e) => {
      if (!thumbDrag || (e && e.pointerId !== undefined && e.pointerId !== thumbDrag.id)) return;
      const moved = thumbDrag.moved;
      thumbDrag = null;
      thumbsTrack.classList.remove("dragging");
      if (moved) {
        galleryThumbsSuppressClick = true;
        setTimeout(() => { galleryThumbsSuppressClick = false; }, 120);
      }
    };
    thumbsTrack.addEventListener("pointerup", endThumbDrag);
    thumbsTrack.addEventListener("pointercancel", endThumbDrag);
  }

  document.addEventListener("pointerdown", (e) => {
    if (!galleryThumbsOpen) return;
    const t = e.target;
    if (t && t.closest && (t.closest("#gallery-thumbs") || t.closest("#gallery-status"))) return;
    setGalleryThumbsOpen(false);
  });

  document.addEventListener("keydown", (e) => {
    if (state.lightboxOpen || state.galleryWallOpen) return;
    if (e.key === "Escape" && galleryThumbsOpen) {
      e.preventDefault();
      setGalleryThumbsOpen(false);
      return;
    }
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    const t = e.target;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
    const gallerySec = document.getElementById("gallery");
    if (!gallerySec) return;
    const rect = gallerySec.getBoundingClientRect();
    if (rect.bottom < window.innerHeight * 0.2 || rect.top > window.innerHeight * 0.85) return;
    e.preventDefault();
    stepGallery(e.key === "ArrowRight" ? 1 : -1);
  });

  let galleryResizeFrame = 0;
  window.addEventListener("resize", () => {
    if (galleryFilterHighlighter) galleryFilterHighlighter.refresh(true);
    if (galleryResizeFrame) cancelAnimationFrame(galleryResizeFrame);
    galleryResizeFrame = requestAnimationFrame(() => {
      galleryResizeFrame = 0;
      const items = state.galleryList || [];
      if (!items.length || !track) return;
      if (galleryWrapTarget >= 0) cancelGalleryWrapSnap(true);
      applyGalleryShotSizes(items);
      syncGalleryShotClasses(items, state.galleryIndex);
      if (galleryMediaArmed) syncGalleryShotWindow(items, state.galleryIndex);
      centerGalleryStage(state.galleryIndex, false);
      if (galleryMediaArmed) scheduleGalleryNeighbors();
    });
  });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      if (galleryFilterHighlighter) galleryFilterHighlighter.refresh(true);
    }).catch(() => {});
  }
  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const handleMotionPreference = () => {
    cancelGalleryWrapSnap(true);
    if (motionQuery.matches) {
      pauseGalleryAuto();
      updateGalleryStage({ animate: false });
    } else {
      centerGalleryStage(state.galleryIndex, false);
      restartGalleryAuto();
    }
  };
  if (typeof motionQuery.addEventListener === "function") {
    motionQuery.addEventListener("change", handleMotionPreference);
  } else if (typeof motionQuery.addListener === "function") {
    motionQuery.addListener(handleMotionPreference);
  }
}

export function refreshGalleryHighlighter(instant = false) {
  if (galleryFilterHighlighter) galleryFilterHighlighter.refresh(instant);
}
