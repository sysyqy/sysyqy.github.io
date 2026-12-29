import { readableLangColor, renderNow } from "./activity.js";
import { animateNumber, bindSpotlight, classifyRepo, escapeHtml, fetchWithTimeout, formatLocalDateTime, formatRepoSize, prefersReducedMotion, safeSessionGet, safeSessionSet, safeStorageGet, safeStorageSet, showToast } from "./utils.js";
import { CACHE_KEY, CACHE_TTL_MS, COLLAPSE_LIMIT, DEFAULT_CONTENT, EXCLUDE_REPOS, FEATURED_REPOS, GITHUB_REPOS_API, GITHUB_USER, REPOS_CACHE_KEY, REPOS_CACHE_TTL_MS, REPO_PREVIEWS, emitAppEvent, state } from "./state.js";
import { measureSections } from "./topbar.js";
import { createLiquidHighlighter } from "./liquid.js";
export const GITHUB_MARK_SOLID_16 = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"/></svg>';

export const SOCIAL_LOGOS = {
  youtube: '<svg viewBox="0 0 28 20" fill="none" aria-hidden="true"><rect x="0.5" y="0.5" width="27" height="19" rx="5" fill="#FF0033"/><path d="M11.4 6.2 19.2 10l-7.8 3.8V6.2z" fill="#ffffff"/></svg>',
  bilibili: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M6 5h12a3.5 3.5 0 0 1 3.5 3.5v5.8a3.5 3.5 0 0 1-3.5 3.5H6a3.5 3.5 0 0 1-3.5-3.5V8.5A3.5 3.5 0 0 1 6 5Zm2.9 3.6a1.3 1.3 0 0 1 1.3 1.3v2.2a1.3 1.3 0 1 1-2.6 0V9.9a1.3 1.3 0 0 1 1.3-1.3Zm6.2 0a1.3 1.3 0 0 1 1.3 1.3v2.2a1.3 1.3 0 1 1-2.6 0V9.9a1.3 1.3 0 0 1 1.3-1.3Z"/><path d="M7.3 3.2 9.6 5M16.7 3.2 14.4 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  xiaohongshu: '<svg viewBox="0 0 52 22" fill="none" aria-hidden="true"><text x="26" y="15.2" text-anchor="middle" font-size="11.2" font-weight="800" letter-spacing="0.2" font-family="PingFang SC, Hiragino Sans GB, Microsoft YaHei, Noto Sans SC, sans-serif" fill="#ffffff">小红书</text></svg>',
  douyin: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M16.6 3c.45 2.15 1.8 3.5 3.9 3.8v2.85a7.3 7.3 0 0 1-3.9-1.25v6.1a5.95 5.95 0 1 1-5.95-5.95c.35 0 .68.03 1 .09v3.05a2.95 2.95 0 1 0 2 2.81V3h2.95z" fill="currentColor" opacity="0.5" transform="translate(-0.85 -0.45)"/><path d="M16.6 3c.45 2.15 1.8 3.5 3.9 3.8v2.85a7.3 7.3 0 0 1-3.9-1.25v6.1a5.95 5.95 0 1 1-5.95-5.95c.35 0 .68.03 1 .09v3.05a2.95 2.95 0 1 0 2 2.81V3h2.95z" fill="currentColor" opacity="0.78" transform="translate(0.85 0.45)"/><path d="M16.6 3c.45 2.15 1.8 3.5 3.9 3.8v2.85a7.3 7.3 0 0 1-3.9-1.25v6.1a5.95 5.95 0 1 1-5.95-5.95c.35 0 .68.03 1 .09v3.05a2.95 2.95 0 1 0 2 2.81V3h2.95z" fill="currentColor"/></svg>'
};

export const SOCIAL_WATERMARKS = {
  youtube: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M21.6 7.2a2.7 2.7 0 0 0-1.9-1.9C18 4.8 12 4.8 12 4.8s-6 0-7.7.5A2.7 2.7 0 0 0 2.4 7.2 28.4 28.4 0 0 0 2 12a28.4 28.4 0 0 0 .4 4.8 2.7 2.7 0 0 0 1.9 1.9c1.7.5 7.7.5 7.7.5s6 0 7.7-.5a2.7 2.7 0 0 0 1.9-1.9A28.4 28.4 0 0 0 22 12a28.4 28.4 0 0 0-.4-4.8zM10 8.7v6.6l5.7-3.3L10 8.7z"/></svg>',
  bilibili: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M6 5h12a3.5 3.5 0 0 1 3.5 3.5v5.8a3.5 3.5 0 0 1-3.5 3.5H6a3.5 3.5 0 0 1-3.5-3.5V8.5A3.5 3.5 0 0 1 6 5Zm2.9 3.6a1.3 1.3 0 0 1 1.3 1.3v2.2a1.3 1.3 0 1 1-2.6 0V9.9a1.3 1.3 0 0 1 1.3-1.3Zm6.2 0a1.3 1.3 0 0 1 1.3 1.3v2.2a1.3 1.3 0 1 1-2.6 0V9.9a1.3 1.3 0 0 1 1.3-1.3Z"/></svg>',
  xiaohongshu: '<svg viewBox="0 0 96 96" fill="none" aria-hidden="true"><rect x="7" y="31" width="82" height="34" rx="10" stroke="currentColor" stroke-width="3"/><text x="48" y="55.2" text-anchor="middle" font-size="17" font-weight="800" letter-spacing="1.4" font-family="PingFang SC, Hiragino Sans GB, Microsoft YaHei, Noto Sans SC, sans-serif" fill="currentColor">小红书</text></svg>',
  douyin: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16.6 3c.45 2.15 1.8 3.5 3.9 3.8v2.85a7.3 7.3 0 0 1-3.9-1.25v6.1a5.95 5.95 0 1 1-5.95-5.95c.35 0 .68.03 1 .09v3.05a2.95 2.95 0 1 0 2 2.81V3h2.95z"/></svg>'
};

export const SOCIAL_AVATARS = {
  youtube: { src: "avatars/youtube.webp?v=20261217r", fallback: "assets/avatar.png" },
  bilibili: { src: "avatars/bilibili.webp?v=20261217r", fallback: "assets/avatar.png" },
  xiaohongshu: { src: "assets/avatar.png", fallback: "assets/avatar.png" },
  douyin: { src: "avatars/douyin.webp?v=20261217r", fallback: "assets/avatar.png" }
};

export const SOCIAL_NAMES = {
  youtube: "YouTube",
  bilibili: "哔哩哔哩",
  xiaohongshu: "小红书",
  douyin: "抖音"
};

const SOCIAL_METRIC_FIELDS = {
  youtube: [["followers", "订阅数"], ["videos", "视频数"], ["plays", "总播放量"]],
  bilibili: [["followers", "粉丝"], ["likes", "获赞"], ["videos", "视频"]],
  xiaohongshu: [["followers", "粉丝"], ["likes", "获赞"], ["notes", "笔记"]],
  douyin: [["followers", "粉丝"], ["likes", "获赞"], ["works", "作品"]]
};

function formatCompactNumber(value) {
  if (!Number.isFinite(value) || value <= 0) return "";
  if (value >= 100000000) {
    const n = value / 100000000;
    return `${n >= 10 ? Math.round(n) : n.toFixed(1).replace(/\.0$/, "")}亿`;
  }
  if (value >= 10000) {
    const n = value / 10000;
    return `${n >= 100 ? Math.round(n) : n.toFixed(1).replace(/\.0$/, "")}万`;
  }
  return value.toLocaleString("en-US");
}

function mergeChannelStats(fallback, live) {
  const base = fallback && typeof fallback === "object" ? fallback : {};
  const current = live && typeof live === "object" ? live : {};
  const merged = {};
  new Set([...Object.keys(base), ...Object.keys(current)]).forEach((brand) => {
    merged[brand] = Object.assign({}, base[brand] || {}, current[brand] || {});
  });
  return merged;
}

function buildSocialMetrics(brand, stats) {
  const fields = SOCIAL_METRIC_FIELDS[brand];
  if (!fields) return "";
  const data = stats && typeof stats === "object" ? stats : {};
  const hasAnyValue = fields.some(([key]) => Number(data[key]) > 0);
  if (data.status === "partial" || (data.status === "stale" && !hasAnyValue)) {
    const text = data.status === "stale" ? "暂不可获取" : "暂无公开数据";
    return `<span class="social-metrics social-metrics-empty" aria-label="公开频道数据"><span class="social-metric-note">${text}</span></span>`;
  }
  const items = fields.map(([key, label]) => {
    const raw = Number(data[key]);
    const hasValue = Number.isFinite(raw) && raw > 0;
    const value = hasValue ? formatCompactNumber(raw) : "—";
    const title = hasValue ? `${label} ${value}` : `${label} 暂无公开数据`;
    return `<span class="social-metric${hasValue ? "" : " is-empty"}" title="${escapeHtml(title)}"><span class="social-metric-label">${escapeHtml(label)}</span><span class="social-metric-value${hasValue ? " num" : ""}">${escapeHtml(value)}</span></span>`;
  });
  return `<span class="social-metrics" aria-label="公开频道数据">${items.join("")}</span>`;
}

