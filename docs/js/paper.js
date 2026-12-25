import { initLibraryShell } from "./library-shell.js?v=20261225a";
import { escapeHtml, prefersReducedMotion, fetchWithTimeout } from "./utils.js";

initLibraryShell();

const root = document.documentElement;
const body = document.body;
const params = new URLSearchParams(window.location.search);
const slug = params.get("slug") || "site-architecture";

const shell = document.getElementById("paper-shell");
const heroBand = document.getElementById("paper-hero-band");
const articleEl = document.getElementById("paper-article");
const readFill = document.getElementById("paper-read-fill");
const tocWrap = document.getElementById("paper-toc-wrap");
const tocList = document.getElementById("toc-list");
const tocCount = document.getElementById("toc-count");
const tocPercent = document.getElementById("toc-percent");
const progressFill = document.getElementById("toc-track-fill");
const tocScrim = document.getElementById("paper-toc-scrim");
const tocToggle = document.getElementById("toc-toggle");
const mobileQuery = window.matchMedia("(max-width: 980px)");

const PAPER_SKELETON = `
  <div class="paper-skeleton" aria-hidden="true">
    <span class="sk-line sk-kicker"></span>
    <span class="sk-line sk-title"></span>
    <span class="sk-line sk-title short"></span>
    <span class="sk-line sk-sub"></span>
    <span class="sk-line sk-meta"></span>
    <span class="sk-line sk-p"></span>
    <span class="sk-line sk-p"></span>
    <span class="sk-line sk-p short"></span>
    <span class="sk-line sk-p"></span>
    <span class="sk-line sk-p short"></span>
  </div>`;

let meta = null;
let docData = null;
let prevPaper = null;
let nextPaper = null;
let tocLinks = [];
let tocMetrics = [];
let sectionTops = [];
let maxScroll = 1;
let activeId = "";
let lastPercent = -1;
let drawerOpen = false;
let ticking = false;
let resizeRaf = 0;
let eventsBound = false;
let stickyTopOffset = 94;

function pad2(n) {
  return String(n).padStart(2, "0");
}

function formatDate(date) {
  return String(date || "").replaceAll("-", ".");
}

function readStickyTopOffset() {
  const raw = window.getComputedStyle(root).getPropertyValue("--library-topbar-h");
  const topbarHeight = Number.parseFloat(raw) || 74;
  stickyTopOffset = topbarHeight + 20;
  return stickyTopOffset;
}

function readingLabel(value) {
  const mins = Number(value);
  if (!Number.isFinite(mins) || mins <= 0) return "";
  return `约 ${Math.round(mins)} 分钟`;
}

function renderBlock(block, isFirstBlock, isLeadSection) {
  switch (block.type) {
    case "p": {
      const lead = isFirstBlock && isLeadSection ? " paper-lead" : "";
      return `<p class="paper-p${lead}">${block.html || ""}</p>`;
    }
    case "h3":
      return `<h3 class="paper-h3">${escapeHtml(block.text || "")}</h3>`;
    case "ul":
      return `<ul class="paper-list">${(block.items || []).map((item) => `<li>${item}</li>`).join("")}</ul>`;
    case "note":
      return `<div class="paper-note"><span class="paper-note-title">${escapeHtml(block.title || "说明")}</span>${block.html || ""}</div>`;
    case "code":
      return `<pre class="paper-code" tabindex="0"><code>${escapeHtml(block.code || "")}</code></pre>`;
    case "table": {
      const head = (block.head || []).map((cell) => `<th>${cell}</th>`).join("");
      const rows = (block.rows || [])
        .map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join("")}</tr>`)
        .join("");
      return `<div class="paper-table-wrap"><table class="paper-table"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;
    }
    case "stats":
      return `<div class="paper-live-stats" data-live-stats data-repo="${escapeHtml(block.repo || "sysyqy/recframe")}" role="group" aria-label="${escapeHtml(block.title || "实时数据")}">
        <div class="paper-live-stat">
          <span class="paper-live-label">${escapeHtml(block.downloadLabel || "累计下载")}</span>
          <strong class="paper-live-value" data-stat-downloads>—</strong>
          <span class="paper-live-unit">次</span>
        </div>
        <div class="paper-live-stat">
          <span class="paper-live-label">${escapeHtml(block.visitLabel || "本站访问")}</span>
          <strong class="paper-live-value"><span id="busuanzi_value_site_uv">—</span></strong>
          <span class="paper-live-unit">次</span>
        </div>
        ${block.note ? `<p class="paper-live-note">${escapeHtml(block.note)}</p>` : ""}
      </div>`;
    case "figure":
      return `
        <figure class="paper-figure" id="${escapeHtml(block.id || "")}">
          <div class="paper-figure-scroll" tabindex="0" role="group" aria-label="可横向滑动的原理图">
            ${block.svg || ""}
          </div>
          <div class="paper-figure-hint" aria-hidden="true">左右滑动查看完整图解</div>
          <figcaption class="paper-figure-caption">
            <strong>${escapeHtml(block.title || "")}</strong>
            ${block.caption ? `　${escapeHtml(block.caption)}` : ""}
          </figcaption>
        </figure>`;
    default:
      return "";
  }
}

