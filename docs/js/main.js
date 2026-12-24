import {
  state,
  DEFAULT_CONTENT,
  onAppEvent
} from "./state.js";
import {
  escapeHtml,
  bindSpotlight,
  prefersReducedMotion,
  fetchWithTimeout
} from "./utils.js";
import { initTheme, switchTheme, getCurrentTheme } from "./theme.js?v=20261220c";
import { initSky } from "./sky.js?v=20261220c";
import {
  initTopbar,
  measureSections,
  setActiveNav,
  refreshTopbarLayout
} from "./topbar.js";
import {
  loadActivity,
  loadRecentEvents,
  initEventsToggle,
  refreshEventTimes,
  renderNow
} from "./activity.js";
import {
  initGallery,
  renderGallery,
  refreshGalleryHighlighter,
  updateGalleryStage
} from "./gallery.js";
import { initGalleryWall } from "./album.js";
import { initLightbox } from "./lightbox.js";
import { initTimeline, renderTimeline } from "./timeline.js";
import {
  renderSocial,
  loadGitHub,
  loadChannels,
  loadPreviews,
  refreshProjectHighlighter,
  applySnapshotProjects
} from "./social-projects.js?v=20261220c";

/* 方向性往返显现：下滑从下方浮起，回滚从上方轻落；
   摄影长廊舞台与项目卡保持单次显现，确保缩略图往返滚动全程稳固不闪。 */
const REVEAL_CLASSES = ["reveal-head", "reveal-card", "reveal-stage", "reveal-fade"];
const REVEAL_GRID_SELECTORS = [
  "#activity .grid > .card",
  "#social-grid > .social-card",
  "#projects-grid > .repo-card"
];
const REVEAL_MAX_DELAY = 220;
const pendingRevealEls = new Set();
const bidirectionalRevealEls = new Set();
const revealTypeMap = new WeakMap();

function isSingleShotReveal(el) {
  return Boolean(el && (el.id === "gallery-stage" || el.classList.contains("repo-card")));
}

function clearRevealHints(el) {
  el.style.removeProperty("--reveal-delay");
  el.style.removeProperty("transition-delay");
  el.style.removeProperty("will-change");
}

function finishReveal(el) {
  REVEAL_CLASSES.forEach((cls) => el.classList.remove(cls));
  el.classList.remove("is-revealed");
  el.removeAttribute("data-reveal-dir");
  clearRevealHints(el);
  el.dataset.revealDone = "1";
  pendingRevealEls.delete(el);
}

function markRevealed(el, keepForRepeat = false) {
  if (!el) return;
  if (!keepForRepeat && el.dataset.revealDone === "1") return;
  if (!REVEAL_CLASSES.some((cls) => el.classList.contains(cls))) {
    el.dataset.revealDone = "1";
    return;
  }
  const token = String((Number(el.dataset.revealToken) || 0) + 1);
  el.dataset.revealToken = token;
  let finished = false;
  const done = (e) => {
    if (e && e.target !== el) return;
    if (finished || el.dataset.revealToken !== token) return;
    finished = true;
    el.removeEventListener("transitionend", done);
    if (keepForRepeat) {
      el.dataset.revealDone = "1";
      clearRevealHints(el);
    } else {
      finishReveal(el);
    }
  };
  el.addEventListener("transitionend", done);
  el.classList.add("is-revealed");
  setTimeout(() => {
    if (finished || el.dataset.revealToken !== token) return;
    finished = true;
    el.removeEventListener("transitionend", done);
    if (keepForRepeat) {
      el.dataset.revealDone = "1";
      clearRevealHints(el);
    } else {
      finishReveal(el);
    }
  }, 900);
}

const revealObserver = (prefersReducedMotion() || typeof IntersectionObserver === "undefined")
  ? null
  : new IntersectionObserver((entries, obs) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        const repeatable = bidirectionalRevealEls.has(el);
        if (!repeatable) {
          obs.unobserve(el);
          markRevealed(el, false);
          return;
        }
        if (el.classList.contains("is-revealed")) return;
        const type = revealTypeMap.get(el) || "card";
        if (!el.classList.contains(`reveal-${type}`)) el.classList.add(`reveal-${type}`);
        requestAnimationFrame(() => {
          if (el.isConnected && !el.classList.contains("is-revealed")) markRevealed(el, true);
        });
      });
    }, { threshold: 0.01, rootMargin: "0px 0px -6% 0px" });

