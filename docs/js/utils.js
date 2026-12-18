import { EVENTS_LIMIT, EVENT_FOLD_WINDOW_MS, MAX_EVENTS_PER_REPO } from "./state.js";
/* 隐私模式 / 内置浏览器下 storage 可能直接抛错，统一安全读写 */
export function safeStorageGet(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeStorageSet(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // 忽略存储失败
  }
}

export function safeSessionGet(key) {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeSessionSet(key, value) {
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // 忽略存储失败
  }
}

export async function fetchWithTimeout(url, options = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const external = options && options.signal;
  let onAbort = null;
  if (external) {
    if (external.aborted) {
      controller.abort(external.reason);
    } else {
      onAbort = () => controller.abort(external.reason);
      external.addEventListener("abort", onAbort, { once: true });
    }
  }
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const opts = Object.assign({}, options);
    delete opts.signal;
    return await fetch(url, Object.assign(opts, { signal: controller.signal }));
  } finally {
    clearTimeout(timer);
    if (external && onAbort) external.removeEventListener("abort", onAbort);
  }
}

export const REPO_CATEGORY_OVERRIDES = {
  "watch-echo": "AI 与效率",
  "afterglow": "摄影与工具",
  "livephoto": "摄影与工具",
  "ai-workflow": "教程笔记"
};

export const CATEGORY_RULES = [
  { name: "AI 与效率", topics: ["ai", "ai-workflow", "agent", "agents", "llm", "prompt", "prompt-engineering", "claude-code", "codex", "antigravity", "watch-echo"] },
  { name: "教程笔记", topics: ["knowledge-base", "wiki", "guide", "guides", "tutorial", "tutorials", "notes", "note", "docs", "learning", "awesome", "教程", "笔记"] },
  { name: "摄影与工具", topics: ["photography", "photo", "camera", "weather-app", "live-photo", "livephoto", "sunset", "sunrise"] }
];

export const COMMIT_PREFIX_RE = /^(?:feat|fix|docs|chore|style|refactor|perf|test|build|ci|revert)(?:\([^)]*\))?!?:\s*/i;
/* 过滤规则里的内部词用转义写法保存，避免明文留在仓库里 */
export const PRIVATE_TITLE_RE = /(?:隐私|泄露|\u5907\u4efd\u4f4d\u7f6e|改写历史|遗留问题|取证脚本|第\s*\d+\s*回合|版块[一二三四五六\d]+|收官|丝滑化|脱敏|\u9e1f\u5e93|\u0073\u0070\u0061\u0064\u0065)/i;
export const CLEAN_EVENT_TITLE = "优化页面细节与代码维护";
export const EVENT_EN_MAP = {
  "initial release": "发布初始版本",
  "initial commit": "创建初始提交",
  "first commit": "创建初始提交",
  "update readme": "更新项目说明",
  "update readme.md": "更新项目说明",
  "add readme": "补充项目说明",
  "sync profile repositories": "同步个人简介仓库列表"
};
export const EVENT_EN_PREFIX = [
  [/^redesign layout\b/, "重做页面布局、动效与摄影集"],
  [/^add live activity timeline\b/, "新增动态时间线与频道卡片并优化体验"],
  [/^polish topbar scroll motion\b/, "优化顶栏滚动与微交互"],
  [/^align scrolled topbar width\b/, "调整滚动顶栏宽度与卡片对齐"],
  [/^add smooth scroll shrink animation\b/, "为顶栏加入滚动收缩动画"],
  [/^rewrite 3d starfield\b/, "重写星空渲染、天空色调与品牌标识"],
  [/^interactive timeline, settings drawer\b/, "新增交互时间线、设置抽屉、收藏与导出"],
  [/^show real city names on map pick\b/, "优化地图城市名称、影像接缝与防抖"],
  [/^offload globe compute\b/, "将地球计算移至 Web Worker 并优化夜间瓦片"],
  [/^correct raymarch geometry\b/, "修正光线步进几何、降水边界与界面细节"],
  [/^improve weather data accuracy\b/, "提升气象数据精度、星空预渲染与 AQI 分级"],
  [/^import\b/, "导入项目初始文件"],
  [/^update readme\b/, "更新项目说明"],
  [/^add readme\b/, "补充项目说明"]
];

export function cleanEventTitle(raw) {
  let text = String(raw || "").replace(/\s+/g, " ").trim();
  if (!text) return "";
  let prev = "";
  while (prev !== text) {
    prev = text;
    text = text.replace(COMMIT_PREFIX_RE, "").trim();
  }
  if (PRIVATE_TITLE_RE.test(text)) return CLEAN_EVENT_TITLE;
  const lower = text.toLowerCase();
  if (EVENT_EN_MAP[lower]) return EVENT_EN_MAP[lower];
  for (const [re, zh] of EVENT_EN_PREFIX) {
    if (re.test(lower)) return zh;
  }
  if (!/[\u3400-\u9fff]/.test(text)) {
    if (/^(update|bump)\b/.test(lower)) return "更新项目内容";
    if (/^(add|create|introduce)\b/.test(lower)) return "补充项目功能";
    if (/^(fix|resolve|correct)\b/.test(lower)) return "修复项目问题";
    if (/^(remove|delete|drop|clean)\b/.test(lower)) return "清理冗余内容";
    if (/^(rewrite|redesign)\b/.test(lower)) return "重写项目功能";
    if (/^(improve|optimize|polish|refine|tune)\b/.test(lower)) return "优化使用体验";
    return "更新项目内容";
  }
  return text;
}

