import { getFilteredGallery, getGalleryByFilter, getGalleryRawRatio, getGalleryThumbSrc, isGalleryPreloadedReady, pauseGalleryAuto, preloadGalleryImage, restartGalleryAuto, setGalleryIndex, setGalleryThumbsOpen, updateGalleryStage } from "./gallery.js";
import { setGalleryBackgroundInert, syncGalleryWallCurrent } from "./album.js";
import { escapeHtml, pad2, prefersReducedMotion } from "./utils.js";
import { lockPageScroll, state, unlockPageScroll } from "./state.js";
let lightboxLoadToken = 0;
let lightboxCloseTimer = null;
let lightboxCloseOnEnd = null;
let lightboxCloseShell = null;
let lightboxNeighborTimer = null;
let lightboxZoomTimer = null;
let resetLightboxGestures = null;
let activeLightboxFlipAnim = null;
const lightboxThumbSeen = new Set();
const LIGHTBOX_CLOSE_FALLBACK_MS = 380;

function cancelLightboxFlip() {
  if (activeLightboxFlipAnim) {
    try { activeLightboxFlipAnim.cancel(); } catch {}
    activeLightboxFlipAnim = null;
  }
  const lb = document.getElementById("lightbox");
  if (lb) lb.classList.remove("is-flipping");
}

