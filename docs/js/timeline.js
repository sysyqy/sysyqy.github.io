import { openGalleryFromTimeline } from "./album.js";
import { onAppEvent, state } from "./state.js";
import { escapeHtml, prefersReducedMotion } from "./utils.js";

/* 这些年：横向紧凑时间轴；手动里程碑 + 年度精选照片节点，按 content.json 顺序渲染 */
const FALLBACK_NODES = [
  { date: "2023.01.29", title: "加入 GitHub", text: "开始创作，把做过的东西慢慢整理上来。" }
];

function formatDay(takenAt) {
  const value = String(takenAt || "");
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return value || "拍摄时间未记录";
  return `${m[1]}.${m[2]}.${m[3]}`;
}

function monthKey(takenAt) {
  const m = String(takenAt || "").match(/^(\d{4})-(\d{2})/);
  return m ? `${m[1]}.${m[2]}` : "";
}

function cityLabel(location) {
  const value = String(location || "").trim();
  if (!value) return "";
  return value.split(/[·・•]/)[0].trim();
}

function formatSpan(photos) {
  const months = photos.map((photo) => monthKey(photo && photo.takenAt)).filter(Boolean).sort();
  if (!months.length) return "";
  const first = months[0];
  const last = months[months.length - 1];
  if (first === last) return first;
  if (first.slice(0, 4) === last.slice(0, 4)) return `${first}–${last.slice(5)}`;
  return `${first}–${last}`;
}

function renderPhotoCard(photo) {
  const src = photo && photo.src ? String(photo.src) : "";
  const thumb = photo && (photo.thumb || photo.src) ? String(photo.thumb || photo.src) : "";
  if (!src || !thumb) return "";
  const taken = formatDay(photo.takenAt);
  const city = cityLabel(photo.location);
  const meta = city ? `${taken} · ${city}` : taken;
  const title = (photo && photo.title) || meta;
  return `<button type="button" class="timeline-photo" data-timeline-src="${escapeHtml(src)}" aria-label="在相册中查看 ${escapeHtml(meta)} 的照片" title="${escapeHtml(title)}">
    <span class="timeline-photo-media">
      <img class="timeline-photo-img" data-src="${escapeHtml(thumb)}" alt="" decoding="async" draggable="false" />
    </span>
  </button>`;
}