function renderArticle() {
  const sections = Array.isArray(docData.sections) ? docData.sections : [];
  const category = docData.category || meta.category || "笔记";
  const dateText = formatDate(docData.date || meta.date);
  const minutesText = readingLabel(docData.readMinutes || meta.readMinutes);
  const metaParts = [dateText, minutesText].filter(Boolean)
    .map((part) => `<span>${escapeHtml(part)}</span>`)
    .join('<span class="meta-dot" aria-hidden="true">·</span>');

  const hero = `
    <header class="paper-hero" id="paper-hero">
      <h1 class="paper-title">${escapeHtml(docData.title || meta.title)}</h1>
      ${docData.subtitle ? `<p class="paper-subtitle">${escapeHtml(docData.subtitle)}</p>` : ""}
      ${docData.summary || meta.summary ? `<p class="paper-dek">${escapeHtml(docData.summary || meta.summary)}</p>` : ""}
      <div class="paper-meta">${metaParts}</div>
    </header>`;

  if (heroBand) {
    heroBand.innerHTML = hero;
    heroBand.classList.add("is-loaded");
  }

  const bodyHtml = sections
    .map((section, sectionIndex) => {
      const blocks = Array.isArray(section.blocks) ? section.blocks : [];
      const inner = blocks
        .map((block, blockIndex) => renderBlock(block, blockIndex === 0, sectionIndex === 0))
        .join("");
      const secNo = escapeHtml(section.number || pad2(sectionIndex + 1));
      return `
        <section class="paper-section" id="sec-${escapeHtml(section.id)}" data-section="${escapeHtml(section.id)}">
          <div class="paper-section-head">
            <span class="paper-sec-no">${secNo}</span>
            <h2 class="paper-section-title">${escapeHtml(section.title || "")}</h2>
          </div>
          ${inner}
        </section>`;
    })
    .join("");

  const pager = prevPaper || nextPaper
    ? `
      <div class="paper-pager">
        ${
          prevPaper
            ? `<a class="pager-link" href="./paper.html?slug=${encodeURIComponent(prevPaper.slug)}">
                <span class="pager-dir">← 上一篇</span>
                <span class="pager-title">${escapeHtml(prevPaper.title)}</span>
              </a>`
            : "<span></span>"
        }
        ${
          nextPaper
            ? `<a class="pager-link is-next" href="./paper.html?slug=${encodeURIComponent(nextPaper.slug)}">
                <span class="pager-dir">下一篇 →</span>
                <span class="pager-title">${escapeHtml(nextPaper.title)}</span>
              </a>`
            : "<span></span>"
        }
      </div>`
    : "";

  const end = `
    <footer class="paper-end">
      ${pager}
      <div class="paper-end-actions">
        <a class="btn-paper btn-paper-primary" href="./papers.html">← 返回书架</a>
        <span class="paper-end-note">${prevPaper || nextPaper ? "上一篇和下一篇都在上面了。" : "目前只写了这一篇，之后有新文章会放在这里。"}</span>
      </div>
    </footer>`;

  articleEl.className = "paper-article";
  articleEl.removeAttribute("aria-busy");
  articleEl.innerHTML = (heroBand ? "" : hero) + bodyHtml + end;
  articleEl.classList.add("is-loaded");
  observePaperReveals();
  initLiveStats();
}

const statsLoaded = new WeakSet();