function findLightboxOriginRect(source, idx) {
  const el = source === "wall"
    ? document.querySelector(`#gallery-wall-grid .gallery-wall-item[data-wall-index="${idx}"]`)
    : document.querySelector(`.gallery-shot:not(.gallery-clone)[data-index="${idx}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (!r || r.width < 16 || r.height < 16) return null;
  const vw = window.innerWidth || document.documentElement.clientWidth || 1440;
  const vh = window.innerHeight || document.documentElement.clientHeight || 900;
  if (r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw) return null;
  return r;
}
const LIGHTBOX_ZOOM_MAX = 3.5;
const LIGHTBOX_ZOOM_DOUBLE = 2.2;
const lightboxZoom = { scale: 1, tx: 0, ty: 0 };

/* 全屏毛玻璃灯箱：object-fit: contain 完整展示原比例高清图 */
export function cleanExifField(value) {
  if (value === null || value === undefined) return "";
  const text = String(value).trim();
  if (!text || text === "undefined" || text === "null") return "";
  return text;
}

export function renderLightboxExif(item) {
  const box = document.getElementById("lightbox-exif");
  const gearEl = document.getElementById("lightbox-exif-gear");
  const shootEl = document.getElementById("lightbox-exif-shoot");
  if (!box || !gearEl || !shootEl) return;
  const exif = item && item.exif && typeof item.exif === "object" ? item.exif : null;
  if (!exif) {
    gearEl.textContent = "";
    shootEl.textContent = "";
    gearEl.hidden = true;
    shootEl.hidden = true;
    box.hidden = true;
    return;
  }
  const gearParts = [cleanExifField(exif.camera), cleanExifField(exif.lens)].filter(Boolean);
  const shootParts = ["focal", "aperture", "shutter", "iso"]
    .map((key) => cleanExifField(exif[key]))
    .filter(Boolean);
  if (!gearParts.length && !shootParts.length) {
    gearEl.textContent = "";
    shootEl.textContent = "";
    gearEl.hidden = true;
    shootEl.hidden = true;
    box.hidden = true;
    return;
  }
  gearEl.textContent = gearParts.join(" · ");
  shootEl.textContent = shootParts.join(" · ");
  gearEl.hidden = !gearParts.length;
  shootEl.hidden = !shootParts.length;
  box.hidden = false;
}

export function releaseLightboxMedia() {
  lightboxLoadToken += 1;
  if (lightboxNeighborTimer !== null) {
    clearTimeout(lightboxNeighborTimer);
    lightboxNeighborTimer = null;
  }
  const media = document.getElementById("lightbox-media");
  if (!media) return;
  media.querySelectorAll("img").forEach((img) => {
    img.onload = null;
    img.onerror = null;
    img.removeAttribute("src");
    img.src = "";
  });
  media.replaceChildren();
  media.style.removeProperty("--lb-ratio");
  media.classList.remove("is-zoomed");
  resetLightboxZoom(false);
}

export function clampLightboxPan(scale, tx, ty) {
  const media = document.getElementById("lightbox-media");
  if (!media) return { tx, ty };
  const w = media.clientWidth || 0;
  const h = media.clientHeight || 0;
  const maxX = Math.max(0, (scale - 1) * w / 2);
  const maxY = Math.max(0, (scale - 1) * h / 2);
  return {
    tx: Math.max(-maxX, Math.min(maxX, tx)),
    ty: Math.max(-maxY, Math.min(maxY, ty))
  };
}

export function applyLightboxZoom(animate = false) {
  const zoomEl = document.getElementById("lightbox-zoom");
  const media = document.getElementById("lightbox-media");
  if (lightboxZoomTimer !== null) {
    clearTimeout(lightboxZoomTimer);
    lightboxZoomTimer = null;
  }
  if (zoomEl) {
    const useAnim = Boolean(animate) && !prefersReducedMotion();
    zoomEl.classList.toggle("is-animating", useAnim);
    zoomEl.style.transform = `translate3d(${lightboxZoom.tx.toFixed(2)}px, ${lightboxZoom.ty.toFixed(2)}px, 0) scale(${lightboxZoom.scale.toFixed(4)})`;
    if (useAnim) {
      lightboxZoomTimer = setTimeout(() => {
        lightboxZoomTimer = null;
        const el = document.getElementById("lightbox-zoom");
        if (el) el.classList.remove("is-animating");
      }, 360);
    }
  }
  if (media) media.classList.toggle("is-zoomed", lightboxZoom.scale > 1.004);
}

export function resetLightboxZoom(animate = false) {
  lightboxZoom.scale = 1;
  lightboxZoom.tx = 0;
  lightboxZoom.ty = 0;
  applyLightboxZoom(animate);
}

export function setLightboxZoom(nextScale, anchorX, anchorY, animate = false) {
  const media = document.getElementById("lightbox-media");
  if (!media || !state.lightboxOpen) return;
  const scale = Math.max(1, Math.min(LIGHTBOX_ZOOM_MAX, Number(nextScale) || 1));
  if (scale <= 1.004) {
    lightboxZoom.scale = 1;
    lightboxZoom.tx = 0;
    lightboxZoom.ty = 0;
    applyLightboxZoom(animate);
    return;
  }
  const rect = media.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const px = typeof anchorX === "number" && Number.isFinite(anchorX) ? anchorX - cx : 0;
  const py = typeof anchorY === "number" && Number.isFinite(anchorY) ? anchorY - cy : 0;
  const prevScale = lightboxZoom.scale > 0 ? lightboxZoom.scale : 1;
  const localX = (px - lightboxZoom.tx) / prevScale;
  const localY = (py - lightboxZoom.ty) / prevScale;
  const tx = px - scale * localX;
  const ty = py - scale * localY;
  const clamped = clampLightboxPan(scale, tx, ty);
  lightboxZoom.scale = scale;
  lightboxZoom.tx = clamped.tx;
  lightboxZoom.ty = clamped.ty;
  applyLightboxZoom(animate);
}

export function toggleLightboxZoomAt(clientX, clientY) {
  if (lightboxZoom.scale > 1.05) setLightboxZoom(1, clientX, clientY, true);
  else setLightboxZoom(LIGHTBOX_ZOOM_DOUBLE, clientX, clientY, true);
}

export function zoomLightboxStep(dir) {
  const cur = lightboxZoom.scale;
  if (dir > 0) {
    const next = cur <= 1.04 ? 1.5 : Math.min(LIGHTBOX_ZOOM_MAX, cur * 1.35);
    setLightboxZoom(next, null, null, true);
  } else {
    const next = cur <= 1.04 ? 1 : cur / 1.35;
    setLightboxZoom(next <= 1.04 ? 1 : next, null, null, true);
  }
}

export function getLightboxItems() {
  if (state.lightboxSource === "wall" && Array.isArray(state.lightboxList) && state.lightboxList.length) {
    return state.lightboxList;
  }
  if (state.galleryList && state.galleryList.length) return state.galleryList;
  return getFilteredGallery();
}

export function scheduleLightboxNeighborPrefetch(token) {
  if (lightboxNeighborTimer !== null) clearTimeout(lightboxNeighborTimer);
  lightboxNeighborTimer = setTimeout(() => {
    lightboxNeighborTimer = null;
    if (!state.lightboxOpen || token !== lightboxLoadToken) return;
    const items = getLightboxItems();
    const total = items.length;
    if (total < 2) return;
    const idx = state.lightboxSource === "wall" ? state.lightboxIndex : state.galleryIndex;
    [-1, 1].forEach((d) => {
      const neighbor = items[((idx + d) % total + total) % total];
      const url = getGalleryThumbSrc(neighbor || {});
      if (!url || lightboxThumbSeen.has(url)) return;
      preloadGalleryImage(url).then((ok) => {
        if (ok) lightboxThumbSeen.add(url);
      }).catch(() => {});
    });
  }, 220);
}

export function renderLightbox() {
  const items = getLightboxItems();
  const total = items.length;
  if (!total) return;
  let idx;
  if (state.lightboxSource === "wall") {
    state.lightboxIndex = ((state.lightboxIndex % total) + total) % total;
    idx = state.lightboxIndex;
  } else {
    state.galleryIndex = ((state.galleryIndex % total) + total) % total;
    idx = state.galleryIndex;
  }
  const item = items[idx] || {};
  const media = document.getElementById("lightbox-media");
  let loadToken = 0;
  if (media) {
    releaseLightboxMedia();
    media.style.setProperty("--lb-ratio", getGalleryRawRatio(item).toFixed(4));
    const thumbSrc = getGalleryThumbSrc(item);
    const fullSrc = String(item.src || "").trim() || thumbSrc;
    loadToken = ++lightboxLoadToken;
    media.innerHTML = `
      <div class="lightbox-zoom" id="lightbox-zoom">
        <img class="lightbox-img lightbox-img-preview" alt="${escapeHtml(item.title || "")}" draggable="false" decoding="async" />
        <img class="lightbox-img lightbox-img-full" alt="" draggable="false" decoding="async" />
      </div>
    `;
    const preview = media.querySelector(".lightbox-img-preview");
    const full = media.querySelector(".lightbox-img-full");
    let previewReady = false;
    let fullStarted = false;
    const startFull = () => {
      if (fullStarted || loadToken !== lightboxLoadToken || !full || !full.isConnected) return;
      fullStarted = true;
      if (!fullSrc) return;
      const revealFull = () => {
        if (loadToken !== lightboxLoadToken || !full || !full.isConnected || !full.naturalWidth) return;
        const show = () => {
          if (loadToken !== lightboxLoadToken || !full || !full.isConnected) return;
          full.classList.add("loaded");
          requestAnimationFrame(() => {
            if (loadToken === lightboxLoadToken && preview && preview.isConnected) preview.classList.add("is-replaced");
          });
        };
        if (typeof full.decode === "function") full.decode().then(show).catch(show);
        else show();
      };
      full.addEventListener("load", revealFull, { once: true });
      full.addEventListener("error", () => {
        if (loadToken === lightboxLoadToken && full && full.isConnected) full.remove();
      }, { once: true });
      full.src = fullSrc;
      if (full.complete && full.naturalWidth > 0) revealFull();
    };
    const markPreviewReady = () => {
      if (previewReady || loadToken !== lightboxLoadToken) return;
      previewReady = true;
      if (thumbSrc) lightboxThumbSeen.add(thumbSrc);
      startFull();
    };
    const revealPreview = () => {
      if (loadToken !== lightboxLoadToken || previewReady || !preview || !preview.isConnected) return;
      if (!preview.naturalWidth) return;
      const done = () => {
        if (loadToken !== lightboxLoadToken || previewReady || !preview.isConnected) return;
        preview.classList.add("loaded");
        markPreviewReady();
      };
      if (typeof preview.decode === "function") preview.decode().then(done).catch(done);
      else done();
    };
    if (preview && thumbSrc) {
      const seen = lightboxThumbSeen.has(thumbSrc) || isGalleryPreloadedReady(thumbSrc);
      preview.addEventListener("error", () => {
        if (loadToken !== lightboxLoadToken) return;
        preview.classList.add("is-replaced");
        if (!previewReady) {
          previewReady = true;
          startFull();
        }
      }, { once: true });
      if (seen) {
        preview.classList.add("is-instant", "loaded");
        preview.src = thumbSrc;
        previewReady = true;
        lightboxThumbSeen.add(thumbSrc);
        startFull();
      } else {
        preview.addEventListener("load", revealPreview, { once: true });
        preview.src = thumbSrc;
        if (preview.complete && preview.naturalWidth > 0) revealPreview();
      }
    } else {
      if (preview) preview.classList.add("is-replaced");
      previewReady = true;
      startFull();
    }
  }
  const idxEl = document.getElementById("lightbox-index");
  const titleEl = document.getElementById("lightbox-title");
  const metaEl = document.getElementById("lightbox-meta");
  const locEl = document.getElementById("lightbox-location");
  if (idxEl) idxEl.textContent = `${pad2(idx + 1)} / ${pad2(total)}`;
  if (titleEl) titleEl.textContent = item.title || "未命名作品";
  if (metaEl) metaEl.textContent = item.w && item.h ? `${item.w} × ${item.h}` : "";
  if (locEl) locEl.textContent = [item.category, item.takenAt ? String(item.takenAt).replace(/-/g, ".") : "", item.location].filter(Boolean).join(" · ");
  renderLightboxExif(item);
  if (state.lightboxSource === "wall") syncGalleryWallCurrent(idx);
  ["lightbox-prev", "lightbox-next"].forEach((id) => {
    const btn = document.getElementById(id);
    if (btn) btn.disabled = total < 2;
  });
  if (loadToken) scheduleLightboxNeighborPrefetch(loadToken);
}

export function cancelLightboxPendingClose() {
  if (lightboxCloseTimer !== null) {
    clearTimeout(lightboxCloseTimer);
    lightboxCloseTimer = null;
  }
  if (lightboxCloseShell && lightboxCloseOnEnd) {
    lightboxCloseShell.removeEventListener("transitionend", lightboxCloseOnEnd);
  }
  lightboxCloseShell = null;
  lightboxCloseOnEnd = null;
}

export function openLightbox(index, options = {}) {
  const lb = document.getElementById("lightbox");
  if (!lb) return;
  cancelLightboxPendingClose();
  cancelLightboxFlip();
  if (resetLightboxGestures) resetLightboxGestures();
  const fromWall = options.source === "wall" && state.galleryWallOpen;
  const items = fromWall
    ? (Array.isArray(options.list) && options.list.length ? options.list : (state.galleryWallItems && state.galleryWallItems.length ? state.galleryWallItems : getGalleryByFilter(state.galleryWallFilter)))
    : (state.galleryList && state.galleryList.length ? state.galleryList : getFilteredGallery());
  if (!items.length) return;
  const safeIndex = Math.max(0, Math.min(items.length - 1, Number(index) || 0));
  const nextSource = fromWall ? "wall" : "gallery";
  const originRect = findLightboxOriginRect(nextSource, safeIndex);
  if (fromWall) {
    state.lightboxSource = "wall";
    state.lightboxList = items.slice();
    state.lightboxIndex = safeIndex;
    const activeEl = document.activeElement;
    state.lightboxLastFocus = activeEl && activeEl.closest && activeEl.closest(".gallery-wall-item") ? activeEl : null;
    const wall = document.getElementById("gallery-wall");
    if (wall) wall.inert = true;
  } else {
    setGalleryThumbsOpen(false);
    state.lightboxSource = "gallery";
    state.lightboxList = null;
    state.galleryIndex = safeIndex;
    const activeEl = document.activeElement;
    state.lightboxLastFocus = activeEl && activeEl.closest && activeEl.closest(".gallery-shot")
      ? activeEl
      : document.querySelector(".gallery-shot.is-active");
    setGalleryBackgroundInert(true);
  }
  state.lightboxOpen = true;
  if (!fromWall) updateGalleryStage();
  lb.inert = false;
  lb.setAttribute("aria-hidden", "false");
  lockPageScroll("lightbox");
  renderLightbox();
  const media = document.getElementById("lightbox-media");
  const canFlip = Boolean(originRect && !prefersReducedMotion() && media && typeof media.animate === "function");
  if (canFlip) lb.classList.add("is-flipping");
  void lb.offsetWidth;
  lb.classList.add("open");
  if (canFlip) {
    const targetRect = media.getBoundingClientRect();
    if (targetRect.width > 16 && targetRect.height > 16) {
      const dx = originRect.left - targetRect.left;
      const dy = originRect.top - targetRect.top;
      const sx = originRect.width / targetRect.width;
      const sy = originRect.height / targetRect.height;
      const anim = media.animate(
        [
          { transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`, borderRadius: "14px" },
          { transform: "translate3d(0, 0, 0) scale(1, 1)", borderRadius: "20px" }
        ],
        { duration: 310, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
      );
      activeLightboxFlipAnim = anim;
      const clearFlip = () => {
        if (activeLightboxFlipAnim !== anim) return;
        activeLightboxFlipAnim = null;
        if (state.lightboxOpen) lb.classList.remove("is-flipping");
      };
      anim.finished.then(clearFlip, clearFlip);
    } else {
      lb.classList.remove("is-flipping");
    }
  }
  pauseGalleryAuto();
  const closeBtn = document.getElementById("lightbox-close");
  setTimeout(() => { if (state.lightboxOpen && closeBtn) closeBtn.focus(); }, 60);
}

