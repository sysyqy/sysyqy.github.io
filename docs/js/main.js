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
import { initTheme, switchTheme, getCurrentTheme } from "./theme.js";
import { initSky } from "./sky.js";
import {
  initTopbar,
  measureSections,
  setActiveNav,
  refreshTopbarLayout
} from "./topbar.js";
import {
  renderNow,
  initEventsToggle,
  refreshEventTimes,
  loadActivity,
  loadRecentEvents
} from "./activity.js";
import {
  ensureActiveSkill,
  renderAbout,
  renderSkills,
  renderSkillDetail,
  refreshAboutHighlighters
} from "./about.js";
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
} from "./social-projects.js";

/* 差异化进场：只在进入视口前挂初始态，播完立刻摘掉类名与内联提示 */
const REVEAL_CLASSES = ["reveal-head", "reveal-card", "reveal-stage", "reveal-fade"];
const REVEAL_GRID_SELECTORS = [
  "#activity .grid > .card",
  "#about-cards .about-tab",
  "#about-cards > .about-panel",
  "#social-grid > .social-card",
  "#projects-grid > .repo-card"
];
const REVEAL_MAX_DELAY = 170;
const pendingRevealEls = new Set();

function clearRevealHints(el) {
  el.style.removeProperty("--reveal-delay");
  el.style.removeProperty("transition-delay");
  el.style.removeProperty("will-change");
}

function finishReveal(el) {
  REVEAL_CLASSES.forEach((cls) => el.classList.remove(cls));
  el.classList.remove("is-revealed");
  clearRevealHints(el);
  el.dataset.revealDone = "1";
  pendingRevealEls.delete(el);
}

function markRevealed(el) {
  if (!el || el.dataset.revealDone === "1") return;
  if (!REVEAL_CLASSES.some((cls) => el.classList.contains(cls))) {
    el.dataset.revealDone = "1";
    return;
  }
  let finished = false;
  const done = (e) => {
    if (e && e.target !== el) return;
    if (finished) return;
    finished = true;
    el.removeEventListener("transitionend", done);
    finishReveal(el);
  };
  el.addEventListener("transitionend", done);
  el.classList.add("is-revealed");
  setTimeout(() => {
    if (finished) return;
    finished = true;
    el.removeEventListener("transitionend", done);
    finishReveal(el);
  }, 1100);
}

const revealObserver = (prefersReducedMotion() || typeof IntersectionObserver === "undefined")
  ? null
  : new IntersectionObserver((entries, obs) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        obs.unobserve(entry.target);
        markRevealed(entry.target);
      });
    }, { threshold: 0.01, rootMargin: "0px 0px -28px 0px" });

function isRevealInView(el) {
  const rect = el.getBoundingClientRect();
  const vw = window.innerWidth || document.documentElement.clientWidth;
  const vh = window.innerHeight || document.documentElement.clientHeight;
  return rect.bottom > 0 && rect.top < vh && rect.right > 0 && rect.left < vw;
}

function prepareReveal(el, type, delay = 0) {
  if (!el || el.dataset.revealBound === "1" || el.dataset.revealDone === "1") return;
  el.dataset.revealBound = "1";
  if (prefersReducedMotion() || !revealObserver || isRevealInView(el)) {
    el.dataset.revealDone = "1";
    clearRevealHints(el);
    return;
  }
  const clamped = Math.max(0, Math.min(REVEAL_MAX_DELAY, Math.round(delay)));
  if (clamped > 0) el.style.setProperty("--reveal-delay", `${clamped}ms`);
  el.classList.add(`reveal-${type}`);
  pendingRevealEls.add(el);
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
    const delay = Math.min(row * 70 + col * 45, REVEAL_MAX_DELAY);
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
  document.querySelectorAll("main .section > .section-head").forEach((el) => prepareReveal(el, "head", 0));
  REVEAL_GRID_SELECTORS.forEach(observeGridReveals);
  prepareReveal(document.getElementById("timeline-rail"), "stage", 0);
  prepareReveal(document.getElementById("gallery-stage"), "stage", 0);
  prepareReveal(document.querySelector("#gallery .gallery-controls"), "fade", 70);
  prepareReveal(document.getElementById("library-card"), "card", 60);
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

  const skills = Array.isArray(c.skills) && c.skills.length > 0 ? c.skills : DEFAULT_CONTENT.skills;
  ensureActiveSkill(skills);
  renderAbout();
  renderTimeline();
  renderNow();
  renderGallery();
  renderSocial();
  observeReveals();
  measureSections();
  renderSkills(skills);
  renderSkillDetail(skills, false);
}


const LIBRARY_FALLBACK = {
  slug: "site-architecture",
  title: "这个网站的结构与实现",
  summary: "目录结构、缓存策略、照片脱敏、摄影长廊、天空计算，以及已知边界。",
  date: "2026-12-17",
  readMinutes: 18
};

function formatLibraryDate(value) {
  const m = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[1]}.${m[2]}.${m[3]}` : String(value || "");
}

async function loadLibraryCard() {
  const card = document.getElementById("library-card");
  if (!card) return;
  let paper = LIBRARY_FALLBACK;
  try {
    const resp = await fetch("data/papers.json", { cache: "no-store" });
    if (resp.ok) {
      const json = await resp.json();
      const first = Array.isArray(json.papers) && json.papers.length ? json.papers[0] : null;
      if (first && first.slug) paper = first;
    }
  } catch {
    // 离线沿用内置首篇信息
  }
  const titleEl = document.getElementById("library-card-title");
  const summaryEl = document.getElementById("library-card-summary");
  const metaEl = document.getElementById("library-card-meta");
  if (titleEl) titleEl.textContent = paper.title || LIBRARY_FALLBACK.title;
  if (summaryEl) summaryEl.textContent = paper.summary || LIBRARY_FALLBACK.summary;
  if (metaEl) {
    const date = formatLibraryDate(paper.date || LIBRARY_FALLBACK.date);
    const minutes = Number(paper.readMinutes) || LIBRARY_FALLBACK.readMinutes;
    metaEl.textContent = `${date} · 约 ${minutes} 分钟`;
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
  refreshAboutHighlighters(true);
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

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) refreshEventTimes();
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
    try {
      await Promise.allSettled([loadGitHub(true), loadActivity(), loadRecentEvents(true), loadChannels(true), loadPreviews(true)]);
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