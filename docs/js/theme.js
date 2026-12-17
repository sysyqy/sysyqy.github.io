import { safeStorageGet, safeStorageSet } from "./utils.js";

/* 深浅主题：日夜拨钮（按下放大、横向拖滑），主题颜色即时落定，拨钮保留短补间 */
const root = document.documentElement;
const themeBtn = document.getElementById("theme-toggle");
const metaThemeColor = document.getElementById("meta-theme-color");
const darkMedia = window.matchMedia("(prefers-color-scheme: dark)");
const THEME_COLOR = { light: "#f3f0ea", dark: "#0c111b" };
const TOGGLE_TRAVEL = 26;
const TOGGLE_DRAG_ENTER = 4;
const TOGGLE_TAP_SLOP = 4;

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
  root.style.backgroundColor = color;
}

let currentTheme = getPreferredTheme();
let toggleRaw = currentTheme === "dark" ? 1 : 0;
let toggleGesture = null;
let suppressClick = false;
let suppressClickTimer = 0;
let themeSwitchTimer = 0;

function clampToggle(value) {
  return Math.min(1, Math.max(0, Number(value) || 0));
}

function setToggleRaw(value) {
  toggleRaw = clampToggle(value);
  if (!themeBtn) return;
  themeBtn.style.setProperty("--toggle-drag", toggleRaw.toFixed(4));
}

function readVisualToggleRaw() {
  const fallback = currentTheme === "dark" ? 1 : 0;
  if (!themeBtn) return fallback;
  const orb = themeBtn.querySelector(".theme-switch-orb");
  if (!orb) return fallback;
  const transform = window.getComputedStyle(orb).transform;
  if (!transform || transform === "none") return fallback;
  try {
    const matrix = new DOMMatrixReadOnly(transform);
    if (!Number.isFinite(matrix.m41)) return fallback;
    return clampToggle(matrix.m41 / TOGGLE_TRAVEL);
  } catch {
    return fallback;
  }
}

function applyTheme(theme, instant = false) {
  if (!instant) {
    root.classList.add("theme-switching");
    if (themeSwitchTimer) clearTimeout(themeSwitchTimer);
  }
  root.setAttribute("data-theme", theme);
  syncThemeChrome(theme);
  if (themeBtn) {
    themeBtn.setAttribute("aria-checked", theme === "dark" ? "true" : "false");
    themeBtn.setAttribute("aria-label", theme === "dark" ? "切换到浅色模式" : "切换到深色模式");
    const target = theme === "dark" ? 1 : 0;
    if (instant) {
      themeBtn.classList.add("is-instant");
      setToggleRaw(target);
      void themeBtn.offsetWidth;
      themeBtn.classList.remove("is-instant");
    } else {
      setToggleRaw(target);
    }
  }
  if (!instant) {
    themeSwitchTimer = window.setTimeout(() => {
      root.classList.remove("theme-switching");
      themeSwitchTimer = 0;
    }, 60);
  }
  window.dispatchEvent(new CustomEvent("sysyqy:themechange", { detail: { theme } }));
}

export function getCurrentTheme() {
  return currentTheme;
}

export function switchTheme(nextTheme, options = {}) {
  if (nextTheme !== "light" && nextTheme !== "dark") return;
  if (nextTheme === currentTheme) return;
  currentTheme = nextTheme;
  safeStorageSet("sysyqy-theme", nextTheme);
  const instant = Boolean(options.instant);
  const canFade =
    !instant &&
    typeof document.startViewTransition === "function" &&
    !root.classList.contains("reduce-motion");
  if (canFade) {
    document.startViewTransition(() => {
      applyTheme(nextTheme, false);
    });
    return;
  }
  applyTheme(nextTheme, instant);
}

function armClickSuppression() {
  suppressClick = true;
  if (suppressClickTimer) clearTimeout(suppressClickTimer);
  suppressClickTimer = window.setTimeout(() => {
    suppressClick = false;
    suppressClickTimer = 0;
  }, 360);
}