export function closeLightbox() {
  const lb = document.getElementById("lightbox");
  if (!lb || !state.lightboxOpen) return;
  const source = state.lightboxSource;
  const wallIndex = state.lightboxIndex;
  const currentIdx = source === "wall" ? wallIndex : state.galleryIndex;
  const lastFocus = state.lightboxLastFocus;
  const media = document.getElementById("lightbox-media");
  const fromRect = media ? media.getBoundingClientRect() : null;
  const toRect = findLightboxOriginRect(source, currentIdx);
  const canFlipBack = Boolean(
    !prefersReducedMotion()
    && lightboxZoom.scale <= 1.05
    && fromRect && fromRect.width > 16 && fromRect.height > 16
    && toRect
    && media && typeof media.animate === "function"
  );
  // 若打开动画仍在进行，先记住屏幕当前真实位置，再取消旧动画并无缝缩回原位
  cancelLightboxFlip();
  state.lightboxOpen = false;
  cancelLightboxPendingClose();
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    cancelLightboxPendingClose();
    if (state.lightboxOpen) return;
    cancelLightboxFlip();
    lb.setAttribute("aria-hidden", "true");
    lb.inert = true;
    releaseLightboxMedia();
    if (resetLightboxGestures) resetLightboxGestures();
    ["lightbox-prev", "lightbox-next"].forEach((id) => {
      const btn = document.getElementById(id);
      if (btn) btn.disabled = false;
    });
    state.lightboxSource = "gallery";
    state.lightboxList = null;
    state.lightboxIndex = 0;
    state.lightboxLastFocus = null;
    unlockPageScroll("lightbox");
    if (source === "wall") {
      const wall = document.getElementById("gallery-wall");
      if (wall && state.galleryWallOpen) {
        wall.inert = false;
        const target = wall.querySelector(`.gallery-wall-item[data-wall-index="${wallIndex}"]`) || lastFocus || document.getElementById("gallery-wall-close");
        if (target && typeof target.focus === "function") {
          try { target.focus({ preventScroll: true }); } catch (err) { target.focus(); }
        }
      }
      return;
    }
    setGalleryBackgroundInert(false);
    const focusTarget = document.querySelector(".gallery-shot.is-active") || lastFocus;
    if (focusTarget && typeof focusTarget.focus === "function") {
      try { focusTarget.focus({ preventScroll: true }); } catch (err) { focusTarget.focus(); }
    }
    restartGalleryAuto();
  };
  if (canFlipBack) {
    lb.classList.add("is-flipping");
    lb.classList.remove("open");
    const baseRect = media.getBoundingClientRect();
    const dxStart = fromRect.left - baseRect.left;
    const dyStart = fromRect.top - baseRect.top;
    const sxStart = fromRect.width / baseRect.width;
    const syStart = fromRect.height / baseRect.height;
    const dxEnd = toRect.left - baseRect.left;
    const dyEnd = toRect.top - baseRect.top;
    const sxEnd = toRect.width / baseRect.width;
    const syEnd = toRect.height / baseRect.height;
    const anim = media.animate(
      [
        { transform: `translate3d(${dxStart.toFixed(1)}px, ${dyStart.toFixed(1)}px, 0) scale(${sxStart.toFixed(4)}, ${syStart.toFixed(4)})`, borderRadius: "20px", opacity: 1 },
        { transform: `translate3d(${dxEnd.toFixed(1)}px, ${dyEnd.toFixed(1)}px, 0) scale(${sxEnd.toFixed(4)}, ${syEnd.toFixed(4)})`, borderRadius: "14px", opacity: 0.72 }
      ],
      { duration: 240, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards" }
    );
    activeLightboxFlipAnim = anim;
    anim.finished.then(finish, finish);
    lightboxCloseTimer = setTimeout(finish, LIGHTBOX_CLOSE_FALLBACK_MS);
    return;
  }
  lb.classList.remove("open");
  const shell = lb.querySelector(".lightbox-shell");
  if (shell && !prefersReducedMotion()) {
    const onEnd = (e) => {
      if (e.target === shell && e.propertyName === "transform") finish();
    };
    lightboxCloseShell = shell;
    lightboxCloseOnEnd = onEnd;
    shell.addEventListener("transitionend", onEnd);
    lightboxCloseTimer = setTimeout(finish, LIGHTBOX_CLOSE_FALLBACK_MS);
  } else {
    lightboxCloseTimer = setTimeout(finish, 0);
  }
}