/* 我的频道：模拟平台主页头卡 + 真 Logo 与头像 */
export function renderSocial() {
  const c = state.content || DEFAULT_CONTENT;
  const list = Array.isArray(c.socials) && c.socials.length > 0 ? c.socials : DEFAULT_CONTENT.socials;
  const grid = document.getElementById("social-grid");
  if (!grid) return;
  const statsByBrand = mergeChannelStats(c.channels, state.channels);
  const sig = JSON.stringify([list, statsByBrand]);
  if (state.renderSigs.social === sig) return;
  state.renderSigs.social = sig;

  grid.innerHTML = list.map((s) => {
    const brand = String(s.brand || "link");
    const logo = SOCIAL_LOGOS[brand] || SOCIAL_LOGOS.youtube;
    const watermark = SOCIAL_WATERMARKS[brand] || SOCIAL_WATERMARKS.youtube;
    const name = s.name || SOCIAL_NAMES[brand] || brand;
    const handle = String(s.handle || "sysyqy").replace(/^@/, "");
    const url = s.url || "#";
    const desc = String(s.desc || "").replace(/\s+/g, " ").trim();
    const avatar = SOCIAL_AVATARS[brand] || SOCIAL_AVATARS.douyin;
    // 小红书直接用三字徽章作为主标识，避免平台名重复出现
    const nameHtml = brand === "xiaohongshu" ? "" : `<span class="social-name">${escapeHtml(name)}</span>`;
    return `
      <a class="card card-interactive social-card" data-brand="${escapeHtml(brand)}" href="${escapeHtml(url)}" target="_blank" rel="noopener" aria-label="${escapeHtml(name)} · @${escapeHtml(handle)}">
        <span class="social-cover" aria-hidden="true">
          <span class="social-cover-mark">${watermark}</span>
        </span>
        <span class="social-arrow" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17L17 7M9 7h8v8"/></svg>
        </span>
        <span class="social-body">
          <span class="social-identity">
            <span class="social-avatar-frame">
              <img class="social-avatar" src="${escapeHtml(avatar.src)}" data-fallback="${escapeHtml(avatar.fallback)}" alt="${escapeHtml(name)} 头像" width="60" height="60" loading="lazy" decoding="async" />
            </span>
            <span class="social-id">
              <span class="social-name-row">
                ${nameHtml}
                <span class="social-logo" data-logo="${escapeHtml(brand)}" aria-hidden="true">${logo}</span>
              </span>
              <span class="social-handle">@${escapeHtml(handle)}</span>
            </span>
          </span>
          <span class="social-desc">${escapeHtml(desc)}</span>
          ${buildSocialMetrics(brand, statsByBrand[brand])}
        </span>
      </a>
    `;
  }).join("");

  grid.querySelectorAll(".social-avatar").forEach((img) => {
    img.addEventListener("error", () => {
      const fallback = img.dataset.fallback || "";
      if (!fallback || img.dataset.fallbackApplied === "1" || img.getAttribute("src") === fallback) return;
      img.dataset.fallbackApplied = "1";
      img.src = fallback;
    });
  });

  bindSpotlight(grid);
  emitAppEvent("reveals:refresh");
}

export function normalizeHomepageUrl(raw) {
  const text = String(raw || "").trim();
  if (!text) return "";
  if (/^https?:\/\//i.test(text)) return text;
  if (text.startsWith("//")) return `https:${text}`;
  return `https://${text}`;
}

const PREVIEW_VERSION = "20261227f";
const PREVIEWS_CACHE_KEY = "sysyqy-previews-v1";
const LIVE_REFRESH_MIN_MS = 60 * 1000;
const decodedPreviewUrls = new Set();
const DEFAULT_DARK_PREVIEWS = { recframe: "assets/previews/recframe-dark.webp" };
const DEFAULT_DARK_TONE_REPOS = new Set(["afterglow", "watch-echo"]);
let repoPreviewsDark = Object.assign({}, DEFAULT_DARK_PREVIEWS);
let darkToneRepos = new Set(DEFAULT_DARK_TONE_REPOS);

function isDarkThemeNow() {
  return document.documentElement.getAttribute("data-theme") === "dark";
}

function getPreviewTone(repoName, hasDarkAsset) {
  if (hasDarkAsset && isDarkThemeNow()) return "dark";
  return darkToneRepos.has(String(repoName || "")) ? "dark" : "light";
}

function isSafePreviewPath(value) {
  return typeof value === "string" && /^assets\/previews\/[A-Za-z0-9._-]+$/.test(value);
}

function readPreviewsCache() {
  const raw = safeStorageGet(PREVIEWS_CACHE_KEY);
  if (!raw) return;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.previews || typeof parsed.previews !== "object") return;
    const clean = {};
    Object.keys(parsed.previews).forEach((name) => {
      const value = parsed.previews[name];
      if (isSafePreviewPath(value)) clean[name] = value;
    });
    if (Object.keys(clean).length) state.repoPreviews = clean;
    if (parsed.previewsDark && typeof parsed.previewsDark === "object") {
      const cleanDark = Object.assign({}, DEFAULT_DARK_PREVIEWS);
      Object.keys(parsed.previewsDark).forEach((name) => {
        const value = parsed.previewsDark[name];
        if (isSafePreviewPath(value)) cleanDark[name] = value;
      });
      repoPreviewsDark = cleanDark;
    }
    if (Array.isArray(parsed.darkToneRepos)) {
      darkToneRepos = new Set(parsed.darkToneRepos.filter((x) => typeof x === "string" && x));
    }
    if (typeof parsed.version === "string" && parsed.version.trim()) {
      state.repoPreviewsVersion = parsed.version.trim().replace(/[^0-9A-Za-z._-]/g, "");
    }
  } catch {
    // 忽略损坏的本地预览清单缓存
  }
}

function writePreviewsCache(previews, version, previewsDark, toneRepos) {
  if (!previews || typeof previews !== "object") return;
  safeStorageSet(PREVIEWS_CACHE_KEY, JSON.stringify({
    previews,
    previewsDark: previewsDark || repoPreviewsDark,
    darkToneRepos: Array.from(toneRepos || darkToneRepos),
    version: String(version || "")
  }));
}

function withPreviewVersion(url) {
  const raw = String(url || "").trim();
  if (!raw || raw.includes("?")) return raw;
  const ver = state.repoPreviewsVersion || PREVIEW_VERSION;
  return `${raw}?v=${encodeURIComponent(ver)}`;
}

function getProjectPreviewUrl(p) {
  if (!p) return "";
  const darkUrl = repoPreviewsDark[p.name] || "";
  if (isDarkThemeNow() && darkUrl) return withPreviewVersion(darkUrl);
  const raw = p.preview || state.repoPreviews[p.name] || REPO_PREVIEWS[p.name] || "";
  return withPreviewVersion(raw);
}

function syncProjectPreviewThemes() {
  document.querySelectorAll("#projects-grid > .repo-card[data-repo-name]").forEach((card) => {
    const name = card.dataset.repoName || "";
    const previewEl = card.querySelector(".repo-preview");
    if (!previewEl) return;
    const hasDark = Boolean(repoPreviewsDark[name]);
    previewEl.dataset.previewTone = getPreviewTone(name, hasDark);
    if (!hasDark) return;
    const p = (state.repos || []).find((r) => r.name === name);
    const nextUrl = getProjectPreviewUrl(p || { name });
    const img = previewEl.querySelector(".repo-preview-img");
    if (img && nextUrl && (img.dataset.previewUrl || img.getAttribute("src") || "") !== nextUrl) {
      if (decodedPreviewUrls.has(nextUrl)) {
        img.dataset.previewUrl = nextUrl;
        img.src = nextUrl;
      } else {
        swapPreviewImageSmooth(previewEl, nextUrl);
      }
    }
  });
}

window.addEventListener("sysyqy:themechange", () => {
  syncProjectPreviewThemes();
});

function preloadProjectPreviews(repos) {
  if (!Array.isArray(repos) || !repos.length) return;
  repos.slice(0, COLLAPSE_LIMIT).forEach((p) => {
    const candidates = [getProjectPreviewUrl(p)];
    if (repoPreviewsDark[p.name]) candidates.push(withPreviewVersion(repoPreviewsDark[p.name]));
    const lightRaw = p.preview || state.repoPreviews[p.name] || REPO_PREVIEWS[p.name] || "";
    if (lightRaw) candidates.push(withPreviewVersion(lightRaw));
    Array.from(new Set(candidates.filter(Boolean))).forEach((url) => {
      if (decodedPreviewUrls.has(url)) return;
      const pre = new Image();
      pre.decoding = "async";
      const markReady = () => {
        if (pre.naturalWidth > 0) decodedPreviewUrls.add(url);
      };
      pre.addEventListener("load", () => {
        if (typeof pre.decode === "function") pre.decode().then(markReady).catch(markReady);
        else markReady();
      }, { once: true });
      pre.src = url;
      if (pre.complete && pre.naturalWidth > 0) markReady();
    });
  });
}

readPreviewsCache();

const AFTERGLOW_CITIES = [
  { name: "广州 · 珠江", modes: { sunrise: { window: "06:42 – 07:12", score: "烧云 74%", tip: "东向江面开阔，适合早起蹲日出" }, sunset: { window: "17:46 – 18:22", score: "烧云 91%", tip: "高云有缝，珠江边值得等晚霞" }, stars: { window: "21:30 – 03:20", score: "晴朗 82%", tip: "郊外光害较低，适合拍冬季星座" } } },
  { name: "深圳 · 深圳湾", modes: { sunrise: { window: "06:38 – 07:08", score: "烧云 86%", tip: "海湾晨雾通透，逆光剪影好看" }, sunset: { window: "17:42 – 18:16", score: "烧云 88%", tip: "西南云层轻薄，海面反光很柔" }, stars: { window: "22:00 – 03:10", score: "晴朗 79%", tip: "去东涌西涌方向银河更清晰" } } },
  { name: "杭州 · 西湖", modes: { sunrise: { window: "06:28 – 06:58", score: "烧云 80%", tip: "断桥平湖微风，易出柔和金光" }, sunset: { window: "17:18 – 17:52", score: "烧云 93%", tip: "雷峰塔剪影配晚霞，层次感足" }, stars: { window: "21:10 – 02:50", score: "晴朗 76%", tip: "北山街西段或郊山光污染更小" } } },
  { name: "大理 · 洱海", modes: { sunrise: { window: "07:18 – 07:50", score: "烧云 95%", tip: "西岸观日出，云海映雪山绝美" }, sunset: { window: "18:28 – 19:02", score: "烧云 90%", tip: "苍山背光轮廓分明，余晖持久" }, stars: { window: "21:40 – 04:00", score: "晴朗 97%", tip: "高原夜空极通透，肉眼可见银心" } } }
];

const AFTERGLOW_MODES = {
  sunrise: { label: "日出", tone: "sunrise", pos: "18%" },
  sunset: { label: "晚霞", tone: "sunset", pos: "72%" },
  stars: { label: "观星", tone: "stars", pos: "88%" }
};

const LIVEPHOTO_MODES = {
  apple: { label: "Apple .pvt", out: "JPG + MOV", frames: [0.5, 1.8, 2.7] },
  android: { label: "Android MP", out: "MP.jpg", frames: [0.5, 1.8, 2.7] }
};