const revealLeaveObserver = (prefersReducedMotion() || typeof IntersectionObserver === "undefined")
  ? null
  : new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) return;
        const el = entry.target;
        if (!bidirectionalRevealEls.has(el)) return;
        const type = revealTypeMap.get(el) || "card";
        const dir = entry.boundingClientRect.bottom <= 0 ? "up" : "down";
        el.dataset.revealToken = String((Number(el.dataset.revealToken) || 0) + 1);
        el.dataset.revealDir = dir;
        el.style.setProperty("--reveal-delay", "0ms");
        el.classList.remove("is-revealed");
        if (!el.classList.contains(`reveal-${type}`)) el.classList.add(`reveal-${type}`);
      });
    }, { threshold: 0, rootMargin: "8% 0px 8% 0px" });

function isRevealInView(el) {
  const rect = el.getBoundingClientRect();
  const vw = window.innerWidth || document.documentElement.clientWidth;
  const vh = window.innerHeight || document.documentElement.clientHeight;
  return rect.bottom > 0 && rect.top < vh && rect.right > 0 && rect.left < vw;
}

function prepareReveal(el, type, delay = 0) {
  if (!el || el.dataset.revealBound === "1") return;
  el.dataset.revealBound = "1";
  revealTypeMap.set(el, type);
  if (prefersReducedMotion() || !revealObserver) {
    el.dataset.revealDone = "1";
    clearRevealHints(el);
    return;
  }
  const singleShot = isSingleShotReveal(el);
  if (isRevealInView(el)) {
    el.dataset.revealDone = "1";
    if (!singleShot && revealLeaveObserver) {
      bidirectionalRevealEls.add(el);
      el.classList.add(`reveal-${type}`, "is-revealed");
      clearRevealHints(el);
      revealObserver.observe(el);
      revealLeaveObserver.observe(el);
    } else {
      clearRevealHints(el);
    }
    return;
  }
  const clamped = Math.max(0, Math.min(REVEAL_MAX_DELAY, Math.round(delay)));
  if (clamped > 0) el.style.setProperty("--reveal-delay", `${clamped}ms`);
  el.dataset.revealDir = "down";
  el.classList.add(`reveal-${type}`);
  pendingRevealEls.add(el);
  if (!singleShot && revealLeaveObserver) {
    bidirectionalRevealEls.add(el);
    revealLeaveObserver.observe(el);
  }
  revealObserver.observe(el);
}

function observeGridReveals(selector) {
  const nodes = Array.from(document.querySelectorAll(selector));
  if (!nodes.length) return;
  const rowKey = (el) => Math.round(el.offsetTop / 4) * 4;
  const tops = Array.from(new Set(nodes.map(rowKey))).sort((a, b) => a - b);
  const rowCols = new Map();
  nodes.forEach((el) => {
    const row = Math.max(0, tops.indexOf(rowKey(el)));
    const col = rowCols.get(row) || 0;
    rowCols.set(row, col + 1);
    const delay = Math.min(row * 65 + col * 55, REVEAL_MAX_DELAY);
    prepareReveal(el, "card", delay);
  });
}

function observeReveals() {
  if (revealObserver) {
    pendingRevealEls.forEach((el) => {
      if (el.isConnected) return;
      revealObserver.unobserve(el);
      pendingRevealEls.delete(el);
    });
  }
  if (revealLeaveObserver) {
    bidirectionalRevealEls.forEach((el) => {
      if (el.isConnected) return;
      revealLeaveObserver.unobserve(el);
      if (revealObserver) revealObserver.unobserve(el);
      bidirectionalRevealEls.delete(el);
    });
  }
  document.querySelectorAll("main .section > .section-head").forEach((el) => prepareReveal(el, "head", 0));
  REVEAL_GRID_SELECTORS.forEach(observeGridReveals);
  prepareReveal(document.getElementById("timeline-rail"), "stage", 0);
  prepareReveal(document.getElementById("gallery-stage"), "stage", 0);
  prepareReveal(document.querySelector("#gallery .gallery-controls"), "fade", 70);
  prepareReveal(document.getElementById("library-card"), "card", 60);
  prepareReveal(document.querySelector(".library-actions"), "fade", 110);
  prepareReveal(document.querySelector(".footer"), "fade", 60);
}

onAppEvent("reveals:refresh", observeReveals);

