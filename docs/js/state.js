
export const GITHUB_USER = "sysyqy";
export const EXCLUDE_REPOS = new Set(["sysyqy", "sysyqy.github.io"]);
export const CACHE_KEY = "sysyqy-gh-v9";
export const EVENTS_CACHE_KEY = "sysyqy-events-v4";
export const REPOS_CACHE_KEY = "sysyqy-repos-v1";
export const CACHE_TTL_MS = 60 * 1000;
export const REPOS_CACHE_TTL_MS = 5 * 60 * 1000;
export const EVENTS_CACHE_TTL_MS = 5 * 60 * 1000;
export const FEATURED_REPOS = ["afterglow"];
export const REPO_PREVIEWS = {
  afterglow: "assets/previews/afterglow.webp",
  "ai-workflow": "assets/previews/ai-workflow.webp"
};
export const COLLAPSE_LIMIT = 4;
export const EVENTS_LIMIT = 24;
export const EVENTS_COLLAPSED = 5;
export const MAX_EVENTS_PER_REPO = 10;
export const EVENT_FOLD_WINDOW_MS = 45 * 60 * 1000;
export const GITHUB_EVENTS_API = `https://api.github.com/users/${GITHUB_USER}/events/public?per_page=100`;
export const GITHUB_REPOS_API = `https://api.github.com/users/${GITHUB_USER}/repos?type=owner&sort=updated&per_page=100`;

export const DEFAULT_CONTENT = {
  profile: {
    signature: "sysyqy",
    serveMotto: "Serve the people",
    motto: "一切优秀的作品  皆始于一个敢迈出的开始\n绝非一步到位的构想",
    bio: "既然随时都可以开始，那为什么不是现在。"
  },
  about: [
    {
      id: "photography",
      icon: "camera",
      title: "摄影与影像",
      desc: "拍鸟，也拍城市和山野里的光影",
      intro: "常带一支长焦在林子和水边等鸟，也会在清晨和傍晚拍城市与山野的光线",
      directionsTitle: "拍摄方向与记录",
      directions: [
        { name: "鸟类摄影", desc: "记录湿地、林地与城市公园里的鸟类行为和季节变化" },
        { name: "风光与人文", desc: "拍清晨傍晚的天气、山野层次和街区的日常片段" },
        { name: "天文观测", desc: "记月相、认星座，偶尔守着日子等一场流星或月食" }
      ],
      awards: [],
      link: { label: "查看摄影集", href: "#gallery" }
    },
    {
      id: "tools",
      icon: "terminal",
      title: "写点实用的东西",
      desc: "嫌重复操作麻烦，随手写点 Python 和脚本解决",
      intro: "主要用脚本处理文件整理、批量任务和网页小功能",
      link: { label: "查看开源项目", href: "#projects" }
    },
    {
      id: "notes",
      icon: "book",
      title: "记笔记和踩坑教程",
      desc: "把配环境和踩过的坑记成笔记，留着自查",
      intro: "遇到配置问题和排障过程会顺手记下来，整理成可以回看的步骤",
      topics: [
        { title: "排障与踩坑记录", desc: "记录问题现象、排查过程和最后生效的处理方式" },
        { title: "Markdown 整理", desc: "用 Markdown 归档命令、配置片段和操作步骤" },
        { title: "文档与示意图", desc: "给笔记和项目页面配简洁的示意图与结构说明" }
      ],
      link: { label: "查看开源项目", href: "#projects" }
    }
  ],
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
  gallery: [],
  skills: [
    { id: "python", name: "Python", cat: "自动化脚本", desc: "处理文件整理、数据清洗和公开接口抓取", chips: ["文件整理", "数据处理", "接口抓取"], related: [{ repo: "watch-echo", label: "Watch it" }, { repo: "afterglow", label: "Afterglow" }] },
    { id: "powershell", name: "PowerShell", cat: "Windows 命令行", desc: "批量整理文件、检查系统状态和处理计划任务", chips: ["批处理", "系统检查", "任务计划"], related: [{ repo: "ai-workflow", label: "AI Workflow" }] },
    { id: "shell", name: "Shell / Bash", cat: "命令行", desc: "在 Linux 和 macOS 上写初始化、备份与定时任务脚本", chips: ["初始化", "日志处理", "跨平台"], related: [{ repo: "ai-workflow", label: "AI Workflow" }] },
    { id: "web", name: "HTML / CSS", cat: "页面排版", desc: "用原生 HTML 和 CSS 搭静态页面、响应式布局与深浅主题", chips: ["语义结构", "响应式", "双主题"], related: [{ repo: "afterglow", label: "Afterglow" }] },
    { id: "js", name: "JavaScript", cat: "前端交互", desc: "写页面交互、Canvas 绘制和公开接口的数据同步", chips: ["DOM 交互", "Canvas", "接口请求"], related: [{ repo: "afterglow", label: "Afterglow" }] },
    { id: "git", name: "Git & GitHub", cat: "版本管理", desc: "用 Git 管理代码版本，用 GitHub Pages 与 Actions 部署站点", chips: ["提交管理", "Actions", "Pages"], related: [{ repo: "ai-workflow", label: "AI Workflow" }] }
  ]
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
  activeAboutId: "photography",
  projectsSource: "",
  activeCategory: "all",
  activeSkillId: "python",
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

export function lockPageScroll(owner = "overlay") {
  const key = String(owner || "overlay");
  const html = document.documentElement;
  if (key === "lightbox") html.classList.add("lightbox-open");
  if (key === "gallery-wall") html.classList.add("gallery-wall-lock");
  if (pageScrollLockOwners.has(key)) return;
  pageScrollLockOwners.add(key);
  if (pageScrollLockSnapshot) return;
  const scrollTop = window.scrollY || html.scrollTop || 0;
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
