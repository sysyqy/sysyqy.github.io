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
const sectionIds = ["home", "activity", "about", "gallery", "social", "projects"];
const topbarEl = document.querySelector(".topbar");
const progressEl = document.getElementById("scroll-progress");
const toTopBtn = document.getElementById("to-top");
const brandHome = document.getElementById("brand-home");

let activeSection = "home";
let scrollLockUntil = 0;
let topbarShrunk = false;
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

export function applyScrollState() {
  scrollTicking = false;
  const y = window.scrollY;
  const docHeight = measuredDocHeight || document.documentElement.scrollHeight;

  // 顶栏收缩迟滞阈值：下滚超过 56px 收缩，回滚到 20px 以内才恢复，杜绝临界点抽搐
  if (topbarEl) {
    if (!topbarShrunk && y > 56) {
      topbarShrunk = true;
      topbarEl.classList.add("is-scrolled");
    } else if (topbarShrunk && y <= 20) {
      topbarShrunk = false;
      topbarEl.classList.remove("is-scrolled");
    }
  }

  if (progressEl) {
    const max = Math.max(0, docHeight - viewportH);
    const p = max > 0 ? Math.min(1, Math.max(0, y / max)) : 0;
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

  if (Date.now() >= scrollLockUntil) {
    const probe = y + (viewportW <= 768 ? 190 : 150);
    let current = "home";
    for (const item of sectionTops) {
      if (item.top <= probe) current = item.id;
    }
    if (y + viewportH >= docHeight - 24) {
      current = sectionIds[sectionIds.length - 1];
    }
    setActiveNav(current, false);
  }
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
  if (brandHome) {
    brandHome.addEventListener("click", (e) => {
      e.preventDefault();
      scrollLockUntil = Date.now() + 720;
      setActiveNav("home", false);
      window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
      history.replaceState(null, "", "#home");
    });
  }

  [...navLinks, ...mobileNavLinks].forEach((a) => {
    a.addEventListener("click", (e) => {
      const id = (a.getAttribute("href") || "").replace("#", "");
      if (!id) return;
      scrollLockUntil = Date.now() + 720;
      setActiveNav(id, false);
      const sec = document.getElementById(id);
      if (sec) {
        e.preventDefault();
        sec.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
        history.replaceState(null, "", `#${id}`);
      }
    });
  });

  if (toTopBtn) {
    toTopBtn.addEventListener("click", () => {
      scrollLockUntil = Date.now() + 720;
      setActiveNav("home", false);
      window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
      history.replaceState(null, "", "#home");
    });
  }

  measureSections();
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