export function eventTimeValue(ev) {
  const v = Date.parse((ev && ev.time) || "");
  return Number.isNaN(v) ? 0 : v;
}

/* 跨仓库均衡：单仓限流、相近推送折叠、清洗后的同名项去重 */
export function curateEvents(items, limit = EVENTS_LIMIT) {
  const cleaned = (Array.isArray(items) ? items : [])
    .filter((ev) => ev && typeof ev === "object")
    .map((ev) => Object.assign({}, ev, {
      repo: String(ev.repo || "").split("/").pop(),
      title: cleanEventTitle(ev.title || "")
    }))
    .filter((ev) => ev.repo);
  const sorted = cleaned.sort((a, b) => eventTimeValue(b) - eventTimeValue(a));
  const seenUrl = new Set();
  const seenTitle = new Set();
  const repoCounts = new Map();
  const lastByRepoType = new Map();
  const selected = [];

  for (const ev of sorted) {
    const urlKey = ev.url || `${ev.repo}|${ev.time}|${ev.title}`;
    if (seenUrl.has(urlKey)) continue;
    const foldKey = `${ev.repo}|${ev.title}`;
    if (seenTitle.has(foldKey)) continue;
    const repoCount = repoCounts.get(ev.repo) || 0;
    if (repoCount >= MAX_EVENTS_PER_REPO) continue;
    const typeKey = `${ev.repo}|${ev.type || "push"}`;
    const last = lastByRepoType.get(typeKey);
    const timeValue = eventTimeValue(ev);
    if (last && timeValue && last.time && Math.abs(last.time - timeValue) <= EVENT_FOLD_WINDOW_MS) {
      last.item._fold = (last.item._fold || 1) + 1;
      last.time = Math.min(last.time, timeValue);
      seenUrl.add(urlKey);
      continue;
    }
    const copy = Object.assign({}, ev, { _fold: 1 });
    selected.push(copy);
    lastByRepoType.set(typeKey, { item: copy, time: timeValue });
    seenUrl.add(urlKey);
    seenTitle.add(foldKey);
    repoCounts.set(ev.repo, repoCount + 1);
  }

  return selected.map((ev) => {
    const fold = ev._fold || 1;
    const out = Object.assign({}, ev);
    delete out._fold;
    if (fold > 1 && !/次提交/.test(out.detail || "")) {
      out.detail = [out.detail, `${fold} 次更新`].filter(Boolean).join(" · ");
    }
    return out;
  }).slice(0, limit);
}

export let toastTimer = null;
export function showToast(msg) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2000);
}

export const tooltipEl = document.getElementById("chart-tooltip");
export function showTooltip(text, x, y) {
  tooltipEl.textContent = text;
  const clampedX = Math.max(84, Math.min(window.innerWidth - 84, x));
  tooltipEl.style.left = `${clampedX}px`;
  tooltipEl.style.top = `${y}px`;
  tooltipEl.classList.add("show");
}
export function hideTooltip() {
  tooltipEl.classList.remove("show");
}

export function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/* 统一本地时间格式化：带时分的 ISO 自动转本地 YYYY-MM-DD HH:mm */
export function formatLocalDateTime(isoStr) {
  if (!isoStr) return "";
  const raw = String(isoStr).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw.slice(0, 16).replace("T", " ");
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatRepoSize(kb) {
  const n = Number(kb) || 0;
  if (n >= 1024) return `${(n / 1024).toFixed(1)} MB`;
  return `${n} KB`;
}

export function classifyRepo(r) {
  const name = String((r && r.name) || "").trim();
  if (REPO_CATEGORY_OVERRIDES[name]) return REPO_CATEGORY_OVERRIDES[name];
  const topics = new Set((r.topics || []).map((t) => t.toLowerCase()));
  const text = `${name} ${r.description || ""}`.toLowerCase();
  for (const rule of CATEGORY_RULES) {
    if (rule.topics.some((t) => topics.has(t))) return rule.name;
  }
  for (const rule of CATEGORY_RULES) {
    if (rule.topics.some((kw) => text.includes(kw))) return rule.name;
  }
  return "AI 与效率";
}

export function trimEndPeriod(value) {
  return String(value || "").replace(/\s+/g, " ").trim().replace(/[。.\s]+$/g, "");
}

export function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function pad2(n) {
  return String(n).padStart(2, "0");
}

export function relativeTime(iso) {
  const t = new Date(iso).getTime();
  if (!t || Number.isNaN(t)) return "";
  const diff = Date.now() - t;
  if (diff < 45000) return "刚刚";
  const min = Math.floor(diff / 60000);
  if (min < 60) return `${Math.max(1, min)} 分钟前`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} 小时前`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day} 天前`;
  if (day < 30) return `${Math.floor(day / 7)} 周前`;
  const mo = Math.floor(day / 30);
  if (mo < 12) return `${mo} 个月前`;
  return `${Math.floor(mo / 12)} 年前`;
}