/* 渲染可自编辑内容 */
function renderContent() {
  const c = state.content || DEFAULT_CONTENT;
  const p = Object.assign({}, DEFAULT_CONTENT.profile, c.profile || {});

  document.getElementById("brand-name").textContent = p.signature;
  document.getElementById("hero-signature").textContent = p.signature;
  document.getElementById("hero-serve").textContent = p.serveMotto;
  const mottoEl = document.getElementById("hero-motto");
  if (mottoEl) {
    const rawMotto = String(p.motto || "").trim();
    let mottoLines = rawMotto.split(/\n+/).map((x) => x.trim()).filter(Boolean);
    if (mottoLines.length === 1) {
      const splitAt = rawMotto.indexOf("绝非");
      if (splitAt > 0) {
        mottoLines = [rawMotto.slice(0, splitAt), rawMotto.slice(splitAt)];
      }
    }
    if (mottoLines.length) {
      mottoEl.innerHTML = mottoLines
        .map((line) => `<span class="hero-motto-line">${escapeHtml(line.replace(/[，,。.\s]+$/g, "")).replace(/ {2}/g, "&nbsp;&nbsp;")}</span>`)
        .join("");
    }
  }
  document.getElementById("profile-name").textContent = p.signature;
  document.getElementById("profile-bio").textContent = p.bio;
  document.getElementById("footer-copy").textContent = `© ${new Date().getFullYear()} ${p.signature}`;

  if (p.company) {
    const compSpan = document.querySelector("#profile-company span");
    if (compSpan) compSpan.textContent = p.company;
  }

  renderTimeline();
  renderNow();
  renderGallery();
  renderSocial();
  observeReveals();
  measureSections();
}


const LIBRARY_FALLBACK = {
  slug: "site-architecture",
  title: "个人网站架构与实现原理",
  summary: "记录这个无后端个人站点的结构、配色变量、缓存分层、离线天球计算与图片处理边界。",
  date: "2026-12-17",
  readMinutes: 10
};

