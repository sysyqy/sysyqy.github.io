import { state } from "./state.js";
import { safeStorageGet, safeStorageSet } from "./utils.js";
import {
  galleryDragActive,
  galleryProgressDragging,
  galleryThumbsOpen,
  pauseGalleryAuto,
  restartGalleryAuto
} from "./gallery.js";

/* 深浅主题：拨钮状态、theme-color 与全屏圆形扩散统一入口 */
const root = document.documentElement;
const themeBtn = document.getElementById("theme-toggle");
const metaThemeColor = document.getElementById("meta-theme-color");
const darkMedia = window.matchMedia("(prefers-color-scheme: dark)");
const reducedMotionMedia = window.matchMedia("(prefers-reduced-motion: reduce)");
const THEME_COLOR = { light: "#f3f0ea", dark: "#171615" };
const THEME_VT_FALLBACK_MS = 1200;

function getPreferredTheme() {
  const param = new URLSearchParams(window.location.search).get("theme");
  if (param === "light" || param === "dark") return param;
  const saved = safeStorageGet("sysyqy-theme");
  if (saved === "light" || saved === "dark") return saved;
  return darkMedia.matches ? "dark" : "light";
}

function syncThemeChrome(theme) {
  const color = THEME_COLOR[theme] || THEME_COLOR.light;
  if (metaThemeColor) metaThemeColor.setAttribute("content", color);
  // 同步根底色与浏览器顶部安全区，避免过渡时顶缘露出旧色底
  root.style.backgroundColor = color;
}

function applyTheme(theme) {
  root.setAttribute("data-theme", theme);
  syncThemeChrome(theme);
  if (themeBtn) {
    themeBtn.setAttribute("aria-checked", theme === "dark" ? "true" : "false");
    themeBtn.setAttribute("aria-label", theme === "dark" ? "切换到浅色模式" : "切换到深色模式");
  }
  window.dispatchEvent(new CustomEvent("sysyqy:themechange", { detail: { theme } }));
}

let currentTheme = getPreferredTheme();
let activeThemeTransition = null;
let themeTransitionSeq = 0;
let themeVtCleanupTimer = null;

export function getCurrentTheme() {
  return currentTheme;
}

function writeThemeVtVars() {
  const rect = themeBtn ? themeBtn.getBoundingClientRect() : null;
  const x = rect && rect.width ? rect.left + rect.width / 2 : window.innerWidth / 2;
  const y = rect && rect.height ? rect.top + rect.height / 2 : 0;
  const vw = Math.max(document.documentElement.clientWidth || 0, window.innerWidth || 0);
  const vh = Math.max(document.documentElement.clientHeight || 0, window.innerHeight || 0);
  const r = Math.ceil(Math.hypot(Math.max(x, vw - x), Math.max(y, vh - y))) + 2;
  root.style.setProperty("--vt-x", `${x.toFixed(1)}px`);
  root.style.setProperty("--vt-y", `${y.toFixed(1)}px`);
  root.style.setProperty("--vt-r", `${r}px`);
}

function canUseThemeVt() {
  if (!document.startViewTransition) return false;
  if (reducedMotionMedia.matches || document.hidden) return false;
  if (galleryDragActive || galleryProgressDragging) return false;
  if (galleryThumbsOpen || state.lightboxOpen || state.galleryWallOpen) return false;
  return true;
}

function pauseThemeAux() {
  root.classList.add("theme-vt-running");
  pauseGalleryAuto();
}

function resumeThemeAux() {
  root.classList.remove("theme-vt-running");
  restartGalleryAuto();
}

function commitTheme(theme) {
  currentTheme = theme;
  safeStorageSet("sysyqy-theme", theme);
  applyTheme(theme);
}

function finishThemeTransition(token) {
  if (token !== themeTransitionSeq) return;
  if (themeVtCleanupTimer !== null) {
    clearTimeout(themeVtCleanupTimer);
    themeVtCleanupTimer = null;
  }
  activeThemeTransition = null;
  resumeThemeAux();
}

export function switchTheme(nextTheme) {
  if (nextTheme !== "light" && nextTheme !== "dark") return;
  if (nextTheme === currentTheme) return;
  if (activeThemeTransition) {
    const prev = activeThemeTransition;
    activeThemeTransition = null;
    try { prev.skipTransition(); } catch {}
  }
  const token = ++themeTransitionSeq;
  currentTheme = nextTheme;
  if (themeVtCleanupTimer !== null) {
    clearTimeout(themeVtCleanupTimer);
    themeVtCleanupTimer = null;
  }
  pauseGalleryAuto();
  if (!canUseThemeVt()) {
    resumeThemeAux();
    commitTheme(nextTheme);
    return;
  }
  writeThemeVtVars();
  pauseThemeAux();
  let vt;
  try {
    vt = document.startViewTransition(() => {
      if (token !== themeTransitionSeq) return;
      syncThemeChrome(nextTheme);
      commitTheme(nextTheme);
    });
  } catch {
    resumeThemeAux();
    commitTheme(nextTheme);
    return;
  }
  activeThemeTransition = vt;
  const done = () => finishThemeTransition(token);
  if (vt.ready && typeof vt.ready.catch === "function") vt.ready.catch(() => {});
  if (vt.finished) vt.finished.then(done, done);
  themeVtCleanupTimer = setTimeout(done, THEME_VT_FALLBACK_MS);
}

export function initTheme() {
  applyTheme(currentTheme);
  darkMedia.addEventListener("change", (e) => {
    if (!safeStorageGet("sysyqy-theme")) {
      currentTheme = e.matches ? "dark" : "light";
      applyTheme(currentTheme);
      restartGalleryAuto();
    }
  });
  if (themeBtn) {
    themeBtn.addEventListener("click", () => {
      const next = currentTheme === "dark" ? "light" : "dark";
      switchTheme(next);
    });
  }
}