import { emitAppEvent } from "./state.js";
import { prefersReducedMotion } from "./utils.js";
import { createLiquidHighlighter } from "./liquid.js";

/* 顶栏与滚动调度：全站唯一一个 window scroll 监听，经 rAF 合并；
   所有区间坐标在布局变化时缓存，滚动帧里只做数字比较与类名切换 */
const navLinks = Array.from(document.querySelectorAll(".nav-link"));
const navPill = document.getElementById("nav-glass-pill");
const navCenter = document.getElementById("nav-center");
const mobileNav = document.getElementById("mobile-nav");
const mobileNavPill = document.getElementById("mobile-nav-pill");
const mobileNavLinks = Array.from(document.querySelectorAll(".mobile-nav-link"));
const sectionIds = ["home", "about", "activity", "timeline", "gallery", "social", "projects", "library"];
const topbarEl = document.querySelector(".topbar");
const progressEl = document.getElementById("scroll-progress");
const toTopBtn = document.getElementById("to-top");
const brandHome = document.getElementById("brand-home");

let activeSection = "home";
let scrollLock = null;
let lastScrollY = 0;
let topbarCurrentP = 0;
let topbarTargetP = 0;
let topbarFollowRaf = 0;
let topbarLastWritten = -1;
const TOPBAR_SHRINK_DISTANCE = 140;
let sectionTops = [];
let galleryTop = Infinity;
let galleryBottom = -Infinity;
let measuredDocHeight = 0;
let viewportW = window.innerWidth;
let viewportH = window.innerHeight;
let mobileMetrics = { clientWidth: 0, scrollWidth: 0, items: new Map() };
let scrollTicking = false;
let lastProgress = -1;
let lastProgressVisible = false;
let topbarObserver = null;

const navHighlighter = createLiquidHighlighter(navCenter, navPill, ".nav-link");
const mobileNavHighlighter = mobileNav
  ? createLiquidHighlighter(mobileNav, mobileNavPill, ".mobile-nav-link")
  : null;

function moveGlassPill(targetLink, instant = false) {
  navHighlighter.move(targetLink, instant);
}

export function setActiveNav(id, instant = false) {
  if (id === activeSection && !instant) return;
  activeSection = id;
  let target = navLinks[0];
  let mobileTarget = mobileNavLinks[0];

  navLinks.forEach((a) => {
    const hit = a.getAttribute("href") === `#${id}`;
    a.classList.toggle("active", hit);
    if (hit) target = a;
  });
  mobileNavLinks.forEach((a) => {
    const hit = a.getAttribute("href") === `#${id}`;
    a.classList.toggle("active", hit);
    if (hit) mobileTarget = a;
  });
  if (target) moveGlassPill(target, instant);
  if (mobileNavHighlighter && mobileTarget) mobileNavHighlighter.move(mobileTarget, instant);
  if (mobileNav && mobileTarget && viewportW <= 768) {
    const m = mobileMetrics.items.get(mobileTarget);
    if (m && mobileMetrics.scrollWidth > mobileMetrics.clientWidth + 1) {
      const left = m.left - (mobileMetrics.clientWidth - m.width) / 2;
      mobileNav.scrollTo({ left: Math.max(0, left), behavior: instant ? "auto" : "smooth" });
    }
  }
}

export function measureSections() {
  const scrollY = window.scrollY || document.documentElement.scrollTop || 0;
  sectionTops = sectionIds.map((id) => {
    const el = document.getElementById(id);
    return { id, top: el ? Math.round(el.getBoundingClientRect().top + scrollY) : Infinity };
  });
  const gallerySec = document.getElementById("gallery");
  if (gallerySec) {
    const rect = gallerySec.getBoundingClientRect();
    galleryTop = rect.top + scrollY;
    galleryBottom = rect.bottom + scrollY;
  } else {
    galleryTop = Infinity;
    galleryBottom = -Infinity;
  }
  measuredDocHeight = document.documentElement.scrollHeight;
  viewportW = window.innerWidth;
  viewportH = window.innerHeight;
  if (mobileNav) {
    const items = new Map();
    mobileNavLinks.forEach((a) => {
      items.set(a, { left: a.offsetLeft, width: a.offsetWidth });
    });
    mobileMetrics = {
      clientWidth: mobileNav.clientWidth,
      scrollWidth: mobileNav.scrollWidth,
      items
    };
  }
  emitAppEvent("layout:changed");
}