const RECFRAME_MODES = {
  h264: { label: "H.264 60", badge: "NV12 · Q80", tip: "点画面试看四边红框，默认不进成片" },
  hevc: { label: "HEVC 60", badge: "HEVC · Q80", tip: "同码率下体积更小，文字边缘清楚" },
  f120: { label: "120 FPS", badge: "NV12 · 120fps", tip: "高刷直出，帧率跟显示器和编码器能力走" }
};

const WORKFLOW_MODES = {
  quick: {
    label: "轻问答",
    steps: [
      { k: "01 判定", v: "直接回复", lit: true },
      { k: "02 执行", v: "不动文件", lit: true },
      { k: "03 收尾", v: "简短答完", lit: false }
    ],
    tip: "纯问答直接回，不碰工程文件"
  },
  small: {
    label: "小改动",
    steps: [
      { k: "01 说明", v: "先一句交代", lit: true },
      { k: "02 修改", v: "改单文件", lit: true },
      { k: "03 校验", v: "跑完检查", lit: true }
    ],
    tip: "明确的小改动，改完顺手核对"
  },
  multi: {
    label: "多文件",
    steps: [
      { k: "01 读档", v: "先看上下文", lit: true },
      { k: "02 方案", v: "确认后动手", lit: true },
      { k: "03 验收", v: "逐项核验", lit: true }
    ],
    tip: "跨多文件先定步骤，改完逐项验"
  }
};

const WATCHECHO_MODES = {
  week: {
    label: "7 天",
    bars: [18, 28, 36, 48, 86, 62],
    labels: ["09", "12", "15", "18", "21", "23"],
    notes: ["早晨通勤 · 资讯速览 12 分钟", "午休碎片 · 短视频 19 分钟", "下午间隙 · 工具评测 24 分钟", "傍晚下班 · 摄影与Vlog 33 分钟", "晚间黄金 · 科普纪录片 58 分钟", "睡前放松 · 轻博客 41 分钟"],
    peakIdx: 4
  },
  month: {
    label: "30 天",
    bars: [22, 34, 42, 64, 92, 54],
    labels: ["09", "12", "15", "18", "21", "23"],
    notes: ["晨间浏览 · 偏新闻与科技", "午间片段 · 偏短篇技术", "午后回看 · 收藏夹复盘", "晚饭前后 · 摄影教程集中", "睡前常刷 · 科普与纪录片", "深夜收尾 · 偏音乐与白噪"],
    peakIdx: 4
  },
  quarter: {
    label: "季度",
    bars: [26, 40, 50, 72, 88, 70],
    labels: ["09", "12", "15", "18", "21", "23"],
    notes: ["季度均值 · 早间较平稳", "季度均值 · 午间小高峰", "季度均值 · 周末下午活跃", "季度均值 · 傍晚持续上升", "周末晚间最集中（演示数据）", "季度均值 · 深夜阅读偏多"],
    peakIdx: 4
  }
};

function renderProjectDemo(repoName) {
  const name = String(repoName || "");
  if (name === "afterglow") {
    const city = AFTERGLOW_CITIES[0];
    const m = AFTERGLOW_MODES.sunset;
    const cm = city.modes.sunset;
    const tabs = Object.entries(AFTERGLOW_MODES).map(([k, item]) =>
      `<button type="button" class="demo-tab${k === "sunset" ? " is-active" : ""}" data-demo-action="afterglow" data-demo-key="${k}" aria-pressed="${k === "sunset" ? "true" : "false"}">${escapeHtml(item.label)}</button>`
    ).join("");
    return `
      <div class="project-demo" data-demo-repo="afterglow" data-ag-city="0" data-ag-mode="sunset" aria-label="天象时段与城市切换演示">
        <div class="project-demo-head">
          <span class="project-demo-title">时段预览</span>
          <div class="project-demo-tabs" role="group" aria-label="预报时段">${tabs}</div>
        </div>
        <div class="project-demo-stage demo-ag-stage">
          <div class="demo-sky-band" data-role="sky-band" data-tone="${m.tone}" style="--sun-pos:${m.pos};">
            <span class="demo-sky-orb" aria-hidden="true"></span>
            <span class="demo-sky-window" data-role="sky-window">${escapeHtml(cm.window)}</span>
            <span class="demo-sky-score" data-role="sky-score">${escapeHtml(cm.score)}</span>
          </div>
          <div class="demo-ag-meta">
            <button type="button" class="demo-city-btn" data-demo-action="afterglow-city" aria-label="切换预览城市">
              <span data-role="ag-city">${escapeHtml(city.name)}</span>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>
            </button>
            <span class="demo-ag-tip" data-role="sky-tip">${escapeHtml(cm.tip)}</span>
          </div>
        </div>
      </div>`;
  }
  if (name === "livephoto") {
    const m = LIVEPHOTO_MODES.apple;
    const tabs = Object.entries(LIVEPHOTO_MODES).map(([k, item]) =>
      `<button type="button" class="demo-tab${k === "apple" ? " is-active" : ""}" data-demo-action="livephoto-mode" data-demo-key="${k}" aria-pressed="${k === "apple" ? "true" : "false"}">${escapeHtml(item.label)}</button>`
    ).join("");
    const frameBtns = m.frames.map((sec, i) =>
      `<button type="button" class="demo-frame-btn${i === 1 ? " is-active" : ""}" data-demo-action="livephoto-frame" data-demo-key="${sec}" aria-pressed="${i === 1 ? "true" : "false"}">${sec.toFixed(1)}s</button>`
    ).join("");
    return `
      <div class="project-demo" data-demo-repo="livephoto" data-lp-mode="apple" data-lp-frame="1.8" aria-label="真实实况照片视频预览演示">
        <div class="project-demo-head">
          <span class="project-demo-title">实况预览</span>
          <div class="project-demo-tabs" role="group" aria-label="输出格式">${tabs}</div>
        </div>
        <div class="project-demo-stage demo-lp-stage">
          <div class="demo-live-frame" data-demo-action="livephoto-play" role="button" tabindex="0" aria-label="播放或暂停实况视频预览">
            <video class="demo-live-video" src="assets/demos/livephoto-bird.mp4?v=${PREVIEW_VERSION}" poster="assets/demos/livephoto-bird-poster.webp?v=${PREVIEW_VERSION}" muted playsinline preload="metadata" loop disablepictureinpicture></video>
            <span class="demo-live-badge"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/></svg><span>LIVE</span></span>
            <span class="demo-live-bar" aria-hidden="true"><i data-role="lp-progress"></i></span>
          </div>
          <div class="demo-live-side">
            <div class="demo-live-row">
              <span class="demo-caption-tag" data-role="lp-hint">封面帧 1.8s</span>
              <span class="demo-lp-out" data-role="lp-out">${escapeHtml(m.out)}</span>
            </div>
            <div class="demo-frame-group" role="group" aria-label="选择封面帧">${frameBtns}</div>
            <button type="button" class="demo-action-btn" data-demo-action="livephoto-play" data-role="lp-btn">播放实况</button>
          </div>
        </div>
      </div>`;
  }
  if (name === "recframe") {
    const m = RECFRAME_MODES.h264;
    const tabs = Object.entries(RECFRAME_MODES).map(([k, item]) =>
      `<button type="button" class="demo-tab${k === "h264" ? " is-active" : ""}" data-demo-action="recframe-mode" data-demo-key="${k}" aria-pressed="${k === "h264" ? "true" : "false"}">${escapeHtml(item.label)}</button>`
    ).join("");
    return `
      <div class="project-demo" data-demo-repo="recframe" data-rf-mode="h264" data-rf-state="idle" aria-label="录屏纯直角红框演示">
        <div class="project-demo-head">
          <span class="project-demo-title">取景试录</span>
          <div class="project-demo-tabs" role="group" aria-label="编码与帧率档位">${tabs}</div>
        </div>
        <div class="project-demo-stage demo-rf-stage">
          <button type="button" class="demo-rf-screen" data-demo-action="recframe-toggle" aria-label="切换试录状态">
            <span class="rf-mini-win" aria-hidden="true">
              <span class="rf-mini-bar"><i></i><i></i><i></i></span>
              <span class="rf-mini-lines"><b></b><b></b></span>
            </span>
            <span class="rf-edge rf-edge-t" aria-hidden="true"></span>
            <span class="rf-edge rf-edge-r" aria-hidden="true"></span>
            <span class="rf-edge rf-edge-b" aria-hidden="true"></span>
            <span class="rf-edge rf-edge-l" aria-hidden="true"></span>
            <span class="rf-dot-row"><span class="rf-dot" aria-hidden="true"></span><span data-role="rf-status">待机</span></span>
            <span class="rf-time num" data-role="rf-time">00:00.0</span>
          </button>
          <div class="demo-rf-side">
            <span class="demo-caption-tag" data-role="rf-badge">${escapeHtml(m.badge)}</span>
            <span class="demo-rf-tip" data-role="rf-tip">${escapeHtml(m.tip)}</span>
            <button type="button" class="demo-action-btn" data-demo-action="recframe-toggle" data-role="rf-btn">开始试录</button>
          </div>
        </div>
      </div>`;
  }
  if (name === "ai-workflow") {
    const m = WORKFLOW_MODES.small;
    const tabs = Object.entries(WORKFLOW_MODES).map(([k, item]) =>
      `<button type="button" class="demo-tab${k === "small" ? " is-active" : ""}" data-demo-action="workflow" data-demo-key="${k}" aria-pressed="${k === "small" ? "true" : "false"}">${escapeHtml(item.label)}</button>`
    ).join("");
    const stepsHtml = m.steps.map((s, idx) =>
      `<button type="button" class="demo-step${s.lit ? " is-lit" : ""}" data-demo-action="workflow-step" data-demo-key="${idx}" aria-label="${escapeHtml(s.k)} ${escapeHtml(s.v)}"><span class="demo-step-k">${escapeHtml(s.k)}</span><span class="demo-step-v">${escapeHtml(s.v)}</span></button>`
    ).join("");
    return `
      <div class="project-demo" data-demo-repo="ai-workflow" data-wf-mode="small" aria-label="工作流分流演示">
        <div class="project-demo-head">
          <span class="project-demo-title">任务级别</span>
          <div class="project-demo-tabs" role="group" aria-label="任务级别">${tabs}</div>
        </div>
        <div class="project-demo-stage">
          <div class="demo-steps" data-role="wf-steps">${stepsHtml}</div>
          <div class="demo-caption-row">
            <span class="demo-caption-tag">流转策略</span>
            <span data-role="wf-tip">${escapeHtml(m.tip)}</span>
          </div>
        </div>
      </div>`;
  }
  if (name === "watch-echo") {
    const m = WATCHECHO_MODES.week;
    const tabs = Object.entries(WATCHECHO_MODES).map(([k, item]) =>
      `<button type="button" class="demo-tab${k === "week" ? " is-active" : ""}" data-demo-action="watchecho" data-demo-key="${k}" aria-pressed="${k === "week" ? "true" : "false"}">${escapeHtml(item.label)}</button>`
    ).join("");
    const barsHtml = m.bars.map((val, idx) =>
      `<button type="button" class="demo-bar-col${idx === m.peakIdx ? " is-selected" : ""}" data-demo-action="watchecho-bar" data-demo-key="${idx}" aria-label="${escapeHtml(m.labels[idx] || "")} 点时段"><span class="demo-bar-track"><span class="demo-bar-fill" style="--bar-h:${val}%;"></span></span><span class="demo-bar-lbl">${escapeHtml(m.labels[idx] || "")}</span></button>`
    ).join("");
    return `
      <div class="project-demo" data-demo-repo="watch-echo" data-we-mode="week" data-we-bar="${m.peakIdx}" aria-label="观看时段示例演示">
        <div class="project-demo-head">
          <span class="project-demo-title">习惯示例</span>
          <div class="project-demo-tabs" role="group" aria-label="统计范围">${tabs}</div>
        </div>
        <div class="project-demo-stage demo-we-stage">
          <div class="demo-bars" data-role="we-bars">${barsHtml}</div>
          <div class="demo-caption-row">
            <span class="demo-caption-tag" data-role="we-tag">${escapeHtml(m.labels[m.peakIdx])}:00</span>
            <span data-role="we-peak">${escapeHtml(m.notes[m.peakIdx])}</span>
          </div>
        </div>
      </div>`;
  }
  return "";
}