function initLiveStats() {
  if (!articleEl) return;
  articleEl.querySelectorAll("[data-live-stats]").forEach((box) => {
    if (statsLoaded.has(box)) return;
    statsLoaded.add(box);
    loadDownloadTotal(box);
    loadVisitTotal(box);
  });
}

/* 下载总量：GitHub Releases API 里所有 release 的 .exe / .zip 安装包 download_count 之和，
   update.json、校验文件等不计入。结果在会话内缓存 10 分钟，避免反复请求耗尽匿名 API 额度；
   请求失败时保留上次结果，仍无结果才保留占位“—”。 */
const DL_CACHE_PREFIX = "recframe_dl_total_v1:";
const DL_CACHE_TTL = 10 * 60 * 1000;
const DL_BACKOFF_PREFIX = "recframe_dl_backoff_v1:";
const DL_BACKOFF_MS = 15 * 60 * 1000;

async function loadDownloadTotal(box) {
  const target = box.querySelector("[data-stat-downloads]");
  if (!target) return;
  const repo = box.getAttribute("data-repo") || "sysyqy/recframe";
  const cacheKey = DL_CACHE_PREFIX + repo;
  const backoffKey = DL_BACKOFF_PREFIX + repo;
  let cached = null;
  let backedOff = false;
  try {
    const raw = window.sessionStorage.getItem(cacheKey);
    if (raw) cached = JSON.parse(raw);
    const until = Number(window.sessionStorage.getItem(backoffKey) || 0);
    backedOff = Number.isFinite(until) && until > Date.now();
  } catch (err) {
    cached = null;
  }
  const show = (value) => {
    target.textContent = Number.isFinite(Number(value)) ? Number(value).toLocaleString("zh-CN") : "—";
  };
  if (cached && Number.isFinite(Number(cached.total))) {
    show(cached.total);
    if (Date.now() - Number(cached.ts || 0) < DL_CACHE_TTL) return;
  }
  if (backedOff) return;
  const once = async () => {
    const res = await fetchWithTimeout(
      `https://api.github.com/repos/${repo}/releases?per_page=100`,
      { headers: { Accept: "application/vnd.github+json" } },
      8000
    );
    if (res.status === 403 || res.status === 429) {
      try {
        window.sessionStorage.setItem(backoffKey, String(Date.now() + DL_BACKOFF_MS));
      } catch (err) { /* ignore */ }
      throw new Error(`HTTP ${res.status}`);
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const list = await res.json();
    if (!Array.isArray(list)) throw new Error("unexpected releases payload");
    let total = 0;
    list.forEach((rel) => {
      (Array.isArray(rel.assets) ? rel.assets : []).forEach((asset) => {
        const name = String(asset.name || "").toLowerCase();
        if (name.endsWith(".exe") || name.endsWith(".zip")) total += Number(asset.download_count) || 0;
      });
    });
    return total;
  };
  try {
    const total = await once();
    show(total);
    try {
      window.sessionStorage.setItem(cacheKey, JSON.stringify({ total, ts: Date.now() }));
      window.sessionStorage.removeItem(backoffKey);
    } catch (err) { /* 隐私模式下忽略缓存写入 */ }
  } catch (err) {
    if (cached && Number.isFinite(Number(cached.total))) {
      show(cached.total);
      return;
    }
    if (String(err && err.message || "").includes("403") || String(err && err.message || "").includes("429")) return;
    await new Promise((resolve) => setTimeout(resolve, 900));
    try {
      const total = await once();
      show(total);
      try {
        window.sessionStorage.setItem(cacheKey, JSON.stringify({ total, ts: Date.now() }));
      } catch (err2) { /* ignore */ }
    } catch (err2) {
      target.textContent = "—";
    }
  }
}

/* 访问量：加载 Busuanzi 脚本统计本站访问（UV）。脚本失败或 3.5 秒内没有结果保留占位“—”。 */
function loadVisitTotal(box) {
  const target = box.querySelector("#busuanzi_value_site_uv");
  if (!target) return;
  let settled = false;
  const finish = () => {
    if (settled) return;
    const text = String(target.textContent || "").trim();
    if (/^\d+$/.test(text) && Number(text) > 0) {
      settled = true;
      target.textContent = Number(text).toLocaleString("zh-CN");
    }
  };
  const script = document.createElement("script");
  script.async = true;
  script.src = "https://busuanzi.ibruce.info/busuanzi/2.3/busuanzi.pure.mini.js";
  script.onerror = () => {
    settled = true;
    target.textContent = "—";
  };
  script.onload = () => {
    const started = performance.now();
    const timer = window.setInterval(() => {
      finish();
      if (settled || performance.now() - started > 2800) {
        window.clearInterval(timer);
        if (!settled) {
          settled = true;
          target.textContent = "—";
        }
      }
    }, 200);
  };
  document.head.appendChild(script);
  window.setTimeout(() => {
    finish();
    if (!settled) {
      settled = true;
      target.textContent = "—";
    }
  }, 3500);
}

let paperRevealEnterObs = null;
let paperRevealLeaveObs = null;
let tocScrollLock = null;

function revealSectionItems(sectionId) {
  if (!articleEl || !sectionId) return;
  const sec = articleEl.querySelector(`#sec-${CSS && CSS.escape ? CSS.escape(sectionId) : sectionId}`);
  if (!sec) return;
  sec.querySelectorAll(".paper-reveal-item").forEach((el) => {
    el.style.setProperty("--reveal-delay", "0ms");
    el.classList.add("in");
  });
}

function releaseTocScrollLock() {
  if (!tocScrollLock) return;
  if (tocScrollLock.timer) clearTimeout(tocScrollLock.timer);
  tocScrollLock = null;
}

/* 往返显现动画：仿照 LivePhoto 原理页做法，只作用于章节内直系块，
   章节盒子本身不动，目录跳转精准无偏差，上下往返滑都有轻盈浮动。 */
function observePaperReveals() {
  if (!articleEl || prefersReducedMotion() || typeof IntersectionObserver === "undefined") return;
  if (paperRevealEnterObs) paperRevealEnterObs.disconnect();
  if (paperRevealLeaveObs) paperRevealLeaveObs.disconnect();
  const targets = Array.from(articleEl.querySelectorAll(".paper-section > *, .paper-end"));
  if (!targets.length) return;
  articleEl.classList.add("reveal-on");
  const vh = window.innerHeight || document.documentElement.clientHeight || 900;
  let initIdx = 0;
  targets.forEach((el) => {
    el.classList.add("paper-reveal-item");
    const rect = el.getBoundingClientRect();
    if (rect.top < vh * 0.94 && rect.bottom > 0) {
      el.style.setProperty("--reveal-delay", `${Math.min(initIdx, 5) * 45}ms`);
      el.classList.add("in");
      initIdx += 1;
    }
  });
  paperRevealEnterObs = new IntersectionObserver((entries) => {
    let batchIdx = 0;
    entries.forEach((entry) => {
      if (entry.isIntersecting && !entry.target.classList.contains("in")) {
        entry.target.style.setProperty("--reveal-delay", `${Math.min(batchIdx, 5) * 45}ms`);
        entry.target.classList.add("in");
        batchIdx += 1;
      }
    });
  }, { rootMargin: "0px 0px -6% 0px", threshold: 0.01 });
  paperRevealLeaveObs = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) return;
      if (tocScrollLock) {
        const targetSec = entry.target.closest(".paper-section");
        if (targetSec && targetSec.dataset.section === tocScrollLock.targetId) return;
      }
      entry.target.classList.remove("in");
      entry.target.style.setProperty("--reveal-delay", "0ms");
    });
  }, { threshold: 0, rootMargin: "12% 0px 12% 0px" });
  targets.forEach((el) => {
    paperRevealEnterObs.observe(el);
    paperRevealLeaveObs.observe(el);
  });
}

