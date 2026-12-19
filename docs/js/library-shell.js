import { getCurrentTheme, initTheme, switchTheme } from "./theme.js";
import { createLiquidHighlighter } from "./liquid.js";
import { safeStorageGet } from "./utils.js";

const TOPBAR_SHRINK_DISTANCE = 140;

function readSavedTheme() {
  const saved = safeStorageGet("sysyqy-theme");
  return saved === "light" || saved === "dark" ? saved : "";
}

/* 文库公共壳：主题、液态导航、顶栏收缩全部复用主页同一套实现 */
export function initLibraryShell() {
  initTheme();

  const root = document.documentElement;
  const body = document.body;
  const topbar = document.querySelector(".topbar, .reader-bar");
  const topbarWrap = document.querySelector(".topbar-wrap, .reader-bar-wrap");
  const navCenter = document.getElementById("nav-center");
  const navPill = document.getElementById("nav-glass-pill");
  const mobileNav = document.getElementById("mobile-nav");
  const mobileNavPill = document.getElementById("mobile-nav-pill");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let currentSavedTheme = readSavedTheme();

  const navHighlighter = navCenter && navPill
    ? createLiquidHighlighter(navCenter, navPill, ".nav-link")
    : null;
  const mobileNavHighlighter = mobileNav && mobileNavPill
    ? createLiquidHighlighter(mobileNav, mobileNavPill, ".mobile-nav-link")
    : null;

  const refreshNavPills = (instant = false) => {
    if (navHighlighter) navHighlighter.refresh(instant);
    if (mobileNavHighlighter) mobileNavHighlighter.refresh(instant);
  };

  requestAnimationFrame(() => refreshNavPills(true));
  window.addEventListener("resize", () => refreshNavPills(true), { passive: true });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => refreshNavPills(true)).catch(() => {});
  }

  // 顶栏二级页签「文库」：列表页点击只平滑回顶，不整页重载
  if (body.classList.contains("papers-index")) {
    document.querySelectorAll('.nav-link[href="./papers.html"], .mobile-nav-link[href="./papers.html"]').forEach((link) => {
      link.addEventListener("click", (event) => {
        event.preventDefault();
        if (window.location.hash) {
          try {
            window.history.replaceState(null, "", window.location.pathname + window.location.search);
          } catch {
            // 忽略历史记录异常
          }
        }
        if (window.scrollY > 1) {
          window.scrollTo({ top: 0, behavior: reducedMotion.matches ? "auto" : "smooth" });
        }
      });
    });
  }

  // 量出顶栏在页面流里的真实高度，供目录吸顶、抽屉定位与首屏最小高度使用
  const syncTopbarHeight = () => {
    if (!topbarWrap) return;
    const height = Math.round(topbarWrap.getBoundingClientRect().height * 100) / 100;
    if (height > 0) root.style.setProperty("--library-topbar-h", `${height}px`);
  };
  syncTopbarHeight();
  window.addEventListener("resize", syncTopbarHeight, { passive: true });
  if (window.ResizeObserver && topbarWrap) {
    const observer = new ResizeObserver(syncTopbarHeight);
    observer.observe(topbarWrap);
  }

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
    const isPaperPage = body.classList.contains("paper-page");
    const readerDock = isPaperPage ? document.getElementById("reader-dock") : null;
    const dockTopBtn = readerDock ? document.getElementById("reader-dock-top") : null;
    const dockThemeBtn = readerDock ? document.getElementById("reader-dock-theme") : null;
    let docked = false;

    const syncDockState = (y) => {
      if (!isPaperPage || !readerDock) return;
      const wide = window.innerWidth >= 1180;
      let nextDocked = docked;
      if (!wide) {
        nextDocked = false;
      } else if (!docked && y >= 152) {
        nextDocked = true;
      } else if (docked && y <= 112) {
        nextDocked = false;
      }
      if (nextDocked === docked) return;
      docked = nextDocked;
      root.classList.toggle("reader-bar-docked", docked);
      readerDock.setAttribute("aria-hidden", docked ? "false" : "true");
    };

    if (dockTopBtn) {
      dockTopBtn.addEventListener("click", () => {
        window.scrollTo({ top: 0, behavior: reducedMotion.matches ? "auto" : "smooth" });
      });
    }
    if (dockThemeBtn) {
      dockThemeBtn.setAttribute("aria-checked", getCurrentTheme() === "dark" ? "true" : "false");
      dockThemeBtn.addEventListener("click", () => {
        const next = getCurrentTheme() === "dark" ? "light" : "dark";
        switchTheme(next, { origin: dockThemeBtn });
      });
    }

    const applyTopbar = () => {
      ticking = false;
      const y = window.scrollY || 0;
      const next = Math.min(1, Math.max(0, y / TOPBAR_SHRINK_DISTANCE));
      if (next !== targetP || reducedMotion.matches) syncProgress(next, reducedMotion.matches);
      syncDockState(y);
    };
    syncProgress(Math.min(1, Math.max(0, (window.scrollY || 0) / TOPBAR_SHRINK_DISTANCE)), true);
    window.addEventListener("scroll", () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(applyTopbar);
    }, { passive: true });
    window.addEventListener("resize", () => syncDockState(window.scrollY || 0), { passive: true });
    applyTopbar();
  }

  // 与主页一致的 T 键切换主题
  document.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    if (event.key !== "t" && event.key !== "T") return;
    const target = event.target;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) return;
    event.preventDefault();
    if (event.repeat) return;
    switchTheme(getCurrentTheme() === "dark" ? "light" : "dark");
  });

  const syncThemeFromStorage = () => {
    const saved = readSavedTheme();
    if (saved && saved !== getCurrentTheme()) switchTheme(saved, { instant: true });
  };
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) syncThemeFromStorage();
  });
  window.addEventListener("storage", (event) => {
    if (event.key !== "sysyqy-theme") return;
    currentSavedTheme = event.newValue === "light" || event.newValue === "dark" ? event.newValue : "";
    syncThemeFromStorage();
  });

  return { getSavedTheme: () => currentSavedTheme };
}