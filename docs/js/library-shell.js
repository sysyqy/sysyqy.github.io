/* 文库公共壳：与主页共用 sysyqy-theme 存储键，负责主题同步与顶栏收缩 */
const root = document.documentElement;
const THEME_KEY = "sysyqy-theme";
const THEME_COLOR = { light: "#f3f0ea", dark: "#0c111b" };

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

function applyTheme(theme) {
  const next = theme === "dark" ? "dark" : "light";
  root.setAttribute("data-theme", next);
  root.style.backgroundColor = THEME_COLOR[next];
  const meta = document.getElementById("meta-theme-color");
  if (meta) meta.setAttribute("content", THEME_COLOR[next]);
  const btn = document.getElementById("theme-toggle");
  if (btn) {
    btn.setAttribute("aria-checked", next === "dark" ? "true" : "false");
    btn.setAttribute("aria-label", next === "dark" ? "切换到浅色模式" : "切换到深色模式");
  }
  return next;
}

export function initLibraryShell() {
  let current = applyTheme(resolveInitialTheme());
  const themeBtn = document.getElementById("theme-toggle");

  const toggleTheme = () => {
    current = applyTheme(current === "dark" ? "light" : "dark");
    writeStoredTheme(current);
  };

  if (themeBtn) {
    themeBtn.addEventListener("click", toggleTheme);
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
    let shrunk = false;
    const applyTopbar = () => {
      ticking = false;
      const y = window.scrollY || 0;
      if (!shrunk && y > 56) {
        shrunk = true;
        topbar.classList.add("is-scrolled");
      } else if (shrunk && y <= 20) {
        shrunk = false;
        topbar.classList.remove("is-scrolled");
      }
    };
    window.addEventListener("scroll", () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(applyTopbar);
    }, { passive: true });
    applyTopbar();
  }

  return { getTheme: () => current };
}