function renderToc() {
  const sections = Array.isArray(docData.sections) ? docData.sections : [];
  if (tocCount) tocCount.textContent = `${pad2(sections.length)} 节`;
  if (tocList) {
    tocList.scrollTop = 0;
    tocList.innerHTML =
      '<span class="toc-pill" id="toc-pill" aria-hidden="true"></span>' +
      sections
        .map(
          (section, index) => `
            <a class="toc-link" href="#sec-${escapeHtml(section.id)}" data-section="${escapeHtml(section.id)}">
              <span class="toc-num">${escapeHtml(section.number || pad2(index + 1))}</span>
              <span class="toc-title">${escapeHtml(section.title || "")}</span>
            </a>`
        )
        .join("");
  }
  tocLinks = tocList ? Array.from(tocList.querySelectorAll(".toc-link")) : [];
}

function updatePill(sectionId, instant = false) {
  const pill = tocList ? tocList.querySelector(".toc-pill") : null;
  if (!pill) return;
  const index = tocLinks.findIndex((link) => link.dataset.section === sectionId);
  if (index < 0 || !tocMetrics[index]) return;
  if (instant) pill.style.transition = "none";
  pill.style.height = `${tocMetrics[index].height}px`;
  pill.style.transform = `translate3d(0, ${tocMetrics[index].top}px, 0)`;
  if (instant) {
    void pill.offsetHeight;
    pill.style.transition = "";
  }
}

