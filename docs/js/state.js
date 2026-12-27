
export const GITHUB_USER = "sysyqy";
export const EXCLUDE_REPOS = new Set(["sysyqy", "sysyqy.github.io"]);
export const CACHE_KEY = "sysyqy-gh-v9";
export const EVENTS_CACHE_KEY = "sysyqy-events-v4";
export const REPOS_CACHE_KEY = "sysyqy-repos-v1";
export const CACHE_TTL_MS = 60 * 1000;
export const REPOS_CACHE_TTL_MS = 5 * 60 * 1000;
export const EVENTS_CACHE_TTL_MS = 5 * 60 * 1000;
export const FEATURED_REPOS = ["recframe", "livephoto", "watch-echo", "ai-workflow"];
export const REPO_PREVIEWS = {
  afterglow: "assets/previews/afterglow.webp",
  livephoto: "assets/previews/livephoto.webp",
  recframe: "assets/previews/recframe.webp",
  "ai-workflow": "assets/previews/ai-workflow.webp",
  "watch-echo": "assets/previews/watch-echo.webp"
};
export const COLLAPSE_LIMIT = 4;
export const EVENTS_LIMIT = 24;
export const EVENTS_COLLAPSED = 4;
export const MAX_EVENTS_PER_REPO = 10;
export const EVENT_FOLD_WINDOW_MS = 45 * 60 * 1000;
export const GITHUB_EVENTS_API = `https://api.github.com/users/${GITHUB_USER}/events/public?per_page=100`;
export const GITHUB_REPOS_API = `https://api.github.com/users/${GITHUB_USER}/repos?type=owner&sort=updated&per_page=100`;

export const DEFAULT_CONTENT = {
  profile: {
    signature: "sysyqy",
    serveMotto: "Serve the people",
    motto: "一切优秀的作品  皆始于一个敢迈出的开始\n绝非一步到位的构想",
    bio: "既然随时都可以开始 那为什么不是现在"
  },
  socials: [
    {
      brand: "youtube",
      name: "YouTube",
      handle: "sysyqy",
      url: "https://www.youtube.com/@sysyqy",
      desc: "s.q.y"
    },
    {
      brand: "bilibili",
      name: "哔哩哔哩",
      handle: "sysyqy",
      url: "https://space.bilibili.com/1076254026",
      desc: "江山如此多娇"
    },
    {
      brand: "xiaohongshu",
      name: "小红书",
      handle: "sysyqy",
      url: "https://www.xiaohongshu.com/user/profile/66c89f7d000000001d0213a7",
      desc: "江山如此多娇，你也要一直开心呀。内容“虚构”"
    },
    {
      brand: "douyin",
      name: "抖音",
      handle: "sysyqy",
      url: "https://www.douyin.com/user/MS4wLjABAAAAOtWEwr5aElwF272-b5SJ_Mq2UyH5fte8-qaBERSwgA1rcu7qg7MSJba2QMf7UOw6",
      desc: "江山如此多娇 我想 你也要一直开心呀～"
    }
  ],
  gallery: []
};

export const state = {
  content: DEFAULT_CONTENT,
  contentStatus: "loading",
  contentError: "",
  activity: null,
  channels: {},
  repoPreviews: {},
  repos: [],
  publicRepos: [],
  events: [],
  eventsExpanded: false,
  projectsSource: "",
  activeCategory: "all",
  expanded: false,
  galleryFilter: "all",
  galleryIndex: 0,
  galleryList: [],
  gallerySuppressClick: false,
  galleryWallOpen: false,
  galleryWallView: "time",
  galleryWallFilter: "all",
  galleryWallPlace: "all",
  galleryWallItems: [],
  lightboxOpen: false,
  lightboxLastFocus: null,
  lightboxSource: "gallery",
  lightboxList: null,
  lightboxIndex: 0,
  renderSigs: {},
  liveTodayPushCount: 0,
  heatmapBaseTotal: 0,
  heatmapBoost: 0
};

