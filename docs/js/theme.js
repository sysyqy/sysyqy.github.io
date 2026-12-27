import { prefersReducedMotion, safeStorageGet, safeStorageSet } from "./utils.js";

/* 深浅主题：日夜拨钮（圆滑拖滑）、theme-color 同步与按钮圆心扩散切换，支持随时打断与 0 报错 */
const root = document.documentElement;
const themeBtn = document.getElementById("theme-toggle");
const metaThemeColor = document.getElementById("meta-theme-color");
const darkMedia = window.matchMedia("(prefers-color-scheme: dark)");
const THEME_COLOR = { light: "#f4f1ea", dark: "#151413" };
const THEME_VT_FALLBACK_MS = 620;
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
let activeThemeTransition = null;
let activeThemeAnim = null;
let themeTransitionSeq = 0;
let themeVtCleanupTimer = null;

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
  if (themeSwitchTimer) {
    clearTimeout(themeSwitchTimer);
    themeSwitchTimer = 0;
  }
  root.classList.toggle("theme-switching", !instant);
  root.setAttribute("data-theme", theme);
  syncThemeChrome(theme);
  if (themeBtn) {
    const target = theme === "dark" ? 1 : 0;
    if (instant) {
      themeBtn.classList.add("is-instant");
      setToggleRaw(target);
      requestAnimationFrame(() => {
        if (themeBtn) themeBtn.classList.remove("is-instant");
      });
    } else {
      setToggleRaw(target);
      themeBtn.classList.remove("is-switching");
      requestAnimationFrame(() => {
        if (!themeBtn) return;
        themeBtn.classList.add("is-switching");
        window.setTimeout(() => {
          if (themeBtn) themeBtn.classList.remove("is-switching");
        }, 360);
      });
    }
  }
  document.querySelectorAll(".theme-switch, .reader-dock-theme").forEach((btn) => {
    btn.setAttribute("aria-checked", theme === "dark" ? "true" : "false");
    btn.setAttribute("aria-label", theme === "dark" ? "切换到浅色模式" : "切换到深色模式");
  });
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

function getCircleGeometry(originEl) {
  const anchor = originEl && typeof originEl.getBoundingClientRect === "function" ? originEl : themeBtn;
  const rect = anchor ? anchor.getBoundingClientRect() : null;
  const x = rect && rect.width ? rect.left + rect.width / 2 : (window.innerWidth || 1200) - 48;
  const y = rect && rect.height ? rect.top + rect.height / 2 : 36;
  const vw = Math.max(document.documentElement.clientWidth || 0, window.innerWidth || 0);
  const vh = Math.max(document.documentElement.clientHeight || 0, window.innerHeight || 0);
  const r = Math.ceil(Math.hypot(Math.max(x, vw - x), Math.max(y, vh - y))) + 4;
  return { x, y, r };
}

function cancelActiveThemeTransition() {
  if (themeVtCleanupTimer !== null) {
    clearTimeout(themeVtCleanupTimer);
    themeVtCleanupTimer = null;
  }
  if (activeThemeAnim) {
    try { activeThemeAnim.cancel(); } catch {}
    activeThemeAnim = null;
  }
  if (activeThemeTransition) {
    const prev = activeThemeTransition;
    activeThemeTransition = null;
    if (typeof prev.skipTransition === "function") {
      try { prev.skipTransition(); } catch {}
    }
  }
}

function finishThemeTransition(token) {
  if (token !== themeTransitionSeq) return;
  if (themeVtCleanupTimer !== null) {
    clearTimeout(themeVtCleanupTimer);
    themeVtCleanupTimer = null;
  }
  activeThemeAnim = null;
  activeThemeTransition = null;
  root.classList.remove("theme-vt-running");
}

export function switchTheme(nextTheme, options = {}) {
  if (nextTheme !== "light" && nextTheme !== "dark") return;
  if (nextTheme === currentTheme) return;

  cancelActiveThemeTransition();
  const token = ++themeTransitionSeq;
  currentTheme = nextTheme;
  safeStorageSet("sysyqy-theme", nextTheme);

  const instant = Boolean(options.instant);
  const skipVt = Boolean(options.skipVt);
  const canCircleFade =
    !instant &&
    !skipVt &&
    typeof document.startViewTransition === "function" &&
    !document.hidden &&
    !prefersReducedMotion() &&
    !root.classList.contains("reduce-motion");

  if (!canCircleFade) {
    root.classList.remove("theme-vt-running");
    applyTheme(nextTheme, instant);
    return;
  }

  const { x, y, r } = getCircleGeometry(options.origin);
  root.classList.add("theme-vt-running");
  let vt;
  try {
    vt = document.startViewTransition(() => {
      if (token !== themeTransitionSeq) return;
      applyTheme(nextTheme, true);
    });
  } catch {
    root.classList.remove("theme-vt-running");
    applyTheme(nextTheme, false);
    return;
  }

  activeThemeTransition = vt;
  if (vt.updateCallbackDone && typeof vt.updateCallbackDone.catch === "function") {
    vt.updateCallbackDone.catch(() => {});
  }
  if (vt.ready && typeof vt.ready.then === "function") {
    vt.ready.then(() => {
      if (token !== themeTransitionSeq) return;
      try {
        activeThemeAnim = document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x.toFixed(1)}px ${y.toFixed(1)}px)`,
              `circle(${r}px at ${x.toFixed(1)}px ${y.toFixed(1)}px)`
            ]
          },
          {
            duration: 340,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            fill: "both",
            pseudoElement: "::view-transition-new(root)"
          }
        );
        if (activeThemeAnim && activeThemeAnim.finished) {
          activeThemeAnim.finished.then(done, done);
        }
      } catch {}
    }).catch(() => {});
  }

  const done = () => finishThemeTransition(token);
  Promise.resolve(vt.finished).then(done, done);
  themeVtCleanupTimer = setTimeout(done, THEME_VT_FALLBACK_MS);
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
        switchTheme(nextTheme, { origin: themeBtn });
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
      switchTheme(e.matches ? "dark" : "light", { instant: true });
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
  // 原生 View Transition 快照层在圆扩散期间会把点击落在根节点，按拨钮热区接管连续点击
  root.addEventListener("click", (event) => {
    if (!root.classList.contains("theme-vt-running") || !themeBtn) return;
    if (event.target === themeBtn || themeBtn.contains(event.target)) return;
    const rect = themeBtn.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) return;
    event.preventDefault();
    event.stopPropagation();
    switchTheme(currentTheme === "dark" ? "light" : "dark");
  }, true);
}