function setActiveSection(sectionId, instant = false) {
  if (!sectionId) return;
  if (!instant && sectionId === activeId) return;
  activeId = sectionId;
  tocLinks.forEach((link) => {
    const hit = link.dataset.section === sectionId;
    link.classList.toggle("active", hit);
    if (hit) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  });
  updatePill(sectionId, instant);
}

function refreshMetrics() {
  if (!docData || !articleEl) return;
  readStickyTopOffset();
  const y = window.scrollY || 0;
  const sections = Array.from(articleEl.querySelectorAll(".paper-section"));
  sectionTops = sections.map((el) => {
    const rect = el.getBoundingClientRect();
    return rect.top + y;
  });
  maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);

  if (tocList) {
    const listRect = tocList.getBoundingClientRect();
    tocMetrics = tocLinks.map((link) => {
      const rect = link.getBoundingClientRect();
      return {
        top: rect.top - listRect.top + tocList.scrollTop,
        height: rect.height
      };
    });
  }

  if (tocLinks[0]) {
    setActiveSection(activeId || tocLinks[0].dataset.section || "", true);
  }
  lastPercent = -1;
  applyScrollState();
}

function applyScrollState() {
  ticking = false;
  if (!docData) return;
  const y = window.scrollY || 0;

  const p = Math.min(1, Math.max(0, y / maxScroll));
  if (progressFill) progressFill.style.transform = `scaleX(${p.toFixed(4)})`;
  if (readFill) readFill.style.transform = `scaleX(${p.toFixed(4)})`;
  const percent = Math.round(p * 100);
  if (percent !== lastPercent) {
    lastPercent = percent;
    if (tocPercent) tocPercent.textContent = `${percent}%`;
  }

  if (tocScrollLock) {
    if (Math.abs(y - tocScrollLock.targetY) <= 4 || performance.now() >= tocScrollLock.until) {
      releaseTocScrollLock();
    } else {
      return;
    }
  }

  const probe = y + stickyTopOffset + 18;
  let active = tocLinks[0] ? tocLinks[0].dataset.section : "";
  for (let i = 0; i < sectionTops.length; i += 1) {
    if (sectionTops[i] <= probe) active = tocLinks[i] ? tocLinks[i].dataset.section : active;
    else break;
  }
  if (y >= maxScroll - 2 && tocLinks.length) {
    active = tocLinks[tocLinks.length - 1].dataset.section || active;
  }
  if (active) setActiveSection(active, false);
}

function onScroll() {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(applyScrollState);
}

function scheduleRefresh() {
  if (resizeRaf) cancelAnimationFrame(resizeRaf);
  resizeRaf = requestAnimationFrame(() => {
    resizeRaf = 0;
    refreshMetrics();
  });
}

function setDrawer(open, restoreFocus = false) {
  if (!mobileQuery.matches) open = false;
  if (open && !docData) open = false;
  drawerOpen = open;
  if (tocWrap) {
    tocWrap.classList.toggle("is-open", open);
    tocWrap.inert = !open;
    tocWrap.setAttribute("aria-hidden", open ? "false" : "true");
  }
  if (tocScrim) {
    tocScrim.classList.toggle("is-open", open);
    tocScrim.setAttribute("aria-hidden", open ? "false" : "true");
  }
  if (tocToggle) tocToggle.setAttribute("aria-expanded", open ? "true" : "false");
  body.classList.toggle("toc-open", open);
  if (!open && restoreFocus && tocToggle && !tocToggle.disabled) {
    tocToggle.focus({ preventScroll: true });
  }
}