function finishToggleGesture(event, canceled = false) {
  if (!toggleGesture) return;
  const g = toggleGesture;
  if (event && event.pointerId !== undefined && event.pointerId !== g.id) return;
  toggleGesture = null;
  if (themeBtn && event && event.type === "pointerup") {
    try { themeBtn.releasePointerCapture(g.id); } catch {}
  }
  themeBtn.classList.remove("is-dragging", "is-pressing");
  if (g.dragging) {
    armClickSuppression();
    const raw = g.raw;
    void themeBtn.offsetWidth;
    if (!canceled && event && event.type === "pointerup") {
      const nextTheme = raw > 0.5 ? "dark" : "light";
      if (nextTheme !== currentTheme) {
        switchTheme(nextTheme);
      } else {
        setToggleRaw(currentTheme === "dark" ? 1 : 0);
      }
    } else {
      setToggleRaw(currentTheme === "dark" ? 1 : 0);
    }
    return;
  }
  const dx = event && typeof event.clientX === "number" ? event.clientX - g.startX : g.lastDx;
  const dy = event && typeof event.clientY === "number" ? event.clientY - g.startY : g.lastDy;
  if (Math.hypot(dx, dy) > TOGGLE_TAP_SLOP) {
    armClickSuppression();
    setToggleRaw(currentTheme === "dark" ? 1 : 0);
  }
}

function onTogglePointerDown(event) {
  if (!themeBtn) return;
  if (event.pointerType === "mouse" && event.button !== 0) return;
  if (event.isPrimary === false) return;
  if (toggleGesture) return;
  if (suppressClickTimer) {
    clearTimeout(suppressClickTimer);
    suppressClickTimer = 0;
  }
  suppressClick = false;
  const startRaw = readVisualToggleRaw();
  setToggleRaw(startRaw);
  toggleGesture = {
    id: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    lastDx: 0,
    lastDy: 0,
    startRaw,
    raw: startRaw,
    dragging: false
  };
  try { themeBtn.setPointerCapture(event.pointerId); } catch {}
  themeBtn.classList.add("is-pressing");
}

function onTogglePointerMove(event) {
  if (!toggleGesture || event.pointerId !== toggleGesture.id) return;
  const g = toggleGesture;
  const dx = event.clientX - g.startX;
  const dy = event.clientY - g.startY;
  g.lastDx = dx;
  g.lastDy = dy;
  if (!g.dragging) {
    if (Math.abs(dx) > TOGGLE_DRAG_ENTER && Math.abs(dx) >= Math.abs(dy)) {
      g.dragging = true;
      themeBtn.classList.add("is-dragging");
    } else {
      return;
    }
  }
  if (event.cancelable) event.preventDefault();
  const raw = clampToggle(g.startRaw + dx / TOGGLE_TRAVEL);
  g.raw = raw;
  setToggleRaw(raw);
}

export function initTheme() {
  applyTheme(currentTheme, true);
  darkMedia.addEventListener("change", (e) => {
    if (!safeStorageGet("sysyqy-theme")) {
      currentTheme = e.matches ? "dark" : "light";
      applyTheme(currentTheme);
    }
  });
  if (themeBtn) {
    themeBtn.addEventListener("pointerdown", onTogglePointerDown);
    themeBtn.addEventListener("pointermove", onTogglePointerMove);
    themeBtn.addEventListener("pointerup", (event) => finishToggleGesture(event, false));
    themeBtn.addEventListener("pointercancel", (event) => finishToggleGesture(event, true));
    themeBtn.addEventListener("lostpointercapture", (event) => {
      if (toggleGesture && event.pointerId === toggleGesture.id) {
        finishToggleGesture(event, true);
      }
    });
    window.addEventListener("blur", () => {
      if (toggleGesture) finishToggleGesture(null, true);
    });
    themeBtn.addEventListener("click", (event) => {
      if (suppressClick) {
        event.preventDefault();
        event.stopPropagation();
        suppressClick = false;
        if (suppressClickTimer) {
          clearTimeout(suppressClickTimer);
          suppressClickTimer = 0;
        }
        return;
      }
      const next = currentTheme === "dark" ? "light" : "dark";
      switchTheme(next);
    });
  }
}