let liveVideoVisibilityObs = null;
const liveVideoRafMap = new WeakMap();
const liveVideoHoverTimers = new WeakMap();

function stopLiveVideoProgress(video) {
  const raf = liveVideoRafMap.get(video);
  if (raf) {
    cancelAnimationFrame(raf);
    liveVideoRafMap.delete(video);
  }
}

function syncLiveVideoUi(frame, playing) {
  if (!frame) return;
  frame.classList.toggle("is-playing", playing);
  const box = frame.closest(".project-demo");
  const btn = box ? box.querySelector('[data-role="lp-btn"]') : null;
  if (btn) btn.textContent = playing ? "暂停实况" : "播放实况";
}

function pauseLiveVideo(video, frame) {
  if (!video) return;
  stopLiveVideoProgress(video);
  try { video.pause(); } catch {}
  syncLiveVideoUi(frame, false);
}

function startLiveVideo(video, frame) {
  if (!video || !frame) return;
  stopLiveVideoProgress(video);
  const bar = frame.querySelector('[data-role="lp-progress"]');
  const tick = () => {
    if (!video.isConnected || video.paused || video.ended) {
      liveVideoRafMap.delete(video);
      if (video.paused || video.ended) syncLiveVideoUi(frame, false);
      return;
    }
    if (bar && Number.isFinite(video.duration) && video.duration > 0) {
      bar.style.transform = `scaleX(${Math.min(1, video.currentTime / video.duration).toFixed(4)})`;
    }
    liveVideoRafMap.set(video, requestAnimationFrame(tick));
  };
  const playPromise = video.play();
  syncLiveVideoUi(frame, true);
  if (playPromise && typeof playPromise.then === "function") {
    playPromise.then(() => {
      liveVideoRafMap.set(video, requestAnimationFrame(tick));
    }).catch(() => {
      syncLiveVideoUi(frame, false);
    });
  } else {
    liveVideoRafMap.set(video, requestAnimationFrame(tick));
  }
}

function initLiveVideoBindings(grid) {
  if (!grid) return;
  if (liveVideoVisibilityObs) {
    liveVideoVisibilityObs.disconnect();
    liveVideoVisibilityObs = null;
  }
  const frames = Array.from(grid.querySelectorAll('.project-demo[data-demo-repo="livephoto"] .demo-live-frame'));
  if (!frames.length) return;
  if (typeof IntersectionObserver !== "undefined") {
    liveVideoVisibilityObs = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) return;
        const frame = entry.target;
        const video = frame.querySelector("video");
        if (video && !video.paused) pauseLiveVideo(video, frame);
      });
    }, { threshold: 0.05 });
  }
  frames.forEach((frame) => {
    const video = frame.querySelector("video");
    if (!video) return;
    if (liveVideoVisibilityObs) liveVideoVisibilityObs.observe(frame);
    frame.addEventListener("pointerenter", (e) => {
      if (e.pointerType !== "mouse" || !video.paused) return;
      clearTimeout(liveVideoHoverTimers.get(video));
      liveVideoHoverTimers.set(video, window.setTimeout(() => {
        if (frame.matches(":hover") && video.paused) startLiveVideo(video, frame);
      }, 160));
    });
    frame.addEventListener("pointerleave", (e) => {
      if (e.pointerType !== "mouse") return;
      clearTimeout(liveVideoHoverTimers.get(video));
      if (!video.paused) pauseLiveVideo(video, frame);
    });
    frame.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      if (video.paused) startLiveVideo(video, frame);
      else pauseLiveVideo(video, frame);
    });
  });
}

const causalTickTimers = new WeakMap();

function triggerCausalTick(el) {
  if (!el || prefersReducedMotion()) return;
  const prev = causalTickTimers.get(el);
  if (prev) clearTimeout(prev);
  el.classList.remove("is-ticking");
  void el.offsetWidth;
  el.classList.add("is-ticking");
  causalTickTimers.set(el, window.setTimeout(() => {
    el.classList.remove("is-ticking");
    causalTickTimers.delete(el);
  }, 240));
}

function applyAfterglowMode(box, key) {
  const m = AFTERGLOW_MODES[key];
  if (!m || !box) return;
  const cityIdx = Number(box.dataset.agCity || 0) % AFTERGLOW_CITIES.length;
  const cm = AFTERGLOW_CITIES[cityIdx].modes[key];
  if (box.dataset.agMode === key) return;
  box.dataset.agMode = key;
  box.querySelectorAll(".demo-tab").forEach((t) => {
    const on = t.dataset.demoKey === key;
    t.classList.toggle("is-active", on);
    t.setAttribute("aria-pressed", on ? "true" : "false");
  });
  const band = box.querySelector('[data-role="sky-band"]');
  const winEl = box.querySelector('[data-role="sky-window"]');
  const scoreEl = box.querySelector('[data-role="sky-score"]');
  const tipEl = box.querySelector('[data-role="sky-tip"]');
  if (band) {
    band.dataset.tone = m.tone;
    band.style.setProperty("--sun-pos", m.pos);
  }
  if (winEl) { winEl.textContent = cm.window; triggerCausalTick(winEl); }
  if (scoreEl) { scoreEl.textContent = cm.score; triggerCausalTick(scoreEl); }
  if (tipEl) tipEl.textContent = cm.tip;
}

function applyWatchEchoBar(box, idx) {
  if (!box) return;
  const modeKey = box.dataset.weMode || "week";
  const m = WATCHECHO_MODES[modeKey] || WATCHECHO_MODES.week;
  const clamped = Math.min(m.bars.length - 1, Math.max(0, Number(idx) || 0));
  box.dataset.weBar = String(clamped);
  box.querySelectorAll('[data-role="we-bars"] .demo-bar-col').forEach((col, i) => {
    col.classList.toggle("is-selected", i === clamped);
  });
  const tagEl = box.querySelector('[data-role="we-tag"]');
  const peakEl = box.querySelector('[data-role="we-peak"]');
  if (tagEl) { tagEl.textContent = `${m.labels[clamped] || "21"}:00`; triggerCausalTick(tagEl); }
  if (peakEl) { peakEl.textContent = m.notes[clamped] || ""; triggerCausalTick(peakEl); }
}

function bindInteractiveHoverScrub(grid) {
  if (!grid || grid.dataset.demoHoverBound === "1") return;
  grid.dataset.demoHoverBound = "1";
  const handleSkyScrub = (e) => {
    const band = e.target && e.target.closest ? e.target.closest('.project-demo[data-demo-repo="afterglow"] .demo-sky-band') : null;
    if (!band) return;
    const rect = band.getBoundingClientRect();
    if (!rect.width) return;
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const pct = Math.round(10 + ratio * 82);
    band.style.setProperty("--sun-pos", `${pct}%`);
    const nextMode = ratio < 0.36 ? "sunrise" : ratio < 0.72 ? "sunset" : "stars";
    const box = band.closest(".project-demo");
    if (box) applyAfterglowMode(box, nextMode);
  };
  grid.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    handleSkyScrub(e);
    const barCol = e.target && e.target.closest ? e.target.closest('[data-demo-action="watchecho-bar"]') : null;
    if (barCol) {
      const box = barCol.closest(".project-demo");
      const idx = Number(barCol.dataset.demoKey) || 0;
      if (box && Number(box.dataset.weBar) !== idx) applyWatchEchoBar(box, idx);
    }
  });
  grid.addEventListener("click", (e) => {
    const band = e.target && e.target.closest ? e.target.closest('.project-demo[data-demo-repo="afterglow"] .demo-sky-band') : null;
    if (!band) return;
    e.preventDefault();
    e.stopPropagation();
    handleSkyScrub(e);
  });
}