function syncDrawerMode() {
  if (mobileQuery.matches) {
    setDrawer(false);
    return;
  }
  drawerOpen = false;
  if (tocWrap) {
    tocWrap.classList.remove("is-open");
    tocWrap.inert = false;
    tocWrap.setAttribute("aria-hidden", "false");
  }
  if (tocScrim) {
    tocScrim.classList.remove("is-open");
    tocScrim.setAttribute("aria-hidden", "true");
  }
  if (tocToggle) tocToggle.setAttribute("aria-expanded", "false");
  body.classList.remove("toc-open");
}

function scrollToSection(sectionId, smooth = true) {
  refreshMetrics();
  const index = tocLinks.findIndex((item) => item.dataset.section === sectionId);
  if (index < 0) return;
  const targetY = Math.min(maxScroll, Math.max(0, Math.round(sectionTops[index] - stickyTopOffset)));
  const useSmooth = smooth && !prefersReducedMotion();
  releaseTocScrollLock();
  revealSectionItems(sectionId);
  setActiveSection(sectionId, false);
  if (useSmooth) {
    const timer = window.setTimeout(() => {
      releaseTocScrollLock();
    }, 750);
    tocScrollLock = { targetId: sectionId, targetY, until: performance.now() + 750, timer };
  }
  window.scrollTo({ top: targetY, behavior: useSmooth ? "smooth" : "auto" });
}

function bindEvents() {
  if (eventsBound) return;
  eventsBound = true;

  if (tocToggle) {
    tocToggle.addEventListener("click", () => {
      if (!docData || tocToggle.disabled) return;
      setDrawer(!drawerOpen);
    });
  }
  if (tocScrim) {
    tocScrim.addEventListener("click", () => setDrawer(false, true));
  }
  if (tocList) {
    tocList.addEventListener("click", (event) => {
      const link = event.target && event.target.closest ? event.target.closest(".toc-link") : null;
      if (!link) return;
      event.preventDefault();
      const sectionId = link.dataset.section || "";
      if (!sectionId) return;
      if (mobileQuery.matches) setDrawer(false);
      scrollToSection(sectionId, true);
      try {
        window.history.replaceState(null, "", `#sec-${sectionId}`);
      } catch {
        // 非法 hash 时忽略
      }
    });
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("scrollend", () => releaseTocScrollLock(), { passive: true });
  window.addEventListener("wheel", releaseTocScrollLock, { passive: true });
  window.addEventListener("touchstart", releaseTocScrollLock, { passive: true });
  window.addEventListener("pointerdown", (event) => {
    if (event.target && event.target.closest && event.target.closest("#toc-list")) return;
    releaseTocScrollLock();
  }, { passive: true });
  window.addEventListener("resize", scheduleRefresh, { passive: true });
  window.addEventListener("orientationchange", scheduleRefresh, { passive: true });
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && drawerOpen) setDrawer(false, true);
    if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(event.key)) {
      releaseTocScrollLock();
    }
  });
  mobileQuery.addEventListener("change", () => {
    syncDrawerMode();
    scheduleRefresh();
  });
}

function renderError(message) {
  if (shell) shell.classList.add("is-error");
  if (articleEl) {
    articleEl.className = "paper-article";
    articleEl.removeAttribute("aria-busy");
    articleEl.innerHTML = `
      <div class="paper-error">
        <h1 class="paper-error-title">这篇内容没有打开</h1>
        <p class="paper-error-text">${escapeHtml(message || "文章数据读取失败，请返回文库重新选择。")}</p>
        <div class="paper-error-actions">
          <button type="button" class="btn-paper btn-paper-primary" id="paper-retry">重新读取</button>
          <a class="btn-paper" href="./papers.html">← 返回书架</a>
          <a class="btn-paper" href="./index.html">回到主页</a>
        </div>
      </div>`;
  }
  if (tocWrap) {
    tocWrap.hidden = true;
    tocWrap.classList.remove("is-open");
  }
  if (tocScrim) tocScrim.classList.remove("is-open");
  if (tocToggle) {
    tocToggle.hidden = true;
    tocToggle.disabled = true;
    tocToggle.setAttribute("aria-expanded", "false");
  }
  body.classList.remove("toc-open");
}