function writeTopbarProgress(p) {
  if (!topbarEl || Math.abs(p - topbarLastWritten) < 0.00005) return;
  topbarLastWritten = p;
  topbarEl.style.setProperty("--topbar-p", p.toFixed(4));
}

function stepTopbarProgress() {
  topbarFollowRaf = 0;
  const diff = topbarTargetP - topbarCurrentP;
  if (Math.abs(diff) < 0.002) {
    topbarCurrentP = topbarTargetP;
    writeTopbarProgress(topbarCurrentP);
    return;
  }
  topbarCurrentP += diff * 0.24;
  writeTopbarProgress(topbarCurrentP);
  topbarFollowRaf = requestAnimationFrame(stepTopbarProgress);
}

function syncTopbarProgress(target, snap = false) {
  topbarTargetP = target;
  if (!topbarEl) return;
  if (snap || prefersReducedMotion()) {
    if (topbarFollowRaf) {
      cancelAnimationFrame(topbarFollowRaf);
      topbarFollowRaf = 0;
    }
    topbarCurrentP = target;
    writeTopbarProgress(topbarCurrentP);
    return;
  }
  if (topbarCurrentP === target) {
    if (topbarFollowRaf) {
      cancelAnimationFrame(topbarFollowRaf);
      topbarFollowRaf = 0;
    }
    writeTopbarProgress(topbarCurrentP);
    return;
  }
  if (!topbarFollowRaf) topbarFollowRaf = requestAnimationFrame(stepTopbarProgress);
}

export function applyScrollState() {
  scrollTicking = false;
  const y = window.scrollY;
  // 滚动帧只用缓存文档高度，不读取 scrollHeight，避免强制同步布局
  const docHeight = measuredDocHeight || document.documentElement.scrollHeight;
  const maxScroll = Math.max(0, docHeight - viewportH);

  // 顶栏连续收缩进度：0px 到 140px 逐帧跟手插值，写入 --topbar-p，不再布尔硬切
  if (topbarEl) {
    const targetP = Math.min(1, Math.max(0, y / TOPBAR_SHRINK_DISTANCE));
    if (targetP !== topbarTargetP || prefersReducedMotion()) {
      syncTopbarProgress(targetP, prefersReducedMotion());
    }
  }

  if (progressEl) {
    const p = maxScroll > 0 ? Math.min(1, Math.max(0, y / maxScroll)) : 0;
    if (p !== lastProgress) {
      lastProgress = p;
      progressEl.style.transform = `scaleX(${p.toFixed(4)})`;
    }
    const visible = y > 24;
    if (visible !== lastProgressVisible) {
      lastProgressVisible = visible;
      progressEl.style.opacity = visible ? "0.85" : "0";
    }
  }

  if (toTopBtn) {
    let show = viewportW > 768 && y > 500;
    if (show && galleryTop !== Infinity) {
      const zoneTop = y + viewportH - 92;
      const viewBottom = y + viewportH;
      const overlapsGallery = galleryTop < viewBottom - 4 && galleryBottom > zoneTop;
      if (overlapsGallery) show = false;
    }
    if (toTopBtn.classList.contains("show") !== show) {
      toTopBtn.classList.toggle("show", show);
      toTopBtn.tabIndex = show ? 0 : -1;
      toTopBtn.setAttribute("aria-hidden", show ? "false" : "true");
    }
  }

  // 点导航后的平滑滚动期间锁定高亮，到达目标或用户滚轮/触摸接管才释放
  if (scrollLock) {
    const targetY = Math.max(0, Math.min(maxScroll, scrollLock.targetY));
    if (Math.abs(y - targetY) <= 2 || Date.now() >= scrollLock.until) {
      scrollLock = null;
    } else {
      return;
    }
  }

  const baseOffset = viewportW <= 768 ? 190 : 150;
  let probe = y + baseOffset;
  const lastSection = sectionTops[sectionTops.length - 1];
  // 末段（文库）内容不足以让顶部越过判定线时，在接近页底的过程中平滑抬高判定线
  if (lastSection && Number.isFinite(lastSection.top)) {
    const boostStart = lastSection.top - viewportH;
    const targetProbe = lastSection.top + 28;
    if (y > boostStart && maxScroll > boostStart && targetProbe > probe) {
      const k = Math.min(1, Math.max(0, (y - boostStart) / (maxScroll - boostStart)));
      probe += (targetProbe - probe) * k;
    }
  }
  const direction = y >= lastScrollY ? 1 : -1;
  const hysteresis = 22;
  let current = sectionIds[0];
  for (const item of sectionTops) {
    if (item.top <= probe + (direction > 0 ? -hysteresis : hysteresis)) current = item.id;
  }
  if (y >= maxScroll - 1) current = sectionIds[sectionIds.length - 1];
  lastScrollY = y;
  setActiveNav(current, false);
}