/* 页面滚动锁：引用计数 + 滚动条占位补偿，避免弹窗开关引起横向偏移 */
export const pageScrollLockOwners = new Set();
export let pageScrollLockSnapshot = null;
let modalOriginResetTimer = 0;

export function lockPageScroll(owner = "overlay") {
  const key = String(owner || "overlay");
  const html = document.documentElement;
  if (modalOriginResetTimer) {
    clearTimeout(modalOriginResetTimer);
    modalOriginResetTimer = 0;
  }
  if (key === "lightbox") html.classList.add("lightbox-open");
  if (key === "gallery-wall") html.classList.add("gallery-wall-lock");
  if (pageScrollLockOwners.has(key)) return;
  pageScrollLockOwners.add(key);
  if (pageScrollLockSnapshot) return;
  const scrollTop = window.scrollY || html.scrollTop || 0;
  html.style.setProperty("--modal-origin-y", `${Math.round(scrollTop + window.innerHeight * 0.5)}px`);
  const beforeClientWidth = html.clientWidth;
  const stableGutter = typeof getComputedStyle === "function" && getComputedStyle(html).scrollbarGutter.includes("stable");
  html.classList.add("page-scroll-locked");
  const lostWidth = stableGutter ? 0 : Math.max(0, html.clientWidth - beforeClientWidth);
  pageScrollLockSnapshot = {
    scrollTop,
    paddingRight: html.style.paddingRight || "",
    scrollbarGap: html.style.getPropertyValue("--scroll-lock-gutter") || "",
    hadGutter: html.style.getPropertyValue("--scroll-lock-gutter") !== ""
  };
  if (lostWidth > 0) {
    html.style.setProperty("--scroll-lock-gutter", `${lostWidth}px`);
    html.style.paddingRight = `${lostWidth}px`;
  }
}

export function unlockPageScroll(owner = "overlay") {
  const key = String(owner || "overlay");
  const html = document.documentElement;
  if (key === "lightbox") html.classList.remove("lightbox-open");
  if (key === "gallery-wall") html.classList.remove("gallery-wall-lock");
  if (!pageScrollLockOwners.has(key)) return;
  pageScrollLockOwners.delete(key);
  if (pageScrollLockOwners.size > 0) return;
  html.classList.remove("page-scroll-locked");
  const snapshot = pageScrollLockSnapshot;
  pageScrollLockSnapshot = null;
  if (modalOriginResetTimer) clearTimeout(modalOriginResetTimer);
  modalOriginResetTimer = window.setTimeout(() => {
    modalOriginResetTimer = 0;
    if (pageScrollLockOwners.size === 0) html.style.removeProperty("--modal-origin-y");
  }, 340);
  if (!snapshot) return;
  if (snapshot.hadGutter) html.style.setProperty("--scroll-lock-gutter", snapshot.scrollbarGap);
  else html.style.removeProperty("--scroll-lock-gutter");
  html.style.paddingRight = snapshot.paddingRight;
  if (Math.abs((window.scrollY || html.scrollTop || 0) - snapshot.scrollTop) > 1.5) {
    const prevBehavior = html.style.scrollBehavior;
    html.style.scrollBehavior = "auto";
    window.scrollTo(0, snapshot.scrollTop);
    html.style.scrollBehavior = prevBehavior;
  }
}

/* 轻量事件总线：布局变化与内容渲染后的联动都走这里，避免模块之间互相摸 DOM */
const appEventListeners = new Map();

export function onAppEvent(type, handler) {
  if (!appEventListeners.has(type)) appEventListeners.set(type, new Set());
  appEventListeners.get(type).add(handler);
  return () => {
    const set = appEventListeners.get(type);
    if (!set) return;
    set.delete(handler);
    if (!set.size) appEventListeners.delete(type);
  };
}

export function emitAppEvent(type, detail) {
  const set = appEventListeners.get(type);
  if (!set || !set.size) return;
  Array.from(set).forEach((handler) => {
    try {
      handler(detail);
    } catch (err) {
      console.error(err);
    }
  });
}
