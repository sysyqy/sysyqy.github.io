import { getGalleryThumbSrc } from "./gallery.js";
import { createLiquidHighlighter } from "./liquid.js";
import { escapeHtml, prefersReducedMotion } from "./utils.js";

/* 离线矢量地图相册：本地 GeoJSON 轮廓 + 视口聚合缩略图图钉 + 地点胶囊 */
export const UNLOCATED_PLACE = "__unlocated__";
const WORLD_SIZE = 2048;
const CLUSTER_RADIUS_DESKTOP = 68;
const CLUSTER_RADIUS_MOBILE = 56;
const MAX_SCALE = 64;

let frameEl = null;
let svgEl = null;
let viewportEl = null;
let pinsEl = null;
let placesEl = null;
let hintEl = null;
let optionsRef = { onPlaceSelect: () => {} };
let geoPromise = null;
let geoReady = false;
let mapVisible = false;
let locations = [];
let clusters = [];
let activePlace = "all";
let placeHighlighter = null;
let lastLocationKey = "";
let cameraReady = false;
let camera = { scale: 1, tx: 0, ty: 0 };
let targetCamera = { scale: 1, tx: 0, ty: 0 };
let cameraRaf = 0;
let cameraAnimating = false;
let dragState = null;
let resizeRaf = 0;
let pinnedRenderedSignature = "";