export function stepLightbox(dir) {
  if (!state.lightboxOpen) return;
  const items = getLightboxItems();
  const n = items.length;
  if (n < 2) return;
  if (state.lightboxSource === "wall") {
    state.lightboxIndex = ((state.lightboxIndex + dir) % n + n) % n;
    renderLightbox();
    return;
  }
  setGalleryIndex(state.galleryIndex + dir);
  renderLightbox();
}

export function initLightbox() {
  const lb = document.getElementById("lightbox");
  if (!lb) return;
  const closeBtn = document.getElementById("lightbox-close");
  const prev = document.getElementById("lightbox-prev");
  const next = document.getElementById("lightbox-next");
  const zoomIn = document.getElementById("lightbox-zoom-in");
  const zoomOut = document.getElementById("lightbox-zoom-out");
  const zoomReset = document.getElementById("lightbox-zoom-reset");
  const media = document.getElementById("lightbox-media");
  if (closeBtn) closeBtn.addEventListener("click", closeLightbox);
  if (prev) prev.addEventListener("click", () => stepLightbox(-1));
  if (next) next.addEventListener("click", () => stepLightbox(1));
  if (zoomIn) zoomIn.addEventListener("click", () => zoomLightboxStep(1));
  if (zoomOut) zoomOut.addEventListener("click", () => zoomLightboxStep(-1));
  if (zoomReset) zoomReset.addEventListener("click", () => setLightboxZoom(1, null, null, true));
  lb.addEventListener("click", (e) => {
    const t = e.target;
    if (!t) return;
    if (t === lb || t.closest("[data-lightbox-close]")) {
      closeLightbox();
      return;
    }
    if (t.closest(".lightbox-figure") && !t.closest(".lightbox-media") && !t.closest(".lightbox-caption") && !t.closest(".lightbox-exif")) {
      closeLightbox();
    }
  });
  if (media) {
    const pointers = new Map();
    let gesture = null;
    let lastTap = null;
    let lastTapTimer = null;
    let lastPointerType = "mouse";
    let lastTouchZoomAt = -1000;
    const clearTapCandidate = () => {
      if (lastTapTimer !== null) {
        clearTimeout(lastTapTimer);
        lastTapTimer = null;
      }
      lastTap = null;
    };
    const getTwoPointers = () => Array.from(pointers.entries()).slice(0, 2);
    const registerTouchTap = (e) => {
      if ((e.pointerType || "mouse") === "mouse") return;
      const now = performance.now();
      if (lastTap && now - lastTap.t < 300 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 36) {
        clearTapCandidate();
        lastTouchZoomAt = now;
        toggleLightboxZoomAt(e.clientX, e.clientY);
        return;
      }
      if (lastTapTimer !== null) clearTimeout(lastTapTimer);
      lastTap = { t: now, x: e.clientX, y: e.clientY };
      lastTapTimer = setTimeout(() => {
        lastTap = null;
        lastTapTimer = null;
      }, 340);
    };
    const beginPinch = () => {
      const two = getTwoPointers();
      if (two.length < 2) {
        gesture = null;
        return;
      }
      const [aId, a] = two[0];
      const [bId, b] = two[1];
      const rect = media.getBoundingClientRect();
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      gesture = {
        type: "pinch",
        ids: [aId, bId],
        startDist: Math.max(1, dist),
        startScale: lightboxZoom.scale,
        startTx: lightboxZoom.tx,
        startTy: lightboxZoom.ty,
        startMidX: (a.x + b.x) / 2,
        startMidY: (a.y + b.y) / 2,
        cx: rect.left + rect.width / 2,
        cy: rect.top + rect.height / 2
      };
    };
    const rebaseRemainingPointer = (id, point) => {
      if (lightboxZoom.scale > 1.01) {
        gesture = { type: "pan", pointerId: id, startX: point.x, startY: point.y, startTx: lightboxZoom.tx, startTy: lightboxZoom.ty, moved: true };
      } else {
        gesture = { type: "swipe", pointerId: id, startX: point.x, startY: point.y, moved: true };
      }
    };
    const onDown = (e) => {
      if (!state.lightboxOpen) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (!media.querySelector(".lightbox-zoom")) return;
      lastPointerType = e.pointerType || "mouse";
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, pointerType: e.pointerType || "mouse" });
      try { media.setPointerCapture(e.pointerId); } catch (err) {}
      if (pointers.size === 1) {
        if (lightboxZoom.scale > 1.01) {
          gesture = { type: "pan", pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, startTx: lightboxZoom.tx, startTy: lightboxZoom.ty, moved: false };
        } else {
          gesture = { type: "swipe", pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, moved: false };
        }
      } else if (pointers.size === 2) {
        beginPinch();
        clearTapCandidate();
      } else {
        beginPinch();
      }
    };
    const onMove = (e) => {
      if (!state.lightboxOpen || !pointers.has(e.pointerId)) return;
      const point = pointers.get(e.pointerId);
      point.x = e.clientX;
      point.y = e.clientY;
      if (!gesture) return;
      if (gesture.type === "pinch" && pointers.size >= 2) {
        const two = getTwoPointers();
        const a = two[0][1];
        const b = two[1][1];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        const midX = (a.x + b.x) / 2;
        const midY = (a.y + b.y) / 2;
        const rawScale = gesture.startScale * (dist / gesture.startDist);
        const nextScale = Math.max(1, Math.min(LIGHTBOX_ZOOM_MAX, rawScale));
        const startPx = gesture.startMidX - gesture.cx;
        const startPy = gesture.startMidY - gesture.cy;
        const localX = (startPx - gesture.startTx) / gesture.startScale;
        const localY = (startPy - gesture.startTy) / gesture.startScale;
        const px = midX - gesture.cx;
        const py = midY - gesture.cy;
        const clamped = clampLightboxPan(nextScale, px - nextScale * localX, py - nextScale * localY);
        lightboxZoom.scale = nextScale;
        lightboxZoom.tx = clamped.tx;
        lightboxZoom.ty = clamped.ty;
        applyLightboxZoom(false);
        return;
      }
      if (gesture.type === "pan" && e.pointerId === gesture.pointerId) {
        const dx = e.clientX - gesture.startX;
        const dy = e.clientY - gesture.startY;
        if (Math.abs(dx) > 4 || Math.abs(dy) > 4) gesture.moved = true;
        const clamped = clampLightboxPan(lightboxZoom.scale, gesture.startTx + dx, gesture.startTy + dy);
        lightboxZoom.tx = clamped.tx;
        lightboxZoom.ty = clamped.ty;
        applyLightboxZoom(false);
        return;
      }
      if (gesture.type === "swipe" && e.pointerId === gesture.pointerId) {
        if (Math.abs(e.clientX - gesture.startX) > 8 || Math.abs(e.clientY - gesture.startY) > 8) gesture.moved = true;
      }
    };
    const onUp = (e) => {
      if (!pointers.has(e.pointerId)) return;
      const point = pointers.get(e.pointerId);
      point.x = e.clientX;
      point.y = e.clientY;
      pointers.delete(e.pointerId);
      try { media.releasePointerCapture(e.pointerId); } catch (err) {}
      const g = gesture;
      if (g && g.type === "pinch") {
        if (lightboxZoom.scale <= 1.01) resetLightboxZoom();
        if (pointers.size === 1) {
          const rem = Array.from(pointers.entries())[0];
          rebaseRemainingPointer(rem[0], rem[1]);
        } else if (pointers.size >= 2) {
          beginPinch();
        } else {
          gesture = null;
        }
        return;
      }
      if (g && g.type === "pan" && e.pointerId === g.pointerId) {
        if (!g.moved && pointers.size === 0) {
          registerTouchTap(e);
        }
        if (lightboxZoom.scale <= 1.01) resetLightboxZoom();
        if (pointers.size === 1) {
          const rem = Array.from(pointers.entries())[0];
          rebaseRemainingPointer(rem[0], rem[1]);
        } else if (pointers.size >= 2) {
          beginPinch();
        } else {
          gesture = null;
        }
        return;
      }
      if (g && g.type === "swipe" && e.pointerId === g.pointerId) {
        gesture = null;
        const dx = e.clientX - g.startX;
        const dy = e.clientY - g.startY;
        if (!g.moved && Math.abs(dx) < 8 && Math.abs(dy) < 8) {
          if (pointers.size === 0) registerTouchTap(e);
          return;
        }
        if (g.moved && lightboxZoom.scale <= 1.01 && Math.abs(dx) >= 40 && Math.abs(dy) < Math.abs(dx) * 0.85) {
          stepLightbox(dx < 0 ? 1 : -1);
        }
        return;
      }
      if (pointers.size === 0) gesture = null;
    };
    const onCancel = (e) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.delete(e.pointerId);
      try { media.releasePointerCapture(e.pointerId); } catch (err) {}
      if (pointers.size === 1) {
        const rem = Array.from(pointers.entries())[0];
        rebaseRemainingPointer(rem[0], rem[1]);
      } else if (pointers.size >= 2) {
        beginPinch();
      } else {
        gesture = null;
        if (lightboxZoom.scale <= 1.01) resetLightboxZoom();
      }
    };
    resetLightboxGestures = () => {
      pointers.clear();
      gesture = null;
      clearTapCandidate();
    };
    media.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onUp, { passive: true });
    window.addEventListener("pointercancel", onCancel, { passive: true });
    media.addEventListener("dblclick", (e) => {
      if (!state.lightboxOpen) return;
      const now = performance.now();
      if (lastPointerType !== "mouse" || now - lastTouchZoomAt < 600) return;
      e.preventDefault();
      toggleLightboxZoomAt(e.clientX, e.clientY);
    });
    media.addEventListener("wheel", (e) => {
      if (!state.lightboxOpen) return;
      e.preventDefault();
      const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      const factor = Math.exp(-delta * 0.0014);
      const next = Math.max(1, Math.min(LIGHTBOX_ZOOM_MAX, lightboxZoom.scale * factor));
      setLightboxZoom(next, e.clientX, e.clientY, false);
    }, { passive: false });
    media.addEventListener("dragstart", (e) => e.preventDefault());
  }
  window.addEventListener("resize", () => {
    if (!state.lightboxOpen) return;
    const clamped = clampLightboxPan(lightboxZoom.scale, lightboxZoom.tx, lightboxZoom.ty);
    if (clamped.tx !== lightboxZoom.tx || clamped.ty !== lightboxZoom.ty) {
      lightboxZoom.tx = clamped.tx;
      lightboxZoom.ty = clamped.ty;
      applyLightboxZoom(false);
    }
  }, { passive: true });
  document.addEventListener("keydown", (e) => {
    if (!state.lightboxOpen) return;
    if (e.key === "Escape") {
      e.preventDefault();
      if (lightboxZoom.scale > 1.01) setLightboxZoom(1, null, null, true);
      else closeLightbox();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      stepLightbox(-1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      stepLightbox(1);
    } else if (e.key === "+" || e.key === "=") {
      e.preventDefault();
      zoomLightboxStep(1);
    } else if (e.key === "-" || e.key === "_") {
      e.preventDefault();
      zoomLightboxStep(-1);
    } else if (e.key === "0") {
      e.preventDefault();
      setLightboxZoom(1, null, null, true);
    } else if (e.key === "Tab") {
      const focusables = Array.from(lb.querySelectorAll('button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'))
        .filter((el) => !el.hidden && el.getClientRects().length > 0);
      if (!focusables.length) {
        e.preventDefault();
        return;
      }
      const first = focusables[0];
      const lastEl = focusables[focusables.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first || !lb.contains(document.activeElement)) {
          e.preventDefault();
          lastEl.focus();
        }
      } else if (document.activeElement === lastEl || !lb.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      }
    }
  });
}