function formatLibraryDate(value) {
  const m = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[1]}.${m[2]}.${m[3]}` : String(value || "");
}

async function loadLibraryCard() {
  const card = document.getElementById("library-card");
  if (!card) return;
  let paper = LIBRARY_FALLBACK;
  let count = 1;
  let latestUpdated = LIBRARY_FALLBACK.date;
  try {
    const resp = await fetch("data/papers.json", { cache: "no-store" });
    if (resp.ok) {
      const json = await resp.json();
      const papers = Array.isArray(json.papers) ? json.papers.filter((item) => item && item.slug) : [];
      if (papers.length) {
        count = papers.length;
        paper = papers[0];
        latestUpdated = json.updated || papers[0].updated || papers[0].date || LIBRARY_FALLBACK.date;
      }
    }
  } catch {
    // 离线沿用内置首篇信息
  }
  const titleEl = document.getElementById("library-card-title");
  const summaryEl = document.getElementById("library-card-summary");
  const metaEl = document.getElementById("library-card-meta");
  const hintEl = document.getElementById("library-hint");
  if (titleEl) titleEl.textContent = paper.title || LIBRARY_FALLBACK.title;
  if (summaryEl) summaryEl.textContent = paper.summary || LIBRARY_FALLBACK.summary;
  if (metaEl) {
    const date = formatLibraryDate(paper.date || LIBRARY_FALLBACK.date);
    const minutes = Number(paper.readMinutes) || LIBRARY_FALLBACK.readMinutes;
    metaEl.textContent = `${date} · 约 ${minutes} 分钟`;
  }
  if (hintEl) {
    hintEl.textContent = `目前 ${count} 篇 · 最近更新 ${formatLibraryDate(latestUpdated)}`;
  }
  card.setAttribute("href", `./paper.html?slug=${encodeURIComponent(paper.slug || LIBRARY_FALLBACK.slug)}`);
}

function applyContentStatus(status, message = "") {
  state.contentStatus = status;
  state.contentError = message;
  const fallback = document.getElementById("gallery-fallback");
  const fallbackText = document.getElementById("gallery-fallback-text");
  const retryBtn = document.getElementById("gallery-retry");
  if (!fallback) return;
  if (status === "loading") {
    fallback.hidden = false;
    if (fallbackText) fallbackText.textContent = "正在读取作品…";
    if (retryBtn) retryBtn.hidden = true;
  } else if (status === "error") {
    fallback.hidden = false;
    if (fallbackText) fallbackText.textContent = message || "作品数据暂时没有读到，请检查网络后重新读取。";
    if (retryBtn) retryBtn.hidden = false;
  } else {
    fallback.hidden = true;
  }
}

let contentLoadSeq = 0;

async function loadContent() {
  const seq = ++contentLoadSeq;
  applyContentStatus("loading");
  updateGalleryStage({ animate: false });
  try {
    const resp = await fetchWithTimeout("content.json", { cache: "no-store" }, 12000);
    if (!resp.ok) throw new Error(`content.json ${resp.status}`);
    const json = await resp.json();
    if (!json || !Array.isArray(json.gallery)) throw new Error("content.json 格式不正确");
    if (seq !== contentLoadSeq) return;
    state.content = Object.assign({}, DEFAULT_CONTENT, json);
    state.renderSigs.gallery = "";
    applyContentStatus("ready");
    renderContent();
  } catch (err) {
    if (seq !== contentLoadSeq) return;
    const timedOut = err && (err.name === "AbortError" || err.name === "TimeoutError");
    const reason = timedOut ? "读取超时" : (err && err.message ? err.message : "读取失败");
    applyContentStatus("error", `摄影作品读取失败（${reason}）。可以点下面按钮重新读取。`);
    updateGalleryStage({ animate: false });
  }
}

function syncReducedMotionClass() {
  const reduce = prefersReducedMotion();
  document.documentElement.classList.toggle("reduce-motion", reduce);
}

function refreshLayoutHighlighters() {
  refreshTopbarLayout(true);
  refreshGalleryHighlighter(true);
  refreshProjectHighlighter(true);
  measureSections();
}

/* 无干扰快捷键：非输入状态下按 T 快速切换深浅主题 */
document.addEventListener("keydown", (e) => {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
  const t = e.target;
  if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
  if (e.key === "t" || e.key === "T") {
    if (state.lightboxOpen || state.galleryWallOpen) return;
    e.preventDefault();
    if (e.repeat) return;
    const next = getCurrentTheme() === "dark" ? "light" : "dark";
    switchTheme(next);
  }
});

/* 活跃数据自动刷新：页面可见时每 10 分钟静默拉一次最新 activity.json，
   切回标签页时若距上次超过 10 分钟也补拉一次；数据没变时 loadActivity 不重绘界面。 */
const ACTIVITY_REFRESH_MS = 10 * 60 * 1000;
let lastActivityFetchAt = 0;
function refreshActivityIfStale() {
  if (document.visibilityState === "hidden") return;
  if (Date.now() - lastActivityFetchAt < ACTIVITY_REFRESH_MS) return;
  lastActivityFetchAt = Date.now();
  loadActivity();
}
setInterval(refreshActivityIfStale, 60 * 1000);

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    refreshEventTimes();
    refreshActivityIfStale();
  }
});

const reducedMotionMedia = window.matchMedia("(prefers-reduced-motion: reduce)");
syncReducedMotionClass();
if (reducedMotionMedia.addEventListener) {
  reducedMotionMedia.addEventListener("change", syncReducedMotionClass);
}

let resizeTimer = null;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(refreshLayoutHighlighters, 120);
}, { passive: true });

const refreshBtn = document.getElementById("refresh-btn");
if (refreshBtn) {
  let refreshBusy = false;
  refreshBtn.addEventListener("click", async () => {
    if (refreshBusy) return;
    refreshBusy = true;
    refreshBtn.setAttribute("aria-busy", "true");
    const startedAt = performance.now();
    lastActivityFetchAt = Date.now();
    try {
      await Promise.allSettled([loadGitHub(true), loadActivity(true), loadRecentEvents(true), loadChannels(true), loadPreviews(true)]);
      const minSpin = prefersReducedMotion() ? 0 : 420;
      const remain = Math.max(0, minSpin - (performance.now() - startedAt));
      if (remain > 0) await new Promise((resolve) => setTimeout(resolve, remain));
    } finally {
      refreshBusy = false;
      refreshBtn.removeAttribute("aria-busy");
    }
  });
}

initTheme();
initSky();
initEventsToggle();
applyContentStatus("loading");
initGallery();
initGalleryWall();
initLightbox();
initTimeline();
bindSpotlight(document);
initTopbar();
renderContent();
setActiveNav("home", true);
measureSections();
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => {
    refreshLayoutHighlighters();
  });
}
loadContent();
loadLibraryCard();
loadChannels();
loadPreviews();
loadActivity().then((data) => {
  lastActivityFetchAt = Date.now();
  if (!state.repos.length) applySnapshotProjects(data || state.activity);
  loadRecentEvents(false);
});
loadGitHub(false);

const galleryRetryBtn = document.getElementById("gallery-retry");
if (galleryRetryBtn) galleryRetryBtn.addEventListener("click", () => loadContent());
window.__siteBooted = true;

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  const host = window.location.hostname;
  const secure = window.location.protocol === "https:" || host === "localhost" || host === "127.0.0.1";
  if (!secure) return;
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}
if (document.readyState === "complete") registerServiceWorker();
else window.addEventListener("load", registerServiceWorker, { once: true });