function renderNode(node, index) {
  const date = escapeHtml(String(node && node.date ? node.date : ""));
  const title = escapeHtml(String(node && node.title ? node.title : ""));
  const text = String(node && node.text ? node.text : "").trim();
  const autoYear = Number.isInteger(node && node.autoYear) ? node.autoYear : null;
  const autoMonth = typeof (node && node.autoMonth) === "string" ? node.autoMonth : null;
  const photos = Array.isArray(node && node.photos) ? node.photos.filter(Boolean) : [];
  const isYear = autoYear !== null || photos.length > 0;
  const count = Number.isInteger(node && node.count) ? node.count : photos.length;
  const side = index % 2 === 0 ? "is-above" : "is-below";

  if (autoMonth) {
    const seenSrc = new Set();
    const selected = [];
    for (const photo of photos) {
      if (!photo || !photo.src || seenSrc.has(photo.src)) continue;
      seenSrc.add(photo.src);
      selected.push(photo);
      if (selected.length >= 4) break;
    }
    const photosHtml = selected.length
      ? `<div class="timeline-photos" data-count="${selected.length}">${selected.map(renderPhotoCard).join("")}</div>`
      : "";
    const countChip = count > 0 ? `<span class="timeline-count num">${count} 张</span>` : "";
    const cities = Array.from(new Set(photos.map((photo) => cityLabel(photo.location)).filter(Boolean))).slice(0, 3);
    const metaHtml = cities.length
      ? `<div class="timeline-card-meta"><span class="timeline-cities">${cities.map((city) => `<span class="timeline-city">${escapeHtml(city)}</span>`).join("")}</span></div>`
      : "";
    return `<article class="timeline-item timeline-item-month ${side}" role="listitem" data-timeline-kind="month" data-timeline-month="${escapeHtml(autoMonth)}">
      <span class="timeline-dot" aria-hidden="true"></span>
      <div class="timeline-card timeline-card-month">
        <header class="timeline-card-head">
          <span class="timeline-year-chip num">${date}</span>
          ${countChip}
        </header>
        ${photosHtml}
        ${metaHtml}
      </div>
    </article>`;
  }

  if (isYear) {
    const selected = photos.slice(0, 4);
    const photosHtml = selected.length
      ? `<div class="timeline-photos">${selected.map(renderPhotoCard).join("")}</div>`
      : `<p class="timeline-empty">这一年暂时没有可展示的精选照片。</p>`;
    const countChip = count > 0 ? `<span class="timeline-count num">${count} 张</span>` : "";
    const titleHtml = title && title !== date ? `<h3 class="timeline-card-title">${title}</h3>` : "";
    const span = formatSpan(photos);
    const cities = Array.from(new Set(photos.map((photo) => cityLabel(photo.location)).filter(Boolean)));
    const metaBits = [];
    if (span) metaBits.push(`<span class="timeline-span">${escapeHtml(span)}</span>`);
    if (cities.length) {
      metaBits.push(`<span class="timeline-cities">${cities.map((city) => `<span class="timeline-city">${escapeHtml(city)}</span>`).join("")}</span>`);
    }
    const metaHtml = metaBits.length ? `<div class="timeline-card-meta">${metaBits.join("")}</div>` : "";
    return `<article class="timeline-item timeline-item-year ${side}" role="listitem" data-timeline-kind="year" data-timeline-year="${escapeHtml(String(autoYear ?? ""))}">
      <span class="timeline-dot" aria-hidden="true"></span>
      <div class="timeline-card timeline-card-year">
        <header class="timeline-card-head">
          <span class="timeline-year-chip num">${date}</span>
          ${titleHtml}
          ${countChip}
        </header>
        ${photosHtml}
        ${metaHtml}
      </div>
    </article>`;
  }

  return `<article class="timeline-item timeline-item-text ${side}" role="listitem" data-timeline-kind="milestone">
    <span class="timeline-dot" aria-hidden="true"></span>
    <div class="timeline-card timeline-card-text">
      <header class="timeline-card-head">
        <span class="timeline-year-chip num">${date}</span>
        <h3 class="timeline-card-title">${title}</h3>
      </header>
      ${text ? `<p class="timeline-text">${escapeHtml(text)}</p>` : ""}
    </div>
  </article>`;
}

let timelineDrag = null;
let suppressTimelineClick = false;
let suppressTimelineTimer = 0;
let timelineNavRaf = 0;
let timelineCardObserver = null;
let timelineMediaArmed = false;
let timelineSectionObserver = null;
let timelineHydrateRaf = 0;
const TIMELINE_AXIS_OFFSET = 20;
const TIMELINE_CARD_BREATHING = 10;

function hydrateTimelineImages() {
  timelineHydrateRaf = 0;
  if (!timelineMediaArmed) return;
  const track = getTimelineTrack();
  if (!track) return;
  const viewW = track.clientWidth;
  if (viewW <= 0) return;
  const minX = track.scrollLeft - 520;
  const maxX = track.scrollLeft + viewW + 520;
  track.querySelectorAll("img.timeline-photo-img[data-src]").forEach((img) => {
    const item = img.closest(".timeline-item");
    const left = item ? item.offsetLeft : 0;
    const width = item ? item.offsetWidth : 0;
    if (left + width < minX || left > maxX) return;
    const src = img.dataset.src || "";
    img.removeAttribute("data-src");
    if (!src) return;
    const markReady = () => img.classList.add("is-loaded");
    img.addEventListener("load", markReady, { once: true });
    img.addEventListener("error", markReady, { once: true });
    img.src = src;
    if (img.complete && img.naturalWidth > 0) markReady();
  });
}

function scheduleTimelineHydrate() {
  if (!timelineMediaArmed || timelineHydrateRaf) return;
  timelineHydrateRaf = requestAnimationFrame(hydrateTimelineImages);
}

function armTimelineMedia() {
  if (timelineMediaArmed) {
    scheduleTimelineHydrate();
    return;
  }
  timelineMediaArmed = true;
  if (timelineSectionObserver) {
    timelineSectionObserver.disconnect();
    timelineSectionObserver = null;
  }
  hydrateTimelineImages();
}