function onScroll() {
  if (scrollTicking) return;
  scrollTicking = true;
  requestAnimationFrame(applyScrollState);
}

export function refreshTopbarLayout(instant = true) {
  measureSections();
  navHighlighter.refresh(instant);
  if (mobileNavHighlighter) mobileNavHighlighter.refresh(instant);
  setActiveNav(activeSection, true);
  lastProgress = -1;
  applyScrollState();
}

export function initTopbar() {
  const scrollToSection = (id, updateHash = true) => {
    const sec = document.getElementById(id);
    if (!sec) return;
    const reduced = prefersReducedMotion();
    const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const marginTop = parseFloat(getComputedStyle(sec).scrollMarginTop) || 0;
    const rawTop = id === "home" ? 0 : sec.getBoundingClientRect().top + (window.scrollY || 0) - marginTop;
    const targetY = Math.max(0, Math.min(maxY, Math.round(rawTop)));
    setActiveNav(id, false);
    if (reduced) {
      scrollLock = null;
      window.scrollTo({ top: targetY, behavior: "auto" });
    } else {
      scrollLock = { targetY, until: Date.now() + 2800 };
      window.scrollTo({ top: targetY, behavior: "smooth" });
    }
    if (updateHash) history.replaceState(null, "", `#${id}`);
  };

  const releaseScrollLock = () => {
    if (scrollLock) scrollLock = null;
  };
  window.addEventListener("wheel", releaseScrollLock, { passive: true, capture: true });
  window.addEventListener("touchstart", releaseScrollLock, { passive: true, capture: true });
  window.addEventListener("keydown", (e) => {
    if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(e.key)) releaseScrollLock();
  }, true);

  if (brandHome) {
    brandHome.addEventListener("click", (e) => {
      e.preventDefault();
      scrollToSection("home");
    });
  }

  [...navLinks, ...mobileNavLinks].forEach((a) => {
    a.addEventListener("click", (e) => {
      const id = (a.getAttribute("href") || "").replace("#", "");
      if (!id || !document.getElementById(id)) return;
      e.preventDefault();
      scrollToSection(id);
    });
  });

  if (toTopBtn) {
    toTopBtn.addEventListener("click", () => {
      scrollToSection("home");
    });
  }

  measureSections();
  syncTopbarProgress(Math.min(1, Math.max(0, (window.scrollY || 0) / TOPBAR_SHRINK_DISTANCE)), true);
  applyScrollState();
  window.addEventListener("scroll", onScroll, { passive: true });

  if (typeof ResizeObserver !== "undefined") {
    topbarObserver = new ResizeObserver(() => {
      measureSections();
    });
    topbarObserver.observe(document.body);
    const mainEl = document.querySelector("main");
    if (mainEl) topbarObserver.observe(mainEl);
  }
}