function bindProjectDemos(grid) {
  initLiveVideoBindings(grid);
  bindInteractiveHoverScrub(grid);
  if (!grid || grid.dataset.demoBound === "1") return;
  grid.dataset.demoBound = "1";
  grid.addEventListener("click", (e) => {
    const btn = e.target && e.target.closest ? e.target.closest("[data-demo-action]") : null;
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    const box = btn.closest(".project-demo");
    if (!box) return;
    const action = btn.dataset.demoAction;
    const key = btn.dataset.demoKey || "";

    if (action === "afterglow" && AFTERGLOW_MODES[key]) {
      applyAfterglowMode(box, key);
      return;
    }

    if (action === "afterglow-city") {
      const nextIdx = (Number(box.dataset.agCity || 0) + 1) % AFTERGLOW_CITIES.length;
      const modeKey = box.dataset.agMode || "sunset";
      const city = AFTERGLOW_CITIES[nextIdx];
      const cm = city.modes[modeKey] || city.modes.sunset;
      box.dataset.agCity = String(nextIdx);
      const cityEl = box.querySelector('[data-role="ag-city"]');
      const winEl = box.querySelector('[data-role="sky-window"]');
      const scoreEl = box.querySelector('[data-role="sky-score"]');
      const tipEl = box.querySelector('[data-role="sky-tip"]');
      if (cityEl) { cityEl.textContent = city.name; triggerCausalTick(cityEl); }
      if (winEl) { winEl.textContent = cm.window; triggerCausalTick(winEl); }
      if (scoreEl) { scoreEl.textContent = cm.score; triggerCausalTick(scoreEl); }
      if (tipEl) tipEl.textContent = cm.tip;
      btn.classList.remove("is-cycling");
      void btn.offsetWidth;
      btn.classList.add("is-cycling");
      return;
    }

    if (action === "livephoto-mode" && LIVEPHOTO_MODES[key]) {
      const m = LIVEPHOTO_MODES[key];
      box.dataset.lpMode = key;
      box.querySelectorAll(".demo-tab").forEach((t) => {
        const on = t === btn;
        t.classList.toggle("is-active", on);
        t.setAttribute("aria-pressed", on ? "true" : "false");
      });
      const outEl = box.querySelector('[data-role="lp-out"]');
      if (outEl) { outEl.textContent = m.out; triggerCausalTick(outEl); }
      return;
    }

    if (action === "livephoto-frame") {
      const sec = Number.parseFloat(key) || 1.8;
      box.dataset.lpFrame = String(sec);
      box.querySelectorAll(".demo-frame-btn").forEach((t) => {
        const on = t === btn;
        t.classList.toggle("is-active", on);
        t.setAttribute("aria-pressed", on ? "true" : "false");
      });
      const frame = box.querySelector(".demo-live-frame");
      const video = box.querySelector("video");
      const hint = box.querySelector('[data-role="lp-hint"]');
      const bar = box.querySelector('[data-role="lp-progress"]');
      if (hint) { hint.textContent = `封面帧 ${sec.toFixed(1)}s`; triggerCausalTick(hint); }
      if (video) {
        pauseLiveVideo(video, frame);
        const seek = () => {
          const maxT = Number.isFinite(video.duration) && video.duration > 0 ? video.duration - 0.05 : sec;
          try { video.currentTime = Math.max(0, Math.min(sec, maxT)); } catch {}
          if (bar && Number.isFinite(video.duration) && video.duration > 0) {
            bar.style.transform = `scaleX(${Math.min(1, video.currentTime / video.duration).toFixed(4)})`;
          }
        };
        if (video.readyState >= 1) seek();
        else video.addEventListener("loadedmetadata", seek, { once: true });
      }
      return;
    }

    if (action === "livephoto-play") {
      const frame = box.querySelector(".demo-live-frame");
      const video = box.querySelector("video");
      if (!frame || !video) return;
      if (video.paused || video.ended) startLiveVideo(video, frame);
      else pauseLiveVideo(video, frame);
      return;
    }

    if (action === "recframe-mode" && RECFRAME_MODES[key]) {
      const m = RECFRAME_MODES[key];
      box.dataset.rfMode = key;
      box.querySelectorAll(".demo-tab").forEach((t) => {
        const on = t === btn;
        t.classList.toggle("is-active", on);
        t.setAttribute("aria-pressed", on ? "true" : "false");
      });
      const badgeEl = box.querySelector('[data-role="rf-badge"]');
      const tipEl = box.querySelector('[data-role="rf-tip"]');
      if (badgeEl) { badgeEl.textContent = m.badge; triggerCausalTick(badgeEl); }
      if (tipEl && box.dataset.rfState !== "rec") tipEl.textContent = m.tip;
      return;
    }

    if (action === "recframe-toggle") {
      const cur = box.dataset.rfState || "idle";
      const statusEl = box.querySelector('[data-role="rf-status"]');
      const timeEl = box.querySelector('[data-role="rf-time"]');
      const tipEl = box.querySelector('[data-role="rf-tip"]');
      const btnEl = box.querySelector('[data-role="rf-btn"]');
      const prevTimer = Number(box.dataset.rfTimer || 0);
      if (prevTimer) clearInterval(prevTimer);
      if (cur !== "rec") {
        box.dataset.rfState = "rec";
        box.classList.add("is-recording");
        const started = performance.now();
        if (statusEl) { statusEl.textContent = "REC"; triggerCausalTick(statusEl); }
        if (timeEl) timeEl.textContent = "00:00.0";
        if (tipEl) tipEl.textContent = "纯直角红框录制中，再按停止";
        if (btnEl) btnEl.textContent = "停止试录";
        box.dataset.rfTimer = String(window.setInterval(() => {
          const elapsed = (performance.now() - started) / 1000;
          const totalTenths = Math.floor(elapsed * 10);
          const tenths = totalTenths % 10;
          const totalSec = Math.floor(totalTenths / 10);
          const mm = String(Math.floor(totalSec / 60)).padStart(2, "0");
          const ss = String(totalSec % 60).padStart(2, "0");
          if (timeEl) timeEl.textContent = `${mm}:${ss}.${tenths}`;
        }, 100));
      } else {
        box.dataset.rfState = "saved";
        box.dataset.rfTimer = "";
        box.classList.remove("is-recording");
        const modeInfo = RECFRAME_MODES[box.dataset.rfMode || "h264"] || RECFRAME_MODES.h264;
        if (statusEl) { statusEl.textContent = "演示结束"; triggerCausalTick(statusEl); }
        if (tipEl) tipEl.textContent = "网页演示，不会生成文件；实际文件大小按画面内容和时长变化";
        if (btnEl) btnEl.textContent = "再录一段";
      }
      return;
    }

    if (action === "workflow" && WORKFLOW_MODES[key]) {
      const m = WORKFLOW_MODES[key];
      box.dataset.wfMode = key;
      box.querySelectorAll(".demo-tab").forEach((t) => {
        const on = t === btn;
        t.classList.toggle("is-active", on);
        t.setAttribute("aria-pressed", on ? "true" : "false");
      });
      const stepsEl = box.querySelector('[data-role="wf-steps"]');
      const tipEl = box.querySelector('[data-role="wf-tip"]');
      if (stepsEl) {
        stepsEl.innerHTML = m.steps.map((s, idx) =>
          `<button type="button" class="demo-step${s.lit ? " is-lit" : ""}" data-demo-action="workflow-step" data-demo-key="${idx}" aria-label="${escapeHtml(s.k)} ${escapeHtml(s.v)}"><span class="demo-step-k">${escapeHtml(s.k)}</span><span class="demo-step-v">${escapeHtml(s.v)}</span></button>`
        ).join("");
      }
      if (tipEl) { tipEl.textContent = m.tip; triggerCausalTick(tipEl); }
      return;
    }

    if (action === "workflow-step") {
      const modeKey = box.dataset.wfMode || "small";
      const m = WORKFLOW_MODES[modeKey] || WORKFLOW_MODES.small;
      const idx = Math.min(m.steps.length - 1, Math.max(0, Number(key) || 0));
      box.querySelectorAll(".demo-step").forEach((el, i) => {
        el.classList.toggle("is-lit", i <= idx);
      });
      const tipEl = box.querySelector('[data-role="wf-tip"]');
      if (tipEl && m.steps[idx]) { tipEl.textContent = `${m.steps[idx].k}：${m.steps[idx].v}`; triggerCausalTick(tipEl); }
      return;
    }

    if (action === "watchecho" && WATCHECHO_MODES[key]) {
      const m = WATCHECHO_MODES[key];
      box.dataset.weMode = key;
      const barIdx = Math.min(m.bars.length - 1, Math.max(0, Number(box.dataset.weBar != null ? box.dataset.weBar : m.peakIdx)));
      box.querySelectorAll(".demo-tab").forEach((t) => {
        const on = t === btn;
        t.classList.toggle("is-active", on);
        t.setAttribute("aria-pressed", on ? "true" : "false");
      });
      const barBtns = box.querySelectorAll('[data-role="we-bars"] .demo-bar-col');
      barBtns.forEach((col, idx) => {
        const fill = col.querySelector(".demo-bar-fill");
        const h = m.bars[idx] != null ? m.bars[idx] : 40;
        if (fill) fill.style.setProperty("--bar-h", `${h}%`);
        col.classList.toggle("is-selected", idx === barIdx);
      });
      const tagEl = box.querySelector('[data-role="we-tag"]');
      const peakEl = box.querySelector('[data-role="we-peak"]');
      if (tagEl) { tagEl.textContent = `${m.labels[barIdx] || "21"}:00`; triggerCausalTick(tagEl); }
      if (peakEl) { peakEl.textContent = m.notes[barIdx] || ""; triggerCausalTick(peakEl); }
      return;
    }

    if (action === "watchecho-bar") {
      applyWatchEchoBar(box, Number(key) || 0);
    }
  });
}


export function normalizeProjectRecord(r) {
  if (!r || typeof r !== "object" || !r.name || typeof r.name !== "string") return null;
  if (r.fork || r.archived || r.private || EXCLUDE_REPOS.has(r.name)) return null;
  const licenseObj = r.license && typeof r.license === "object" ? r.license : null;
  const license = typeof r.license === "string"
    ? r.license
    : (licenseObj && licenseObj.spdx_id && licenseObj.spdx_id !== "NOASSERTION" ? licenseObj.spdx_id : "");
  const desc = String(r.description != null ? r.description : (r.desc != null ? r.desc : "")).trim();
  const updatedAt = String(r.pushed_at || r.updated_at || r.updatedAt || r.updated || "");
  const topics = Array.isArray(r.topics) ? r.topics.filter(Boolean).map(String) : [];
  return {
    name: r.name,
    url: String(r.html_url || r.url || `https://github.com/${GITHUB_USER}/${r.name}`),
    homepage: normalizeHomepageUrl(r.homepage),
    preview: String(r.preview || "").trim(),
    desc,
    language: String(r.language || ""),
    stars: Number(r.stargazers_count != null ? r.stargazers_count : r.stars) || 0,
    forks: Number(r.forks_count != null ? r.forks_count : r.forks) || 0,
    openIssues: Number(r.open_issues_count != null ? r.open_issues_count : r.openIssues) || 0,
    sizeKb: Number(r.size != null ? r.size : r.sizeKb) || 0,
    license,
    updated: updatedAt.slice(0, 10),
    updatedAt,
    createdAt: String(r.created_at || r.createdAt || ""),
    topics,
    category: classifyRepo({ name: r.name, description: desc, topics })
  };
}