export const fineHover = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
export const coarsePointer = window.matchMedia("(hover: none), (pointer: coarse)").matches;

export function bindSpotlight(scope = document) {
  if (!fineHover || coarsePointer) return;
  scope.querySelectorAll(".card").forEach((card) => {
    if (card.dataset.spotBound) return;
    card.dataset.spotBound = "1";
    let raf = 0;
    let latest = null;
    const paint = () => {
      raf = 0;
      if (!latest) return;
      const rect = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${latest.clientX - rect.left}px`);
      card.style.setProperty("--my", `${latest.clientY - rect.top}px`);
      latest = null;
    };
    card.addEventListener("pointermove", (e) => {
      if (e.pointerType && e.pointerType !== "mouse") return;
      latest = e;
      if (!raf) raf = requestAnimationFrame(paint);
    }, { passive: true });
  });
}

/* 通用液态玻璃分段控制器：点击直达 + 长按/拖滑放大预览 + 移出回弹 */

export function animateNumber(el, target) {
  if (!el) return;
  const end = Number(target) || 0;
  if (prefersReducedMotion()) {
    el.textContent = String(end);
    return;
  }
  const from = Number(String(el.textContent).replace(/[^\d.-]/g, "")) || 0;
  if (from === end) {
    el.textContent = String(end);
    return;
  }
  if (el._numRaf) cancelAnimationFrame(el._numRaf);
  const start = performance.now();
  const dur = 580;
  const tick = (now) => {
    const t = Math.min(1, (now - start) / dur);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = String(Math.round(from + (end - from) * eased));
    if (t < 1) {
      el._numRaf = requestAnimationFrame(tick);
    } else {
      el.textContent = String(end);
      el._numRaf = null;
    }
  };
  el._numRaf = requestAnimationFrame(tick);
}

/* 图片预加载 LRU：缩略图与灯箱高清图共用同一套去重与淘汰逻辑 */
export function createImagePreloadCache(maxEntries = 10) {
  const limit = Math.max(1, Number(maxEntries) || 10);
  const cache = new Map();

  const release = (img) => {
    if (!img) return;
    img.onload = null;
    img.onerror = null;
    img.removeAttribute("src");
    img.removeAttribute("srcset");
  };

  const clear = () => {
    cache.forEach((entry) => {
      if (!entry.settled) {
        entry.settled = true;
        entry.resolve(false);
      }
      release(entry.img);
    });
    cache.clear();
  };

  const preload = (src) => {
    const url = String(src || "").trim();
    if (!url) return Promise.resolve(false);
    const existing = cache.get(url);
    if (existing) {
      cache.delete(url);
      cache.set(url, existing);
      return existing.promise;
    }
    let resolvePromise;
    const promise = new Promise((resolve) => { resolvePromise = resolve; });
    const img = new Image();
    const entry = { img, ready: false, settled: false, promise, resolve: resolvePromise, decoding: false };
    cache.set(url, entry);
    const settle = (ok) => {
      if (entry.settled) return;
      const good = Boolean(ok && img.naturalWidth > 0);
      entry.settled = true;
      entry.ready = good;
      if (!good && cache.get(url) === entry) cache.delete(url);
      entry.resolve(good);
    };
    const afterDecode = () => {
      if (entry.decoding || entry.settled) return;
      entry.decoding = true;
      if (!img.naturalWidth) {
        settle(false);
        return;
      }
      if (typeof img.decode === "function") {
        img.decode().then(() => settle(true)).catch(() => settle(true));
      } else {
        settle(true);
      }
    };
    img.decoding = "async";
    img.onload = afterDecode;
    img.onerror = () => settle(false);
    img.src = url;
    if (img.complete && img.naturalWidth > 0) afterDecode();
    while (cache.size > limit) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey === url) break;
      const old = cache.get(oldestKey);
      cache.delete(oldestKey);
      if (!old.settled) {
        old.settled = true;
        old.resolve(false);
      }
      release(old.img);
    }
    return promise;
  };

  const isReady = (url) => {
    const entry = cache.get(String(url || "").trim());
    return Boolean(entry && entry.ready && entry.settled && entry.img.complete && entry.img.naturalWidth > 0);
  };

  return { preload, isReady, clear, release };
}
