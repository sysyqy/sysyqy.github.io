/* 文库公共壳：与主页共用 sysyqy-theme 存储键，负责主题同步、日夜拖滑与顶栏连续收缩 */
const root = document.documentElement;
const THEME_KEY = "sysyqy-theme";
const THEME_COLOR = { light: "#f3f0ea", dark: "#0c111b" };
const TOPBAR_SHRINK_DISTANCE = 140;
const TOGGLE_TRAVEL = 26;
const TOGGLE_DRAG_ENTER = 4;
const TOGGLE_TAP_SLOP = 4;

function readStoredTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === "light" || saved === "dark" ? saved : "";
  } catch {
    return "";
  }
}

function writeStoredTheme(theme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // 无痕模式或禁用存储时只改当前页面
  }
}

function resolveInitialTheme() {
  const param = new URLSearchParams(window.location.search).get("theme");
  if (param === "light" || param === "dark") return param;
  const saved = readStoredTheme();
  if (saved) return saved;
  const current = root.getAttribute("data-theme");
  if (current === "light" || current === "dark") return current;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function clamp01(value) {
  return Math.min(1, Math.max(0, Number(value) || 0));
}

function setToggleRaw(value) {
  const btn = document.getElementById("theme-toggle");
  if (!btn) return;
  btn.style.setProperty("--toggle-drag", clamp01(value).toFixed(4));
}

function applyTheme(theme, instant = false) {
  const next = theme === "dark" ? "dark" : "light";
  root.setAttribute("data-theme", next);
  root.style.backgroundColor = THEME_COLOR[next];
  const meta = document.getElementById("meta-theme-color");
  if (meta) meta.setAttribute("content", THEME_COLOR[next]);
  const btn = document.getElementById("theme-toggle");
  if (btn) {
    btn.setAttribute("aria-checked", next === "dark" ? "true" : "false");
    btn.setAttribute("aria-label", next === "dark" ? "切换到浅色模式" : "切换到深色模式");
    const target = next === "dark" ? 1 : 0;
    if (instant) {
      btn.classList.add("is-instant");
      setToggleRaw(target);
      void btn.offsetWidth;
      btn.classList.remove("is-instant");
    } else {
      setToggleRaw(target);
    }
  }
  return next;
}

function readVisualToggleRaw(fallback) {
  const btn = document.getElementById("theme-toggle");
  if (!btn) return fallback;
  const orb = btn.querySelector(".theme-switch-orb");
  if (!orb) return fallback;
  const transform = window.getComputedStyle(orb).transform;
  if (!transform || transform === "none") return fallback;
  try {
    const matrix = new DOMMatrixReadOnly(transform);
    if (!Number.isFinite(matrix.m41)) return fallback;
    return clamp01(matrix.m41 / TOGGLE_TRAVEL);
  } catch {
    return fallback;
  }
}

export function initLibraryShell() {
  let current = applyTheme(resolveInitialTheme(), true);
  const themeBtn = document.getElementById("theme-toggle");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let gesture = null;
  let suppressClick = false;
  let suppressTimer = 0;

  const armClickSuppression = () => {
    suppressClick = true;
    if (suppressTimer) clearTimeout(suppressTimer);
    suppressTimer = window.setTimeout(() => {
      suppressClick = false;
      suppressTimer = 0;
    }, 360);
  };

  const finishGesture = (event, canceled = false) => {
    if (!gesture || !themeBtn) return;
    if (event && event.pointerId !== undefined && event.pointerId !== gesture.id) return;
    const g = gesture;
    gesture = null;
    if (event && event.type === "pointerup") {
      try { themeBtn.releasePointerCapture(g.id); } catch {}
    }
    themeBtn.classList.remove("is-dragging", "is-pressing");
    if (g.dragging) {
      armClickSuppression();
      void themeBtn.offsetWidth;
      if (!canceled && event && event.type === "pointerup") {
        const nextTheme = g.raw > 0.5 ? "dark" : "light";
        if (nextTheme !== current) {
          current = applyTheme(nextTheme);
          writeStoredTheme(current);
        } else {
          setToggleRaw(current === "dark" ? 1 : 0);
        }
      } else {
        setToggleRaw(current === "dark" ? 1 : 0);
      }
      return;
    }
    const dx = event && typeof event.clientX === "number" ? event.clientX - g.startX : g.lastDx;
    const dy = event && typeof event.clientY === "number" ? event.clientY - g.startY : g.lastDy;
    if (Math.hypot(dx, dy) > TOGGLE_TAP_SLOP) {
      armClickSuppression();
      setToggleRaw(current === "dark" ? 1 : 0);
    }
  };

  const toggleTheme = () => {
    current = applyTheme(current === "dark" ? "light" : "dark");
    writeStoredTheme(current);
  };

  if (themeBtn) {
    themeBtn.addEventListener("pointerdown", (event) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      if (event.isPrimary === false || gesture) return;
      if (suppressTimer) {
        clearTimeout(suppressTimer);
        suppressTimer = 0;
      }
      suppressClick = false;
      const startRaw = readVisualToggleRaw(current === "dark" ? 1 : 0);
      setToggleRaw(startRaw);
      gesture = {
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
    });
    themeBtn.addEventListener("pointermove", (event) => {
      if (!gesture || event.pointerId !== gesture.id) return;
      const dx = event.clientX - gesture.startX;
      const dy = event.clientY - gesture.startY;
      gesture.lastDx = dx;
      gesture.lastDy = dy;
      if (!gesture.dragging) {
        if (Math.abs(dx) > TOGGLE_DRAG_ENTER && Math.abs(dx) >= Math.abs(dy)) {
          gesture.dragging = true;
          themeBtn.classList.add("is-dragging");
        } else {
          return;
        }
      }
      if (event.cancelable) event.preventDefault();
      const raw = clamp01(gesture.startRaw + dx / TOGGLE_TRAVEL);
      gesture.raw = raw;
      setToggleRaw(raw);
    });
    themeBtn.addEventListener("pointerup", (event) => finishGesture(event, false));
    themeBtn.addEventListener("pointercancel", (event) => finishGesture(event, true));
    themeBtn.addEventListener("lostpointercapture", (event) => {
      if (gesture && event.pointerId === gesture.id) finishGesture(event, true);
    });
    window.addEventListener("blur", () => {
      if (gesture) finishGesture(null, true);
    });
    themeBtn.addEventListener("click", (event) => {
      if (suppressClick) {
        event.preventDefault();
        event.stopPropagation();
        suppressClick = false;
        if (suppressTimer) {
          clearTimeout(suppressTimer);
          suppressTimer = 0;
        }
        return;
      }
      toggleTheme();
    });
  }

  window.addEventListener("storage", (event) => {
    if (event.key !== THEME_KEY) return;
    if (event.newValue === "light" || event.newValue === "dark") {
      current = applyTheme(event.newValue);
    }
  });

  window.addEventListener("pageshow", () => {
    const saved = readStoredTheme();
    if (saved && saved !== current) current = applyTheme(saved);
  });

  window.addEventListener("keydown", (event) => {
    if (event.key !== "t" && event.key !== "T") return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const el = event.target;
    const tag = el && el.tagName ? el.tagName.toLowerCase() : "";
    if (tag === "input" || tag === "textarea" || tag === "select" || (el && el.isContentEditable)) return;
    toggleTheme();
  });

  const topbar = document.querySelector(".topbar");
  if (topbar) {
    let ticking = false;
    let currentP = 0;
    let targetP = 0;
    let followRaf = 0;
    let lastWritten = -1;
    const writeProgress = (value) => {
      if (Math.abs(value - lastWritten) < 0.00005) return;
      lastWritten = value;
      topbar.style.setProperty("--topbar-p", value.toFixed(4));
    };
    const stepProgress = () => {
      followRaf = 0;
      const diff = targetP - currentP;
      if (Math.abs(diff) < 0.002) {
        currentP = targetP;
        writeProgress(currentP);
        return;
      }
      currentP += diff * 0.24;
      writeProgress(currentP);
      followRaf = requestAnimationFrame(stepProgress);
    };
    const syncProgress = (next, snap = false) => {
      targetP = next;
      if (snap || reducedMotion.matches) {
        if (followRaf) {
          cancelAnimationFrame(followRaf);
          followRaf = 0;
        }
        currentP = next;
        writeProgress(currentP);
        return;
      }
      if (currentP === next) {
        if (followRaf) {
          cancelAnimationFrame(followRaf);
          followRaf = 0;
        }
        writeProgress(currentP);
        return;
      }
      if (!followRaf) followRaf = requestAnimationFrame(stepProgress);
    };
    const applyTopbar = () => {
      ticking = false;
      const y = window.scrollY || 0;
      const next = Math.min(1, Math.max(0, y / TOPBAR_SHRINK_DISTANCE));
      if (next !== targetP || reducedMotion.matches) syncProgress(next, reducedMotion.matches);
    };
    syncProgress(Math.min(1, Math.max(0, (window.scrollY || 0) / TOPBAR_SHRINK_DISTANCE)), true);
    window.addEventListener("scroll", () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(applyTopbar);
    }, { passive: true });
    applyTopbar();
  }

  return { getTheme: () => current };
}