export function repoTimeValue(project) {
  const t = Date.parse(project.updatedAt || project.updated || "");
  return Number.isNaN(t) ? 0 : t;
}

export function sortProjects(list) {
  return list.sort((a, b) => {
    const ia = FEATURED_REPOS.indexOf(a.name);
    const ib = FEATURED_REPOS.indexOf(b.name);
    const ra = ia === -1 ? 999 : ia;
    const rb = ib === -1 ? 999 : ib;
    if (ra !== rb) return ra - rb;
    return repoTimeValue(b) - repoTimeValue(a) || b.stars - a.stars;
  });
}

export const PROJECT_SOURCE_RANK = { snapshot: 1, cache: 2, live: 3 };

export function applyProjects(rawList, source, animate = true, options = {}) {
  if (!Array.isArray(rawList) || !rawList.length) return false;
  const sourceRank = PROJECT_SOURCE_RANK[source] || 0;
  const currentRank = PROJECT_SOURCE_RANK[state.projectsSource] || 0;
  const incomingTs = Number(options.updatedTs || 0);
  const allowNewerSnapshot = source === "snapshot" && state.projectsSource === "cache" && incomingTs > (Number(state.reposCacheTs) || 0);
  if (sourceRank < currentRank && !allowNewerSnapshot) return false;
  const publicRepos = rawList
    .filter((r) => r && typeof r === "object" && r.name && !r.fork && !r.archived && !r.private)
    .map((r) => ({
      name: String(r.name),
      url: String(r.html_url || r.url || `https://github.com/${GITHUB_USER}/${r.name}`),
      description: String(r.description != null ? r.description : (r.desc || "")),
      pushed_at: String(r.pushed_at || r.pushedAt || ""),
      updated_at: String(r.updated_at || r.updatedAt || "")
    }));
  if (publicRepos.length) {
    state.publicRepos = publicRepos;
    renderNow();
  }
  const projects = sortProjects(rawList.map(normalizeProjectRecord).filter(Boolean));
  if (!projects.length) return false;
  state.projectsSource = source;
  if (incomingTs > 0 && (source === "cache" || source === "live")) state.reposCacheTs = incomingTs;
  state.repos = projects;
  const cats = new Set(projects.map((r) => r.category));
  if (state.activeCategory !== "all" && !cats.has(state.activeCategory)) state.activeCategory = "all";
  const totalStars = projects.reduce((sum, r) => sum + r.stars, 0);
  const totalForks = projects.reduce((sum, r) => sum + r.forks, 0);
  animateNumber(document.getElementById("kpi-stars"), totalStars);
  animateNumber(document.getElementById("kpi-forks"), totalForks);
  animateNumber(document.getElementById("kpi-repos"), projects.length);
  preloadProjectPreviews(projects);
  renderToolbar();
  renderProjects(animate);
  return true;
}

export function applySnapshotProjects(data) {
  if (!data) return false;
  const ts = Date.parse(data.updatedAt || data.reposUpdatedAt || "") || 0;
  if (Array.isArray(data.repos) && data.repos.length) return applyProjects(data.repos, "snapshot", false, { updatedTs: ts });
  if (Array.isArray(data.projects) && data.projects.length) return applyProjects(data.projects, "snapshot", false, { updatedTs: ts });
  return false;
}

export function readReposCache() {
  const raw = safeStorageGet(REPOS_CACHE_KEY);
  if (!raw) return null;
  try {
    const cached = JSON.parse(raw);
    if (cached && Array.isArray(cached.data) && Date.now() - Number(cached.ts || 0) < REPOS_CACHE_TTL_MS) {
      state.reposCacheTs = Number(cached.ts || 0);
      return cached.data;
    }
  } catch {
    return null;
  }
  return null;
}

export function writeReposCache(repos) {
  const now = Date.now();
  state.reposCacheTs = now;
  safeStorageSet(REPOS_CACHE_KEY, JSON.stringify({ ts: now, data: repos }));
}

export async function fetchLiveRepos(signal) {
  const resp = await fetchWithTimeout(GITHUB_REPOS_API, {
    headers: { Accept: "application/vnd.github+json" },
    cache: "no-store",
    signal
  });
  if (resp.status === 403 || resp.status === 429) {
    const err = new Error("rate-limited");
    err.silent = true;
    throw err;
  }
  if (!resp.ok) throw new Error(`repos ${resp.status}`);
  const data = await resp.json();
  if (!Array.isArray(data)) throw new Error("bad repos payload");
  return { repos: data };
}

export async function fetchLiveUser(signal) {
  const resp = await fetchWithTimeout(`https://api.github.com/users/${GITHUB_USER}`, {
    headers: { Accept: "application/vnd.github+json" },
    cache: "no-store",
    signal
  });
  if (resp.status === 403 || resp.status === 429) {
    const err = new Error("rate-limited");
    err.silent = true;
    throw err;
  }
  if (!resp.ok) throw new Error(`user ${resp.status}`);
  return { user: await resp.json() };
}

export function applyUserProfile(user) {
  if (!user || typeof user !== "object") return;
  if (typeof user.followers === "number") {
    animateNumber(document.getElementById("kpi-followers"), user.followers);
  }
  if (user.created_at) {
    const sinceWrap = document.getElementById("profile-since");
    const sinceSpan = sinceWrap ? sinceWrap.querySelector("span") : null;
    if (sinceSpan) sinceSpan.textContent = `${String(user.created_at).slice(0, 4)}年加入GitHub`;
    if (sinceWrap) sinceWrap.title = `加入于 ${formatLocalDateTime(user.created_at)}`;
  }
  if (user.company) {
    const compSpan = document.querySelector("#profile-company span");
    if (compSpan) compSpan.textContent = user.company;
  }
}

export async function loadChannels(force = false) {
  try {
    const url = force ? `data/channels.json?_t=${Date.now()}` : "data/channels.json";
    const resp = await fetchWithTimeout(url, { cache: force ? "no-store" : "default" }, 8000);
    if (!resp.ok) return false;
    const json = await resp.json();
    const channels = json && json.channels;
    if (!channels || typeof channels !== "object") return false;
    state.channels = channels;
    renderSocial();
    return true;
  } catch {
    return false;
  }
}

export async function loadPreviews(force = false) {
  try {
    const url = force ? `data/previews.json?_t=${Date.now()}` : "data/previews.json";
    const resp = await fetchWithTimeout(url, { cache: force ? "no-store" : "default" }, 8000);
    if (!resp.ok) return false;
    const json = await resp.json();
    const raw = json && json.previews;
    if (!raw || typeof raw !== "object") return false;
    const clean = {};
    Object.keys(raw).forEach((name) => {
      const value = raw[name];
      if (isSafePreviewPath(value)) clean[name] = value;
    });
    const cleanDark = Object.assign({}, DEFAULT_DARK_PREVIEWS);
    if (json.previewsDark && typeof json.previewsDark === "object") {
      Object.keys(json.previewsDark).forEach((name) => {
        const value = json.previewsDark[name];
        if (isSafePreviewPath(value)) cleanDark[name] = value;
      });
    }
    const nextDarkTones = Array.isArray(json.darkToneRepos)
      ? new Set(json.darkToneRepos.filter((x) => typeof x === "string" && x))
      : new Set(DEFAULT_DARK_TONE_REPOS);
    const prevSig = JSON.stringify([state.repoPreviews || {}, repoPreviewsDark, Array.from(darkToneRepos), state.repoPreviewsVersion || ""]);
    const nextVer = String((json && json.updatedAt) || PREVIEW_VERSION).replace(/[^0-9A-Za-z._-]/g, "");
    state.repoPreviews = clean;
    repoPreviewsDark = cleanDark;
    darkToneRepos = nextDarkTones;
    state.repoPreviewsVersion = nextVer || PREVIEW_VERSION;
    writePreviewsCache(clean, state.repoPreviewsVersion, cleanDark, nextDarkTones);
    if (state.repos.length) preloadProjectPreviews(state.repos);
    const nextSig = JSON.stringify([clean, cleanDark, Array.from(nextDarkTones), state.repoPreviewsVersion]);
    if (prevSig !== nextSig && state.repos.length) {
      renderProjects(false);
      measureSections();
    }
    return true;
  } catch {
    return false;
  }
}

let githubLoadSeq = 0;
let githubAbort = null;

function isAbortError(err) {
  return Boolean(err && (err.name === "AbortError" || err.code === 20));
}

const GH_RATE_BACKOFF_KEY = "sysyqy-gh-backoff-until";
const GH_RATE_BACKOFF_MS = 15 * 60 * 1000;

function isGitHubBackedOff() {
  const raw = safeStorageGet(GH_RATE_BACKOFF_KEY);
  const until = Number(raw || 0);
  return Number.isFinite(until) && until > Date.now();
}

function markGitHubBackoff() {
  safeStorageSet(GH_RATE_BACKOFF_KEY, String(Date.now() + GH_RATE_BACKOFF_MS));
}