function resetLoadingUi() {
  if (shell) shell.classList.remove("is-error");
  tocLinks = [];
  tocMetrics = [];
  sectionTops = [];
  activeId = "";
  lastPercent = -1;
  maxScroll = 1;
  if (tocList) tocList.innerHTML = "";
  if (tocCount) tocCount.textContent = "00 节";
  if (tocPercent) tocPercent.textContent = "0%";
  if (progressFill) progressFill.style.transform = "scaleX(0)";
  if (readFill) readFill.style.transform = "scaleX(0)";
  if (heroBand) heroBand.innerHTML = "";
  if (tocWrap) {
    tocWrap.hidden = false;
    tocWrap.classList.remove("is-open");
  }
  if (tocToggle) {
    tocToggle.hidden = false;
    tocToggle.disabled = true;
    tocToggle.setAttribute("aria-expanded", "false");
  }
  if (articleEl) {
    articleEl.className = "paper-article is-loading";
    articleEl.setAttribute("aria-busy", "true");
    articleEl.innerHTML = PAPER_SKELETON;
  }
  syncDrawerMode();
}

const LOAD_TIMEOUT_MS = 12000;
let loadSeq = 0;

function setPaperState(value) {
  window.__paperState = value;
  root.dataset.paperState = value;
}

async function loadPaper() {
  const seq = ++loadSeq;
  setPaperState("loading");
  resetLoadingUi();

  try {
    const indexRes = await fetchWithTimeout("./data/papers.json", { cache: "no-cache" }, LOAD_TIMEOUT_MS);
    if (!indexRes.ok) throw new Error("文库索引读取失败");
    const indexData = await indexRes.json();
    const papers = Array.isArray(indexData.papers) ? indexData.papers : [];
    const foundIndex = papers.findIndex((item) => item.slug === slug);
    if (foundIndex < 0) throw new Error(`文库中没有找到 slug 为「${slug}」的文章。`);
    meta = { ...papers[foundIndex], index: foundIndex };
    prevPaper = foundIndex > 0 ? papers[foundIndex - 1] : null;
    nextPaper = foundIndex < papers.length - 1 ? papers[foundIndex + 1] : null;

    const contentRes = await fetchWithTimeout(`./${meta.contentFile}`, { cache: "no-cache" }, LOAD_TIMEOUT_MS);
    if (!contentRes.ok) throw new Error("文章正文读取失败");
    docData = await contentRes.json();
    if (seq !== loadSeq) return;

    docData.slug = docData.slug || meta.slug;
    docData.category = docData.category || meta.category;
    docData.date = docData.date || meta.date;
    docData.readMinutes = docData.readMinutes || meta.readMinutes;

    document.title = `${docData.title || meta.title} · 文库`;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute("content", docData.summary || meta.summary || "");

    renderArticle();
    renderToc();
    if (tocToggle) tocToggle.disabled = false;
    bindEvents();
    syncDrawerMode();
    refreshMetrics();

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(refreshMetrics).catch(() => {});
    }
    window.setTimeout(refreshMetrics, 320);

    if (window.location.hash) {
      const id = window.location.hash.replace(/^#sec-/, "");
      const index = tocLinks.findIndex((link) => link.dataset.section === id);
      if (index >= 0) {
        const targetY = Math.max(0, sectionTops[index] - readStickyTopOffset());
        window.scrollTo({ top: targetY, behavior: "auto" });
        applyScrollState();
      }
    }
    setPaperState("ready");
  } catch (err) {
    if (seq !== loadSeq) return;
    const timedOut = err && (err.name === "AbortError" || err.name === "TimeoutError");
    const rawMessage = err && err.message ? String(err.message) : "";
    const networkDown = /Failed to fetch|NetworkError|Load failed/i.test(rawMessage);
    const message = timedOut
      ? "读取超时了，网络卡住或者文件没回应。检查网络后点「重新读取」。"
      : networkDown
        ? "网络断开，或者文章文件暂时读不到。检查网络后再点一次「重新读取」。"
        : (rawMessage || "文章数据读取失败");
    renderError(message);
    setPaperState("error");
  }
}

if (articleEl) {
  articleEl.addEventListener("click", (event) => {
    const btn = event.target && event.target.closest ? event.target.closest("#paper-retry") : null;
    if (!btn) return;
    loadPaper();
  });
}

loadPaper();