function projectLonLat(lon, lat) {
  const safeLat = Math.max(-85, Math.min(85, Number(lat) || 0));
  const x = ((Number(lon) + 180) / 360) * WORLD_SIZE;
  const sin = Math.sin((safeLat * Math.PI) / 180);
  const y = (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * WORLD_SIZE;
  return [x, y];
}

function polygonsToPath(polygons) {
  const parts = [];
  for (const ring of polygons || []) {
    if (!Array.isArray(ring) || ring.length < 3) continue;
    let part = "";
    for (let i = 0; i < ring.length; i += 1) {
      const point = ring[i];
      if (!Array.isArray(point) || point.length < 2) continue;
      const [x, y] = projectLonLat(point[0], point[1]);
      part += `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    }
    if (part) parts.push(`${part}Z`);
  }
  return parts.join("");
}

function fitWorldCamera() {
  if (!frameEl) return { scale: 0.2, tx: 0, ty: 0 };
  const fw = Math.max(1, frameEl.clientWidth);
  const fh = Math.max(1, frameEl.clientHeight);
  const scale = Math.max(0.12, Math.min(fw, fh) / WORLD_SIZE);
  return {
    scale,
    tx: (fw - WORLD_SIZE * scale) / 2,
    ty: (fh - WORLD_SIZE * scale) / 2
  };
}

function getMinScale() {
  if (!frameEl) return 0.12;
  const fw = Math.max(1, frameEl.clientWidth);
  const fh = Math.max(1, frameEl.clientHeight);
  return Math.max(0.12, (Math.min(fw, fh) / WORLD_SIZE) * 0.78);
}

function clampScale(scale) {
  const min = getMinScale();
  return Math.max(min, Math.min(MAX_SCALE, Number(scale) || min));
}

function applyCamera() {
  if (!viewportEl) return;
  viewportEl.setAttribute(
    "transform",
    `translate(${camera.tx.toFixed(2)} ${camera.ty.toFixed(2)}) scale(${camera.scale.toFixed(5)})`
  );
  positionPins();
}

function positionPins() {
  if (!pinsEl) return;
  const nodes = pinsEl.querySelectorAll(".map-pin");
  nodes.forEach((node) => {
    const wx = Number(node.dataset.worldX) || 0;
    const wy = Number(node.dataset.worldY) || 0;
    const x = wx * camera.scale + camera.tx;
    const y = wy * camera.scale + camera.ty;
    node.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
  });
}

function stopCameraAnimation() {
  if (cameraRaf) {
    cancelAnimationFrame(cameraRaf);
    cameraRaf = 0;
  }
  cameraAnimating = false;
}

function animateCamera(next, instant = false, duration = 260) {
  targetCamera = {
    scale: clampScale(next.scale),
    tx: Number(next.tx) || 0,
    ty: Number(next.ty) || 0
  };
  stopCameraAnimation();
  if (instant || prefersReducedMotion()) {
    camera = { ...targetCamera };
    applyCamera();
    recluster();
    return;
  }
  const from = { ...camera };
  const to = { ...targetCamera };
  const start = performance.now();
  cameraAnimating = true;
  const step = (now) => {
    const t = Math.min(1, (now - start) / duration);
    const ease = 1 - Math.pow(1 - t, 3);
    camera = {
      scale: from.scale + (to.scale - from.scale) * ease,
      tx: from.tx + (to.tx - from.tx) * ease,
      ty: from.ty + (to.ty - from.ty) * ease
    };
    applyCamera();
    if (t < 1) {
      cameraRaf = requestAnimationFrame(step);
    } else {
      cameraRaf = 0;
      cameraAnimating = false;
      camera = { ...to };
      applyCamera();
      recluster();
    }
  };
  cameraRaf = requestAnimationFrame(step);
}

function fitCameraToLocations(instant = true) {
  if (!frameEl || !frameEl.clientWidth) return;
  const fw = frameEl.clientWidth;
  const fh = frameEl.clientHeight;
  if (!locations.length) {
    animateCamera(fitWorldCamera(), instant);
    cameraReady = true;
    return;
  }
  const pts = locations.map((loc) => loc.world);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  pts.forEach(([x, y]) => {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  });
  const isMobile = fw <= 640;
  const padLeft = isMobile ? 30 : Math.min(110, fw * 0.13);
  const padRight = isMobile ? 88 : Math.min(110, fw * 0.13);
  const padTop = isMobile ? 54 : Math.min(66, fh * 0.18);
  const padBottom = isMobile ? 68 : Math.min(92, fh * 0.25);
  const availW = Math.max(40, fw - padLeft - padRight);
  const availH = Math.max(40, fh - padTop - padBottom);
  const spanX = Math.max(1.5, maxX - minX);
  const spanY = Math.max(1.5, maxY - minY);
  let scale = Math.min(availW / spanX, availH / spanY);
  if (!Number.isFinite(scale) || scale <= 0) scale = 1.4;
  scale = Math.max(getMinScale(), Math.min(12, scale));
  const tx = padLeft + (availW - spanX * scale) / 2 - minX * scale;
  const ty = padTop + (availH - spanY * scale) / 2 - minY * scale;
  animateCamera({ scale, tx, ty }, instant);
  cameraReady = true;
}

function buildLocations(items) {
  const grouped = new Map();
  (items || []).forEach((item) => {
    if (!item || !item.location || !Array.isArray(item.coords) || item.coords.length < 2) return;
    const lon = Number(item.coords[0]);
    const lat = Number(item.coords[1]);
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) return;
    let entry = grouped.get(item.location);
    if (!entry) {
      entry = {
        location: item.location,
        lon,
        lat,
        world: projectLonLat(lon, lat),
        count: 0,
        items: []
      };
      grouped.set(item.location, entry);
    }
    entry.count += 1;
    entry.items.push(item);
  });
  return Array.from(grouped.values())
    .map((entry) => ({
      ...entry,
      thumb: getGalleryThumbSrc(entry.items[0]) || entry.items[0].src || ""
    }))
    .sort((a, b) => b.count - a.count || a.location.localeCompare(b.location, "zh-Hans-CN"));
}

function placeIncludes(place, location) {
  if (!place || place === "all") return false;
  if (Array.isArray(place)) return place.includes(location);
  return place === location;
}

function samePlace(a, b) {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, i) => v === b[i]);
  }
  return false;
}

export function getPlaceLabel(place) {
  if (!place || place === "all") return "全部地点";
  if (place === UNLOCATED_PLACE) return "未标地点";
  if (Array.isArray(place)) return place.join(" · ");
  return String(place);
}

function getClusterRadius() {
  return frameEl && frameEl.clientWidth <= 640 ? CLUSTER_RADIUS_MOBILE : CLUSTER_RADIUS_DESKTOP;
}

function recluster() {
  if (!pinsEl || !frameEl || !frameEl.clientWidth) return;
  const radius = getClusterRadius();
  const screenPoints = locations.map((loc) => ({
    loc,
    x: loc.world[0] * camera.scale + camera.tx,
    y: loc.world[1] * camera.scale + camera.ty
  }));
  const nextClusters = [];
  screenPoints.forEach((point) => {
    let host = null;
    for (const cluster of nextClusters) {
      const cx = cluster.wx * camera.scale + camera.tx;
      const cy = cluster.wy * camera.scale + camera.ty;
      if (Math.hypot(cx - point.x, cy - point.y) <= radius) {
        host = cluster;
        break;
      }
    }
    if (!host) {
      nextClusters.push({
        wx: point.loc.world[0],
        wy: point.loc.world[1],
        count: point.loc.count,
        locations: [point.loc],
        items: point.loc.items.slice(),
        thumb: point.loc.thumb
      });
      return;
    }
    const prevCount = host.count;
    const total = prevCount + point.loc.count;
    host.wx = (host.wx * prevCount + point.loc.world[0] * point.loc.count) / total;
    host.wy = (host.wy * prevCount + point.loc.world[1] * point.loc.count) / total;
    host.count = total;
    host.locations.push(point.loc);
    host.items.push(...point.loc.items);
  });
  clusters = nextClusters;
  renderPins();
  const sig = clusters
    .map((c) => `${c.locations.map((l) => l.location).join("|")}:${c.count}`)
    .join(";");
  pinnedRenderedSignature = sig;
}

function renderPins() {
  if (!pinsEl) return;
  pinsEl.innerHTML = clusters
    .map((cluster, idx) => {
      const active = cluster.locations.some((loc) => placeIncludes(activePlace, loc.location));
      const names = cluster.locations.map((loc) => loc.location);
      const baseNames = Array.from(new Set(names.map((name) => String(name).split("·")[0].trim())));
      if (typeof activePlace === "string" && baseNames.includes(activePlace)) {
        baseNames.splice(baseNames.indexOf(activePlace), 1);
        baseNames.unshift(activePlace);
      }
      const label = baseNames.length <= 3 ? baseNames.join("、") : `${baseNames.slice(0, 3).join("、")} 等`;
      const thumb = cluster.thumb ? `<img src="${escapeHtml(cluster.thumb)}" alt="" loading="lazy" decoding="async" draggable="false" />` : "";
      const countText = cluster.count > 999 ? "999+" : String(cluster.count);
      return `<button type="button" class="map-pin ${active ? "is-active" : ""}" data-cluster-index="${idx}" data-world-x="${cluster.wx.toFixed(3)}" data-world-y="${cluster.wy.toFixed(3)}" aria-label="筛选 ${escapeHtml(label)} 的 ${cluster.count} 张照片" title="${escapeHtml(label)} · ${cluster.count} 张">
        <span class="map-pin-thumb">${thumb}</span>
        <span class="map-pin-count num">${countText}</span>
        <span class="map-pin-label" aria-hidden="true">${escapeHtml(label)}</span>
      </button>`;
    })
    .join("");
  positionPins();
}

function renderPlacePills(totalCount, unlocatedCount = 0) {
  if (!placesEl) return;
  const allActive = !activePlace || activePlace === "all";
  const pills = [`<span class="liquid-thumb gallery-filter-pill" id="map-place-pill" aria-hidden="true"></span>`];
  pills.push(
    `<button type="button" class="gallery-filter map-place-pill ${allActive ? "active" : ""}" role="tab" aria-selected="${allActive}" tabindex="${allActive ? 0 : -1}" data-map-place="all">全部地点<span class="map-place-count num">${totalCount}</span></button>`
  );
  locations.forEach((loc) => {
    const active = placeIncludes(activePlace, loc.location);
    pills.push(
      `<button type="button" class="gallery-filter map-place-pill ${active ? "active" : ""}" role="tab" aria-selected="${active}" tabindex="${active ? 0 : -1}" data-map-place="${escapeHtml(loc.location)}">${escapeHtml(loc.location)}<span class="map-place-count num">${loc.count}</span></button>`
    );
  });
  if (unlocatedCount > 0) {
    const unlocatedActive = activePlace === UNLOCATED_PLACE;
    pills.push(
      `<button type="button" class="gallery-filter map-place-pill ${unlocatedActive ? "active" : ""}" role="tab" aria-selected="${unlocatedActive}" tabindex="${unlocatedActive ? 0 : -1}" data-map-place="${UNLOCATED_PLACE}">未标地点<span class="map-place-count num">${unlocatedCount}</span></button>`
    );
  }
  placesEl.innerHTML = pills.join("");
  const pill = placesEl.querySelector("#map-place-pill");
  placeHighlighter = createLiquidHighlighter(placesEl, pill, ".map-place-pill");
  const activeBtn = placesEl.querySelector(".map-place-pill.active") || placesEl.querySelector(".map-place-pill");
  if (activeBtn) placeHighlighter.move(activeBtn, true);
}

function ensureMapData() {
  if (geoReady) return Promise.resolve(true);
  if (geoPromise) return geoPromise;
  geoPromise = fetch("data/map-geo.json", { cache: "force-cache" })
    .then((resp) => {
      if (!resp.ok) throw new Error("map data unavailable");
      return resp.json();
    })
    .then((data) => {
      if (!svgEl) return false;
      const ns = "http://www.w3.org/2000/svg";
      const g = document.createElementNS(ns, "g");
      g.setAttribute("id", "map-viewport");
      const worldPath = document.createElementNS(ns, "path");
      worldPath.setAttribute("class", "map-world");
      worldPath.setAttribute("d", polygonsToPath(data.world || []));
      const chinaPath = document.createElementNS(ns, "path");
      chinaPath.setAttribute("class", "map-china");
      const chinaPolys = [];
      (data.china || []).forEach((province) => {
        (province.polygons || []).forEach((ring) => chinaPolys.push(ring));
      });
      chinaPath.setAttribute("d", polygonsToPath(chinaPolys));
      g.appendChild(worldPath);
      g.appendChild(chinaPath);
      svgEl.innerHTML = "";
      svgEl.appendChild(g);
      viewportEl = g;
      geoReady = true;
      return true;
    })
    .catch(() => {
      if (frameEl) frameEl.classList.add("is-map-failed");
      return false;
    });
  return geoPromise;
}

export function initMapAlbum(options = {}) {
  optionsRef = Object.assign({ onPlaceSelect: () => {} }, options);
  frameEl = document.getElementById("map-album-frame");
  svgEl = document.getElementById("map-album-svg");
  pinsEl = document.getElementById("map-album-pins");
  placesEl = document.getElementById("map-album-places");
  hintEl = document.getElementById("map-album-hint");
  if (!frameEl || !svgEl || !pinsEl || !placesEl) return;

  const zoomBy = (factor) => {
    if (!frameEl.clientWidth) return;
    const cx = frameEl.clientWidth / 2;
    const cy = frameEl.clientHeight / 2;
    const nextScale = clampScale(targetCamera.scale * factor);
    const wx = (cx - targetCamera.tx) / targetCamera.scale;
    const wy = (cy - targetCamera.ty) / targetCamera.scale;
    animateCamera({ scale: nextScale, tx: cx - wx * nextScale, ty: cy - wy * nextScale }, false, 190);
  };

  const zoomIn = document.getElementById("map-zoom-in");
  const zoomOut = document.getElementById("map-zoom-out");
  const resetBtn = document.getElementById("map-reset");
  if (zoomIn) zoomIn.addEventListener("click", () => zoomBy(1.55));
  if (zoomOut) zoomOut.addEventListener("click", () => zoomBy(1 / 1.55));
  if (resetBtn) resetBtn.addEventListener("click", () => fitCameraToLocations(false));

  frameEl.addEventListener("wheel", (e) => {
    if (!mapVisible) return;
    e.preventDefault();
    const rect = frameEl.getBoundingClientRect();
    const cx = e.clientX - rect.left;
    const cy = e.clientY - rect.top;
    const factor = Math.exp(-e.deltaY * 0.0014);
    const nextScale = clampScale(targetCamera.scale * factor);
    const wx = (cx - targetCamera.tx) / targetCamera.scale;
    const wy = (cy - targetCamera.ty) / targetCamera.scale;
    animateCamera({ scale: nextScale, tx: cx - wx * nextScale, ty: cy - wy * nextScale }, false, 180);
  }, { passive: false });

  frameEl.addEventListener("pointerdown", (e) => {
    if (!mapVisible || e.button && e.button !== 0) return;
    if (e.target && e.target.closest && e.target.closest("button")) return;
    stopCameraAnimation();
    dragState = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      tx: camera.tx,
      ty: camera.ty,
      moved: false
    };
    try {
      frameEl.setPointerCapture(e.pointerId);
    } catch (err) {
      // 忽略指针捕获失败
    }
    frameEl.classList.add("is-dragging");
  });

  frameEl.addEventListener("pointermove", (e) => {
    if (!dragState || e.pointerId !== dragState.id) return;
    const dx = e.clientX - dragState.startX;
    const dy = e.clientY - dragState.startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) dragState.moved = true;
    camera = { scale: camera.scale, tx: dragState.tx + dx, ty: dragState.ty + dy };
    targetCamera = { ...camera };
    applyCamera();
  });

  const endDrag = (e) => {
    if (!dragState || (e && e.pointerId !== dragState.id)) return;
    const moved = dragState.moved;
    dragState = null;
    frameEl.classList.remove("is-dragging");
    if (e && frameEl.hasPointerCapture && frameEl.hasPointerCapture(e.pointerId)) {
      try { frameEl.releasePointerCapture(e.pointerId); } catch (err) { /* noop */ }
    }
    if (moved) recluster();
  };
  frameEl.addEventListener("pointerup", endDrag);
  frameEl.addEventListener("pointercancel", endDrag);

  pinsEl.addEventListener("click", (e) => {
    const pin = e.target && e.target.closest ? e.target.closest(".map-pin") : null;
    if (!pin) return;
    e.preventDefault();
    e.stopPropagation();
    const idx = Number(pin.dataset.clusterIndex);
    const cluster = clusters[idx];
    if (!cluster) return;
    const names = cluster.locations.map((loc) => loc.location);
    const nextPlace = names.length === 1 ? names[0] : names.slice();
    const next = samePlace(activePlace, nextPlace) ? "all" : nextPlace;
    optionsRef.onPlaceSelect(next);
  });

  placesEl.addEventListener("click", (e) => {
    const btn = e.target && e.target.closest ? e.target.closest(".map-place-pill") : null;
    if (!btn) return;
    const key = btn.dataset.mapPlace || "all";
    optionsRef.onPlaceSelect(key);
  });

  placesEl.addEventListener("keydown", (e) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    const btn = e.target && e.target.closest ? e.target.closest(".map-place-pill") : null;
    if (!btn) return;
    const buttons = Array.from(placesEl.querySelectorAll(".map-place-pill"));
    const current = buttons.indexOf(btn);
    if (current < 0) return;
    e.preventDefault();
    let next = current;
    if (e.key === "ArrowLeft") next = (current - 1 + buttons.length) % buttons.length;
    else if (e.key === "ArrowRight") next = (current + 1) % buttons.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = buttons.length - 1;
    if (buttons[next]) buttons[next].focus();
  });

  window.addEventListener("resize", () => {
    if (!mapVisible) return;
    cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(() => {
      if (!mapVisible || !frameEl.clientWidth) return;
      if (!cameraReady) {
        fitCameraToLocations(true);
      } else {
        applyCamera();
        recluster();
      }
      if (placeHighlighter) placeHighlighter.refresh(true);
    });
  });
}

export function showMapAlbum(visible) {
  const panel = document.getElementById("gallery-map-panel");
  if (!panel) return;
  mapVisible = Boolean(visible);
  panel.hidden = !mapVisible;
  panel.setAttribute("aria-hidden", mapVisible ? "false" : "true");
  if (mapVisible) {
    requestAnimationFrame(() => {
      if (!mapVisible) return;
      resizeMapAlbum();
    });
  }
}

export function resizeMapAlbum() {
  if (!mapVisible || !frameEl || !frameEl.clientWidth) return;
  ensureMapData().then((ok) => {
    if (!ok || !mapVisible) return;
    if (!cameraReady) fitCameraToLocations(true);
    else {
      applyCamera();
      recluster();
    }
    if (placeHighlighter) placeHighlighter.refresh(true);
  });
}

export function renderMapAlbum(items, place, options = {}) {
  activePlace = place || "all";
  const totalCount = Array.isArray(items) ? items.length : 0;
  locations = buildLocations(items);
  const locatedCount = locations.reduce((sum, loc) => sum + loc.count, 0);
  const unlocatedCount = Math.max(0, totalCount - locatedCount);
  renderPlacePills(totalCount, unlocatedCount);
  if (hintEl) {
    hintEl.textContent = unlocatedCount > 0
      ? `已定位 ${locatedCount} 张 · 另有 ${unlocatedCount} 张无拍摄地点 · 滚轮缩放拖拽`
      : "滚轮缩放 · 拖拽平移 · 点击图钉筛选地点";
  }
  const locKey = locations.map((loc) => `${loc.location}:${loc.count}`).join("|");
  const changed = locKey !== lastLocationKey;
  lastLocationKey = locKey;
  if (options.fit === true || !cameraReady) {
    cameraReady = false;
  }
  if (!mapVisible || !frameEl || !frameEl.clientWidth) {
    return;
  }
  ensureMapData().then((ok) => {
    if (!ok || !mapVisible) return;
    if (!cameraReady || changed) {
      fitCameraToLocations(true);
    } else {
      applyCamera();
      recluster();
    }
    if (placeHighlighter) placeHighlighter.refresh(true);
  });
}

export function refreshMapAlbum() {
  if (!mapVisible) return;
  recluster();
  if (placeHighlighter) placeHighlighter.refresh(true);
}