export async function loadGitHub(force = false) {
  const seq = ++githubLoadSeq;
  if (githubAbort) githubAbort.abort();
  const controller = new AbortController();
  const signal = controller.signal;
  githubAbort = controller;

  let liveReposOk = false;
  let rateLimited = false;
  try {
    const cachedRepos = readReposCache();
    if (!force) {
      // 首屏先秒出本地缓存与同步快照；缓存过期且不在限流退避期时，后台静默拉取最新简介与星标
      if (cachedRepos && cachedRepos.length) applyProjects(cachedRepos, "cache", false);
      const cachedRaw = safeSessionGet(CACHE_KEY);
      let userFresh = false;
      if (cachedRaw) {
        try {
          const cached = JSON.parse(cachedRaw);
          if (cached && Date.now() - cached.ts < CACHE_TTL_MS && cached.data && cached.data.user) {
            applyUserProfile(cached.data.user);
            userFresh = true;
          }
        } catch {
          // 缓存内容损坏时忽略，等待快照渲染
        }
      }
      const reposCacheFresh = cachedRepos && cachedRepos.length
        && (Date.now() - (Number(state.reposCacheTs) || 0) < LIVE_REFRESH_MIN_MS);
      if ((reposCacheFresh && userFresh) || isGitHubBackedOff()) return;
    }
    const tasks = [fetchLiveRepos(signal), fetchLiveUser(signal)];
    const results = await Promise.allSettled(tasks);
    if (seq !== githubLoadSeq || signal.aborted) return;
    results.forEach((result) => {
      if (result.status !== "fulfilled") {
        if (result.reason && result.reason.message === "rate-limited") rateLimited = true;
        return;
      }
      const value = result.value || {};
      if (Array.isArray(value.repos)) {
        if (applyProjects(value.repos, "live", force)) {
          liveReposOk = true;
          writeReposCache(value.repos);
        }
      }
      if (value.user) {
        applyUserProfile(value.user);
        safeSessionSet(CACHE_KEY, JSON.stringify({ ts: Date.now(), data: { user: value.user } }));
      }
    });
    if (rateLimited) markGitHubBackoff();
    if (seq !== githubLoadSeq || signal.aborted) return;
    if (force) showToast(liveReposOk ? "已刷新最新项目与数据" : "已展示本地同步快照");
  } catch (err) {
    if (err && err.message === "rate-limited") markGitHubBackoff();
    if (seq !== githubLoadSeq || signal.aborted || isAbortError(err)) return;
    if (!state.repos.length && state.activity) applySnapshotProjects(state.activity);
    if (force) showToast("已展示本地同步快照");
  } finally {
    if (githubAbort === controller) githubAbort = null;
  }
}

export let projectFilterHighlighter = null;
const PROJECT_CATEGORY_ORDER = ["AI 与效率", "摄影与工具", "教程笔记"];

export function selectProjectCategory(category) {
  const key = String(category || "all");
  const exists = key === "all" || state.repos.some((repo) => repo.category === key);
  const next = exists ? key : "all";
  state.activeCategory = next;
  state.expanded = false;
  renderToolbar();
  renderProjects(false, { stagger: true });
  return next;
}

export function renderToolbar() {
  const toolbar = document.getElementById("works-toolbar");
  const present = new Set(state.repos.map((r) => r.category));
  const cats = PROJECT_CATEGORY_ORDER.filter((cat) => present.has(cat))
    .concat(Array.from(present).filter((cat) => !PROJECT_CATEGORY_ORDER.includes(cat)));
  const show = cats.length >= 2 || state.repos.length >= 3;
  toolbar.classList.toggle("visible", show);
  if (!show) return;

  const pillsEl = document.getElementById("filter-pills");
  const items = [{ id: "all", label: "全部" }, ...cats.map((c) => ({ id: c, label: c }))];
  if (!items.some((it) => it.id === state.activeCategory)) {
    state.activeCategory = "all";
  }
  const sig = JSON.stringify(items);

  if (pillsEl.dataset.sig !== sig) {
    pillsEl.dataset.sig = sig;
    pillsEl.innerHTML = `<span class="liquid-thumb project-filter-pill" id="project-filter-pill" aria-hidden="true"></span>` + items.map((it) => {
      const active = state.activeCategory === it.id;
      return `<button type="button" class="pill ${active ? "active" : ""}" data-cat="${escapeHtml(it.id)}" aria-pressed="${active ? "true" : "false"}">${escapeHtml(it.label)}</button>`;
    }).join("");
    const pill = pillsEl.querySelector("#project-filter-pill");
    projectFilterHighlighter = createLiquidHighlighter(pillsEl, pill, ".pill");
    pillsEl.querySelectorAll("[data-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = btn.dataset.cat || "all";
        if (state.activeCategory === next) return;
        selectProjectCategory(next);
      });
    });
    const activeBtn = pillsEl.querySelector(".pill.active");
    if (projectFilterHighlighter && activeBtn) projectFilterHighlighter.move(activeBtn, true);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (projectFilterHighlighter) projectFilterHighlighter.refresh(true);
    }));
    return;
  }

  let activeBtn = null;
  pillsEl.querySelectorAll("[data-cat]").forEach((btn) => {
    const on = btn.dataset.cat === state.activeCategory;
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    if (on) activeBtn = btn;
  });
  if (projectFilterHighlighter && activeBtn) projectFilterHighlighter.move(activeBtn, false);
}

export function hexToRgbTriplet(hex) {
  const h = String(hex || "").replace("#", "");
  if (h.length === 6) {
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    if (!Number.isNaN(r + g + b)) return `${r}, ${g}, ${b}`;
  }
  return "46, 109, 164";
}