function getTimelineTrack() {
  return document.getElementById("timeline-track");
}

function syncTimelineHeight() {
  const track = getTimelineTrack();
  const canvas = track ? track.querySelector(".timeline-canvas") : null;
  if (!canvas) return;
  let tallest = 0;
  canvas.querySelectorAll(".timeline-card").forEach((card) => {
    if (card.offsetHeight > tallest) tallest = card.offsetHeight;
  });
  if (tallest <= 0) return;
  const isCompact = window.matchMedia("(max-width: 640px)").matches;
  const baseHeight = isCompact ? 346 : 330;
  const needed = tallest * 2 + (TIMELINE_AXIS_OFFSET + TIMELINE_CARD_BREATHING) * 2;
  const next = `${Math.max(baseHeight, needed)}px`;
  if (canvas.style.getPropertyValue("--timeline-canvas-height") !== next) {
    canvas.style.setProperty("--timeline-canvas-height", next);
  }
}

function observeTimelineCards(canvas) {
  if (timelineCardObserver) {
    timelineCardObserver.disconnect();
    timelineCardObserver = null;
  }
  if (!canvas || typeof ResizeObserver === "undefined") return;
  timelineCardObserver = new ResizeObserver(() => syncTimelineHeight());
  canvas.querySelectorAll(".timeline-card").forEach((card) => timelineCardObserver.observe(card));
}

function updateTimelineNav() {
  timelineNavRaf = 0;
  const track = getTimelineTrack();
  if (!track) return;
  const prev = document.getElementById("timeline-prev");
  const next = document.getElementById("timeline-next");
  if (!prev || !next) return;
  const max = Math.max(0, track.scrollWidth - track.clientWidth);
  prev.disabled = track.scrollLeft <= 2;
  next.disabled = max <= 2 || track.scrollLeft >= max - 2;
}

function scheduleTimelineNav() {
  if (timelineNavRaf) return;
  timelineNavRaf = requestAnimationFrame(updateTimelineNav);
}

function scrollTimelineBy(dir) {
  armTimelineMedia();
  const track = getTimelineTrack();
  if (!track) return;
  const item = track.querySelector(".timeline-item-month") || track.querySelector(".timeline-item");
  const gap = window.innerWidth <= 640 ? 12 : 16;
  const step = item ? item.offsetWidth + gap : Math.round(track.clientWidth * 0.72);
  const max = Math.max(0, track.scrollWidth - track.clientWidth);
  const target = Math.max(0, Math.min(max, track.scrollLeft + dir * step));
  if (prefersReducedMotion()) {
    track.scrollLeft = target;
  } else if (typeof track.scrollTo === "function") {
    track.scrollTo({ left: target, behavior: "smooth" });
  } else {
    track.scrollLeft = target;
  }
}

function suppressClickBriefly() {
  suppressTimelineClick = true;
  if (suppressTimelineTimer) clearTimeout(suppressTimelineTimer);
  suppressTimelineTimer = window.setTimeout(() => {
    suppressTimelineClick = false;
    suppressTimelineTimer = 0;
  }, 360);
}

function finishTimelineDrag(event, canceled = false) {
  if (!timelineDrag) return;
  if (event && event.pointerId !== undefined && event.pointerId !== timelineDrag.id) return;
  const wasDragging = timelineDrag.moved;
  timelineDrag = null;
  const track = getTimelineTrack();
  if (track) track.classList.remove("is-dragging");
  if (wasDragging && !canceled) suppressClickBriefly();
  else if (wasDragging) suppressClickBriefly();
}

export function renderTimeline() {
  const track = document.getElementById("timeline-track");
  if (!track) return;
  const timeline = state.content && state.content.timeline;
  const rawNodes = timeline && Array.isArray(timeline.nodes) ? timeline.nodes : null;
  const nodes = rawNodes && rawNodes.length ? rawNodes : FALLBACK_NODES;
  const flatNodes = [];
  nodes.forEach((node) => {
    if (!node) return;
    if (Array.isArray(node.months) && node.months.length > 0) {
      node.months.forEach((month) => {
        if (month && month.autoMonth) flatNodes.push(month);
      });
    } else {
      flatNodes.push(node);
    }
  });
  track.innerHTML = `<div class="timeline-canvas">${flatNodes.map(renderNode).filter(Boolean).join("")}</div>`;
  const canvas = track.querySelector(".timeline-canvas");
  syncTimelineHeight();
  observeTimelineCards(canvas);
  scheduleTimelineNav();
  if (timelineMediaArmed) hydrateTimelineImages();
}