export function cleanProjectDescription(raw, homepage) {
  let text = String(raw || "").replace(/\s+/g, " ").trim();
  if (!text) return "";
  const home = normalizeHomepageUrl(homepage).replace(/\/+$/, "").toLowerCase();
  text = text.replace(/(?:在线版|在线演示|在线地址|在线预览|演示地址|预览地址|官网|主页|Demo|Preview|Live|URL|网址)\s*[:：]?\s*https?:\/\/[^\s，。；、)）]+/gi, " ");
  text = text.replace(/https?:\/\/[^\s，。；、)）]+/gi, (match) => {
    const norm = match.replace(/[.,;:)\]}]+$/g, "").replace(/\/+$/, "").toLowerCase();
    return home && (norm === home || norm.startsWith(`${home}/`)) ? " " : match;
  });
  text = text.replace(/\s*[·|｜:：\-–—]\s*$/g, "").replace(/[。.；;，,\s]+$/g, "").replace(/\s{2,}/g, " ").trim();
  // 若中文完整句后紧跟英文镜像翻译简介，仅保留中文，避免两行截断露出半截英文
  if (/[\u3400-\u9fff]/.test(text)) {
    text = text.replace(/。[\s]*[A-Za-z][A-Za-z0-9\s,.\-&/()':;+]{16,}$/, "。");
  }
  return text;
}

let projectsSwapGen = 0;

function buildProjectKickerHtml(p, langDotColor, updatedShort, timeTitle) {
  const parts = [];
  if (p.language) {
    parts.push(`<span class="repo-kicker-lang"><span class="badge-dot" style="background:${escapeHtml(langDotColor)};"></span>${escapeHtml(p.language)}</span>`);
  }
  if (p.license) {
    parts.push(`<span class="repo-kicker-item">${escapeHtml(p.license)}</span>`);
  }
  if (updatedShort) {
    parts.push(`<span class="repo-kicker-item" title="${escapeHtml(timeTitle)}">更新于 ${escapeHtml(updatedShort)}</span>`);
  }
  return parts.join('<span class="repo-kicker-sep" aria-hidden="true">·</span>');
}

function buildProjectStatsHtml(p) {
  const starHtml = p.stars > 0
    ? `<span class="stat-item star-lit" title="星标数">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9L12 3z"/></svg>
                <span>${p.stars}</span>
              </span>`
    : "";
  const catHtml = p.category ? `<span class="repo-cat-label">${escapeHtml(p.category)}</span>` : "";
  if (starHtml && catHtml) return `${starHtml}<span class="repo-kicker-sep" aria-hidden="true">·</span>${catHtml}`;
  return `${starHtml}${catHtml}`;
}

function buildProjectActionsHtml(p) {
  return `
              ${p.homepage ? `<a class="repo-demo-btn" href="${escapeHtml(p.homepage)}" target="_blank" rel="noopener" aria-label="打开 ${escapeHtml(p.name)} 在线演示"><span>在线演示</span><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8"/></svg></a>` : ""}
              <a class="repo-source-btn" href="${escapeHtml(p.url)}" target="_blank" rel="noopener" aria-label="打开 ${escapeHtml(p.name)} GitHub 源码">
                ${GITHUB_MARK_SOLID_16}
                <span>源码</span>
              </a>`;
}

function bindPreviewImage(img, previewUrl) {
  const box = img.closest(".repo-preview");
  const markLoaded = (instant) => {
    if (!img.isConnected) return;
    if (previewUrl) decodedPreviewUrls.add(previewUrl);
    if (box) box.classList.remove("is-fallback");
    if (instant) img.classList.add("is-instant");
    img.classList.add("loaded");
  };
  if (img.complete && img.naturalWidth > 0) {
    markLoaded(true);
    return;
  }
  img.addEventListener("load", () => markLoaded(false), { once: true });
  img.addEventListener("error", () => {
    if (box) box.classList.add("is-fallback");
    img.remove();
  }, { once: true });
}

function swapPreviewImageSmooth(previewEl, previewUrl) {
  if (!previewEl) return;
  const currentImg = previewEl.querySelector(".repo-preview-img");
  if (!previewUrl) {
    if (currentImg) currentImg.remove();
    previewEl.classList.add("is-fallback");
    return;
  }
  if (currentImg && (currentImg.dataset.previewUrl || currentImg.getAttribute("src") || "") === previewUrl) {
    return;
  }
  const pre = new Image();
  pre.decoding = "async";
  const apply = () => {
    if (!previewEl.isConnected) return;
    if (previewEl.dataset.pendingPreview !== previewUrl) return;
    decodedPreviewUrls.add(previewUrl);
    previewEl.classList.remove("is-fallback");
    let target = previewEl.querySelector(".repo-preview-img");
    if (!target) {
      target = document.createElement("img");
      target.className = "repo-preview-img is-instant loaded";
      target.alt = "";
      target.loading = "eager";
      target.decoding = "auto";
      target.draggable = false;
      previewEl.appendChild(target);
    } else {
      target.classList.add("is-instant", "loaded");
    }
    target.dataset.previewUrl = previewUrl;
    target.src = previewUrl;
  };
  previewEl.dataset.pendingPreview = previewUrl;
  pre.addEventListener("load", () => {
    if (typeof pre.decode === "function") pre.decode().then(apply).catch(apply);
    else apply();
  }, { once: true });
  pre.addEventListener("error", () => {
    if (!previewEl.isConnected || previewEl.dataset.pendingPreview !== previewUrl) return;
    if (!previewEl.querySelector(".repo-preview-img")) previewEl.classList.add("is-fallback");
  }, { once: true });
  pre.src = previewUrl;
}

function patchExistingProjectCards(existingCards, visible, filteredCount) {
  const fallbackLang = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
  existingCards.forEach((card, idx) => {
    const p = visible[idx];
    if (!p) return;
    const updatedExact = formatLocalDateTime(p.updatedAt || p.updated);
    const updatedShort = updatedExact ? updatedExact.slice(0, 10) : "";
    const createdExact = formatLocalDateTime(p.createdAt);
    const timeTitle = createdExact ? `创建于 ${createdExact}，更新于 ${updatedExact}` : `更新于 ${updatedExact}`;
    const langDotColor = readableLangColor(p.language, fallbackLang);
    const langRgb = hexToRgbTriplet(langDotColor);
    const previewUrl = getProjectPreviewUrl(p);
    const descText = cleanProjectDescription(p.desc, p.homepage) || "暂无仓库简介";

    card.dataset.href = p.url;
    const previewEl = card.querySelector(".repo-preview");
    if (previewEl) {
      previewEl.style.setProperty("--lang-color", langDotColor);
      previewEl.style.setProperty("--lang-rgb", langRgb);
      previewEl.dataset.previewTone = getPreviewTone(p.name, Boolean(repoPreviewsDark[p.name]));
      swapPreviewImageSmooth(previewEl, previewUrl);
    }
    const kickerEl = card.querySelector(".repo-kicker");
    if (kickerEl) kickerEl.innerHTML = buildProjectKickerHtml(p, langDotColor, updatedShort, timeTitle);
    const descEl = card.querySelector(".project-desc");
    if (descEl) {
      descEl.textContent = descText;
      descEl.title = descText;
    }
    const statsEl = card.querySelector(".repo-stats");
    if (statsEl) statsEl.innerHTML = buildProjectStatsHtml(p);
    const actionsEl = card.querySelector(".repo-actions");
    if (actionsEl) actionsEl.innerHTML = buildProjectActionsHtml(p);
  });
  const expandBtn = document.getElementById("toggle-expand");
  if (expandBtn) {
    expandBtn.textContent = state.expanded ? "收起项目列表" : `展开其余 ${filteredCount - COLLAPSE_LIMIT} 个项目`;
  }
}

export function renderProjects(animate = true, options = {}) {
  const grid = document.getElementById("projects-grid");
  if (!grid) return;
  const filtered = state.repos.filter((r) => state.activeCategory === "all" || r.category === state.activeCategory);
  const visible = state.expanded ? filtered : filtered.slice(0, COLLAPSE_LIMIT);
  const soloClass = visible.length === 1 ? "solo" : (visible.length === 2 ? "pair" : "");

  if (!visible.length) {
    state.renderSigs.projects = "";
    grid.innerHTML = `<div class="card card-sm repo-card repo-empty" style="cursor:default;min-height:110px;padding:24px;justify-content:center;align-items:center;color:var(--text-muted);">暂时没有读到公开项目，点刷新按钮再试一次</div>`;
    return;
  }

  const projectSig = JSON.stringify([
    state.activeCategory,
    state.expanded,
    visible.map((p) => [
      p.name,
      p.updatedAt || p.updated || "",
      p.desc,
      p.homepage,
      p.language,
      p.license,
      p.sizeKb,
      p.category,
      p.stars,
      p.forks,
      p.openIssues,
      getProjectPreviewUrl(p)
    ])
  ]);
  if (state.renderSigs.projects === projectSig && !options.force) return;
  state.renderSigs.projects = projectSig;

  const existingCards = Array.from(grid.querySelectorAll(":scope > .repo-card[data-repo-name]"));
  const canPatch = !options.stagger && !options.force
    && existingCards.length === visible.length
    && existingCards.every((el, idx) => el.dataset.repoName === visible[idx].name);
  if (canPatch) {
    patchExistingProjectCards(existingCards, visible, filtered.length);
    return;
  }

  const swapStagger = Boolean(options.stagger) && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const myGen = ++projectsSwapGen;
  const fallbackLang = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();

  const cardsHtml = visible.map((p) => {
    const primaryUrl = p.url;
    const updatedExact = formatLocalDateTime(p.updatedAt || p.updated);
    const updatedShort = updatedExact ? updatedExact.slice(0, 10) : "";
    const createdExact = formatLocalDateTime(p.createdAt);
    const timeTitle = createdExact ? `创建于 ${createdExact}，更新于 ${updatedExact}` : `更新于 ${updatedExact}`;
    const langDotColor = readableLangColor(p.language, fallbackLang);
    const langRgb = hexToRgbTriplet(langDotColor);
    const previewUrl = getProjectPreviewUrl(p);
    const alreadyReady = Boolean(previewUrl && decodedPreviewUrls.has(previewUrl));
    const descText = cleanProjectDescription(p.desc, p.homepage) || "暂无仓库简介";

    return `
      <article class="card repo-card ${soloClass}" data-repo-name="${escapeHtml(p.name)}" data-href="${escapeHtml(primaryUrl)}" role="link" tabindex="0" aria-label="${escapeHtml(p.name)}，点击打开 GitHub 仓库">
        <div class="repo-preview${previewUrl ? "" : " is-fallback"}" data-preview-tone="${escapeHtml(getPreviewTone(p.name, Boolean(repoPreviewsDark[p.name])))}" style="--lang-color:${escapeHtml(langDotColor)};--lang-rgb:${langRgb};">
          <div class="repo-preview-fallback" aria-hidden="true">
            <span class="repo-fallback-meta">
              <span class="repo-fallback-name">${escapeHtml(p.name)}</span>
              ${p.language ? `<span class="repo-fallback-lang"><span class="repo-fallback-dot"></span>${escapeHtml(p.language)}</span>` : ""}
            </span>
            <span class="repo-fallback-lines"><span></span><span></span><span></span></span>
          </div>
          ${previewUrl ? `<img class="repo-preview-img${alreadyReady ? " is-instant loaded" : ""}" src="${escapeHtml(previewUrl)}" data-preview-url="${escapeHtml(previewUrl)}" alt="" loading="eager" decoding="auto" draggable="false" />` : ""}
        </div>
        <div class="repo-body">
          <h3 class="project-name">${escapeHtml(p.name)}</h3>
          <div class="repo-kicker num">${buildProjectKickerHtml(p, langDotColor, updatedShort, timeTitle)}</div>
          <p class="project-desc" title="${escapeHtml(descText)}">${escapeHtml(descText)}</p>
          ${renderProjectDemo(p.name)}
        </div>
        <div class="repo-bottom">
          <div class="repo-footer">
            <div class="repo-stats num">${buildProjectStatsHtml(p)}
            </div>
            <div class="repo-actions">${buildProjectActionsHtml(p)}
            </div>
          </div>
        </div>
      </article>
    `;
  }).join("");

  const toggleHtml = filtered.length > COLLAPSE_LIMIT
    ? `<div class="expand-wrap"><button id="toggle-expand" class="btn btn-ghost btn-sm" type="button">${state.expanded ? "收起项目列表" : `展开其余 ${filtered.length - COLLAPSE_LIMIT} 个项目`}</button></div>`
    : "";

  grid.innerHTML = cardsHtml + toggleHtml;
  // 统一监听预览图状态；已解码完成或缓存命中的图片立即跳过淡入避免闪白
  grid.querySelectorAll(".repo-preview-img").forEach((img) => {
    bindPreviewImage(img, img.dataset.previewUrl || img.getAttribute("src") || "");
  });
  if (swapStagger) {
    const cards = Array.from(grid.querySelectorAll(".repo-card"));
    cards.forEach((card, idx) => {
      card.style.setProperty("--swap-delay", `${Math.min(idx, 5) * 38}ms`);
      card.classList.add("is-swap-in");
    });
    window.setTimeout(() => {
      if (myGen !== projectsSwapGen) return;
      cards.forEach((card) => {
        card.classList.remove("is-swap-in");
        card.style.removeProperty("--swap-delay");
      });
    }, 520);
  }
  bindProjectDemos(grid);
  bindSpotlight(grid);
  emitAppEvent("reveals:refresh");
  measureSections();

  grid.querySelectorAll(".repo-card[data-href]").forEach((card) => {
    card.addEventListener("click", (e) => {
      if (e.target.closest("a, button, input, .project-demo")) return;
      window.open(card.dataset.href, "_blank", "noopener");
    });
    card.addEventListener("keydown", (e) => {
      if (e.target.closest("a, button, input, .project-demo")) return;
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        window.open(card.dataset.href, "_blank", "noopener");
      }
    });
  });

  const expandBtn = document.getElementById("toggle-expand");
  if (expandBtn) {
    expandBtn.addEventListener("click", () => {
      state.expanded = !state.expanded;
      renderProjects(true, { stagger: true });
    });
  }
}

export function refreshProjectHighlighter(instant = false) {
  if (projectFilterHighlighter) projectFilterHighlighter.refresh(instant);
}

let relatedPulseCard = null;
let relatedPulseTimer = 0;

/* 从技能胶囊跳到对应开源项目卡：必要时先展开全部项目，再居中滚动并做两下呼吸高亮 */
export function focusProjectCard(repoName, options = {}) {
  const name = String(repoName || "").trim();
  if (!name) return false;
  const pulse = options.pulse !== false;
  const findCard = () => Array.from(document.querySelectorAll(".repo-card[data-repo-name]")).find((el) => el.dataset.repoName === name) || null;
  let card = findCard();
  if (!card) {
    state.activeCategory = "all";
    state.expanded = true;
    renderToolbar();
    renderProjects(false);
    card = findCard();
  }
  if (!card) return false;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const scrollToCard = () => {
    card.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
  };
  requestAnimationFrame(() => requestAnimationFrame(scrollToCard));
  if (pulse) {
    clearTimeout(relatedPulseTimer);
    if (relatedPulseCard && relatedPulseCard !== card) relatedPulseCard.classList.remove("is-related-pulse");
    card.classList.remove("is-related-pulse");
    relatedPulseCard = card;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (relatedPulseCard !== card) return;
      card.classList.add("is-related-pulse");
      relatedPulseTimer = setTimeout(() => {
        card.classList.remove("is-related-pulse");
        if (relatedPulseCard === card) relatedPulseCard = null;
      }, 1900);
    }));
  }
  return true;
}