export function initTimeline() {
  const track = document.getElementById("timeline-track");
  if (!track) return;
  renderTimeline();

  const prev = document.getElementById("timeline-prev");
  const next = document.getElementById("timeline-next");
  if (prev) prev.addEventListener("click", () => scrollTimelineBy(-1));
  if (next) next.addEventListener("click", () => scrollTimelineBy(1));

  const sec = document.getElementById("timeline");
  if (typeof IntersectionObserver !== "undefined" && sec) {
    timelineSectionObserver = new IntersectionObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (entry && entry.isIntersecting) armTimelineMedia();
    }, { rootMargin: "500px 0px" });
    timelineSectionObserver.observe(sec);
  } else {
    armTimelineMedia();
  }

  track.addEventListener("scroll", () => {
    scheduleTimelineNav();
    scheduleTimelineHydrate();
  }, { passive: true });

  track.addEventListener("wheel", (event) => {
    if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
    const max = Math.max(0, track.scrollWidth - track.clientWidth);
    if (max <= 0) return;
    const nextLeft = Math.max(0, Math.min(max, track.scrollLeft + event.deltaX));
    if (Math.abs(nextLeft - track.scrollLeft) > 0.1) {
      if (event.cancelable) event.preventDefault();
      track.scrollLeft = nextLeft;
      scheduleTimelineNav();
    }
  }, { passive: false });

  track.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      scrollTimelineBy(event.key === "ArrowRight" ? 1 : -1);
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      const max = Math.max(0, track.scrollWidth - track.clientWidth);
      const target = event.key === "Home" ? 0 : max;
      track.scrollTo({ left: target, behavior: prefersReducedMotion() ? "auto" : "smooth" });
    }
  });

  track.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "touch") return;
    if (event.button !== 0) return;
    if (event.target && event.target.closest && event.target.closest(".timeline-nav")) return;
    timelineDrag = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startScroll: track.scrollLeft,
      moved: false
    };
  });

  window.addEventListener("pointermove", (event) => {
    if (!timelineDrag || event.pointerId !== timelineDrag.id) return;
    const dx = event.clientX - timelineDrag.startX;
    const dy = event.clientY - timelineDrag.startY;
    if (!timelineDrag.moved) {
      if (Math.abs(dx) > 4 && Math.abs(dx) >= Math.abs(dy)) {
        timelineDrag.moved = true;
        track.classList.add("is-dragging");
      } else if (Math.abs(dy) > 10) {
        timelineDrag = null;
        return;
      } else {
        return;
      }
    }
    if (event.cancelable) event.preventDefault();
    track.scrollLeft = timelineDrag.startScroll - dx;
  }, { passive: false });

  window.addEventListener("pointerup", (event) => finishTimelineDrag(event, false));
  window.addEventListener("pointercancel", (event) => finishTimelineDrag(event, true));

  track.addEventListener("click", (event) => {
    if (suppressTimelineClick) {
      event.preventDefault();
      event.stopPropagation();
      suppressTimelineClick = false;
      if (suppressTimelineTimer) {
        clearTimeout(suppressTimelineTimer);
        suppressTimelineTimer = 0;
      }
      return;
    }
    const btn = event.target && event.target.closest ? event.target.closest(".timeline-photo") : null;
    if (!btn) return;
    const src = btn.dataset.timelineSrc || "";
    if (!src) return;
    openGalleryFromTimeline(src);
  }, true);

  onAppEvent("layout:changed", () => {
    syncTimelineHeight();
    scheduleTimelineNav();
  });
  window.addEventListener("resize", () => {
    syncTimelineHeight();
    scheduleTimelineNav();
    scheduleTimelineHydrate();
  }, { passive: true });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => syncTimelineHeight()).catch(() => {});
  }
  scheduleTimelineNav();
}
