const GITHUB_USER = "sysyqy";
const EXCLUDE_REPOS = new Set(["sysyqy", "sysyqy.github.io"]);
const CACHE_KEY = "sysyqy-gh-v9";
const EVENTS_CACHE_KEY = "sysyqy-events-v4";
const REPOS_CACHE_KEY = "sysyqy-repos-v1";
const CACHE_TTL_MS = 60 * 1000;
const REPOS_CACHE_TTL_MS = 5 * 60 * 1000;
const EVENTS_CACHE_TTL_MS = 5 * 60 * 1000;
const FEATURED_REPOS = ["afterglow"];
const REPO_PREVIEWS = {
  afterglow: "assets/previews/afterglow.webp",
  "ai-workflow": "assets/previews/ai-workflow.webp"
};
let liveApiBlocked = false;
const COLLAPSE_LIMIT = 4;
const EVENTS_LIMIT = 24;
const EVENTS_COLLAPSED = 5;
const MAX_EVENTS_PER_REPO = 10;
const EVENT_FOLD_WINDOW_MS = 45 * 60 * 1000;
const GITHUB_EVENTS_API = `https://api.github.com/users/${GITHUB_USER}/events/public?per_page=100`;
const GITHUB_REPOS_API = `https://api.github.com/users/${GITHUB_USER}/repos?type=owner&sort=updated&per_page=100`;

/* 隐私模式 / 内置浏览器下 storage 可能直接抛错，统一安全读写 */
function safeStorageGet(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeStorageSet(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // 忽略存储失败
  }
}

function safeSessionGet(key) {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSessionSet(key, value) {
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // 忽略存储失败
  }
}

const CATEGORY_RULES = [
  { name: "AI 与效率", topics: ["ai", "ai-workflow", "agent", "agents", "llm", "prompt", "prompt-engineering", "claude-code", "codex", "antigravity"] },
  { name: "小工具", topics: ["tool", "tools", "cli", "script", "scripts", "utility", "desktop", "automation", "windows"] },
  { name: "教程与笔记", topics: ["guide", "guides", "tutorial", "notes", "note", "docs", "learning", "awesome"] }
];

const ABOUT_ICONS = {
  camera: '<path d="M4 8.5A2.5 2.5 0 016.5 6h1.6l1.2-2h5.4l1.2 2h1.6A2.5 2.5 0 0120 8.5v9A2.5 2.5 0 0117.5 20h-11A2.5 2.5 0 014 17.5v-9z"/><circle cx="12" cy="13" r="3.4"/>',
  terminal: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M8 10l3 2.5L8 15M13 15h3"/>',
  cube: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 016.5 3H12v18H6.5A2.5 2.5 0 014 18.5v-13z"/><path d="M20 5.5A2.5 2.5 0 0017.5 3H12v18h5.5a2.5 2.5 0 002.5-2.5v-13z"/>',
  code: '<path d="M8 7L3 12l5 5M16 7l5 5-5 5M13.5 4.5l-3 15"/>',
  spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z"/>',
  heart: '<path d="M12 20.5s-7-4.5-9-9.2C1.6 7.8 4 4.5 7.4 4.5c2 0 3.5 1.1 4.6 2.6 1.1-1.5 2.6-2.6 4.6-2.6 3.4 0 5.8 3.3 4.4 6.8-2 4.7-9 9.2-9 9.2z"/>'
};

const SKILL_ICONS = {
  python: '<path d="M8 7a4 4 0 014-4h2a3 3 0 013 3v4H9a3 3 0 00-3 3v2"/><path d="M16 17a4 4 0 01-4 4h-2a3 3 0 01-3-3v-4h8a3 3 0 003-3V9"/>',
  powershell: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M8 10l3 2.5L8 15M13 15h3"/>',
  shell: '<path d="M5 7l5 5-5 5M12 17h7"/>',
  web: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 9h18M9 21V9"/>',
  js: '<path d="M8 7L3 12l5 5M16 7l5 5-5 5M13.5 4.5l-3 15"/>',
  git: '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="12" cy="18" r="2.5"/><path d="M6 8.5v2.5c0 2 2 3 6 3s6-1 6-3V8.5M12 14v1.5"/>',
};

const GITHUB_MARK_SOLID_16 = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"/></svg>';

const SOCIAL_LOGOS = {
  youtube: '<svg viewBox="0 0 28 20" fill="none" aria-hidden="true"><rect x="0.5" y="0.5" width="27" height="19" rx="5" fill="#FF0033"/><path d="M11.4 6.2 19.2 10l-7.8 3.8V6.2z" fill="#ffffff"/></svg>',
  bilibili: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M6 5h12a3.5 3.5 0 0 1 3.5 3.5v5.8a3.5 3.5 0 0 1-3.5 3.5H6a3.5 3.5 0 0 1-3.5-3.5V8.5A3.5 3.5 0 0 1 6 5Zm2.9 3.6a1.3 1.3 0 0 1 1.3 1.3v2.2a1.3 1.3 0 1 1-2.6 0V9.9a1.3 1.3 0 0 1 1.3-1.3Zm6.2 0a1.3 1.3 0 0 1 1.3 1.3v2.2a1.3 1.3 0 1 1-2.6 0V9.9a1.3 1.3 0 0 1 1.3-1.3Z"/><path d="M7.3 3.2 9.6 5M16.7 3.2 14.4 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  xiaohongshu: '<svg viewBox="0 0 52 22" fill="none" aria-hidden="true"><text x="26" y="15.2" text-anchor="middle" font-size="11.2" font-weight="800" letter-spacing="0.2" font-family="PingFang SC, Hiragino Sans GB, Microsoft YaHei, Noto Sans SC, sans-serif" fill="#ffffff">小红书</text></svg>',
  douyin: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M16.6 3c.45 2.15 1.8 3.5 3.9 3.8v2.85a7.3 7.3 0 0 1-3.9-1.25v6.1a5.95 5.95 0 1 1-5.95-5.95c.35 0 .68.03 1 .09v3.05a2.95 2.95 0 1 0 2 2.81V3h2.95z" fill="#25F4EE" transform="translate(-0.85 -0.45)"/><path d="M16.6 3c.45 2.15 1.8 3.5 3.9 3.8v2.85a7.3 7.3 0 0 1-3.9-1.25v6.1a5.95 5.95 0 1 1-5.95-5.95c.35 0 .68.03 1 .09v3.05a2.95 2.95 0 1 0 2 2.81V3h2.95z" fill="#FE2C55" transform="translate(0.85 0.45)"/><path d="M16.6 3c.45 2.15 1.8 3.5 3.9 3.8v2.85a7.3 7.3 0 0 1-3.9-1.25v6.1a5.95 5.95 0 1 1-5.95-5.95c.35 0 .68.03 1 .09v3.05a2.95 2.95 0 1 0 2 2.81V3h2.95z" fill="currentColor"/></svg>'
};

const SOCIAL_WATERMARKS = {
  youtube: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M21.6 7.2a2.7 2.7 0 0 0-1.9-1.9C18 4.8 12 4.8 12 4.8s-6 0-7.7.5A2.7 2.7 0 0 0 2.4 7.2 28.4 28.4 0 0 0 2 12a28.4 28.4 0 0 0 .4 4.8 2.7 2.7 0 0 0 1.9 1.9c1.7.5 7.7.5 7.7.5s6 0 7.7-.5a2.7 2.7 0 0 0 1.9-1.9A28.4 28.4 0 0 0 22 12a28.4 28.4 0 0 0-.4-4.8zM10 8.7v6.6l5.7-3.3L10 8.7z"/></svg>',
  bilibili: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M6 5h12a3.5 3.5 0 0 1 3.5 3.5v5.8a3.5 3.5 0 0 1-3.5 3.5H6a3.5 3.5 0 0 1-3.5-3.5V8.5A3.5 3.5 0 0 1 6 5Zm2.9 3.6a1.3 1.3 0 0 1 1.3 1.3v2.2a1.3 1.3 0 1 1-2.6 0V9.9a1.3 1.3 0 0 1 1.3-1.3Zm6.2 0a1.3 1.3 0 0 1 1.3 1.3v2.2a1.3 1.3 0 1 1-2.6 0V9.9a1.3 1.3 0 0 1 1.3-1.3Z"/></svg>',
  xiaohongshu: '<svg viewBox="0 0 96 96" fill="none" aria-hidden="true"><rect x="7" y="31" width="82" height="34" rx="10" stroke="currentColor" stroke-width="3"/><text x="48" y="55.2" text-anchor="middle" font-size="17" font-weight="800" letter-spacing="1.4" font-family="PingFang SC, Hiragino Sans GB, Microsoft YaHei, Noto Sans SC, sans-serif" fill="currentColor">小红书</text></svg>',
  douyin: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16.6 3c.45 2.15 1.8 3.5 3.9 3.8v2.85a7.3 7.3 0 0 1-3.9-1.25v6.1a5.95 5.95 0 1 1-5.95-5.95c.35 0 .68.03 1 .09v3.05a2.95 2.95 0 1 0 2 2.81V3h2.95z"/></svg>'
};

const SOCIAL_AVATARS = {
  youtube: { src: "avatars/youtube.webp", fallback: "assets/avatar.png" },
  bilibili: { src: "avatars/bilibili.webp", fallback: "assets/avatar.png" },
  xiaohongshu: { src: "avatars/xiaohongshu.webp", fallback: "assets/avatar.png" },
  douyin: { src: "assets/avatar.png", fallback: "assets/avatar.png" }
};

const SOCIAL_NAMES = {
  youtube: "YouTube",
  bilibili: "哔哩哔哩",
  xiaohongshu: "小红书",
  douyin: "抖音"
};

const EVENT_ICONS = {
  push: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M3 12h6M15 12h6"/></svg>',
  create: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  release: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.6 13.4l-7.2 7.2a2 2 0 01-2.8 0L3 13V3h10l7.6 7.6a2 2 0 010 2.8z"/><circle cx="7.5" cy="7.5" r="1.2" fill="currentColor" stroke="none"/></svg>'
};

const COMMIT_PREFIX_RE = /^(?:feat|fix|docs|chore|style|refactor|perf|test|build|ci|revert)(?:\([^)]*\))?!?:\s*/i;
/* 过滤规则里的内部词用转义写法保存，避免明文留在仓库里 */
const PRIVATE_TITLE_RE = /(?:隐私|泄露|\u5907\u4efd\u4f4d\u7f6e|改写历史|遗留问题|取证脚本|第\s*\d+\s*回合|版块[一二三四五六\d]+|收官|丝滑化|脱敏|\u9e1f\u5e93|\u0073\u0070\u0061\u0064\u0065)/i;
const CLEAN_EVENT_TITLE = "优化页面细节与代码维护";
const EVENT_EN_MAP = {
  "initial release": "发布初始版本",
  "initial commit": "创建初始提交",
  "first commit": "创建初始提交",
  "update readme": "更新项目说明",
  "update readme.md": "更新项目说明",
  "add readme": "补充项目说明",
  "sync profile repositories": "同步个人简介仓库列表"
};
const EVENT_EN_PREFIX = [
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

function cleanEventTitle(raw) {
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

function eventTimeValue(ev) {
  const v = Date.parse((ev && ev.time) || "");
  return Number.isNaN(v) ? 0 : v;
}

/* 跨仓库均衡：单仓限流、相近推送折叠、清洗后的同名项去重 */
function curateEvents(items, limit = EVENTS_LIMIT) {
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

const DEFAULT_CONTENT = {
  profile: {
    signature: "sysyqy",
    serveMotto: "Serve the people",
    motto: "一切优秀的作品  皆始于一个敢迈出的开始\n绝非一步到位的构想",
    bio: "既然随时都可以开始，那为什么不是现在"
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
        { name: "风光与人文", desc: "拍清晨傍晚的天气、山野层次和街区的日常片段" }
      ],
      awards: [],
      link: { label: "查看摄影集", href: "#gallery" }
    },
    {
      id: "tools",
      icon: "terminal",
      title: "写点顺手的小工具",
      desc: "嫌重复操作麻烦，随手写点 Python 和脚本解决",
      intro: "主要用脚本处理文件整理、批量任务和网页小功能"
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
    { id: "python", name: "Python", cat: "自动化脚本", desc: "处理文件整理、数据清洗和公开接口抓取", chips: ["文件整理", "数据处理", "接口抓取"] },
    { id: "powershell", name: "PowerShell", cat: "Windows 命令行", desc: "批量整理文件、检查系统状态和处理计划任务", chips: ["批处理", "系统检查", "任务计划"] },
    { id: "shell", name: "Shell / Bash", cat: "命令行", desc: "在 Linux 和 macOS 上写初始化、备份与定时任务脚本", chips: ["初始化", "日志处理", "跨平台"] },
    { id: "web", name: "HTML / CSS", cat: "页面排版", desc: "用原生 HTML 和 CSS 搭静态页面、响应式布局与深浅主题", chips: ["语义结构", "响应式", "双主题"] },
    { id: "js", name: "JavaScript", cat: "前端交互", desc: "写页面交互、Canvas 绘制和公开接口的数据同步", chips: ["DOM 交互", "Canvas", "接口请求"] },
    { id: "git", name: "Git & GitHub", cat: "版本管理", desc: "用 Git 管理代码版本，用 GitHub Pages 与 Actions 部署站点", chips: ["提交管理", "Actions", "Pages"] }
  ]
};

const state = {
  content: DEFAULT_CONTENT,
  activity: null,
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
  galleryWallFilter: "all",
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

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2000);
}

const tooltipEl = document.getElementById("chart-tooltip");
function showTooltip(text, x, y) {
  tooltipEl.textContent = text;
  const clampedX = Math.max(84, Math.min(window.innerWidth - 84, x));
  tooltipEl.style.left = `${clampedX}px`;
  tooltipEl.style.top = `${y}px`;
  tooltipEl.classList.add("show");
}
function hideTooltip() {
  tooltipEl.classList.remove("show");
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/* 统一本地时间格式化：带时分的 ISO 自动转本地 YYYY-MM-DD HH:mm */
function formatLocalDateTime(isoStr) {
  if (!isoStr) return "";
  const raw = String(isoStr).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw.slice(0, 16).replace("T", " ");
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatRepoSize(kb) {
  const n = Number(kb) || 0;
  if (n >= 1024) return `${(n / 1024).toFixed(1)} MB`;
  return `${n} KB`;
}

function classifyRepo(r) {
  const topics = new Set((r.topics || []).map((t) => t.toLowerCase()));
  const text = `${r.name || ""} ${r.description || ""}`.toLowerCase();
  for (const rule of CATEGORY_RULES) {
    if (rule.topics.some((t) => topics.has(t))) return rule.name;
  }
  for (const rule of CATEGORY_RULES) {
    if (rule.topics.some((kw) => text.includes(kw))) return rule.name;
  }
  return "小工具";
}

/* 渲染可自编辑内容 */
function renderContent() {
  const c = state.content || DEFAULT_CONTENT;
  const p = Object.assign({}, DEFAULT_CONTENT.profile, c.profile || {});

  document.getElementById("brand-name").textContent = p.signature;
  document.getElementById("hero-signature").textContent = p.signature;
  document.getElementById("hero-serve").textContent = p.serveMotto;
  const mottoEl = document.getElementById("hero-motto");
  if (mottoEl) {
    const rawMotto = String(p.motto || "").trim();
    let mottoLines = rawMotto.split(/\n+/).map((x) => x.trim()).filter(Boolean);
    if (mottoLines.length === 1) {
      const splitAt = rawMotto.indexOf("绝非");
      if (splitAt > 0) {
        mottoLines = [rawMotto.slice(0, splitAt), rawMotto.slice(splitAt)];
      }
    }
    if (mottoLines.length) {
      mottoEl.innerHTML = mottoLines
        .map((line) => `<span class="hero-motto-line">${escapeHtml(line.replace(/[，,。.\s]+$/g, "")).replace(/ {2}/g, "&nbsp;&nbsp;")}</span>`)
        .join("");
    }
  }
  document.getElementById("profile-name").textContent = p.signature;
  document.getElementById("profile-bio").textContent = p.bio;
  document.getElementById("footer-copy").textContent = `${p.signature} · ${p.serveMotto}`;

  if (p.company) {
    const compSpan = document.querySelector("#profile-company span");
    if (compSpan) compSpan.textContent = p.company;
  }

  const skills = Array.isArray(c.skills) && c.skills.length > 0 ? c.skills : DEFAULT_CONTENT.skills;
  ensureActiveSkill(skills);
  renderAbout();
  renderNow();
  renderGallery();
  renderSocial();
  observeReveals();
  measureSections();
  renderSkills(skills);
  renderSkillDetail(skills, false);
}

/* 关于我：3 张等宽切换卡 + 固定高度详情面板 */
const ABOUT_ARROW = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8"/></svg>';
let aboutTabHighlighter = null;
let skillHighlighter = null;
let aboutPanelToken = 0;
let skillDetailToken = 0;
let aboutSwitchTimer = null;
let skillDetailTimer = null;

function getAboutItems() {
  const c = state.content || DEFAULT_CONTENT;
  return Array.isArray(c.about) && c.about.length > 0 ? c.about : DEFAULT_CONTENT.about;
}

function getSkills() {
  const c = state.content || DEFAULT_CONTENT;
  return Array.isArray(c.skills) && c.skills.length > 0 ? c.skills : DEFAULT_CONTENT.skills;
}

function trimEndPeriod(value) {
  return String(value || "").replace(/\s+/g, " ").trim().replace(/[。.\s]+$/g, "");
}

function ensureActiveAbout(items) {
  if (!items.some((item) => item && item.id === state.activeAboutId)) {
    state.activeAboutId = items[0] ? items[0].id : null;
  }
}

function ensureActiveSkill(skills) {
  if (!skills.some((item) => item && item.id === state.activeSkillId)) {
    state.activeSkillId = skills[0] ? skills[0].id : null;
  }
}

function aboutLinkHtml(link) {
  if (!link || !link.href || !link.label) return "";
  return `<div class="about-panel-foot"><a class="about-link" href="${escapeHtml(link.href)}"><span>${escapeHtml(link.label)}</span>${ABOUT_ARROW}</a></div>`;
}

function aboutRecordsHtml(item) {
  const directions = Array.isArray(item.directions) ? item.directions : [];
  const awards = Array.isArray(item.awards) ? item.awards : [];
  const directionHtml = directions
    .filter((d) => d && (d.name || d.desc))
    .map((d) => `
      <li class="about-direction">
        <span class="about-direction-name">${escapeHtml(d.name || "")}</span>
        <span class="about-direction-desc">${escapeHtml(trimEndPeriod(d.desc || ""))}</span>
      </li>
    `).join("");
  const awardHtml = awards
    .filter((a) => a && (a.title || a.note || a.year))
    .map((a) => {
      const head = [a.year, a.title].filter(Boolean).join(" · ");
      return `
        <li class="about-direction">
          <span class="about-direction-name">${escapeHtml(head)}</span>
          <span class="about-direction-desc">${escapeHtml(trimEndPeriod(a.note || ""))}</span>
        </li>
      `;
    }).join("");
  return `
    <div class="about-subcard">
      <p class="about-subcard-title">${escapeHtml(item.directionsTitle || "拍摄方向与记录")}</p>
      ${directionHtml ? `<ul class="about-direction-list">${directionHtml}</ul>` : ""}
      ${awardHtml ? `<div class="about-awards"><p class="about-awards-title">奖项与经历</p><ul class="about-direction-list">${awardHtml}</ul></div>` : ""}
    </div>
  `;
}

function aboutPanelHtml(item, index) {
  const intro = trimEndPeriod(item.intro || "");
  if (item.id === "photography") {
    return `
      ${intro ? `<p class="about-panel-lead">${escapeHtml(intro)}</p>` : ""}
      ${aboutRecordsHtml(item)}
      ${aboutLinkHtml(item.link)}
    `;
  }
  if (item.id === "tools") {
    return `
      ${intro ? `<p class="about-panel-lead">${escapeHtml(intro)}</p>` : ""}
      <div class="skill-tiles" id="skill-tiles" role="group" aria-label="常用工具"></div>
      <div class="skills-detail-card">
        <div class="skill-detail-body" id="skill-detail-body" role="tabpanel">
          <span class="skill-detail-cat" id="skill-detail-cat"></span>
          <h4 class="skill-detail-name" id="skill-detail-name"></h4>
          <p class="skill-detail-desc" id="skill-detail-desc"></p>
          <div class="skill-detail-chips" id="skill-detail-chips"></div>
        </div>
      </div>
    `;
  }
  const topics = Array.isArray(item.topics) ? item.topics : [];
  const topicHtml = topics
    .filter((x) => x && (x.title || x.desc))
    .map((x) => `
      <li class="about-direction">
        <span class="about-direction-name">${escapeHtml(x.title || "")}</span>
        <span class="about-direction-desc">${escapeHtml(trimEndPeriod(x.desc || ""))}</span>
      </li>
    `).join("");
  return `
    ${intro ? `<p class="about-panel-lead">${escapeHtml(intro)}</p>` : ""}
    ${topicHtml ? `<div class="about-subcard"><p class="about-subcard-title">笔记与文档</p><ul class="about-direction-list">${topicHtml}</ul></div>` : ""}
    ${aboutLinkHtml(item.link)}
  `;
}

function updateAboutPanel(animate = true) {
  const items = getAboutItems();
  ensureActiveAbout(items);
  const index = Math.max(0, items.findIndex((item) => item && item.id === state.activeAboutId));
  const item = items[index];
  const panel = document.getElementById("about-panel");
  const view = document.getElementById("about-panel-view");
  if (!item || !panel || !view) return;

  const tabsEl = document.getElementById("about-tabs");
  const activeBtn = tabsEl
    ? Array.from(tabsEl.querySelectorAll(".about-tab")).find((btn) => btn.dataset.aboutId === item.id)
    : null;
  if (activeBtn) panel.setAttribute("aria-labelledby", activeBtn.id);

  const apply = () => {
    view.innerHTML = aboutPanelHtml(item, index);
    if (item.id === "tools") {
      const skills = getSkills();
      ensureActiveSkill(skills);
      renderSkills(skills);
      renderSkillDetail(skills, false);
    }
  };

  clearTimeout(aboutSwitchTimer);
  const token = ++aboutPanelToken;
  const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!animate || reduceMotion) {
    view.classList.remove("is-leaving", "is-entering");
    apply();
    return;
  }

  view.classList.remove("is-entering");
  view.classList.add("is-leaving");
  aboutSwitchTimer = setTimeout(() => {
    if (token !== aboutPanelToken) return;
    apply();
    view.classList.remove("is-leaving");
    view.classList.add("is-entering");
    void view.offsetWidth;
    requestAnimationFrame(() => {
      if (token === aboutPanelToken) view.classList.remove("is-entering");
    });
  }, 110);
}

function selectAboutTab(target, { focus = false, animate = true } = {}) {
  const items = getAboutItems();
  const index = typeof target === "number" ? target : items.findIndex((item) => item && item.id === target);
  if (index < 0 || index >= items.length) return;
  const item = items[index];
  const tabsEl = document.getElementById("about-tabs");
  if (!tabsEl) return;
  const buttons = Array.from(tabsEl.querySelectorAll(".about-tab"));
  const next = buttons[index];
  const changed = state.activeAboutId !== item.id;
  state.activeAboutId = item.id;
  buttons.forEach((btn, i) => {
    const on = i === index;
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-selected", on ? "true" : "false");
    btn.tabIndex = on ? 0 : -1;
  });
  if (aboutTabHighlighter && next) aboutTabHighlighter.move(next, false);
  if (focus && next) next.focus();
  if (changed || !document.getElementById("about-panel-view")) {
    updateAboutPanel(animate && changed);
  }
}

function renderAbout() {
  const items = getAboutItems();
  const wrap = document.getElementById("about-cards");
  if (!wrap) return;
  ensureActiveAbout(items);
  const sig = JSON.stringify(items);
  if (state.renderSigs.about === sig && wrap.querySelector(".about-tabs")) return;
  state.renderSigs.about = sig;

  const activeIndex = Math.max(0, items.findIndex((item) => item && item.id === state.activeAboutId));
  wrap.innerHTML = `
    <div class="about-tabs" id="about-tabs" role="tablist" aria-label="关于我分类">
      <span class="liquid-thumb about-tab-pill" id="about-tab-pill" aria-hidden="true"></span>
      ${items.map((item, index) => {
        const iconPath = ABOUT_ICONS[item.icon] || ABOUT_ICONS.spark;
        const desc = trimEndPeriod(item.desc || "");
        const active = index === activeIndex;
        return `
          <button type="button" role="tab" class="about-tab ${active ? "active" : ""}" id="about-tab-${index}" data-about-id="${escapeHtml(item.id || "")}" data-about-index="${index}" aria-selected="${active ? "true" : "false"}" aria-controls="about-panel" tabindex="${active ? "0" : "-1"}">
            <span class="about-tab-icon" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${iconPath}</svg>
            </span>
            <span class="about-tab-copy">
              <span class="about-tab-title">${escapeHtml(item.title || "")}</span>
              <span class="about-tab-desc">${escapeHtml(desc)}</span>
            </span>
          </button>
        `;
      }).join("")}
    </div>
    <div class="about-panel" id="about-panel" role="tabpanel" aria-labelledby="about-tab-${activeIndex}">
      <div class="about-panel-view" id="about-panel-view"></div>
    </div>
  `;

  const tabsEl = document.getElementById("about-tabs");
  const tabPill = document.getElementById("about-tab-pill");
  aboutTabHighlighter = createLiquidHighlighter(tabsEl, tabPill, ".about-tab");

  tabsEl.addEventListener("click", (e) => {
    const btn = e.target.closest ? e.target.closest(".about-tab") : null;
    if (!btn) return;
    selectAboutTab(Number(btn.dataset.aboutIndex), { animate: true });
  });

  tabsEl.addEventListener("keydown", (e) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    const btn = e.target.closest ? e.target.closest(".about-tab") : null;
    if (!btn) return;
    const buttons = Array.from(tabsEl.querySelectorAll(".about-tab"));
    const current = buttons.indexOf(btn);
    if (current < 0) return;
    e.preventDefault();
    let next = current;
    if (e.key === "ArrowLeft") next = (current - 1 + buttons.length) % buttons.length;
    else if (e.key === "ArrowRight") next = (current + 1) % buttons.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = buttons.length - 1;
    selectAboutTab(next, { focus: true, animate: true });
  });

  updateAboutPanel(false);
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (aboutTabHighlighter) aboutTabHighlighter.refresh(true);
  }));
  observeReveals();
}

function renderSkills(skills) {
  const list = skills || getSkills();
  const wrap = document.getElementById("skill-tiles");
  if (!wrap) return;
  ensureActiveSkill(list);
  const sig = JSON.stringify(list.map((s) => [s.id, s.name]));
  if (state.renderSigs.skills === sig && wrap.querySelector(".skill-tile")) {
    const activeBtn = wrap.querySelector(".skill-tile.active");
    if (activeBtn && activeBtn.dataset.skillId === state.activeSkillId && skillHighlighter) {
      requestAnimationFrame(() => skillHighlighter && skillHighlighter.refresh(false));
      return;
    }
  } else {
    state.renderSigs.skills = sig;
    wrap.innerHTML = `<span class="liquid-thumb skill-glass-pill" id="skill-glass-pill" aria-hidden="true"></span>` + list.map((s) => {
      const active = s.id === state.activeSkillId;
      const iconPath = SKILL_ICONS[s.id] || ABOUT_ICONS.code;
      return `
        <button type="button" class="skill-tile ${active ? "active" : ""}" data-skill-id="${escapeHtml(s.id)}" aria-pressed="${active ? "true" : "false"}">
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPath}</svg>
          <span>${escapeHtml(s.name)}</span>
        </button>
      `;
    }).join("");
    const pill = wrap.querySelector("#skill-glass-pill");
    skillHighlighter = createLiquidHighlighter(wrap, pill, ".skill-tile");
  }

  wrap.querySelectorAll(".skill-tile").forEach((btn) => {
    if (btn.dataset.skillBound === "1") return;
    btn.dataset.skillBound = "1";
    btn.addEventListener("click", () => {
      if (state.activeSkillId === btn.dataset.skillId) return;
      state.activeSkillId = btn.dataset.skillId;
      wrap.querySelectorAll(".skill-tile").forEach((b) => {
        const on = b === btn;
        b.classList.toggle("active", on);
        b.setAttribute("aria-pressed", on ? "true" : "false");
      });
      if (skillHighlighter) skillHighlighter.move(btn, false);
      renderSkillDetail(list, true);
    });
  });

  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (skillHighlighter) skillHighlighter.refresh(true);
  }));
}

function renderSkillDetail(skills, animate = false) {
  const list = skills || getSkills();
  const s = list.find((x) => x.id === state.activeSkillId) || list[0];
  if (!s) return;
  const body = document.getElementById("skill-detail-body");
  const catEl = document.getElementById("skill-detail-cat");
  const nameEl = document.getElementById("skill-detail-name");
  const descEl = document.getElementById("skill-detail-desc");
  const chipsEl = document.getElementById("skill-detail-chips");
  if (!body || !catEl || !nameEl || !descEl || !chipsEl) return;

  const apply = () => {
    catEl.textContent = s.cat || "";
    nameEl.textContent = s.name || "";
    descEl.textContent = s.desc || "";
    chipsEl.innerHTML = (s.chips || [])
      .map((c) => `<span class="chip">${escapeHtml(c)}</span>`)
      .join("");
  };

  clearTimeout(skillDetailTimer);
  const token = ++skillDetailToken;
  const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!animate || reduceMotion) {
    body.classList.remove("is-leaving", "is-entering");
    apply();
    return;
  }

  body.classList.remove("is-entering");
  body.classList.add("is-leaving");
  skillDetailTimer = setTimeout(() => {
    if (token !== skillDetailToken) return;
    apply();
    body.classList.remove("is-leaving");
    body.classList.add("is-entering");
    void body.offsetWidth;
    requestAnimationFrame(() => {
      if (token === skillDetailToken) body.classList.remove("is-entering");
    });
  }, 100);
}

/* 近期实况：直接跟随公开仓库的最近更新时间 */
function findLatestRepoEvent(repoName) {
  const pools = [state.events, (state.activity && state.activity.recentEvents) || []];
  for (const pool of pools) {
    for (const ev of pool) {
      if (!ev) continue;
      const repo = String(ev.repo || "").split("/").pop();
      if (repo !== repoName) continue;
      const title = cleanEventTitle(ev.title || "");
      if (title) return title;
    }
  }
  return "";
}

function renderNow() {
  const timeline = document.getElementById("now-timeline");
  if (!timeline) return;
  const raw = (Array.isArray(state.publicRepos) && state.publicRepos.length ? state.publicRepos : state.repos) || [];
  const repos = raw
    .filter((r) => r && r.name && !r.fork && !r.archived)
    .map((r) => ({
      name: r.name,
      url: String(r.html_url || r.url || `https://github.com/${GITHUB_USER}/${r.name}`),
      desc: trimEndPeriod(r.description != null ? r.description : (r.desc || "")),
      updatedAt: String(r.pushed_at || r.updated_at || r.updatedAt || r.updated || "")
    }))
    .sort((a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0));
  const items = repos.slice(0, 4).map((r) => Object.assign({}, r, {
    status: r.desc || findLatestRepoEvent(r.name) || "公开仓库"
  }));
  const sig = JSON.stringify(items);
  if (state.renderSigs.now === sig) return;
  state.renderSigs.now = sig;
  if (!items.length) {
    timeline.innerHTML = `<li class="now-empty">正在同步近期项目…</li>`;
    return;
  }
  timeline.innerHTML = items.map((r) => {
    const exact = formatLocalDateTime(r.updatedAt);
    const rel = relativeTime(r.updatedAt);
    const dateText = [exact ? exact.slice(0, 10) : "", rel].filter(Boolean).join(" · ");
    const titleText = [r.name, exact].filter(Boolean).join(" · ");
    return `
      <li class="now-item">
        <span class="now-node" aria-hidden="true"></span>
        <a class="now-link" href="${escapeHtml(r.url)}" target="_blank" rel="noopener" title="${escapeHtml(titleText)}">
          <span class="now-row">
            <span class="now-title">${escapeHtml(r.name)}</span>
            <span class="now-meta">
              <span class="now-date num" title="${escapeHtml(exact)}">${escapeHtml(dateText)}</span>
              <span class="now-ext" aria-hidden="true">↗</span>
            </span>
          </span>
          <span class="now-desc">${escapeHtml(r.status)}</span>
        </a>
      </li>
    `;
  }).join("");
  observeReveals();
}

/* 摄影集：纯 2D 原比例水平长廊 + 液态玻璃分类/控制条 + 进度滑轨 + 胶片缩略图 + 全屏毛玻璃灯箱 */
const GALLERY_FILTERS = [
  { key: "all", label: "全部" },
  { key: "鸟类摄影", label: "鸟类摄影" },
  { key: "风光人文", label: "风光人文" }
];

let galleryFilterHighlighter = null;
let galleryWallHighlighter = null;
let galleryThumbsOpen = false;
let galleryThumbsSuppressClick = false;
let galleryProgressDragging = false;
let galleryDragActive = false;
let galleryHovered = false;
let galleryFocused = false;
let galleryInView = false;
let galleryPointerGestureAt = -1000;
let galleryAutoTimer = null;
let galleryWheelAcc = 0;
let galleryWheelDir = 0;
let galleryWheelLockUntil = 0;
let galleryWheelResetTimer = null;
const GALLERY_AUTO_DELAY = 4500;
const GALLERY_PRELOAD_MAX = 10;
const galleryPreloadCache = new Map();
let galleryTrackX = 0;
let gallerySideLoadToken = 0;
let gallerySideLoadTimers = [];
let lightboxLoadToken = 0;
let galleryWallTransitionToken = 0;
let galleryWallTransitionTimer = null;
let galleryWallCloseTimer = null;
let galleryWallCloseOnEnd = null;
let galleryWallCloseShell = null;
let lightboxCloseTimer = null;
let lightboxCloseOnEnd = null;
let lightboxCloseShell = null;
let lightboxNeighborTimer = null;
let lightboxZoomTimer = null;
let resetLightboxGestures = null;
const galleryWallThumbSeen = new Set();
const lightboxThumbSeen = new Set();
const WALL_TRANSITION_OUT_MS = 150;
const WALL_CLOSE_FALLBACK_MS = 380;
const LIGHTBOX_CLOSE_FALLBACK_MS = 380;
const LIGHTBOX_ZOOM_MAX = 3.5;
const LIGHTBOX_ZOOM_DOUBLE = 2.2;
const lightboxZoom = { scale: 1, tx: 0, ty: 0 };

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/* 页面滚动锁：引用计数 + 滚动条占位补偿，避免弹窗开关引起横向偏移 */
const pageScrollLockOwners = new Set();
let pageScrollLockSnapshot = null;

function lockPageScroll(owner = "overlay") {
  const key = String(owner || "overlay");
  const html = document.documentElement;
  if (key === "lightbox") html.classList.add("lightbox-open");
  if (key === "gallery-wall") html.classList.add("gallery-wall-lock");
  if (pageScrollLockOwners.has(key)) return;
  pageScrollLockOwners.add(key);
  if (pageScrollLockSnapshot) return;
  const scrollbarWidth = Math.max(0, window.innerWidth - html.clientWidth);
  pageScrollLockSnapshot = {
    scrollTop: window.scrollY || html.scrollTop || 0,
    paddingRight: html.style.paddingRight || "",
    scrollbarGap: html.style.getPropertyValue("--scroll-lock-gutter") || "",
    hadGutter: html.style.getPropertyValue("--scroll-lock-gutter") !== ""
  };
  if (scrollbarWidth > 0) {
    html.style.setProperty("--scroll-lock-gutter", `${scrollbarWidth}px`);
    html.style.paddingRight = `${scrollbarWidth}px`;
  }
  html.classList.add("page-scroll-locked");
}

function unlockPageScroll(owner = "overlay") {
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

function isCompactGallery() {
  return window.matchMedia("(max-width: 640px), (pointer: coarse)").matches;
}

function getGalleryWindowRadius() {
  return isCompactGallery() ? 2 : 3;
}

function getGalleryPreloadRadius() {
  return isCompactGallery() ? 1 : 3;
}

function getGalleryList() {
  const c = state.content || DEFAULT_CONTENT;
  return Array.isArray(c.gallery) && c.gallery.length > 0 ? c.gallery : DEFAULT_CONTENT.gallery;
}

function getGalleryByFilter(filterKey) {
  const list = getGalleryList();
  if (!filterKey || filterKey === "all") return list;
  return list.filter((it) => it.category === filterKey);
}

function getFilteredGallery() {
  return getGalleryByFilter(state.galleryFilter);
}

function getGalleryRawRatio(item) {
  const w = Number(item && item.w) || 0;
  const h = Number(item && item.h) || 0;
  return w > 0 && h > 0 ? w / h : 4 / 3;
}

function getGalleryThumbSrc(item) {
  const src = String(item && item.src || "").trim();
  if (!src) return "";
  if (/^(?:\.\/)?photos\/thumbs\//.test(src)) return src.replace(/^\.\//, "");
  return src.replace(/^(?:\.\/)?photos\//, "photos/thumbs/");
}

function getGalleryImageSrc(item) {
  return getGalleryThumbSrc(item) || String(item && item.src || "").trim();
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

function isGalleryVisibleNow() {
  const sec = document.getElementById("gallery");
  if (!sec) return false;
  const rect = sec.getBoundingClientRect();
  return rect.bottom > window.innerHeight * 0.1 && rect.top < window.innerHeight * 0.9;
}

function isGalleryAutoBlocked() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
  if (document.hidden) return true;
  if (state.lightboxOpen || state.galleryWallOpen) return true;
  if (galleryThumbsOpen || galleryProgressDragging || galleryDragActive) return true;
  if (galleryHovered || galleryFocused) return true;
  if (!galleryInView) return true;
  return !isGalleryVisibleNow();
}

function stopGalleryAuto() {
  if (galleryAutoTimer !== null) {
    clearTimeout(galleryAutoTimer);
    galleryAutoTimer = null;
  }
}

function pauseGalleryAuto() {
  stopGalleryAuto();
}

function restartGalleryAuto() {
  stopGalleryAuto();
  if (isGalleryAutoBlocked()) return;
  if ((state.galleryList || []).length < 2) return;
  galleryAutoTimer = setTimeout(() => {
    galleryAutoTimer = null;
    if (isGalleryAutoBlocked()) return;
    stepGallery(1);
  }, GALLERY_AUTO_DELAY);
}

function syncGalleryFilterButtons() {
  const host = document.getElementById("gallery-filters");
  if (!host) return;
  host.querySelectorAll(".gallery-filter").forEach((btn) => {
    const active = (btn.dataset.filter || "all") === state.galleryFilter;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", active ? "true" : "false");
    btn.tabIndex = active ? 0 : -1;
  });
}

function renderGalleryFilters() {
  const host = document.getElementById("gallery-filters");
  if (!host) return;
  const needsBuild = host.dataset.filterBuilt !== "1" || !host.querySelector(".gallery-filter");
  if (needsBuild) {
    host.dataset.filterBuilt = "1";
    host.innerHTML = `<span class="liquid-thumb gallery-filter-pill" id="gallery-filter-pill" aria-hidden="true"></span>` + GALLERY_FILTERS.map((f) => {
      const active = state.galleryFilter === f.key;
      return `<button type="button" class="gallery-filter ${active ? "active" : ""}" role="tab" aria-selected="${active}" tabindex="${active ? 0 : -1}" data-filter="${escapeHtml(f.key)}">${escapeHtml(f.label)}</button>`;
    }).join("");
    const pill = host.querySelector("#gallery-filter-pill");
    galleryFilterHighlighter = window.SysyqyLiquidSegmented
      ? window.SysyqyLiquidSegmented.create(host, pill, ".gallery-filter")
      : null;
  }
  syncGalleryFilterButtons();

  host.querySelectorAll(".gallery-filter").forEach((btn) => {
    if (btn.dataset.filterBound === "1") return;
    btn.dataset.filterBound = "1";
    btn.addEventListener("click", () => {
      const key = btn.dataset.filter || "all";
      if (key === state.galleryFilter) return;
      state.galleryFilter = key;
      state.galleryIndex = 0;
      setGalleryThumbsOpen(false);
      syncGalleryFilterButtons();
      if (galleryFilterHighlighter) galleryFilterHighlighter.move(btn, false);
      buildGalleryStage();
      updateGalleryStage({ animate: false });
    });
  });

  const activeBtn = host.querySelector(".gallery-filter.active");
  if (galleryFilterHighlighter && activeBtn) {
    requestAnimationFrame(() => {
      if (galleryFilterHighlighter) galleryFilterHighlighter.refresh(true);
    });
  }
}

function renderGalleryThumbs(items) {
  const trackEl = document.getElementById("gallery-thumbs-track");
  if (!trackEl) return;
  trackEl.scrollLeft = 0;
  trackEl.innerHTML = items.map((item, idx) => {
    const title = item.title || "未命名作品";
    const thumbSrc = getGalleryThumbSrc(item) || String(item.src || "").trim();
    return `
      <button type="button" class="gallery-thumb" data-index="${idx}" role="option" aria-selected="false" aria-label="查看第 ${idx + 1} 张：${escapeHtml(title)}">
        <img src="${escapeHtml(thumbSrc)}" alt="" draggable="false" loading="lazy" decoding="async" />
      </button>
    `;
  }).join("");
}

function createGalleryShot(item, idx) {
  const title = item.title || "未命名作品";
  const el = document.createElement("button");
  el.type = "button";
  el.className = "gallery-shot";
  el.dataset.index = String(idx);
  el.setAttribute("aria-label", `查看作品：${title}`);
  el.setAttribute("aria-hidden", "true");
  el.tabIndex = -1;
  return el;
}

function getGalleryMetrics() {
  const stage = document.getElementById("gallery-stage");
  const width = stage ? stage.clientWidth : window.innerWidth;
  const cs = stage ? getComputedStyle(stage) : null;
  const readPx = (name, fallback) => {
    const raw = cs ? parseFloat(cs.getPropertyValue(name)) : NaN;
    return Number.isFinite(raw) && raw > 0 ? raw : fallback;
  };
  const compact = isCompactGallery();
  const baseH = readPx("--shot-h", compact ? 188 : 320);
  const minW = readPx("--shot-min-w", compact ? 56 : 84);
  const maxW = Math.min(readPx("--shot-max-w", compact ? 292 : 760), Math.max(minW, width * 0.86));
  return { baseH, minW, maxW };
}

function computeGalleryShotSize(item, metrics) {
  const ar = getGalleryRawRatio(item);
  let h = metrics.baseH;
  let w = h * ar;
  if (w > metrics.maxW) {
    w = metrics.maxW;
    h = w / ar;
  }
  if (w < metrics.minW) {
    w = metrics.minW;
    h = w / ar;
  }
  return {
    w: Math.round(w * 100) / 100,
    h: Math.round(h * 100) / 100
  };
}

function applyGalleryShotSizes(items) {
  const track = document.getElementById("gallery-track");
  if (!track) return;
  const metrics = getGalleryMetrics();
  track.querySelectorAll(".gallery-shot").forEach((el) => {
    const idx = Number(el.dataset.index) || 0;
    const item = items[idx];
    if (!item) return;
    const size = computeGalleryShotSize(item, metrics);
    el.style.width = `${size.w.toFixed(2)}px`;
    el.style.height = `${size.h.toFixed(2)}px`;
  });
}

function createGalleryShotImage(item) {
  const img = document.createElement("img");
  img.alt = item.title || "";
  img.draggable = false;
  img.decoding = "async";
  img.className = "gallery-shot-img";
  img.setAttribute("draggable", "false");
  return img;
}

function setGalleryImagePriority(img, active) {
  img.loading = active ? "eager" : "lazy";
  img.setAttribute("fetchpriority", active ? "high" : "low");
}

function releasePreloadImage(img) {
  if (!img) return;
  img.onload = null;
  img.onerror = null;
  img.src = "";
}

function cancelGallerySideLoads() {
  gallerySideLoadToken += 1;
  gallerySideLoadTimers.forEach((timer) => clearTimeout(timer));
  gallerySideLoadTimers = [];
}

function clearGalleryPreloadCache() {
  cancelGallerySideLoads();
  galleryPreloadCache.forEach((entry) => {
    if (!entry.settled) {
      entry.settled = true;
      entry.resolve(false);
    }
    releasePreloadImage(entry.img);
  });
  galleryPreloadCache.clear();
}

function preloadGalleryImage(src) {
  const url = String(src || "").trim();
  if (!url) return Promise.resolve(false);
  const existing = galleryPreloadCache.get(url);
  if (existing) {
    galleryPreloadCache.delete(url);
    galleryPreloadCache.set(url, existing);
    return existing.promise;
  }
  let resolvePromise;
  const promise = new Promise((resolve) => { resolvePromise = resolve; });
  const img = new Image();
  const entry = { img, ready: false, settled: false, promise, resolve: resolvePromise, decoding: false };
  galleryPreloadCache.set(url, entry);
  const settle = (ok) => {
    if (entry.settled) return;
    const good = Boolean(ok && img.naturalWidth > 0);
    entry.settled = true;
    entry.ready = good;
    if (!good && galleryPreloadCache.get(url) === entry) galleryPreloadCache.delete(url);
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
  while (galleryPreloadCache.size > GALLERY_PRELOAD_MAX) {
    const oldestKey = galleryPreloadCache.keys().next().value;
    if (oldestKey === url) break;
    const old = galleryPreloadCache.get(oldestKey);
    galleryPreloadCache.delete(oldestKey);
    if (!old.settled) {
      old.settled = true;
      old.resolve(false);
    }
    releasePreloadImage(old.img);
  }
  return promise;
}

function isGalleryPreloadedReady(url) {
  const entry = galleryPreloadCache.get(url);
  return Boolean(entry && entry.ready && entry.settled && entry.img.complete && entry.img.naturalWidth > 0);
}

function releaseGalleryShotImage(card) {
  const img = card.querySelector("img");
  if (!img) {
    card.classList.remove("is-loaded");
    return;
  }
  img.onload = null;
  img.onerror = null;
  img.removeAttribute("src");
  img.src = "";
  img.remove();
  card.classList.remove("is-loaded");
}

function attachGalleryImageReady(card, img, url, instant) {
  img.dataset.srcUrl = url;
  img.classList.toggle("is-instant", Boolean(instant));
  img.classList.add("is-ready");
  card.classList.add("is-loaded");
  img.src = url;
}

function loadGalleryActiveImage(card, item) {
  const img = card.querySelector("img");
  if (!img) return;
  const url = getGalleryImageSrc(item);
  if (!url) return;
  setGalleryImagePriority(img, true);
  if (img.dataset.srcUrl === url) {
    if (img.complete && img.naturalWidth > 0) {
      img.classList.add("is-ready");
      card.classList.add("is-loaded");
      return;
    }
    if (img.getAttribute("src")) return;
  }
  if (isGalleryPreloadedReady(url)) {
    attachGalleryImageReady(card, img, url, true);
    return;
  }
  img.dataset.srcUrl = url;
  img.classList.remove("is-ready", "is-instant");
  card.classList.remove("is-loaded");
  let handled = false;
  const reveal = () => {
    if (handled) return;
    if (!img.isConnected || img.dataset.srcUrl !== url || !img.naturalWidth) return;
    handled = true;
    const finish = () => {
      if (!img.isConnected || img.dataset.srcUrl !== url) return;
      img.classList.remove("is-instant");
      img.classList.add("is-ready");
      setTimeout(() => {
        if (img.isConnected && img.classList.contains("is-ready")) card.classList.add("is-loaded");
      }, 260);
      if (card.classList.contains("is-active")) scheduleGalleryNeighbors();
    };
    if (typeof img.decode === "function") {
      img.decode().then(finish).catch(finish);
    } else {
      finish();
    }
  };
  const fail = () => {
    if (!img.isConnected || img.dataset.srcUrl !== url) return;
    img.remove();
    if (card.classList.contains("is-active")) setTimeout(scheduleGalleryNeighbors, 80);
  };
  img.addEventListener("load", reveal, { once: true });
  img.addEventListener("error", fail, { once: true });
  img.src = url;
  if (img.complete && img.naturalWidth > 0) reveal();
}

/* 只挂当前索引前后滑动窗口里的图片节点，外侧卡片保留空壳 */
function syncGalleryShotWindow(items, cur) {
  const track = document.getElementById("gallery-track");
  if (!track) return;
  const n = items.length;
  if (!n) return;
  const radius = getGalleryWindowRadius();
  const desired = new Set();
  const order = [0];
  for (let d = 1; d <= radius; d += 1) order.push(d, -d);
  order.forEach((delta) => {
    desired.add(((cur + delta) % n + n) % n);
  });
  cancelGallerySideLoads();
  track.querySelectorAll(".gallery-shot").forEach((card) => {
    const idx = Number(card.dataset.index) || 0;
    if (!desired.has(idx)) {
      releaseGalleryShotImage(card);
      return;
    }
    let img = card.querySelector("img");
    if (!img) {
      img = createGalleryShotImage(items[idx] || {});
      card.appendChild(img);
    }
    setGalleryImagePriority(img, idx === cur);
  });
  const activeCard = track.querySelector(`.gallery-shot[data-index="${cur}"]`);
  if (activeCard) loadGalleryActiveImage(activeCard, items[cur] || {});
}

function syncGalleryShotClasses(items, cur) {
  const track = document.getElementById("gallery-track");
  if (!track) return;
  const n = items.length;
  const radius = getGalleryWindowRadius();
  track.querySelectorAll(".gallery-shot").forEach((el) => {
    const i = Number(el.dataset.index) || 0;
    let d = i - cur;
    if (d > n / 2) d -= n;
    else if (d < -n / 2) d += n;
    const active = d === 0;
    el.classList.toggle("is-active", active);
    el.setAttribute("aria-hidden", Math.abs(d) <= radius ? "false" : "true");
    if (active) el.setAttribute("aria-current", "true");
    else el.removeAttribute("aria-current");
    el.tabIndex = active ? 0 : -1;
  });
}

/* 用轨道内卡片的真实 offsetLeft / offsetWidth 把当前照片中心对到舞台正中 */
function centerGalleryStage(cur, animate = true) {
  const stage = document.getElementById("gallery-stage");
  const track = document.getElementById("gallery-track");
  if (!stage || !track) return;
  const shot = track.querySelector(`.gallery-shot[data-index="${cur}"]`);
  if (!shot) return;
  const targetX = stage.clientWidth / 2 - (shot.offsetLeft + shot.offsetWidth / 2);
  galleryTrackX = targetX;
  const value = `translate3d(${targetX.toFixed(2)}px, 0, 0)`;
  if (animate && !reducedMotion) {
    track.classList.remove("no-transition");
    track.style.transform = value;
  } else {
    track.classList.add("no-transition");
    track.style.transform = value;
    void track.offsetWidth;
    track.classList.remove("no-transition");
  }
}

function getGalleryLiveTranslateX(track) {
  const value = getComputedStyle(track).transform;
  if (!value || value === "none") return galleryTrackX;
  try {
    const matrix = new DOMMatrixReadOnly(value);
    return Number.isFinite(matrix.m41) ? matrix.m41 : galleryTrackX;
  } catch {
    return galleryTrackX;
  }
}

/* 主图解码后错峰预加载紧邻左右图，手机只预加载 ±1 张 */
function scheduleGalleryNeighbors() {
  cancelGallerySideLoads();
  const token = gallerySideLoadToken;
  const track = document.getElementById("gallery-track");
  const items = state.galleryList || [];
  const n = items.length;
  if (!track || !n) return;
  const cur = state.galleryIndex;
  const activeCard = track.querySelector(`.gallery-shot[data-index="${cur}"]`);
  const activeImg = activeCard ? activeCard.querySelector("img") : null;
  if (!activeImg || !activeImg.classList.contains("is-ready")) return;
  const radius = getGalleryPreloadRadius();
  const preloadOrder = [];
  for (let d = 1; d <= radius; d += 1) preloadOrder.push(d, -d);
  preloadOrder.forEach((delta, step) => {
    const idx = ((cur + delta) % n + n) % n;
    const card = track.querySelector(`.gallery-shot[data-index="${idx}"]`);
    if (!card) return;
    const img = card.querySelector("img");
    if (!img || img.classList.contains("is-ready")) return;
    const url = getGalleryImageSrc(items[idx] || {});
    if (!url) return;
    const timer = setTimeout(() => {
      if (token !== gallerySideLoadToken || !card.isConnected) return;
      const liveImg = card.querySelector("img");
      if (!liveImg || liveImg.classList.contains("is-ready")) return;
      if (isGalleryPreloadedReady(url)) {
        attachGalleryImageReady(card, liveImg, url, true);
        return;
      }
      preloadGalleryImage(url).then((ok) => {
        if (token !== gallerySideLoadToken || !card.isConnected) return;
        const stillImg = card.querySelector("img");
        if (!stillImg || stillImg.classList.contains("is-ready")) return;
        if (!ok || !isGalleryPreloadedReady(url)) return;
        attachGalleryImageReady(card, stillImg, url, true);
      });
    }, 45 + step * 55);
    gallerySideLoadTimers.push(timer);
  });
}

function buildGalleryStage() {
  const track = document.getElementById("gallery-track");
  if (!track) return;
  const stage = document.getElementById("gallery-stage");
  const items = getFilteredGallery();
  state.galleryList = items;
  if (state.galleryIndex >= items.length) state.galleryIndex = 0;
  if (state.galleryIndex < 0) state.galleryIndex = Math.max(0, items.length - 1);
  cancelGallerySideLoads();
  if (stage) stage.classList.remove("is-dragging");
  track.classList.remove("no-transition");
  track.querySelectorAll("img").forEach((img) => {
    img.onload = null;
    img.onerror = null;
    img.removeAttribute("src");
    img.src = "";
  });
  track.replaceChildren();
  track.style.transform = "translate3d(0px, 0, 0)";
  galleryTrackX = 0;
  const fragment = document.createDocumentFragment();
  items.forEach((item, idx) => fragment.appendChild(createGalleryShot(item, idx)));
  track.appendChild(fragment);
  renderGalleryThumbs(items);
  applyGalleryShotSizes(items);
}

function updateGalleryProgress(n, cur) {
  const progress = document.getElementById("gallery-progress");
  const fill = document.getElementById("gallery-progress-fill");
  const thumb = document.getElementById("gallery-progress-thumb");
  if (!progress || !fill || !thumb) return;
  if (!n) {
    fill.style.transform = "scaleX(0)";
    thumb.style.left = "0%";
    progress.setAttribute("aria-valuemin", "1");
    progress.setAttribute("aria-valuemax", "1");
    progress.setAttribute("aria-valuenow", "1");
    progress.setAttribute("aria-valuetext", "暂无作品");
    return;
  }
  const ratio = n > 1 ? cur / (n - 1) : 0;
  fill.style.transform = `scaleX(${ratio.toFixed(4)})`;
  thumb.style.left = `${(ratio * 100).toFixed(3)}%`;
  progress.setAttribute("aria-valuemin", "1");
  progress.setAttribute("aria-valuemax", String(n));
  progress.setAttribute("aria-valuenow", String(cur + 1));
  progress.setAttribute("aria-valuetext", `第 ${cur + 1} / ${n} 张`);
}

function scrollActiveThumbIntoView() {
  const trackEl = document.getElementById("gallery-thumbs-track");
  if (!trackEl) return;
  const active = trackEl.querySelector(".gallery-thumb.active");
  if (!active) return;
  const trackRect = trackEl.getBoundingClientRect();
  const activeRect = active.getBoundingClientRect();
  const scale = trackEl.offsetWidth ? trackRect.width / trackEl.offsetWidth : 1;
  const delta = (activeRect.left + activeRect.width / 2 - (trackRect.left + trackRect.width / 2)) / (scale || 1);
  const target = trackEl.scrollLeft + delta;
  trackEl.scrollTo({ left: Math.max(0, target), behavior: reducedMotion ? "auto" : "smooth" });
}

function updateGalleryThumbsActive(cur) {
  const trackEl = document.getElementById("gallery-thumbs-track");
  if (!trackEl) return;
  trackEl.querySelectorAll(".gallery-thumb").forEach((el, idx) => {
    const active = idx === cur;
    el.classList.toggle("active", active);
    el.setAttribute("aria-selected", active ? "true" : "false");
  });
  if (galleryThumbsOpen) {
    requestAnimationFrame(scrollActiveThumbIntoView);
  }
}

function setGalleryThumbsOpen(open) {
  const thumbs = document.getElementById("gallery-thumbs");
  const statusBtn = document.getElementById("gallery-status");
  const sec = document.getElementById("gallery");
  if (!thumbs || !statusBtn) return;
  const next = Boolean(open);
  if (galleryThumbsOpen === next) return;
  galleryThumbsOpen = next;
  thumbs.classList.toggle("open", next);
  thumbs.setAttribute("aria-hidden", next ? "false" : "true");
  statusBtn.setAttribute("aria-expanded", next ? "true" : "false");
  if (sec) sec.classList.toggle("is-thumbs-open", next);
  if (next) {
    pauseGalleryAuto();
    requestAnimationFrame(() => {
      scrollActiveThumbIntoView();
      setTimeout(scrollActiveThumbIntoView, 80);
    });
  } else {
    restartGalleryAuto();
  }
}

function updateGalleryStage(options = {}) {
  const animate = options.animate !== false;
  const track = document.getElementById("gallery-track");
  const statusBtn = document.getElementById("gallery-status");
  const statusText = document.getElementById("gallery-status-text");
  if (!track) return;
  const items = state.galleryList || [];
  const n = items.length;
  if (!n) {
    track.replaceChildren();
  cancelGallerySideLoads();
    if (statusText) statusText.textContent = "暂无作品";
    if (statusBtn) statusBtn.setAttribute("aria-label", "暂无作品");
    ["gallery-prev", "gallery-next"].forEach((id) => {
      const b = document.getElementById(id);
      if (b) b.disabled = true;
    });
    updateGalleryProgress(0, 0);
    updateGalleryThumbsActive(-1);
    pauseGalleryAuto();
    return;
  }
  state.galleryIndex = ((state.galleryIndex % n) + n) % n;
  const cur = state.galleryIndex;
  syncGalleryShotClasses(items, cur);
  syncGalleryShotWindow(items, cur);
  centerGalleryStage(cur, animate);
  const label = state.galleryFilter === "all" ? "全部" : state.galleryFilter;
  const text = `${label} · ${pad2(cur + 1)} / ${pad2(n)}`;
  if (statusText && statusText.textContent !== text) {
    statusText.textContent = text;
    if (!galleryProgressDragging) {
      statusText.classList.remove("is-changing");
      requestAnimationFrame(() => {
        requestAnimationFrame(() => statusText.classList.add("is-changing"));
      });
    }
  }
  if (statusBtn) {
    statusBtn.setAttribute("aria-label", `${text}，点击${galleryThumbsOpen ? "收起" : "展开"}缩略图`);
  }
  ["gallery-prev", "gallery-next"].forEach((id) => {
    const b = document.getElementById(id);
    if (b) b.disabled = n < 2;
  });
  updateGalleryProgress(n, cur);
  updateGalleryThumbsActive(cur);
  scheduleGalleryNeighbors();
  restartGalleryAuto();
}

function setGalleryIndex(next, options = {}) {
  const n = (state.galleryList || []).length;
  if (!n) return;
  state.galleryIndex = ((Number(next) || 0) % n + n) % n;
  updateGalleryStage(options);
}

function stepGallery(dir) {
  const n = (state.galleryList || []).length;
  if (n < 2) return;
  setGalleryIndex(state.galleryIndex + dir);
}

function renderGallery() {
  const list = getGalleryList();
  const openLabel = document.getElementById("gallery-wall-open-label");
  if (openLabel) openLabel.textContent = `全部相册 · ${list.length}`;
  const sig = JSON.stringify(list);
  if (state.renderSigs.gallery === sig) return;
  state.renderSigs.gallery = sig;
  clearGalleryPreloadCache();
  if (!GALLERY_FILTERS.some((f) => f.key === state.galleryFilter)) state.galleryFilter = "all";
  state.galleryIndex = 0;
  setGalleryThumbsOpen(false);
  renderGalleryFilters();
  buildGalleryStage();
  updateGalleryStage({ animate: false });
}

function initGallery() {
  const sec = document.getElementById("gallery");
  const stage = document.getElementById("gallery-stage");
  const prev = document.getElementById("gallery-prev");
  const next = document.getElementById("gallery-next");
  const track = document.getElementById("gallery-track");
  const statusBtn = document.getElementById("gallery-status");
  const progress = document.getElementById("gallery-progress");
  const progressRail = progress ? progress.querySelector(".gallery-progress-rail") : null;
  const thumbsTrack = document.getElementById("gallery-thumbs-track");
  if (!stage || !track) return;
  if (prev) prev.addEventListener("click", () => stepGallery(-1));
  if (next) next.addEventListener("click", () => stepGallery(1));

  if (statusBtn) {
    statusBtn.addEventListener("click", () => {
      setGalleryThumbsOpen(!galleryThumbsOpen);
    });
  }

  document.addEventListener("pointerdown", () => {
    galleryPointerGestureAt = performance.now();
  }, true);

  if (sec) {
    sec.addEventListener("pointerenter", (e) => {
      if (e.pointerType === "mouse") {
        galleryHovered = true;
        pauseGalleryAuto();
      }
    });
    sec.addEventListener("pointerleave", (e) => {
      if (e.pointerType === "mouse" || !e.pointerType) {
        galleryHovered = false;
        restartGalleryAuto();
      }
    });
    sec.addEventListener("focusin", () => {
      const fromPointer = performance.now() - galleryPointerGestureAt < 350;
      galleryFocused = !fromPointer;
      if (galleryFocused) pauseGalleryAuto();
      else restartGalleryAuto();
    });
    sec.addEventListener("focusout", (e) => {
      if (e.relatedTarget && sec.contains(e.relatedTarget)) return;
      galleryFocused = false;
      restartGalleryAuto();
    });
  }

  galleryInView = isGalleryVisibleNow();
  if (typeof IntersectionObserver !== "undefined" && sec) {
    const observer = new IntersectionObserver((entries) => {
      const entry = entries[entries.length - 1];
      galleryInView = Boolean(entry && entry.isIntersecting);
      if (galleryInView) restartGalleryAuto();
      else pauseGalleryAuto();
    }, { threshold: 0.12 });
    observer.observe(sec);
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pauseGalleryAuto();
    else restartGalleryAuto();
  });

  let drag = null;

  track.addEventListener("click", (e) => {
    const shot = e.target.closest(".gallery-shot");
    if (!shot) return;
    if (state.gallerySuppressClick) {
      state.gallerySuppressClick = false;
      return;
    }
    const idx = Number(shot.dataset.index) || 0;
    if (shot.classList.contains("is-active")) {
      openLightbox(idx);
    } else if (idx !== state.galleryIndex) {
      setGalleryIndex(idx);
    }
  });

  stage.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (state.lightboxOpen || state.galleryWallOpen) return;
    if (!(state.galleryList || []).length) return;
    drag = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      dx: 0,
      moved: false,
      baseX: galleryTrackX
    };
    galleryDragActive = true;
    pauseGalleryAuto();
  });

  stage.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (e.pointerType === "mouse" && e.buttons === 0) {
      endDrag(e);
      return;
    }
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy)) {
      drag.moved = true;
      drag.baseX = getGalleryLiveTranslateX(track);
      stage.classList.add("is-dragging");
      try { stage.setPointerCapture(e.pointerId); } catch (err) { /* 捕获失败时仍由 window 兜底收尾 */ }
    }
    if (!drag.moved) return;
    drag.dx = dx;
    // 拖拽期间直接叠加手指水平位移，轨道跟手 1:1 移动
    track.style.transform = `translate3d(${(drag.baseX + dx).toFixed(2)}px, 0, 0)`;
  });

  const endDrag = (e) => {
    if (!drag) return;
    if (e && e.pointerId !== undefined && e.pointerId !== drag.id) return;
    const pointerId = drag.id;
    const dx = drag.dx || 0;
    const moved = drag.moved;
    drag = null;
    galleryDragActive = false;
    if (stage.hasPointerCapture && stage.hasPointerCapture(pointerId)) {
      try { stage.releasePointerCapture(pointerId); } catch (err) { /* 已释放则忽略 */ }
    }
    stage.classList.remove("is-dragging");
    if (!moved) {
      restartGalleryAuto();
      return;
    }
    state.gallerySuppressClick = true;
    setTimeout(() => { state.gallerySuppressClick = false; }, 120);
    const threshold = Math.min(64, Math.max(38, stage.clientWidth * 0.045));
    let nextIndex = state.galleryIndex;
    if (dx <= -threshold) nextIndex += 1;
    else if (dx >= threshold) nextIndex -= 1;
    // 先让松手位置成为过渡起点，再直接写入目标索引的居中坐标
    void track.offsetWidth;
    setGalleryIndex(nextIndex, { animate: true });
  };

  window.addEventListener("pointerup", endDrag, { passive: true });
  window.addEventListener("pointercancel", endDrag, { passive: true });
  window.addEventListener("blur", () => endDrag());
  stage.addEventListener("lostpointercapture", (e) => {
    if (drag && e.pointerId === drag.id) endDrag(e);
  });

  // 只拦截明确的横向双指滑；冷却期直接丢弃增量，避免惯性余波连跳
  stage.addEventListener("wheel", (e) => {
    if (e.ctrlKey) return;
    if (state.lightboxOpen || state.galleryWallOpen) return;
    if (!isGalleryVisibleNow()) return;
    let deltaX = e.deltaX;
    let deltaY = e.deltaY;
    if (e.deltaMode === 1) {
      deltaX *= 16;
      deltaY *= 16;
    } else if (e.deltaMode === 2) {
      deltaX *= window.innerHeight;
      deltaY *= window.innerHeight;
    }
    if (Math.abs(deltaX) <= 8 || Math.abs(deltaX) <= Math.abs(deltaY) * 2) return;
    e.preventDefault();
    const now = performance.now();
    if (now < galleryWheelLockUntil) return;
    const dir = deltaX > 0 ? 1 : -1;
    if (galleryWheelAcc && dir !== galleryWheelDir) {
      galleryWheelAcc = 0;
    }
    galleryWheelDir = dir;
    galleryWheelAcc += deltaX;
    clearTimeout(galleryWheelResetTimer);
    galleryWheelResetTimer = setTimeout(() => {
      galleryWheelAcc = 0;
      galleryWheelDir = 0;
    }, 160);
    if (Math.abs(galleryWheelAcc) >= 30) {
      galleryWheelAcc = 0;
      galleryWheelDir = 0;
      galleryWheelLockUntil = now + 820;
      stepGallery(dir);
    }
  }, { passive: false });

  // 进度滑轨：点击直达 + 按住拖动实时切图
  if (progress && progressRail) {
    let progressPointer = null;
    const indexFromClientX = (clientX) => {
      const n = (state.galleryList || []).length;
      if (!n) return 0;
      const rect = progressRail.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
      return Math.round(ratio * Math.max(0, n - 1));
    };
    const applyProgressClientX = (clientX) => {
      const n = (state.galleryList || []).length;
      if (n < 1) return;
      const idx = indexFromClientX(clientX);
      if (idx !== state.galleryIndex) setGalleryIndex(idx);
    };
    progress.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if ((state.galleryList || []).length < 1) return;
      e.preventDefault();
      progressPointer = e.pointerId;
      galleryProgressDragging = true;
      pauseGalleryAuto();
      progress.classList.add("dragging");
      try { progress.setPointerCapture(e.pointerId); } catch (err) { /* 捕获失败时仍由 window 监听收尾 */ }
      applyProgressClientX(e.clientX);
    });
    progress.addEventListener("pointermove", (e) => {
      if (progressPointer === null || e.pointerId !== progressPointer) return;
      if (e.pointerType === "mouse" && e.buttons === 0) {
        endProgress(e);
        return;
      }
      applyProgressClientX(e.clientX);
    });
    const endProgress = (e) => {
      if (progressPointer === null || (e && e.pointerId !== undefined && e.pointerId !== progressPointer)) return;
      progressPointer = null;
      galleryProgressDragging = false;
      progress.classList.remove("dragging");
      restartGalleryAuto();
    };
    progress.addEventListener("pointerup", endProgress);
    progress.addEventListener("pointercancel", endProgress);
    window.addEventListener("pointerup", endProgress, { passive: true });
    window.addEventListener("pointercancel", endProgress, { passive: true });
    window.addEventListener("blur", () => endProgress());
    progress.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        stepGallery(-1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        stepGallery(1);
      } else if (e.key === "Home") {
        e.preventDefault();
        setGalleryIndex(0);
      } else if (e.key === "End") {
        e.preventDefault();
        setGalleryIndex((state.galleryList || []).length - 1);
      }
    });
  }

  // 缩略图选图带
  if (thumbsTrack) {
    thumbsTrack.addEventListener("click", (e) => {
      const btn = e.target.closest(".gallery-thumb");
      if (!btn) return;
      if (galleryThumbsSuppressClick) {
        galleryThumbsSuppressClick = false;
        return;
      }
      const idx = Number(btn.dataset.index) || 0;
      setGalleryIndex(idx);
      setGalleryThumbsOpen(false);
    });

    thumbsTrack.addEventListener("wheel", (e) => {
      if (thumbsTrack.scrollWidth <= thumbsTrack.clientWidth + 1) return;
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (!delta) return;
      e.preventDefault();
      thumbsTrack.scrollLeft += delta;
    }, { passive: false });

    let thumbDrag = null;
    thumbsTrack.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      if (thumbsTrack.scrollWidth <= thumbsTrack.clientWidth + 1) return;
      thumbDrag = {
        id: e.pointerId,
        startX: e.clientX,
        startScroll: thumbsTrack.scrollLeft,
        moved: false
      };
      thumbsTrack.classList.add("dragging");
    });
    thumbsTrack.addEventListener("pointermove", (e) => {
      if (!thumbDrag || e.pointerId !== thumbDrag.id) return;
      const dx = e.clientX - thumbDrag.startX;
      if (!thumbDrag.moved && Math.abs(dx) > 4) {
        thumbDrag.moved = true;
        try { thumbsTrack.setPointerCapture(e.pointerId); } catch (err) { /* 忽略捕获失败 */ }
      }
      if (!thumbDrag.moved) return;
      thumbsTrack.scrollLeft = thumbDrag.startScroll - dx;
    });
    const endThumbDrag = (e) => {
      if (!thumbDrag || (e && e.pointerId !== undefined && e.pointerId !== thumbDrag.id)) return;
      const moved = thumbDrag.moved;
      thumbDrag = null;
      thumbsTrack.classList.remove("dragging");
      if (moved) {
        galleryThumbsSuppressClick = true;
        setTimeout(() => { galleryThumbsSuppressClick = false; }, 120);
      }
    };
    thumbsTrack.addEventListener("pointerup", endThumbDrag);
    thumbsTrack.addEventListener("pointercancel", endThumbDrag);
  }

  document.addEventListener("pointerdown", (e) => {
    if (!galleryThumbsOpen) return;
    const t = e.target;
    if (t && t.closest && (t.closest("#gallery-thumbs") || t.closest("#gallery-status"))) return;
    setGalleryThumbsOpen(false);
  });

  document.addEventListener("keydown", (e) => {
    if (state.lightboxOpen || state.galleryWallOpen) return;
    if (e.key === "Escape" && galleryThumbsOpen) {
      e.preventDefault();
      setGalleryThumbsOpen(false);
      return;
    }
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    const t = e.target;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
    const gallerySec = document.getElementById("gallery");
    if (!gallerySec) return;
    const rect = gallerySec.getBoundingClientRect();
    if (rect.bottom < window.innerHeight * 0.2 || rect.top > window.innerHeight * 0.85) return;
    e.preventDefault();
    stepGallery(e.key === "ArrowRight" ? 1 : -1);
  });

  let galleryResizeFrame = 0;
  window.addEventListener("resize", () => {
    if (galleryFilterHighlighter) galleryFilterHighlighter.refresh(true);
    if (galleryResizeFrame) cancelAnimationFrame(galleryResizeFrame);
    galleryResizeFrame = requestAnimationFrame(() => {
      galleryResizeFrame = 0;
      const items = state.galleryList || [];
      if (!items.length || !track) return;
      applyGalleryShotSizes(items);
      syncGalleryShotClasses(items, state.galleryIndex);
      syncGalleryShotWindow(items, state.galleryIndex);
      centerGalleryStage(state.galleryIndex, false);
      scheduleGalleryNeighbors();
    });
  });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      if (galleryFilterHighlighter) galleryFilterHighlighter.refresh(true);
    }).catch(() => {});
  }
}

/* 全部相册墙：原比例拼图瀑布流 + 独立分类 + 分离式毛玻璃进出场 */
function getGalleryWallFilterLabel(key) {
  const found = GALLERY_FILTERS.find((f) => f.key === key);
  return found ? found.label : "全部";
}

function getGalleryWallThumbSrc(item) {
  const thumb = getGalleryThumbSrc(item);
  return /(?:^|\/)photos\/thumbs\//.test(thumb) ? thumb : "";
}

function getGalleryWallColumnCount() {
  if (window.innerWidth <= 640) return 2;
  if (window.innerWidth <= 1024) return 3;
  return 4;
}

function getGalleryWallGap() {
  if (window.innerWidth <= 640) return 8;
  if (window.innerWidth <= 1024) return 10;
  return 12;
}

function syncGalleryWallCurrent(index) {
  const grid = document.getElementById("gallery-wall-grid");
  if (!grid) return;
  grid.querySelectorAll(".gallery-wall-item").forEach((el) => {
    el.classList.toggle("is-current", Number(el.dataset.wallIndex) === Number(index));
  });
}

function bindGalleryWallThumbnails(grid) {
  grid.querySelectorAll(".gallery-wall-item").forEach((btn) => {
    const img = btn.querySelector("img");
    if (!img) {
      btn.classList.add("is-failed");
      return;
    }
    const url = img.getAttribute("src") || "";
    const reveal = (instant) => {
      if (!img.isConnected || !img.naturalWidth) return;
      galleryWallThumbSeen.add(url);
      if (instant) btn.classList.add("is-instant");
      btn.classList.add("is-loaded");
    };
    const fail = () => {
      btn.classList.remove("is-loaded");
      btn.classList.add("is-failed");
      img.remove();
    };
    if (galleryWallThumbSeen.has(url)) {
      btn.classList.add("is-instant", "is-loaded");
      img.addEventListener("error", fail, { once: true });
      return;
    }
    if (img.complete && img.naturalWidth > 0) {
      reveal(true);
      return;
    }
    img.addEventListener("load", () => {
      if (typeof img.decode === "function") img.decode().then(() => reveal(false)).catch(() => reveal(false));
      else reveal(false);
    }, { once: true });
    img.addEventListener("error", fail, { once: true });
  });
}

function layoutGalleryWallColumns(grid, items) {
  const cols = getGalleryWallColumnCount();
  const gap = getGalleryWallGap();
  const scrollEl = document.getElementById("gallery-wall-scroll");
  const gridWidth = Math.max(240, grid.clientWidth || ((scrollEl ? scrollEl.clientWidth : 0) || 800) - 6);
  const colWidth = Math.max(80, (gridWidth - gap * (cols - 1)) / cols);
  const heights = new Array(cols).fill(0);
  const buckets = Array.from({ length: cols }, () => []);
  items.forEach((item, idx) => {
    const ratio = Math.max(0.1, getGalleryRawRatio(item));
    let best = 0;
    for (let c = 1; c < cols; c += 1) {
      if (heights[c] < heights[best] - 0.5) best = c;
    }
    heights[best] += colWidth / ratio + gap;
    const title = item.title || "未命名作品";
    const thumbSrc = getGalleryWallThumbSrc(item);
    const imgHtml = thumbSrc
      ? `<img src="${escapeHtml(thumbSrc)}" alt="${escapeHtml(title)}" loading="lazy" decoding="async" draggable="false" />`
      : "";
    buckets[best].push(`
      <button type="button" class="gallery-wall-item" data-wall-index="${idx}" style="--wall-ratio:${ratio.toFixed(6)};" aria-label="查看第 ${idx + 1} 张：${escapeHtml(title)}">
        ${imgHtml}
        <span class="gallery-wall-num" aria-hidden="true">${pad2(idx + 1)}</span>
      </button>
    `);
  });
  const columnsHtml = buckets.map((cards, i) => `<div class="gallery-wall-column" data-wall-col="${i}">${cards.join("")}</div>`).join("");
  grid.innerHTML = `<div class="gallery-wall-columns" style="--wall-cols:${cols};--wall-gap:${gap}px">${columnsHtml}</div>`;
  bindGalleryWallThumbnails(grid);
}

function commitGalleryWallGrid(items, options = {}) {
  const grid = document.getElementById("gallery-wall-grid");
  if (!grid) return;
  const countEl = document.getElementById("gallery-wall-count");
  state.galleryWallItems = items;
  if (countEl) countEl.textContent = `${items.length} 张`;
  grid.classList.remove("is-leaving", "is-entering");
  layoutGalleryWallColumns(grid, items);
  syncGalleryWallCurrent(state.lightboxSource === "wall" && state.lightboxOpen ? state.lightboxIndex : -1);
  const scrollEl = document.getElementById("gallery-wall-scroll");
  if (scrollEl) scrollEl.scrollTop = 0;
  if (options.animateIn && !prefersReducedMotion()) {
    void grid.offsetWidth;
    grid.classList.add("is-entering");
    const token = galleryWallTransitionToken;
    clearTimeout(galleryWallTransitionTimer);
    galleryWallTransitionTimer = setTimeout(() => {
      if (token === galleryWallTransitionToken) grid.classList.remove("is-entering");
    }, 280);
  }
}

function renderGalleryWallGrid(options = {}) {
  commitGalleryWallGrid(getGalleryByFilter(state.galleryWallFilter), options);
}

function animateGalleryWallFilterChange() {
  const grid = document.getElementById("gallery-wall-grid");
  if (!grid) return;
  const token = ++galleryWallTransitionToken;
  clearTimeout(galleryWallTransitionTimer);
  grid.classList.remove("is-entering");
  if (prefersReducedMotion()) {
    commitGalleryWallGrid(getGalleryByFilter(state.galleryWallFilter));
    return;
  }
  grid.classList.add("is-leaving");
  galleryWallTransitionTimer = setTimeout(() => {
    if (token !== galleryWallTransitionToken || !state.galleryWallOpen) return;
    commitGalleryWallGrid(getGalleryByFilter(state.galleryWallFilter), { animateIn: true });
  }, WALL_TRANSITION_OUT_MS);
}

function selectGalleryWallFilter(key, btn) {
  if (key === state.galleryWallFilter) return;
  state.galleryWallFilter = key;
  const host = document.getElementById("gallery-wall-filters");
  if (host) {
    host.querySelectorAll(".gallery-filter").forEach((b) => {
      const active = (b.dataset.wallFilter || "all") === key;
      b.classList.toggle("active", active);
      b.setAttribute("aria-selected", active ? "true" : "false");
      b.tabIndex = active ? 0 : -1;
    });
  }
  if (galleryWallHighlighter && btn) galleryWallHighlighter.move(btn, false);
  animateGalleryWallFilterChange();
}

function renderGalleryWallFilters() {
  const host = document.getElementById("gallery-wall-filters");
  if (!host) return;
  host.innerHTML = `<span class="liquid-thumb gallery-filter-pill" id="gallery-wall-filter-pill" aria-hidden="true"></span>` + GALLERY_FILTERS.map((f) => {
    const active = state.galleryWallFilter === f.key;
    return `<button type="button" class="gallery-filter ${active ? "active" : ""}" role="tab" aria-selected="${active}" tabindex="${active ? 0 : -1}" data-wall-filter="${escapeHtml(f.key)}">${escapeHtml(f.label)}</button>`;
  }).join("");
  const pill = host.querySelector("#gallery-wall-filter-pill");
  galleryWallHighlighter = window.SysyqyLiquidSegmented
    ? window.SysyqyLiquidSegmented.create(host, pill, ".gallery-filter")
    : null;
  host.querySelectorAll(".gallery-filter").forEach((btn) => {
    btn.addEventListener("click", () => selectGalleryWallFilter(btn.dataset.wallFilter || "all", btn));
  });
}

function setGalleryBackgroundInert(inert) {
  [".topbar-wrap", ".page", ".footer", "#to-top"].forEach((sel) => {
    const el = document.querySelector(sel);
    if (el) el.inert = Boolean(inert);
  });
}

function cancelGalleryWallClose() {
  if (galleryWallCloseTimer !== null) {
    clearTimeout(galleryWallCloseTimer);
    galleryWallCloseTimer = null;
  }
  if (galleryWallCloseShell && galleryWallCloseOnEnd) {
    galleryWallCloseShell.removeEventListener("transitionend", galleryWallCloseOnEnd);
  }
  galleryWallCloseShell = null;
  galleryWallCloseOnEnd = null;
}

function openGalleryWall() {
  const wall = document.getElementById("gallery-wall");
  if (!wall || state.galleryWallOpen) return;
  cancelGalleryWallClose();
  state.galleryWallOpen = true;
  state.galleryWallFilter = "all";
  state.galleryWallItems = [];
  setGalleryThumbsOpen(false);
  pauseGalleryAuto();
  galleryWallTransitionToken += 1;
  clearTimeout(galleryWallTransitionTimer);
  lockPageScroll("gallery-wall");
  wall.inert = false;
  wall.setAttribute("aria-hidden", "false");
  setGalleryBackgroundInert(true);
  renderGalleryWallFilters();
  renderGalleryWallGrid();
  void wall.offsetWidth;
  wall.classList.add("open");
  requestAnimationFrame(() => {
    if (galleryWallHighlighter) galleryWallHighlighter.refresh(true);
    if (!state.galleryWallOpen) return;
    const closeBtn = document.getElementById("gallery-wall-close");
    if (closeBtn) {
      try { closeBtn.focus({ preventScroll: true }); } catch (err) { closeBtn.focus(); }
    }
  });
}

function closeGalleryWall() {
  const wall = document.getElementById("gallery-wall");
  if (!wall || !state.galleryWallOpen) return;
  if (state.lightboxOpen) return;
  state.galleryWallOpen = false;
  clearTimeout(galleryWallTransitionTimer);
  galleryWallTransitionToken += 1;
  const grid = document.getElementById("gallery-wall-grid");
  if (grid) grid.classList.remove("is-leaving", "is-entering");
  wall.classList.remove("open");
  cancelGalleryWallClose();
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    cancelGalleryWallClose();
    if (state.galleryWallOpen) return;
    wall.setAttribute("aria-hidden", "true");
    wall.inert = true;
    if (galleryWallHighlighter) galleryWallHighlighter.refresh(true);
    state.galleryWallItems = [];
    state.galleryWallFilter = "all";
    setGalleryBackgroundInert(false);
    unlockPageScroll("gallery-wall");
    const entry = document.getElementById("gallery-wall-open");
    if (entry) {
      try { entry.focus({ preventScroll: true }); } catch (err) { entry.focus(); }
    }
    restartGalleryAuto();
  };
  const shell = wall.querySelector(".gallery-wall-shell");
  if (shell && !prefersReducedMotion()) {
    const onEnd = (e) => {
      if (e.target === shell && e.propertyName === "transform") finish();
    };
    galleryWallCloseShell = shell;
    galleryWallCloseOnEnd = onEnd;
    shell.addEventListener("transitionend", onEnd);
    galleryWallCloseTimer = setTimeout(finish, WALL_CLOSE_FALLBACK_MS);
  } else {
    galleryWallCloseTimer = setTimeout(finish, 0);
  }
}

function initGalleryWall() {
  const openBtn = document.getElementById("gallery-wall-open");
  const wall = document.getElementById("gallery-wall");
  const closeBtn = document.getElementById("gallery-wall-close");
  const grid = document.getElementById("gallery-wall-grid");
  if (!openBtn || !wall) return;
  openBtn.addEventListener("click", openGalleryWall);
  wall.querySelectorAll("[data-gallery-wall-close]").forEach((el) => {
    el.addEventListener("click", closeGalleryWall);
  });
  if (closeBtn) closeBtn.addEventListener("click", closeGalleryWall);
  if (grid) {
    grid.addEventListener("click", (e) => {
      const btn = e.target.closest(".gallery-wall-item");
      if (!btn) return;
      const idx = Number(btn.dataset.wallIndex) || 0;
      openLightbox(idx, { source: "wall", list: state.galleryWallItems });
    });
  }
  document.addEventListener("keydown", (e) => {
    if (!state.galleryWallOpen || state.lightboxOpen) return;
    if (e.key === "Escape") {
      e.preventDefault();
      closeGalleryWall();
      return;
    }
    if (e.key !== "Tab") return;
    const focusables = Array.from(wall.querySelectorAll('button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'))
      .filter((el) => !el.hidden && el.getClientRects().length > 0);
    if (!focusables.length) {
      e.preventDefault();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey) {
      if (document.activeElement === first || !wall.contains(document.activeElement)) {
        e.preventDefault();
        last.focus();
      }
    } else if (document.activeElement === last || !wall.contains(document.activeElement)) {
      e.preventDefault();
      first.focus();
    }
  });
  let wallResizeRaf = 0;
  window.addEventListener("resize", () => {
    if (!state.galleryWallOpen) return;
    if (galleryWallHighlighter) galleryWallHighlighter.refresh(true);
    cancelAnimationFrame(wallResizeRaf);
    wallResizeRaf = requestAnimationFrame(() => {
      if (!state.galleryWallOpen) return;
      const currentGrid = document.getElementById("gallery-wall-grid");
      if (!currentGrid) return;
      clearTimeout(galleryWallTransitionTimer);
      galleryWallTransitionToken += 1;
      currentGrid.classList.remove("is-leaving", "is-entering");
      const scrollEl = document.getElementById("gallery-wall-scroll");
      const prevScroll = scrollEl ? scrollEl.scrollTop : 0;
      layoutGalleryWallColumns(currentGrid, getGalleryByFilter(state.galleryWallFilter));
      syncGalleryWallCurrent(state.lightboxSource === "wall" && state.lightboxOpen ? state.lightboxIndex : -1);
      if (scrollEl) scrollEl.scrollTop = prevScroll;
    });
  });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      if (state.galleryWallOpen && galleryWallHighlighter) galleryWallHighlighter.refresh(true);
    }).catch(() => {});
  }
}

/* 全屏毛玻璃灯箱：object-fit: contain 完整展示原比例高清图 */
function cleanExifField(value) {
  if (value === null || value === undefined) return "";
  const text = String(value).trim();
  if (!text || text === "undefined" || text === "null") return "";
  return text;
}

function renderLightboxExif(item) {
  const box = document.getElementById("lightbox-exif");
  const gearEl = document.getElementById("lightbox-exif-gear");
  const shootEl = document.getElementById("lightbox-exif-shoot");
  if (!box || !gearEl || !shootEl) return;
  const exif = item && item.exif && typeof item.exif === "object" ? item.exif : null;
  if (!exif) {
    gearEl.textContent = "";
    shootEl.textContent = "";
    gearEl.hidden = true;
    shootEl.hidden = true;
    box.hidden = true;
    return;
  }
  const gearParts = [cleanExifField(exif.camera), cleanExifField(exif.lens)].filter(Boolean);
  const shootParts = ["focal", "aperture", "shutter", "iso"]
    .map((key) => cleanExifField(exif[key]))
    .filter(Boolean);
  if (!gearParts.length && !shootParts.length) {
    gearEl.textContent = "";
    shootEl.textContent = "";
    gearEl.hidden = true;
    shootEl.hidden = true;
    box.hidden = true;
    return;
  }
  gearEl.textContent = gearParts.join(" · ");
  shootEl.textContent = shootParts.join(" · ");
  gearEl.hidden = !gearParts.length;
  shootEl.hidden = !shootParts.length;
  box.hidden = false;
}

function releaseLightboxMedia() {
  lightboxLoadToken += 1;
  if (lightboxNeighborTimer !== null) {
    clearTimeout(lightboxNeighborTimer);
    lightboxNeighborTimer = null;
  }
  const media = document.getElementById("lightbox-media");
  if (!media) return;
  media.querySelectorAll("img").forEach((img) => {
    img.onload = null;
    img.onerror = null;
    img.removeAttribute("src");
    img.src = "";
  });
  media.replaceChildren();
  media.style.removeProperty("--lb-ratio");
  media.classList.remove("is-zoomed");
  resetLightboxZoom(false);
}

function clampLightboxPan(scale, tx, ty) {
  const media = document.getElementById("lightbox-media");
  if (!media) return { tx, ty };
  const w = media.clientWidth || 0;
  const h = media.clientHeight || 0;
  const maxX = Math.max(0, (scale - 1) * w / 2);
  const maxY = Math.max(0, (scale - 1) * h / 2);
  return {
    tx: Math.max(-maxX, Math.min(maxX, tx)),
    ty: Math.max(-maxY, Math.min(maxY, ty))
  };
}

function applyLightboxZoom(animate = false) {
  const zoomEl = document.getElementById("lightbox-zoom");
  const media = document.getElementById("lightbox-media");
  if (lightboxZoomTimer !== null) {
    clearTimeout(lightboxZoomTimer);
    lightboxZoomTimer = null;
  }
  if (zoomEl) {
    const useAnim = Boolean(animate) && !prefersReducedMotion();
    zoomEl.classList.toggle("is-animating", useAnim);
    zoomEl.style.transform = `translate3d(${lightboxZoom.tx.toFixed(2)}px, ${lightboxZoom.ty.toFixed(2)}px, 0) scale(${lightboxZoom.scale.toFixed(4)})`;
    if (useAnim) {
      lightboxZoomTimer = setTimeout(() => {
        lightboxZoomTimer = null;
        const el = document.getElementById("lightbox-zoom");
        if (el) el.classList.remove("is-animating");
      }, 360);
    }
  }
  if (media) media.classList.toggle("is-zoomed", lightboxZoom.scale > 1.004);
}

function resetLightboxZoom(animate = false) {
  lightboxZoom.scale = 1;
  lightboxZoom.tx = 0;
  lightboxZoom.ty = 0;
  applyLightboxZoom(animate);
}

function setLightboxZoom(nextScale, anchorX, anchorY, animate = false) {
  const media = document.getElementById("lightbox-media");
  if (!media || !state.lightboxOpen) return;
  const scale = Math.max(1, Math.min(LIGHTBOX_ZOOM_MAX, Number(nextScale) || 1));
  if (scale <= 1.004) {
    lightboxZoom.scale = 1;
    lightboxZoom.tx = 0;
    lightboxZoom.ty = 0;
    applyLightboxZoom(animate);
    return;
  }
  const rect = media.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const px = typeof anchorX === "number" && Number.isFinite(anchorX) ? anchorX - cx : 0;
  const py = typeof anchorY === "number" && Number.isFinite(anchorY) ? anchorY - cy : 0;
  const prevScale = lightboxZoom.scale > 0 ? lightboxZoom.scale : 1;
  const localX = (px - lightboxZoom.tx) / prevScale;
  const localY = (py - lightboxZoom.ty) / prevScale;
  const tx = px - scale * localX;
  const ty = py - scale * localY;
  const clamped = clampLightboxPan(scale, tx, ty);
  lightboxZoom.scale = scale;
  lightboxZoom.tx = clamped.tx;
  lightboxZoom.ty = clamped.ty;
  applyLightboxZoom(animate);
}

function toggleLightboxZoomAt(clientX, clientY) {
  if (lightboxZoom.scale > 1.05) setLightboxZoom(1, clientX, clientY, true);
  else setLightboxZoom(LIGHTBOX_ZOOM_DOUBLE, clientX, clientY, true);
}

function zoomLightboxStep(dir) {
  const cur = lightboxZoom.scale;
  if (dir > 0) {
    const next = cur <= 1.04 ? 1.5 : Math.min(LIGHTBOX_ZOOM_MAX, cur * 1.35);
    setLightboxZoom(next, null, null, true);
  } else {
    const next = cur <= 1.04 ? 1 : cur / 1.35;
    setLightboxZoom(next <= 1.04 ? 1 : next, null, null, true);
  }
}

function getLightboxItems() {
  if (state.lightboxSource === "wall" && Array.isArray(state.lightboxList) && state.lightboxList.length) {
    return state.lightboxList;
  }
  if (state.galleryList && state.galleryList.length) return state.galleryList;
  return getFilteredGallery();
}

function scheduleLightboxNeighborPrefetch(token) {
  if (lightboxNeighborTimer !== null) clearTimeout(lightboxNeighborTimer);
  lightboxNeighborTimer = setTimeout(() => {
    lightboxNeighborTimer = null;
    if (!state.lightboxOpen || token !== lightboxLoadToken) return;
    const items = getLightboxItems();
    const total = items.length;
    if (total < 2) return;
    const idx = state.lightboxSource === "wall" ? state.lightboxIndex : state.galleryIndex;
    [-1, 1].forEach((d) => {
      const neighbor = items[((idx + d) % total + total) % total];
      const url = getGalleryThumbSrc(neighbor || {});
      if (!url || lightboxThumbSeen.has(url)) return;
      preloadGalleryImage(url).then((ok) => {
        if (ok) lightboxThumbSeen.add(url);
      }).catch(() => {});
    });
  }, 220);
}

function renderLightbox() {
  const items = getLightboxItems();
  const total = items.length;
  if (!total) return;
  let idx;
  if (state.lightboxSource === "wall") {
    state.lightboxIndex = ((state.lightboxIndex % total) + total) % total;
    idx = state.lightboxIndex;
  } else {
    state.galleryIndex = ((state.galleryIndex % total) + total) % total;
    idx = state.galleryIndex;
  }
  const item = items[idx] || {};
  const media = document.getElementById("lightbox-media");
  let loadToken = 0;
  if (media) {
    releaseLightboxMedia();
    media.style.setProperty("--lb-ratio", getGalleryRawRatio(item).toFixed(4));
    const thumbSrc = getGalleryThumbSrc(item);
    const fullSrc = String(item.src || "").trim() || thumbSrc;
    loadToken = ++lightboxLoadToken;
    media.innerHTML = `
      <div class="lightbox-zoom" id="lightbox-zoom">
        <img class="lightbox-img lightbox-img-preview" alt="${escapeHtml(item.title || "")}" draggable="false" decoding="async" />
        <img class="lightbox-img lightbox-img-full" alt="" draggable="false" decoding="async" />
      </div>
    `;
    const preview = media.querySelector(".lightbox-img-preview");
    const full = media.querySelector(".lightbox-img-full");
    let previewReady = false;
    let fullStarted = false;
    const startFull = () => {
      if (fullStarted || loadToken !== lightboxLoadToken || !full || !full.isConnected) return;
      fullStarted = true;
      if (!fullSrc) return;
      const revealFull = () => {
        if (loadToken !== lightboxLoadToken || !full || !full.isConnected || !full.naturalWidth) return;
        const show = () => {
          if (loadToken !== lightboxLoadToken || !full || !full.isConnected) return;
          full.classList.add("loaded");
          requestAnimationFrame(() => {
            if (loadToken === lightboxLoadToken && preview && preview.isConnected) preview.classList.add("is-replaced");
          });
        };
        if (typeof full.decode === "function") full.decode().then(show).catch(show);
        else show();
      };
      full.addEventListener("load", revealFull, { once: true });
      full.addEventListener("error", () => {
        if (loadToken === lightboxLoadToken && full && full.isConnected) full.remove();
      }, { once: true });
      full.src = fullSrc;
      if (full.complete && full.naturalWidth > 0) revealFull();
    };
    const markPreviewReady = () => {
      if (previewReady || loadToken !== lightboxLoadToken) return;
      previewReady = true;
      if (thumbSrc) lightboxThumbSeen.add(thumbSrc);
      startFull();
    };
    const revealPreview = () => {
      if (loadToken !== lightboxLoadToken || previewReady || !preview || !preview.isConnected) return;
      if (!preview.naturalWidth) return;
      const done = () => {
        if (loadToken !== lightboxLoadToken || previewReady || !preview.isConnected) return;
        preview.classList.add("loaded");
        markPreviewReady();
      };
      if (typeof preview.decode === "function") preview.decode().then(done).catch(done);
      else done();
    };
    if (preview && thumbSrc) {
      const seen = lightboxThumbSeen.has(thumbSrc) || isGalleryPreloadedReady(thumbSrc);
      preview.addEventListener("error", () => {
        if (loadToken !== lightboxLoadToken) return;
        preview.classList.add("is-replaced");
        if (!previewReady) {
          previewReady = true;
          startFull();
        }
      }, { once: true });
      if (seen) {
        preview.classList.add("is-instant", "loaded");
        preview.src = thumbSrc;
        previewReady = true;
        lightboxThumbSeen.add(thumbSrc);
        startFull();
      } else {
        preview.addEventListener("load", revealPreview, { once: true });
        preview.src = thumbSrc;
        if (preview.complete && preview.naturalWidth > 0) revealPreview();
      }
    } else {
      if (preview) preview.classList.add("is-replaced");
      previewReady = true;
      startFull();
    }
  }
  const idxEl = document.getElementById("lightbox-index");
  const titleEl = document.getElementById("lightbox-title");
  const metaEl = document.getElementById("lightbox-meta");
  const locEl = document.getElementById("lightbox-location");
  if (idxEl) idxEl.textContent = `${pad2(idx + 1)} / ${pad2(total)}`;
  if (titleEl) titleEl.textContent = item.title || "未命名作品";
  if (metaEl) metaEl.textContent = item.w && item.h ? `${item.w} × ${item.h}` : "";
  if (locEl) locEl.textContent = item.category || "";
  renderLightboxExif(item);
  if (state.lightboxSource === "wall") syncGalleryWallCurrent(idx);
  ["lightbox-prev", "lightbox-next"].forEach((id) => {
    const btn = document.getElementById(id);
    if (btn) btn.disabled = total < 2;
  });
  if (loadToken) scheduleLightboxNeighborPrefetch(loadToken);
}

function cancelLightboxPendingClose() {
  if (lightboxCloseTimer !== null) {
    clearTimeout(lightboxCloseTimer);
    lightboxCloseTimer = null;
  }
  if (lightboxCloseShell && lightboxCloseOnEnd) {
    lightboxCloseShell.removeEventListener("transitionend", lightboxCloseOnEnd);
  }
  lightboxCloseShell = null;
  lightboxCloseOnEnd = null;
}

function openLightbox(index, options = {}) {
  const lb = document.getElementById("lightbox");
  if (!lb) return;
  cancelLightboxPendingClose();
  if (resetLightboxGestures) resetLightboxGestures();
  const fromWall = options.source === "wall" && state.galleryWallOpen;
  const items = fromWall
    ? (Array.isArray(options.list) && options.list.length ? options.list : getGalleryByFilter(state.galleryWallFilter))
    : (state.galleryList && state.galleryList.length ? state.galleryList : getFilteredGallery());
  if (!items.length) return;
  const safeIndex = Math.max(0, Math.min(items.length - 1, Number(index) || 0));
  if (fromWall) {
    state.lightboxSource = "wall";
    state.lightboxList = items.slice();
    state.lightboxIndex = safeIndex;
    const activeEl = document.activeElement;
    state.lightboxLastFocus = activeEl && activeEl.closest && activeEl.closest(".gallery-wall-item") ? activeEl : null;
    const wall = document.getElementById("gallery-wall");
    if (wall) wall.inert = true;
  } else {
    setGalleryThumbsOpen(false);
    state.lightboxSource = "gallery";
    state.lightboxList = null;
    state.galleryIndex = safeIndex;
    const activeEl = document.activeElement;
    state.lightboxLastFocus = activeEl && activeEl.closest && activeEl.closest(".gallery-shot")
      ? activeEl
      : document.querySelector(".gallery-shot.is-active");
  }
  state.lightboxOpen = true;
  if (!fromWall) updateGalleryStage();
  lb.inert = false;
  lb.setAttribute("aria-hidden", "false");
  lockPageScroll("lightbox");
  renderLightbox();
  void lb.offsetWidth;
  lb.classList.add("open");
  pauseGalleryAuto();
  const closeBtn = document.getElementById("lightbox-close");
  setTimeout(() => { if (state.lightboxOpen && closeBtn) closeBtn.focus(); }, 60);
}

function closeLightbox() {
  const lb = document.getElementById("lightbox");
  if (!lb || !state.lightboxOpen) return;
  const source = state.lightboxSource;
  const wallIndex = state.lightboxIndex;
  const lastFocus = state.lightboxLastFocus;
  state.lightboxOpen = false;
  lb.classList.remove("open");
  cancelLightboxPendingClose();
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    cancelLightboxPendingClose();
    if (state.lightboxOpen) return;
    lb.setAttribute("aria-hidden", "true");
    lb.inert = true;
    releaseLightboxMedia();
    if (resetLightboxGestures) resetLightboxGestures();
    ["lightbox-prev", "lightbox-next"].forEach((id) => {
      const btn = document.getElementById(id);
      if (btn) btn.disabled = false;
    });
    state.lightboxSource = "gallery";
    state.lightboxList = null;
    state.lightboxIndex = 0;
    state.lightboxLastFocus = null;
    unlockPageScroll("lightbox");
    if (source === "wall") {
      const wall = document.getElementById("gallery-wall");
      if (wall && state.galleryWallOpen) {
        wall.inert = false;
        const target = wall.querySelector(`.gallery-wall-item[data-wall-index="${wallIndex}"]`) || lastFocus || document.getElementById("gallery-wall-close");
        if (target && typeof target.focus === "function") {
          try { target.focus({ preventScroll: true }); } catch (err) { target.focus(); }
        }
      }
      return;
    }
    const focusTarget = document.querySelector(".gallery-shot.is-active") || lastFocus;
    if (focusTarget && typeof focusTarget.focus === "function") {
      try { focusTarget.focus({ preventScroll: true }); } catch (err) { focusTarget.focus(); }
    }
    restartGalleryAuto();
  };
  const shell = lb.querySelector(".lightbox-shell");
  if (shell && !prefersReducedMotion()) {
    const onEnd = (e) => {
      if (e.target === shell && e.propertyName === "transform") finish();
    };
    lightboxCloseShell = shell;
    lightboxCloseOnEnd = onEnd;
    shell.addEventListener("transitionend", onEnd);
    lightboxCloseTimer = setTimeout(finish, LIGHTBOX_CLOSE_FALLBACK_MS);
  } else {
    lightboxCloseTimer = setTimeout(finish, 0);
  }
}

function stepLightbox(dir) {
  if (!state.lightboxOpen) return;
  const items = getLightboxItems();
  const n = items.length;
  if (n < 2) return;
  if (state.lightboxSource === "wall") {
    state.lightboxIndex = ((state.lightboxIndex + dir) % n + n) % n;
    renderLightbox();
    return;
  }
  setGalleryIndex(state.galleryIndex + dir);
  renderLightbox();
}

function initLightbox() {
  const lb = document.getElementById("lightbox");
  if (!lb) return;
  const closeBtn = document.getElementById("lightbox-close");
  const prev = document.getElementById("lightbox-prev");
  const next = document.getElementById("lightbox-next");
  const zoomIn = document.getElementById("lightbox-zoom-in");
  const zoomOut = document.getElementById("lightbox-zoom-out");
  const zoomReset = document.getElementById("lightbox-zoom-reset");
  const media = document.getElementById("lightbox-media");
  if (closeBtn) closeBtn.addEventListener("click", closeLightbox);
  if (prev) prev.addEventListener("click", () => stepLightbox(-1));
  if (next) next.addEventListener("click", () => stepLightbox(1));
  if (zoomIn) zoomIn.addEventListener("click", () => zoomLightboxStep(1));
  if (zoomOut) zoomOut.addEventListener("click", () => zoomLightboxStep(-1));
  if (zoomReset) zoomReset.addEventListener("click", () => setLightboxZoom(1, null, null, true));
  lb.addEventListener("click", (e) => {
    const t = e.target;
    if (!t) return;
    if (t === lb || t.closest("[data-lightbox-close]")) {
      closeLightbox();
      return;
    }
    if (t.closest(".lightbox-figure") && !t.closest(".lightbox-media") && !t.closest(".lightbox-caption") && !t.closest(".lightbox-exif")) {
      closeLightbox();
    }
  });
  if (media) {
    const pointers = new Map();
    let gesture = null;
    let lastTap = null;
    let lastTapTimer = null;
    let lastPointerType = "mouse";
    let lastTouchZoomAt = -1000;
    const clearTapCandidate = () => {
      if (lastTapTimer !== null) {
        clearTimeout(lastTapTimer);
        lastTapTimer = null;
      }
      lastTap = null;
    };
    const getTwoPointers = () => Array.from(pointers.entries()).slice(0, 2);
    const registerTouchTap = (e) => {
      if ((e.pointerType || "mouse") === "mouse") return;
      const now = performance.now();
      if (lastTap && now - lastTap.t < 300 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 36) {
        clearTapCandidate();
        lastTouchZoomAt = now;
        toggleLightboxZoomAt(e.clientX, e.clientY);
        return;
      }
      if (lastTapTimer !== null) clearTimeout(lastTapTimer);
      lastTap = { t: now, x: e.clientX, y: e.clientY };
      lastTapTimer = setTimeout(() => {
        lastTap = null;
        lastTapTimer = null;
      }, 340);
    };
    const beginPinch = () => {
      const two = getTwoPointers();
      if (two.length < 2) {
        gesture = null;
        return;
      }
      const [aId, a] = two[0];
      const [bId, b] = two[1];
      const rect = media.getBoundingClientRect();
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      gesture = {
        type: "pinch",
        ids: [aId, bId],
        startDist: Math.max(1, dist),
        startScale: lightboxZoom.scale,
        startTx: lightboxZoom.tx,
        startTy: lightboxZoom.ty,
        startMidX: (a.x + b.x) / 2,
        startMidY: (a.y + b.y) / 2,
        cx: rect.left + rect.width / 2,
        cy: rect.top + rect.height / 2
      };
    };
    const rebaseRemainingPointer = (id, point) => {
      if (lightboxZoom.scale > 1.01) {
        gesture = { type: "pan", pointerId: id, startX: point.x, startY: point.y, startTx: lightboxZoom.tx, startTy: lightboxZoom.ty, moved: true };
      } else {
        gesture = { type: "swipe", pointerId: id, startX: point.x, startY: point.y, moved: true };
      }
    };
    const onDown = (e) => {
      if (!state.lightboxOpen) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (!media.querySelector(".lightbox-zoom")) return;
      lastPointerType = e.pointerType || "mouse";
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, pointerType: e.pointerType || "mouse" });
      try { media.setPointerCapture(e.pointerId); } catch (err) {}
      if (pointers.size === 1) {
        if (lightboxZoom.scale > 1.01) {
          gesture = { type: "pan", pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, startTx: lightboxZoom.tx, startTy: lightboxZoom.ty, moved: false };
        } else {
          gesture = { type: "swipe", pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, moved: false };
        }
      } else if (pointers.size === 2) {
        beginPinch();
        clearTapCandidate();
      } else {
        beginPinch();
      }
    };
    const onMove = (e) => {
      if (!state.lightboxOpen || !pointers.has(e.pointerId)) return;
      const point = pointers.get(e.pointerId);
      point.x = e.clientX;
      point.y = e.clientY;
      if (!gesture) return;
      if (gesture.type === "pinch" && pointers.size >= 2) {
        const two = getTwoPointers();
        const a = two[0][1];
        const b = two[1][1];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        const midX = (a.x + b.x) / 2;
        const midY = (a.y + b.y) / 2;
        const rawScale = gesture.startScale * (dist / gesture.startDist);
        const nextScale = Math.max(1, Math.min(LIGHTBOX_ZOOM_MAX, rawScale));
        const startPx = gesture.startMidX - gesture.cx;
        const startPy = gesture.startMidY - gesture.cy;
        const localX = (startPx - gesture.startTx) / gesture.startScale;
        const localY = (startPy - gesture.startTy) / gesture.startScale;
        const px = midX - gesture.cx;
        const py = midY - gesture.cy;
        const clamped = clampLightboxPan(nextScale, px - nextScale * localX, py - nextScale * localY);
        lightboxZoom.scale = nextScale;
        lightboxZoom.tx = clamped.tx;
        lightboxZoom.ty = clamped.ty;
        applyLightboxZoom(false);
        return;
      }
      if (gesture.type === "pan" && e.pointerId === gesture.pointerId) {
        const dx = e.clientX - gesture.startX;
        const dy = e.clientY - gesture.startY;
        if (Math.abs(dx) > 4 || Math.abs(dy) > 4) gesture.moved = true;
        const clamped = clampLightboxPan(lightboxZoom.scale, gesture.startTx + dx, gesture.startTy + dy);
        lightboxZoom.tx = clamped.tx;
        lightboxZoom.ty = clamped.ty;
        applyLightboxZoom(false);
        return;
      }
      if (gesture.type === "swipe" && e.pointerId === gesture.pointerId) {
        if (Math.abs(e.clientX - gesture.startX) > 8 || Math.abs(e.clientY - gesture.startY) > 8) gesture.moved = true;
      }
    };
    const onUp = (e) => {
      if (!pointers.has(e.pointerId)) return;
      const point = pointers.get(e.pointerId);
      point.x = e.clientX;
      point.y = e.clientY;
      pointers.delete(e.pointerId);
      try { media.releasePointerCapture(e.pointerId); } catch (err) {}
      const g = gesture;
      if (g && g.type === "pinch") {
        if (lightboxZoom.scale <= 1.01) resetLightboxZoom();
        if (pointers.size === 1) {
          const rem = Array.from(pointers.entries())[0];
          rebaseRemainingPointer(rem[0], rem[1]);
        } else if (pointers.size >= 2) {
          beginPinch();
        } else {
          gesture = null;
        }
        return;
      }
      if (g && g.type === "pan" && e.pointerId === g.pointerId) {
        if (!g.moved && pointers.size === 0) {
          registerTouchTap(e);
        }
        if (lightboxZoom.scale <= 1.01) resetLightboxZoom();
        if (pointers.size === 1) {
          const rem = Array.from(pointers.entries())[0];
          rebaseRemainingPointer(rem[0], rem[1]);
        } else if (pointers.size >= 2) {
          beginPinch();
        } else {
          gesture = null;
        }
        return;
      }
      if (g && g.type === "swipe" && e.pointerId === g.pointerId) {
        gesture = null;
        const dx = e.clientX - g.startX;
        const dy = e.clientY - g.startY;
        if (!g.moved && Math.abs(dx) < 8 && Math.abs(dy) < 8) {
          if (pointers.size === 0) registerTouchTap(e);
          return;
        }
        if (g.moved && lightboxZoom.scale <= 1.01 && Math.abs(dx) >= 40 && Math.abs(dy) < Math.abs(dx) * 0.85) {
          stepLightbox(dx < 0 ? 1 : -1);
        }
        return;
      }
      if (pointers.size === 0) gesture = null;
    };
    const onCancel = (e) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.delete(e.pointerId);
      try { media.releasePointerCapture(e.pointerId); } catch (err) {}
      if (pointers.size === 1) {
        const rem = Array.from(pointers.entries())[0];
        rebaseRemainingPointer(rem[0], rem[1]);
      } else if (pointers.size >= 2) {
        beginPinch();
      } else {
        gesture = null;
        if (lightboxZoom.scale <= 1.01) resetLightboxZoom();
      }
    };
    resetLightboxGestures = () => {
      pointers.clear();
      gesture = null;
      clearTapCandidate();
    };
    media.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onUp, { passive: true });
    window.addEventListener("pointercancel", onCancel, { passive: true });
    media.addEventListener("dblclick", (e) => {
      if (!state.lightboxOpen) return;
      const now = performance.now();
      if (lastPointerType !== "mouse" || now - lastTouchZoomAt < 600) return;
      e.preventDefault();
      toggleLightboxZoomAt(e.clientX, e.clientY);
    });
    media.addEventListener("wheel", (e) => {
      if (!state.lightboxOpen) return;
      e.preventDefault();
      const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      const factor = Math.exp(-delta * 0.0014);
      const next = Math.max(1, Math.min(LIGHTBOX_ZOOM_MAX, lightboxZoom.scale * factor));
      setLightboxZoom(next, e.clientX, e.clientY, false);
    }, { passive: false });
    media.addEventListener("dragstart", (e) => e.preventDefault());
  }
  window.addEventListener("resize", () => {
    if (!state.lightboxOpen) return;
    const clamped = clampLightboxPan(lightboxZoom.scale, lightboxZoom.tx, lightboxZoom.ty);
    if (clamped.tx !== lightboxZoom.tx || clamped.ty !== lightboxZoom.ty) {
      lightboxZoom.tx = clamped.tx;
      lightboxZoom.ty = clamped.ty;
      applyLightboxZoom(false);
    }
  }, { passive: true });
  document.addEventListener("keydown", (e) => {
    if (!state.lightboxOpen) return;
    if (e.key === "Escape") {
      e.preventDefault();
      if (lightboxZoom.scale > 1.01) setLightboxZoom(1, null, null, true);
      else closeLightbox();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      stepLightbox(-1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      stepLightbox(1);
    } else if (e.key === "+" || e.key === "=") {
      e.preventDefault();
      zoomLightboxStep(1);
    } else if (e.key === "-" || e.key === "_") {
      e.preventDefault();
      zoomLightboxStep(-1);
    } else if (e.key === "0") {
      e.preventDefault();
      setLightboxZoom(1, null, null, true);
    }
  });
}

/* 我的频道：模拟平台主页头卡 + 真 Logo 与头像 */
function renderSocial() {
  const c = state.content || DEFAULT_CONTENT;
  const list = Array.isArray(c.socials) && c.socials.length > 0 ? c.socials : DEFAULT_CONTENT.socials;
  const grid = document.getElementById("social-grid");
  if (!grid) return;
  const sig = JSON.stringify(list);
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
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17L17 7M9 7h8v8"/></svg>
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
        </span>
      </a>
    `;
  }).join("");

  grid.querySelectorAll(".social-avatar").forEach((img) => {
    img.addEventListener("error", () => {
      const fallback = img.dataset.fallback || "assets/avatar.png";
      if (img.dataset.fallbackApplied === "1" || img.getAttribute("src") === fallback) return;
      img.dataset.fallbackApplied = "1";
      img.src = fallback;
    });
  });

  bindSpotlight(grid);
  observeReveals();
}

async function loadContent() {
  try {
    const resp = await fetch("content.json", { cache: "no-store" });
    if (!resp.ok) return;
    const json = await resp.json();
    state.content = Object.assign({}, DEFAULT_CONTENT, json);
    renderContent();
  } catch {
    // 离线沿用内置文案
  }
}

/* 渲染活跃动态与同源项目兜底 */
function renderActivity(data) {
  if (!data) return;
  state.activity = data;

  // 先用本地快照渲染公开动态，避免匿名接口限流或超时期间长时间停在“正在同步”
  if (!state.eventsLive) {
    const snapEvents = (Array.isArray(data.recentEvents) ? data.recentEvents : [])
      .map(normalizeStoredEvent)
      .filter(Boolean);
    if (snapEvents.length) renderEvents(snapEvents);
  }

  animateNumber(document.getElementById("kpi-commits"), data.totalCommits ?? 0);
  animateNumber(document.getElementById("kpi-contribs"), data.totalContributions ?? 0);
  if (document.getElementById("kpi-stars").textContent === "--") {
    animateNumber(document.getElementById("kpi-stars"), data.totalStars ?? 0);
  }
  if (document.getElementById("kpi-repos").textContent === "--") {
    animateNumber(document.getElementById("kpi-repos"), data.publicProjects ?? 0);
  }
  if (document.getElementById("kpi-forks").textContent === "--") {
    animateNumber(document.getElementById("kpi-forks"), data.totalForks ?? 0);
  }
  if (document.getElementById("kpi-followers").textContent === "--") {
    animateNumber(document.getElementById("kpi-followers"), data.followers ?? 0);
  }
  if (data.createdAt) {
    const yr = String(data.createdAt).slice(0, 4);
    const sinceWrap = document.getElementById("profile-since");
    const sinceSpan = sinceWrap ? sinceWrap.querySelector("span") : null;
    if (sinceSpan && yr) sinceSpan.textContent = `${yr}年加入GitHub`;
    if (sinceWrap) sinceWrap.title = `加入于 ${formatLocalDateTime(data.createdAt)}`;
  }

  const updExact = formatLocalDateTime(data.updatedAt);
  document.getElementById("activity-updated").textContent = updExact ? `更新于 ${updExact}` : "同步自 GitHub";

  applySnapshotProjects(data);

  renderHeatmap(data);
  renderTrendCurve(data);
  renderLanguages(data);
}

/* 活跃动态：热力图 + 趋势曲线 + 语言分布 */
function localDateKey(input) {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function renderHeatmap(data) {
  const weeks = Array.isArray(data.weeks) ? data.weeks : [];
  const svg = document.getElementById("heatmap-svg");
  if (!weeks.length) {
    document.getElementById("heatmap-summary").textContent = "暂无贡献记录";
    return;
  }

  const flat = weeks.flat();
  const maxCount = Math.max(1, ...flat.map((d) => Number(d.count) || 0));
  const total = Number(data.totalContributions) || 0;
  const best = data.bestDay || { date: "", count: 0 };
  state.heatmapBaseTotal = total;
  state.heatmapBoost = 0;

  document.getElementById("heatmap-summary").innerHTML =
    `近一年贡献 <strong>${total}</strong> 次`;
  document.getElementById("hm-commits").textContent = `${data.totalCommits ?? 0} 次`;
  document.getElementById("hm-streak").textContent = `${data.currentStreak ?? 0} 天`;
  document.getElementById("hm-best").textContent = best.count > 0 ? `${best.count} 次 (${best.date.slice(5)})` : "0 次";

  const cell = 13;
  const gap = 3;
  const step = cell + gap;
  const leftPad = 24;
  const topPad = 20;
  const width = leftPad + weeks.length * step + 4;
  const height = topPad + 7 * step + 4;
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);

  const monthNames = ["1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月", "10月", "11月", "12月"];
  const parts = [];

  let lastMonth = -1;
  let lastMonthX = -99;
  weeks.forEach((week, wi) => {
    if (!week.length) return;
    const m = parseInt(week[0].date.slice(5, 7), 10) - 1;
    const x = leftPad + wi * step;
    if (m !== lastMonth && x - lastMonthX >= 36) {
      parts.push(`<text x="${x}" y="12" fill="var(--text-muted)" font-size="10.5" font-family="var(--font-sans)">${monthNames[m] || ""}</text>`);
      lastMonth = m;
      lastMonthX = x;
    }
  });

  const dayLabels = [[1, "一"], [3, "三"], [5, "五"]];
  dayLabels.forEach(([rowIdx, label]) => {
    const y = topPad + rowIdx * step + cell - 2.5;
    parts.push(`<text x="2" y="${y}" fill="var(--text-muted)" font-size="10.5" font-family="var(--font-sans)">${label}</text>`);
  });

  weeks.forEach((week, wi) => {
    week.forEach((day, di) => {
      const cnt = Number(day.count) || 0;
      const lvl = cnt === 0 ? 0 : Math.min(4, Math.max(1, Math.ceil((cnt / maxCount) * 4)));
      const x = leftPad + wi * step;
      const y = topPad + di * step;
      parts.push(
        `<rect class="hm-cell" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="3" fill="var(--hm-${lvl})" data-date="${escapeHtml(day.date)}" data-count="${cnt}" />`
      );
    });
  });

  svg.innerHTML = parts.join("");
  const hmScroll = svg.parentElement;
  if (hmScroll) hmScroll.scrollLeft = hmScroll.scrollWidth;

  const hoverHint = document.getElementById("hm-hover-hint");
  let activeCell = null;

  svg.onpointermove = (e) => {
    const target = e.target;
    if (target && target.classList && target.classList.contains("hm-cell")) {
      if (activeCell && activeCell !== target) activeCell.classList.remove("hovered");
      activeCell = target;
      activeCell.classList.add("hovered");
      const text = `${target.dataset.date} · ${target.dataset.count} 次贡献`;
      hoverHint.textContent = text;
      showTooltip(text, e.clientX, e.clientY);
    } else if (activeCell) {
      showTooltip(`${activeCell.dataset.date} · ${activeCell.dataset.count} 次贡献`, e.clientX, e.clientY);
    }
  };

  svg.onpointerleave = () => {
    if (activeCell) {
      activeCell.classList.remove("hovered");
      activeCell = null;
    }
    hoverHint.textContent = "热力图：近一年每日贡献";
    hideTooltip();
  };

  if (state.liveTodayPushCount > 0) applyLiveTodayHeatmap(state.liveTodayPushCount);
}

/* 将浏览器实时拉取到的今日 PushEvent 次数叠加到热力图最后一格 */
function applyLiveTodayHeatmap(pushCount) {
  const count = Number(pushCount) || 0;
  if (count <= 0) return;
  const svg = document.getElementById("heatmap-svg");
  if (!svg) return;
  const cells = Array.from(svg.querySelectorAll(".hm-cell"));
  if (!cells.length) return;
  const todayKey = localDateKey(new Date());
  let cell = cells.find((c) => c.dataset.date === todayKey);
  if (!cell) cell = cells[cells.length - 1];
  if (!cell) return;
  const prev = Number(cell.dataset.count) || 0;
  if (count <= prev) return;
  const delta = count - prev;
  const maxCount = Math.max(
    1,
    count,
    ...cells.map((c) => (c === cell ? count : Number(c.dataset.count) || 0))
  );
  const lvl = Math.min(4, Math.max(1, Math.ceil((count / maxCount) * 4)));
  cell.dataset.count = String(count);
  cell.setAttribute("fill", `var(--hm-${lvl})`);
  cell.classList.add("hm-live-today");
  state.heatmapBoost = (Number(state.heatmapBoost) || 0) + delta;
  const strong = document.querySelector("#heatmap-summary strong");
  if (strong) strong.textContent = String((Number(state.heatmapBaseTotal) || 0) + state.heatmapBoost);
}

function buildSmoothPath(pts) {
  if (!pts.length) return "";
  if (pts.length === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = Math.min(pts[0].baseY, Math.max(pts[0].topY, p1.y + (p2.y - p0.y) / 6));
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = Math.min(pts[0].baseY, Math.max(pts[0].topY, p2.y - (p3.y - p1.y) / 6));
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

function renderTrendCurve(data) {
  const series = Array.isArray(data.recent30) ? data.recent30 : [];
  const svg = document.getElementById("curve-svg");
  if (!series.length) return;

  const total30 = series.reduce((s, d) => s + (Number(d.count) || 0), 0);
  const maxVal = Math.max(1, ...series.map((d) => Number(d.count) || 0));
  const niceMax = maxVal <= 4 ? 4 : Math.ceil(maxVal / 5) * 5;
  const activeDays = series.filter((d) => (Number(d.count) || 0) > 0).length;

  document.getElementById("curve-summary").innerHTML =
    `近 30 天公开动态 <strong>${total30}</strong> 次 · 活跃 ${activeDays} 天`;

  const W = 540, H = 154;
  const padL = 32, padR = 14, padT = 16, padB = 26;
  const chartW = W - padL - padR;
  const chartH = H - padT - padB;
  const baseY = padT + chartH;

  const pts = series.map((d, i) => {
    const x = padL + (i / Math.max(1, series.length - 1)) * chartW;
    const y = baseY - ((Number(d.count) || 0) / niceMax) * chartH;
    return { x, y, baseY, topY: padT, date: d.date, count: Number(d.count) || 0 };
  });

  const linePath = buildSmoothPath(pts);
  const areaPath = `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${baseY.toFixed(1)} L ${pts[0].x.toFixed(1)} ${baseY.toFixed(1)} Z`;

  const yTicks = [0, Math.round(niceMax / 2), niceMax];
  const gridLines = yTicks.map((val) => {
    const y = baseY - (val / niceMax) * chartH;
    return `
      <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--chart-grid)" stroke-width="1" />
      <text x="${padL - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="var(--text-muted)" font-size="10.5" font-family="var(--font-sans)">${val}</text>
    `;
  }).join("");

  const tickIndices = [0, 9, 19, series.length - 1];
  const xLabels = tickIndices.map((idx) => {
    const p = pts[idx];
    const anchor = idx === 0 ? "start" : (idx === series.length - 1 ? "end" : "middle");
    return `<text x="${p.x.toFixed(1)}" y="${H - 6}" text-anchor="${anchor}" fill="var(--text-muted)" font-size="10.5" font-family="var(--font-sans)">${p.date.slice(5)}</text>`;
  }).join("");

  const activeDots = pts
    .filter((p) => p.count > 0)
    .map((p) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.2" fill="var(--surface-solid)" stroke="var(--accent)" stroke-width="2" />`)
    .join("");

  svg.innerHTML = `
    <defs>
      <linearGradient id="curve-grad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.24" />
        <stop offset="100%" stop-color="var(--accent)" stop-opacity="0.01" />
      </linearGradient>
    </defs>
    ${gridLines}
    <path d="${areaPath}" fill="url(#curve-grad)" />
    <path d="${linePath}" fill="none" stroke="var(--accent)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
    ${activeDots}
    <line id="curve-guide" x1="0" y1="${padT}" x2="0" y2="${baseY}" stroke="var(--accent)" stroke-opacity="0.38" stroke-width="1" stroke-dasharray="3 3" visibility="hidden" />
    <circle id="curve-focus-dot" cx="0" cy="0" r="4.5" fill="var(--accent)" stroke="var(--surface-solid)" stroke-width="2" visibility="hidden" />
    ${xLabels}
  `;

  const guide = svg.querySelector("#curve-guide");
  const dot = svg.querySelector("#curve-focus-dot");
  const hint = document.getElementById("curve-hover-hint");

  svg.onpointermove = (e) => {
    const rect = svg.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * W;
    const clamped = Math.max(padL, Math.min(W - padR, relX));
    const idx = Math.round(((clamped - padL) / chartW) * (pts.length - 1));
    const p = pts[Math.max(0, Math.min(pts.length - 1, idx))];
    guide.setAttribute("x1", p.x.toFixed(1));
    guide.setAttribute("x2", p.x.toFixed(1));
    guide.setAttribute("visibility", "visible");
    dot.setAttribute("cx", p.x.toFixed(1));
    dot.setAttribute("cy", p.y.toFixed(1));
    dot.setAttribute("visibility", "visible");
    const text = `${p.date} · ${p.count} 次贡献`;
    hint.textContent = text;
    showTooltip(text, e.clientX, e.clientY);
  };

  svg.onpointerleave = () => {
    guide.setAttribute("visibility", "hidden");
    dot.setAttribute("visibility", "hidden");
    hint.textContent = "公开动态走势";
    hideTooltip();
  };
}

function readableLangColor(name, hex) {
  const dark = currentTheme === "dark";
  if (name === "PowerShell") return dark ? "#38bdf8" : "#2e6da4";
  if (name === "Python") return dark ? "#60a5fa" : "#3572A5";
  if (name === "Shell") return dark ? "#4ade80" : "#22a06b";
  const h = String(hex || "#2e6da4").replace("#", "");
  if (dark && h.length === 6) {
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (lum < 85) {
      const lift = (v) => Math.min(255, Math.round(v + (255 - v) * 0.48));
      return `rgb(${lift(r)}, ${lift(g)}, ${lift(b)})`;
    }
  }
  return hex || "#2e6da4";
}

function renderLanguages(data) {
  if (!data) return;
  const langs = Array.isArray(data.languages) ? data.languages : [];
  const bar = document.getElementById("lang-bar");
  const list = document.getElementById("lang-list");
  const pills = document.getElementById("activity-pills");

  if (langs.length) {
    bar.innerHTML = langs
      .map((l) => {
        const c = readableLangColor(l.name, l.color);
        return `<span class="lang-seg" style="width:${l.pct}%;background:${escapeHtml(c)};" title="${escapeHtml(l.name)} ${l.pct}%"></span>`;
      })
      .join("");
    list.innerHTML = langs
      .map((l) => {
        const c = readableLangColor(l.name, l.color);
        return `
        <div class="lang-item">
          <span class="lang-left">
            <span class="lang-dot" style="background:${escapeHtml(c)};"></span>
            <span>${escapeHtml(l.name)}</span>
          </span>
          <span class="lang-pct">${l.pct}%</span>
        </div>
      `;
      })
      .join("");
  } else {
    bar.innerHTML = "";
    list.innerHTML = `<span style="font-size:13px;color:var(--text-muted);">暂无公开语言统计</span>`;
  }

  const items = [
    `最长连续 <strong>${data.longestStreak ?? 0}</strong> 天`,
    `合并请求 <strong>${data.totalPRs ?? 0}</strong>`,
    `议题 <strong>${data.totalIssues ?? 0}</strong>`
  ];
  pills.innerHTML = items.map((html) => `<span class="mini-pill">${html}</span>`).join("");
}

function relativeTime(iso) {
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

/* 将 GitHub 公开事件规整成前端统一结构 */
function normalizeGitHubEvent(ev) {
  if (!ev || typeof ev !== "object") return null;
  const repoFull = (ev.repo && ev.repo.name) || "";
  if (!repoFull) return null;
  const repo = repoFull.split("/").pop();
  const base = `https://github.com/${repoFull}`;
  const payload = ev.payload || {};
  const time = ev.created_at || "";

  if (ev.type === "PushEvent") {
    const commits = Array.isArray(payload.commits) ? payload.commits : [];
    const head = payload.head || (commits.length ? commits[commits.length - 1].sha : "");
    const headCommit = commits.find((c) => c && c.sha === head) || commits[commits.length - 1] || {};
    const title = String(headCommit.message || "").split("\n")[0].trim();
    const branch = String(payload.ref || "").replace(/^refs\/heads\//, "");
    const count = Number(payload.size) || commits.length || 0;
    const bits = [];
    if (branch) bits.push(branch);
    if (count > 1) bits.push(`${count} 次提交`);
    return { type: "push", kind: "推送", repo, title, detail: bits.join(" · "), time, url: head ? `${base}/commit/${head}` : base };
  }

  if (ev.type === "CreateEvent") {
    const refType = payload.ref_type || "";
    const ref = payload.ref || "";
    if (refType === "repository") return { type: "create", kind: "新建", repo, title: "创建了仓库", detail: "", time, url: base };
    if (refType === "branch") return { type: "create", kind: "新建", repo, title: `新建分支 ${ref}`.trim(), detail: "", time, url: `${base}/tree/${encodeURIComponent(ref)}` };
    if (refType === "tag") return { type: "create", kind: "新建", repo, title: `发布标签 ${ref}`.trim(), detail: "", time, url: `${base}/releases/tag/${encodeURIComponent(ref)}` };
    return { type: "create", kind: "新建", repo, title: ref ? `新建 ${refType || "引用"} ${ref}` : "新建引用", detail: "", time, url: base };
  }

  if (ev.type === "ReleaseEvent") {
    const rel = payload.release || {};
    const tag = String(rel.tag_name || "").trim();
    const name = String(rel.name || "").trim();
    const title = tag ? `发布 ${tag}` : (name ? `发布 ${name}` : "发布了新版本");
    return { type: "release", kind: "发布", repo, title, detail: name && tag && name !== tag ? name : "", time, url: rel.html_url || `${base}/releases` };
  }

  return null;
}

/* 兼容 activity.json 里 recentEvents 快照字段 */
function normalizeStoredEvent(ev) {
  if (!ev || typeof ev !== "object") return null;
  const repo = String(ev.repo || "").split("/").pop();
  if (!repo) return null;
  const type = ["push", "create", "release"].includes(ev.type) ? ev.type : "push";
  return {
    type,
    kind: ev.kind || (type === "push" ? "推送" : type === "create" ? "新建" : "发布"),
    repo,
    title: ev.title || "",
    detail: ev.detail || "",
    time: ev.time || "",
    url: ev.url || `https://github.com/${GITHUB_USER}`
  };
}

function syncEventsListState() {
  const listEl = document.getElementById("events-list");
  const toggle = document.getElementById("events-toggle");
  const total = state.events.length;
  if (listEl) {
    listEl.classList.toggle("is-collapsed", !state.eventsExpanded);
    listEl.classList.toggle("is-expanded", state.eventsExpanded);
  }
  if (toggle) {
    toggle.hidden = total <= EVENTS_COLLAPSED;
    toggle.textContent = state.eventsExpanded ? "收起" : "展开更多动态";
    toggle.setAttribute("aria-expanded", state.eventsExpanded ? "true" : "false");
  }
}

function renderEvents(items) {
  const listEl = document.getElementById("events-list");
  if (!listEl) return;
  const curated = curateEvents(items, EVENTS_LIMIT);
  state.events = curated;
  renderNow();

  if (!curated.length) {
    listEl.innerHTML = `<li class="event-empty">暂无公开动态，<a href="https://github.com/${GITHUB_USER}" target="_blank" rel="noopener">去 GitHub 看看</a></li>`;
    syncEventsListState();
    return;
  }

  listEl.innerHTML = curated.map((ev) => {
    const kind = ev.kind || "动态";
    const kindKey = ev.type || "push";
    const icon = EVENT_ICONS[kindKey] || EVENT_ICONS.push;
    const title = cleanEventTitle(ev.title || (kindKey === "push" ? "推送了新的提交" : "更新了仓库"));
    const detail = ev.detail ? `<span class="event-detail">${escapeHtml(ev.detail)}</span>` : "";
    const exact = formatLocalDateTime(ev.time);
    return `
      <li class="event-item">
        <a class="event-link" href="${escapeHtml(ev.url || `https://github.com/${GITHUB_USER}`)}" target="_blank" rel="noopener" title="${escapeHtml(`${ev.repo} · ${title}`)}">
          <span class="event-icon" aria-hidden="true">${icon}</span>
          <span class="event-body">
            <span class="event-head">
              <span class="event-repo">${escapeHtml(ev.repo || "GitHub")}</span>
              <span class="event-kind" data-kind="${escapeHtml(kindKey)}">${escapeHtml(kind)}</span>
              ${detail}
            </span>
            <span class="event-title">${escapeHtml(title)}</span>
          </span>
          <span class="event-time num" data-time="${escapeHtml(ev.time || "")}" title="${escapeHtml(exact)}">${escapeHtml(relativeTime(ev.time))}</span>
          <span class="event-ext" aria-hidden="true">↗</span>
        </a>
      </li>
    `;
  }).join("");
  syncEventsListState();
}

async function fetchLiveEvents() {
  if (liveApiBlocked) throw new Error("events api cached as limited");
  const headers = { Accept: "application/vnd.github+json" };
  const resp = await fetch(GITHUB_EVENTS_API, { headers });
  if (resp.status === 403 || resp.status === 429) {
    liveApiBlocked = true;
    throw new Error("events api rate limited");
  }
  if (!resp.ok) throw new Error("events api failed");
  const raw = await resp.json();
  const rawList = Array.isArray(raw) ? raw : [];
  const todayKey = localDateKey(new Date());
  let todayPushCount = 0;
  rawList.forEach((ev) => {
    if (!ev || ev.type !== "PushEvent") return;
    if (localDateKey(ev.created_at) !== todayKey) return;
    const p = ev.payload || {};
    const n = Number(p.size) || (Array.isArray(p.commits) ? p.commits.length : 0) || 1;
    todayPushCount += n;
  });

  // 按仓库先各取最近若干条，避免单个活跃仓库占满第一批提交请求
  const repoCounts = new Map();
  const picked = [];
  rawList.forEach((ev) => {
    if (!ev || !["PushEvent", "CreateEvent", "ReleaseEvent"].includes(ev.type)) return;
    const repoFull = (ev.repo && ev.repo.name) || "";
    const count = repoCounts.get(repoFull) || 0;
    if (count >= MAX_EVENTS_PER_REPO) return;
    repoCounts.set(repoFull, count + 1);
    picked.push(ev);
  });

  if (!state.activity && activityPromise) {
    try {
      await activityPromise;
    } catch {
      // 忽略，继续尝试补拉提交说明
    }
  }
  // 先用 activity.json 里已同步的快照标题匹配同 head 提交，减少 commit API 请求
  const snapshotTitles = new Map();
  const snapEvents = state.activity && Array.isArray(state.activity.recentEvents) ? state.activity.recentEvents : [];
  snapEvents.forEach((e) => {
    if (e && e.url && e.title) snapshotTitles.set(String(e.url), String(e.title));
  });

  const mapped = picked
    .map((rawEv) => ({ raw: rawEv, item: normalizeGitHubEvent(rawEv) }))
    .filter((x) => x.item);

  // 公开 events 接口的 PushEvent 不再附带提交列表：优先用快照标题，缺失时按 head 补拉
  await Promise.all(mapped.map(async ({ raw: rawEv, item }) => {
    if (!item || item.type !== "push") return;
    const repoFull = (rawEv.repo && rawEv.repo.name) || "";
    const head = (rawEv.payload && rawEv.payload.head) || "";
    if (!item.title && head && repoFull) {
      const commitUrl = `https://github.com/${repoFull}/commit/${head}`;
      if (snapshotTitles.has(commitUrl)) item.title = snapshotTitles.get(commitUrl);
      if (!item.title && snapshotTitles.has(item.url)) item.title = snapshotTitles.get(item.url);
    }
    if (item.title) return;
    if (!repoFull || !head || liveApiBlocked) return;
    try {
      const cr = await fetch(`https://api.github.com/repos/${repoFull}/commits/${head}`, { headers });
      if (cr.status === 403 || cr.status === 429) {
        liveApiBlocked = true;
        return;
      }
      if (!cr.ok) return;
      const cj = await cr.json();
      const msg = String((cj.commit && cj.commit.message) || "").split("\n")[0].trim();
      if (msg) item.title = msg;
      if (cj.html_url) item.url = cj.html_url;
    } catch {
      // 单条补拉失败不影响其余动态
    }
  }));

  mapped.forEach(({ item }) => {
    if (item.type === "push" && !item.title) item.title = "推送了新的提交";
  });

  const snapshotItems = snapEvents.map(normalizeStoredEvent).filter(Boolean);
  const merged = curateEvents(mapped.map((x) => x.item).concat(snapshotItems), EVENTS_LIMIT);
  return {
    items: merged,
    todayPushCount,
    todayKey
  };
}

async function loadRecentEvents(force = false) {
  const listEl = document.getElementById("events-list");
  if (!listEl) return;
  if (force) liveApiBlocked = false;
  let cached = null;

  if (!force) {
    try {
      const cachedRaw = safeStorageGet(EVENTS_CACHE_KEY);
      if (cachedRaw) {
        cached = JSON.parse(cachedRaw);
        if (cached && Date.now() - cached.ts < EVENTS_CACHE_TTL_MS && Array.isArray(cached.items) && cached.items.length) {
          state.eventsLive = true;
          renderEvents(cached.items);
          if (cached.todayKey === localDateKey(new Date())) {
            state.liveTodayPushCount = Number(cached.todayPushCount) || 0;
            if (state.liveTodayPushCount > 0) applyLiveTodayHeatmap(state.liveTodayPushCount);
          }
          return;
        }
      }
    } catch {
      // 缓存损坏则重新拉取
    }
  }

  try {
    const live = await fetchLiveEvents();
    if (!live.items.length) throw new Error("no events");
    safeStorageSet(EVENTS_CACHE_KEY, JSON.stringify({
      ts: Date.now(),
      items: live.items,
      todayPushCount: live.todayPushCount,
      todayKey: live.todayKey
    }));
    state.eventsLive = true;
    renderEvents(live.items);
    state.liveTodayPushCount = Number(live.todayPushCount) || 0;
    if (live.todayKey === localDateKey(new Date()) && state.liveTodayPushCount > 0) {
      applyLiveTodayHeatmap(state.liveTodayPushCount);
    }
    return;
  } catch {
    // 匿名访问 403/429 或网络失败：静默降级，不向界面暴露报错
  }

  if (!state.activity && activityPromise) {
    try {
      await activityPromise;
    } catch {
      // 忽略，继续尝试缓存
    }
  }
  const fallbackRaw = state.activity && Array.isArray(state.activity.recentEvents) ? state.activity.recentEvents : [];
  const fallback = fallbackRaw.map(normalizeStoredEvent).filter(Boolean);
  if (fallback.length) {
    renderEvents(fallback);
    return;
  }
  if (cached && Array.isArray(cached.items) && cached.items.length) {
    renderEvents(cached.items);
    return;
  }
  renderEvents([]);
}

function initEventsToggle() {
  const toggle = document.getElementById("events-toggle");
  const listEl = document.getElementById("events-list");
  if (!toggle || !listEl) return;
  toggle.addEventListener("click", () => {
    state.eventsExpanded = !state.eventsExpanded;
    syncEventsListState();
    if (!state.eventsExpanded) listEl.scrollTop = 0;
    measureSections();
  });
}

function refreshEventTimes() {
  document.querySelectorAll(".event-time[data-time]").forEach((el) => {
    const text = relativeTime(el.dataset.time);
    if (text) el.textContent = text;
  });
}

let activityPromise = null;
function loadActivity() {
  activityPromise = (async () => {
    try {
      const resp = await fetch("data/activity.json", { cache: "no-store" });
      if (!resp.ok) throw new Error("activity load failed");
      const data = await resp.json();
      renderActivity(data);
      return data;
    } catch {
      document.getElementById("heatmap-summary").textContent = "数据同步中";
      return null;
    }
  })();
  return activityPromise;
}

function normalizeHomepageUrl(raw) {
  const text = String(raw || "").trim();
  if (!text) return "";
  if (/^https?:\/\//i.test(text)) return text;
  if (text.startsWith("//")) return `https:${text}`;
  return `https://${text}`;
}

function normalizeProjectRecord(r) {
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

function repoTimeValue(project) {
  const t = Date.parse(project.updatedAt || project.updated || "");
  return Number.isNaN(t) ? 0 : t;
}

function sortProjects(list) {
  return list.sort((a, b) => {
    const ia = FEATURED_REPOS.indexOf(a.name);
    const ib = FEATURED_REPOS.indexOf(b.name);
    const ra = ia === -1 ? 999 : ia;
    const rb = ib === -1 ? 999 : ib;
    if (ra !== rb) return ra - rb;
    return repoTimeValue(b) - repoTimeValue(a) || b.stars - a.stars;
  });
}

const PROJECT_SOURCE_RANK = { snapshot: 1, cache: 2, live: 3 };

function applyProjects(rawList, source, animate = true) {
  if (!Array.isArray(rawList) || !rawList.length) return false;
  const sourceRank = PROJECT_SOURCE_RANK[source] || 0;
  if (sourceRank < (PROJECT_SOURCE_RANK[state.projectsSource] || 0)) return false;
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
  state.repos = projects;
  const cats = new Set(projects.map((r) => r.category));
  if (state.activeCategory !== "all" && !cats.has(state.activeCategory)) state.activeCategory = "all";
  const totalStars = projects.reduce((sum, r) => sum + r.stars, 0);
  const totalForks = projects.reduce((sum, r) => sum + r.forks, 0);
  animateNumber(document.getElementById("kpi-stars"), totalStars);
  animateNumber(document.getElementById("kpi-forks"), totalForks);
  animateNumber(document.getElementById("kpi-repos"), projects.length);
  renderToolbar();
  renderProjects(animate);
  return true;
}

function applySnapshotProjects(data) {
  if (!data) return false;
  if (Array.isArray(data.repos) && data.repos.length) return applyProjects(data.repos, "snapshot", false);
  if (Array.isArray(data.projects) && data.projects.length) return applyProjects(data.projects, "snapshot", false);
  return false;
}

function readReposCache() {
  const raw = safeStorageGet(REPOS_CACHE_KEY);
  if (!raw) return null;
  try {
    const cached = JSON.parse(raw);
    if (cached && Array.isArray(cached.data) && Date.now() - Number(cached.ts || 0) < REPOS_CACHE_TTL_MS) return cached.data;
  } catch {
    return null;
  }
  return null;
}

function writeReposCache(repos) {
  safeStorageSet(REPOS_CACHE_KEY, JSON.stringify({ ts: Date.now(), data: repos }));
}

async function fetchLiveRepos() {
  const resp = await fetch(GITHUB_REPOS_API, {
    headers: { Accept: "application/vnd.github+json" },
    cache: "no-store"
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

async function fetchLiveUser() {
  const resp = await fetch(`https://api.github.com/users/${GITHUB_USER}`, {
    headers: { Accept: "application/vnd.github+json" },
    cache: "no-store"
  });
  if (resp.status === 403 || resp.status === 429) {
    const err = new Error("rate-limited");
    err.silent = true;
    throw err;
  }
  if (!resp.ok) throw new Error(`user ${resp.status}`);
  return { user: await resp.json() };
}

function applyUserProfile(user) {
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

async function loadGitHub(force = false) {
  const icon = document.getElementById("refresh-icon");
  if (icon) {
    icon.style.transition = "transform 0.6s linear";
    icon.style.transform = "rotate(360deg)";
    setTimeout(() => { icon.style.transition = "none"; icon.style.transform = "rotate(0deg)"; }, 620);
  }

  let liveReposOk = false;
  try {
    const tasks = [];
    const cachedRepos = force ? null : readReposCache();
    if (cachedRepos && cachedRepos.length) {
      applyProjects(cachedRepos, "cache", false);
    }
    if (!cachedRepos || force) tasks.push(fetchLiveRepos());

    let cachedUser = null;
    if (!force) {
      const cachedRaw = safeSessionGet(CACHE_KEY);
      if (cachedRaw) {
        try {
          const cached = JSON.parse(cachedRaw);
          if (cached && Date.now() - cached.ts < CACHE_TTL_MS && cached.data && cached.data.user) {
            cachedUser = cached.data.user;
            applyUserProfile(cachedUser);
          }
        } catch {
          cachedUser = null;
        }
      }
    }
    if (!cachedUser || force) tasks.push(fetchLiveUser());

    const results = await Promise.allSettled(tasks);
    results.forEach((result) => {
      if (result.status !== "fulfilled") return;
      const value = result.value || {};
      if (Array.isArray(value.repos)) {
        if (applyProjects(value.repos, "live", true)) {
          liveReposOk = true;
          writeReposCache(value.repos);
        }
      }
      if (value.user) {
        applyUserProfile(value.user);
        safeSessionSet(CACHE_KEY, JSON.stringify({ ts: Date.now(), data: { user: value.user } }));
      }
    });
    if (force) showToast(liveReposOk ? "已刷新最新项目与数据" : "已展示本地同步快照");
  } catch {
    if (!state.repos.length && state.activity) applySnapshotProjects(state.activity);
    if (force) showToast("已展示本地同步快照");
  }
}

let projectFilterHighlighter = null;

function renderToolbar() {
  const toolbar = document.getElementById("works-toolbar");
  const cats = Array.from(new Set(state.repos.map((r) => r.category)));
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
        state.activeCategory = next;
        state.expanded = false;
        renderToolbar();
        renderProjects();
      });
    });
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (projectFilterHighlighter) projectFilterHighlighter.refresh(true);
    }));
    return;
  }

  pillsEl.querySelectorAll("[data-cat]").forEach((btn) => {
    const on = btn.dataset.cat === state.activeCategory;
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
  });
  const activeBtn = Array.from(pillsEl.querySelectorAll("[data-cat]")).find((btn) => btn.dataset.cat === state.activeCategory);
  if (projectFilterHighlighter && activeBtn) {
    requestAnimationFrame(() => {
      if (projectFilterHighlighter) projectFilterHighlighter.move(activeBtn, false);
    });
  }
}

function hexToRgbTriplet(hex) {
  const h = String(hex || "").replace("#", "");
  if (h.length === 6) {
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    if (!Number.isNaN(r + g + b)) return `${r}, ${g}, ${b}`;
  }
  return "46, 109, 164";
}

function renderProjects(animate = true) {
  const grid = document.getElementById("projects-grid");
  const filtered = state.repos.filter((r) => state.activeCategory === "all" || r.category === state.activeCategory);
  const visible = state.expanded ? filtered : filtered.slice(0, COLLAPSE_LIMIT);
  const soloClass = visible.length === 1 ? "solo" : (visible.length === 2 ? "pair" : "");

  if (!visible.length) {
    grid.innerHTML = `<div class="card card-sm repo-card solo" style="cursor:default;min-height:110px;padding:24px;justify-content:center;align-items:center;color:var(--text-muted);">暂时没有读到公开项目，点刷新按钮再试一次</div>`;
    return;
  }

  const cardsHtml = visible.map((p) => {
    const starLit = p.stars > 0 ? "star-lit" : "";
    const primaryUrl = p.url;
    const updatedExact = formatLocalDateTime(p.updatedAt || p.updated);
    const createdExact = formatLocalDateTime(p.createdAt);
    const timeTitle = createdExact ? `创建于 ${createdExact}，更新于 ${updatedExact}` : `更新于 ${updatedExact}`;
    const langDotColor = readableLangColor(p.language, "#2e6da4");
    const langRgb = hexToRgbTriplet(langDotColor);
    const previewUrl = p.preview || REPO_PREVIEWS[p.name] || "";
    const descText = p.desc || "暂无仓库简介";

    return `
      <article class="card repo-card ${soloClass}" data-href="${escapeHtml(primaryUrl)}" role="link" tabindex="0" aria-label="${escapeHtml(p.name)}，点击打开 GitHub 仓库">
        <div class="repo-preview" style="--lang-color:${escapeHtml(langDotColor)};--lang-rgb:${langRgb};">
          <div class="repo-preview-fallback" aria-hidden="true">
            <span class="repo-fallback-code">&lt;/&gt;</span>
            <span class="repo-fallback-meta">
              <span class="repo-fallback-name">${escapeHtml(p.name)}</span>
              ${p.language ? `<span class="repo-fallback-lang"><span class="repo-fallback-dot"></span>${escapeHtml(p.language)}</span>` : ""}
            </span>
            <span class="repo-fallback-lines"><span></span><span></span><span></span></span>
          </div>
          ${previewUrl ? `<img class="repo-preview-img" src="${escapeHtml(previewUrl)}" alt="" loading="lazy" decoding="async" draggable="false" onload="this.classList.add('loaded')" onerror="this.remove()" />` : ""}
        </div>
        <div class="repo-body">
          <div class="project-top">
            <div class="badge-group">
              <span class="badge accent">${escapeHtml(p.category)}</span>
              ${p.language ? `<span class="badge"><span class="badge-dot" style="background:${escapeHtml(langDotColor)};"></span>${escapeHtml(p.language)}</span>` : ""}
              ${p.license ? `<span class="badge">${escapeHtml(p.license)}</span>` : ""}
            </div>
          </div>
          <h3 class="project-name">${escapeHtml(p.name)}</h3>
          <p class="project-desc">${escapeHtml(descText)}</p>
        </div>
        <div class="repo-bottom">
          <div class="repo-meta-line num">
            <span class="stat-item muted" title="${escapeHtml(timeTitle)}">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
              <span>更新于 ${escapeHtml(updatedExact)}</span>
            </span>
            <span class="stat-item muted" title="仓库体积">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 8l-9-5-9 5v8l9 5 9-5V8z"/><path d="M3.3 8.2L12 13l8.7-4.8M12 13v9"/></svg>
              <span>${formatRepoSize(p.sizeKb)}</span>
            </span>
          </div>
          <div class="repo-footer">
            <div class="repo-stats num">
              <span class="stat-item ${starLit}" title="星标数">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9L12 3z"/></svg>
                <span>${p.stars}</span>
              </span>
              <span class="stat-item" title="分支数">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="12" cy="18" r="2.5"/><path d="M6 8.5v2.5c0 2 2 3 6 3s6-1 6-3V8.5M12 14v1.5"/></svg>
                <span>${p.forks}</span>
              </span>
              <span class="stat-item" title="讨论与议题">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8.5 8.5 0 01-12.4 7.5L4 20.5l1.2-4.2A8.5 8.5 0 1121 12z"/></svg>
                <span>${p.openIssues}</span>
              </span>
            </div>
            <div class="repo-actions">
              ${p.homepage ? `<a class="repo-demo-btn" href="${escapeHtml(p.homepage)}" target="_blank" rel="noopener" aria-label="打开 ${escapeHtml(p.name)} 在线演示"><span>在线演示</span><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8"/></svg></a>` : ""}
              <a class="repo-source-btn" href="${escapeHtml(p.url)}" target="_blank" rel="noopener" aria-label="打开 ${escapeHtml(p.name)} GitHub 源码">
                ${GITHUB_MARK_SOLID_16}
                <span>源码</span>
              </a>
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
  bindSpotlight(grid);
  observeReveals();
  measureSections();

  grid.querySelectorAll(".repo-card[data-href]").forEach((card) => {
    card.addEventListener("click", (e) => {
      if (e.target.closest("a")) return;
      window.open(card.dataset.href, "_blank", "noopener");
    });
    card.addEventListener("keydown", (e) => {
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
      renderProjects();
    });
  }
}

document.getElementById("refresh-btn").addEventListener("click", () => {
  loadGitHub(true);
  loadActivity();
  loadRecentEvents(true);
});

const fineHover = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
const coarsePointer = window.matchMedia("(hover: none), (pointer: coarse)").matches;

function bindSpotlight(scope = document) {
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
const liquidControllerMap = new WeakMap();
let activeLiquidPress = null;

function createLiquidHighlighter(container, pill, itemSelector) {
  if (!container || !pill) {
    return { move() {}, refresh() {}, cancel() {} };
  }
  const existing = liquidControllerMap.get(container);
  if (existing) {
    existing.update(pill, itemSelector);
    return existing.api;
  }
  const state = {
    container,
    pill,
    itemSelector: itemSelector || ".active",
    hasMoved: false,
    activeTarget: null,
    previewTarget: null,
    press: null,
    suppressClick: false,
    glideTimer: null,
    settleTimer: null,
    suppressTimer: null,
    pressApi: null,
    api: null,
    update: null
  };

  const measure = (target) => ({
    x: target.offsetLeft,
    y: target.offsetTop,
    w: target.offsetWidth,
    h: target.offsetHeight
  });

  const clearLensTarget = () => {
    if (state.previewTarget) {
      state.previewTarget.classList.remove("is-lens-target");
      state.previewTarget = null;
    }
  };

  const setLensTarget = (target) => {
    if (state.previewTarget === target) return;
    clearLensTarget();
    if (target) {
      state.previewTarget = target;
      target.classList.add("is-lens-target");
    }
  };

  const setPillGeometry = (target, sx = 1, sy = 1) => {
    const p = state.pill;
    if (!p || !target) return false;
    const m = measure(target);
    if (m.w <= 0 || m.h <= 0) return false;
    p.style.width = `${m.w}px`;
    p.style.height = `${m.h}px`;
    p.style.transform = `translate3d(${m.x}px, ${m.y}px, 0) scale(${sx}, ${sy})`;
    p.classList.add("ready");
    state.hasMoved = true;
    return true;
  };

  const move = (target, instant = false) => {
    if (!target || !target.isConnected) return;
    if (state.press) return;
    clearLensTarget();
    const p = state.pill;
    if (!p) return;
    p.classList.remove("is-pressing");
    const m = measure(target);
    if (m.w <= 0 || m.h <= 0) return;
    state.activeTarget = target;
    if (instant || !state.hasMoved) {
      clearTimeout(state.settleTimer);
      p.classList.remove("is-settling", "gliding");
      p.style.transition = "none";
      setPillGeometry(target, 1, 1);
      void p.offsetWidth;
      p.style.transition = "";
      return;
    }
    p.classList.remove("gliding");
    void p.offsetWidth;
    p.classList.add("gliding");
    clearTimeout(state.glideTimer);
    state.glideTimer = setTimeout(() => {
      if (state.pill) state.pill.classList.remove("gliding");
    }, 580);
    setPillGeometry(target, 1, 1);
  };

  const refresh = (instant = false) => {
    if (state.press || !state.pill) return;
    const target = state.container.querySelector(`${state.itemSelector}.active`) || state.container.querySelector(state.itemSelector);
    if (!target) return;
    move(target, instant || !state.pill.classList.contains("ready") || !state.hasMoved);
  };

  const blockClickOnce = () => {
    state.suppressClick = true;
    clearTimeout(state.suppressTimer);
    state.suppressTimer = setTimeout(() => {
      state.suppressClick = false;
    }, 180);
  };

  const finishSettle = () => {
    const p = state.pill;
    if (!p) return;
    p.classList.remove("is-pressing", "gliding");
    p.classList.add("is-settling");
    clearTimeout(state.settleTimer);
    state.settleTimer = setTimeout(() => {
      if (state.pill) state.pill.classList.remove("is-settling");
    }, 560);
  };

  const findItemAt = (clientX, clientY) => {
    const rect = state.container.getBoundingClientRect();
    if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) return null;
    const items = Array.from(state.container.querySelectorAll(state.itemSelector));
    let nearest = null;
    let best = Infinity;
    for (const item of items) {
      const r = item.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) return item;
      const dx = clientX < r.left ? r.left - clientX : (clientX > r.right ? clientX - r.right : 0);
      const dy = clientY < r.top ? r.top - clientY : (clientY > r.bottom ? clientY - r.bottom : 0);
      const dist = dx + dy;
      if (dist < best) {
        best = dist;
        nearest = item;
      }
    }
    return nearest;
  };

  const cancelPress = () => {
    const press = state.press;
    if (!press) return;
    state.press = null;
    if (activeLiquidPress === state.pressApi) activeLiquidPress = null;
    clearLensTarget();
    finishSettle();
    blockClickOnce();
    const base = press.base && press.base.isConnected
      ? press.base
      : state.container.querySelector(`${state.itemSelector}.active`);
    if (base) setPillGeometry(base, 1, 1);
  };

  const pressApi = {
    move(ev) {
      const press = state.press;
      if (!press || ev.pointerId !== press.id) return;
      if (ev.pointerType === "mouse" && ev.buttons === 0) {
        cancelPress();
        return;
      }
      const dx = ev.clientX - press.startX;
      const dy = ev.clientY - press.startY;
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) press.moved = true;
      const target = findItemAt(ev.clientX, ev.clientY);
      if (!target) return;
      if (target !== press.target) {
        press.target = target;
        setLensTarget(target);
        setPillGeometry(target, 1.08, 1.15);
      }
    },
    up(ev) {
      const press = state.press;
      if (!press || ev.pointerId !== press.id) return;
      state.press = null;
      if (activeLiquidPress === state.pressApi) activeLiquidPress = null;
      clearLensTarget();
      finishSettle();
      const target = findItemAt(ev.clientX, ev.clientY);
      if (!target) {
        blockClickOnce();
        const base = press.base && press.base.isConnected
          ? press.base
          : state.container.querySelector(`${state.itemSelector}.active`);
        if (base) setPillGeometry(base, 1, 1);
        return;
      }
      setPillGeometry(target, 1, 1);
      if (press.moved || target !== press.source) {
        try {
          target.click();
        } catch (err) {
          showToast("切换失败，请重试");
        }
        blockClickOnce();
      }
    },
    cancel() {
      cancelPress();
    }
  };
  state.pressApi = pressApi;

  state.update = (nextPill, nextSelector) => {
    if (state.press) cancelPress();
    if (activeLiquidPress === state.pressApi) activeLiquidPress = null;
    clearTimeout(state.glideTimer);
    clearTimeout(state.settleTimer);
    clearTimeout(state.suppressTimer);
    clearLensTarget();
    if (state.pill) state.pill.classList.remove("is-pressing", "is-settling", "gliding");
    state.pill = nextPill;
    state.itemSelector = nextSelector || state.itemSelector;
    state.hasMoved = false;
    state.activeTarget = null;
    state.press = null;
    state.suppressClick = false;
    if (nextPill) nextPill.classList.remove("is-pressing", "is-settling", "gliding");
  };

  state.api = { move, refresh, cancel: () => pressApi.cancel() };

  const onPointerDown = (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const target = e.target && e.target.closest ? e.target.closest(state.itemSelector) : null;
    if (!target || !state.container.contains(target)) return;
    if (activeLiquidPress && activeLiquidPress !== state.pressApi) activeLiquidPress.cancel();
    if (state.press) cancelPress();
    const active = state.container.querySelector(`${state.itemSelector}.active`);
    const base = active || state.activeTarget || target;
    state.press = {
      id: e.pointerId,
      pointerType: e.pointerType || "mouse",
      source: target,
      target,
      base,
      startX: e.clientX,
      startY: e.clientY,
      moved: false
    };
    state.activeTarget = base;
    clearTimeout(state.suppressTimer);
    state.suppressClick = false;
    clearTimeout(state.settleTimer);
    clearTimeout(state.glideTimer);
    if (state.pill) {
      state.pill.classList.remove("is-settling", "gliding", "is-pressing");
      void state.pill.offsetWidth;
      state.pill.classList.add("is-pressing");
    }
    setLensTarget(target);
    setPillGeometry(target, 1.08, 1.15);
    activeLiquidPress = pressApi;
  };

  state.container.addEventListener("pointerdown", onPointerDown);
  state.container.addEventListener("click", (e) => {
    if (!state.suppressClick) return;
    state.suppressClick = false;
    clearTimeout(state.suppressTimer);
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
  state.container.addEventListener("contextmenu", (e) => {
    if (state.press) e.preventDefault();
  });
  state.container.addEventListener("dragstart", (e) => {
    e.preventDefault();
  });
  state.container.classList.add("liquid-seg");

  liquidControllerMap.set(container, state);
  return state.api;
}

window.addEventListener("pointermove", (e) => {
  if (activeLiquidPress) activeLiquidPress.move(e);
}, { passive: true });
window.addEventListener("pointerup", (e) => {
  if (activeLiquidPress) activeLiquidPress.up(e);
}, { passive: true });
window.addEventListener("pointercancel", () => {
  if (activeLiquidPress) activeLiquidPress.cancel();
}, { passive: true });
window.addEventListener("blur", () => {
  if (activeLiquidPress) activeLiquidPress.cancel();
});

window.SysyqyLiquidSegmented = { create: createLiquidHighlighter };

/* 真实液态玻璃弹性液滴滑动导航（桌面顶栏 + 手机端紧凑横滑导航共用组件） */
const navLinks = Array.from(document.querySelectorAll(".nav-link"));
const navPill = document.getElementById("nav-glass-pill");
const navCenter = document.getElementById("nav-center");
const mobileNav = document.getElementById("mobile-nav");
const mobileNavPill = document.getElementById("mobile-nav-pill");
const mobileNavLinks = Array.from(document.querySelectorAll(".mobile-nav-link"));
const sectionIds = ["home", "activity", "about", "gallery", "social", "projects"];
let activeSection = "home";
let scrollLockUntil = 0;
const navHighlighter = createLiquidHighlighter(navCenter, navPill, ".nav-link");
const mobileNavHighlighter = mobileNav
  ? createLiquidHighlighter(mobileNav, mobileNavPill, ".mobile-nav-link")
  : null;

function moveGlassPill(targetLink, instant = false) {
  navHighlighter.move(targetLink, instant);
}

function setActiveNav(id, instant = false) {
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
  moveGlassPill(target, instant);
  if (mobileNavHighlighter) mobileNavHighlighter.move(mobileTarget, instant);
  if (mobileNav && mobileTarget && window.innerWidth <= 768) {
    const left = mobileTarget.offsetLeft - (mobileNav.clientWidth - mobileTarget.offsetWidth) / 2;
    if (mobileNav.scrollWidth > mobileNav.clientWidth + 1) {
      mobileNav.scrollTo({ left: Math.max(0, left), behavior: instant ? "auto" : "smooth" });
    }
  }
}

const brandHome = document.getElementById("brand-home");
if (brandHome) {
  brandHome.addEventListener("click", (e) => {
    e.preventDefault();
    scrollLockUntil = Date.now() + 720;
    setActiveNav("home", false);
    window.scrollTo({ top: 0, behavior: "smooth" });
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
      sec.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
      history.replaceState(null, "", `#${id}`);
    }
  });
});

/* 统一滚动调度：单次 rAF 节流，先读后写，避免滚动时反复 Layout Thrash */
const topbarEl = document.querySelector(".topbar");
const progressEl = document.getElementById("scroll-progress");
const toTopBtn = document.getElementById("to-top");
let topbarShrunk = false;
let sectionOffsets = [];
let measuredDocHeight = 0;
let scrollTicking = false;

function measureSections() {
  sectionOffsets = sectionIds.map((id) => {
    const el = document.getElementById(id);
    return { id, top: el ? el.getBoundingClientRect().top + window.scrollY : Infinity };
  });
  measuredDocHeight = document.documentElement.scrollHeight;
}

function applyScrollState() {
  scrollTicking = false;
  const y = window.scrollY;
  const docHeight = document.documentElement.scrollHeight;
  if (docHeight !== measuredDocHeight) measureSections();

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
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const p = max > 0 ? Math.min(1, Math.max(0, y / max)) : 0;
    progressEl.style.transform = `scaleX(${p.toFixed(4)})`;
    progressEl.style.opacity = y > 24 ? "0.85" : "0";
  }

  if (toTopBtn) {
    let show = window.innerWidth > 768 && y > 500;
    if (show) {
      const gallerySec = document.getElementById("gallery");
      if (gallerySec) {
        const gRect = gallerySec.getBoundingClientRect();
        const zoneTop = window.innerHeight - 92;
        const overlapsGallery = gRect.top < window.innerHeight - 4 && gRect.bottom > zoneTop;
        if (overlapsGallery) show = false;
      }
    }
    if (toTopBtn.classList.contains("show") !== show) {
      toTopBtn.classList.toggle("show", show);
      toTopBtn.tabIndex = show ? 0 : -1;
      toTopBtn.setAttribute("aria-hidden", show ? "false" : "true");
    }
  }

  if (Date.now() >= scrollLockUntil) {
    const probe = y + (window.innerWidth <= 768 ? 190 : 150);
    let current = "home";
    for (const item of sectionOffsets) {
      if (item.top <= probe) current = item.id;
    }
    if (window.innerHeight + y >= docHeight - 24) {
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

measureSections();
applyScrollState();
window.addEventListener("scroll", onScroll, { passive: true });

if (toTopBtn) {
  toTopBtn.addEventListener("click", () => {
    scrollLockUntil = Date.now() + 720;
    setActiveNav("home", false);
    window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" });
    history.replaceState(null, "", "#home");
  });
}

/* 深浅主题：拨钮状态、theme-color 与全屏圆形扩散统一入口 */
const root = document.documentElement;
const themeBtn = document.getElementById("theme-toggle");
const metaThemeColor = document.getElementById("meta-theme-color");
const darkMedia = window.matchMedia("(prefers-color-scheme: dark)");
const reducedMotionMedia = window.matchMedia("(prefers-reduced-motion: reduce)");
const reducedMotion = reducedMotionMedia.matches;
const THEME_COLOR = { light: "#f3f0ea", dark: "#0b0b0f" };
const THEME_VT_FALLBACK_MS = 1200;

function getPreferredTheme() {
  const param = new URLSearchParams(window.location.search).get("theme");
  if (param === "light" || param === "dark") return param;
  const saved = safeStorageGet("sysyqy-theme");
  if (saved === "light" || saved === "dark") return saved;
  return darkMedia.matches ? "dark" : "light";
}

function applyTheme(theme) {
  root.setAttribute("data-theme", theme);
  if (metaThemeColor) metaThemeColor.setAttribute("content", THEME_COLOR[theme] || THEME_COLOR.light);
  if (themeBtn) {
    themeBtn.setAttribute("aria-checked", theme === "dark" ? "true" : "false");
    themeBtn.setAttribute("aria-label", "深色模式");
  }
}

let currentTheme = getPreferredTheme();
let activeThemeTransition = null;
let themeTransitionSeq = 0;
let themeVtCleanupTimer = null;

function writeThemeVtVars() {
  const rect = themeBtn ? themeBtn.getBoundingClientRect() : null;
  const x = rect && rect.width ? rect.left + rect.width / 2 : window.innerWidth / 2;
  const y = rect && rect.height ? rect.top + rect.height / 2 : 0;
  const vw = Math.max(document.documentElement.clientWidth || 0, window.innerWidth || 0);
  const vh = Math.max(document.documentElement.clientHeight || 0, window.innerHeight || 0);
  const r = Math.ceil(Math.hypot(Math.max(x, vw - x), Math.max(y, vh - y))) + 2;
  root.style.setProperty("--vt-x", `${x.toFixed(1)}px`);
  root.style.setProperty("--vt-y", `${y.toFixed(1)}px`);
  root.style.setProperty("--vt-r", `${r}px`);
}

function canUseThemeVt() {
  if (!document.startViewTransition) return false;
  if (reducedMotionMedia.matches || document.hidden) return false;
  if (galleryDragActive || galleryProgressDragging) return false;
  if (galleryThumbsOpen || state.lightboxOpen || state.galleryWallOpen) return false;
  return true;
}

function pauseThemeAux() {
  root.classList.add("theme-vt-running");
  if (typeof pauseGalleryAuto === "function") pauseGalleryAuto();
}

function resumeThemeAux() {
  root.classList.remove("theme-vt-running");
  if (typeof restartGalleryAuto === "function") restartGalleryAuto();
}

/* KPI 数字平滑递增 */
function animateNumber(el, target) {
  if (!el) return;
  const end = Number(target) || 0;
  if (reducedMotion) {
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

/* 差异化进场：只在进入视口前挂初始态，播完立刻摘掉类名与内联提示 */
const REVEAL_CLASSES = ["reveal-head", "reveal-card", "reveal-stage", "reveal-fade"];
const REVEAL_GRID_SELECTORS = [
  "#activity .grid > .card",
  "#about-cards .about-tab",
  "#about-cards > .about-panel",
  "#social-grid > .social-card",
  "#projects-grid > .repo-card"
];
const REVEAL_MAX_DELAY = 170;
const pendingRevealEls = new Set();

function clearRevealHints(el) {
  el.style.removeProperty("--reveal-delay");
  el.style.removeProperty("transition-delay");
  el.style.removeProperty("will-change");
}

function finishReveal(el) {
  REVEAL_CLASSES.forEach((cls) => el.classList.remove(cls));
  el.classList.remove("is-revealed");
  clearRevealHints(el);
  el.dataset.revealDone = "1";
  pendingRevealEls.delete(el);
}

function markRevealed(el) {
  if (!el || el.dataset.revealDone === "1") return;
  if (!REVEAL_CLASSES.some((cls) => el.classList.contains(cls))) {
    el.dataset.revealDone = "1";
    return;
  }
  let finished = false;
  const done = (e) => {
    if (e && e.target !== el) return;
    if (finished) return;
    finished = true;
    el.removeEventListener("transitionend", done);
    finishReveal(el);
  };
  el.addEventListener("transitionend", done);
  el.style.willChange = "opacity, transform";
  el.classList.add("is-revealed");
  setTimeout(() => {
    if (finished) return;
    finished = true;
    el.removeEventListener("transitionend", done);
    finishReveal(el);
  }, 1100);
}

const revealObserver = (reducedMotion || typeof IntersectionObserver === "undefined")
  ? null
  : new IntersectionObserver((entries, obs) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        obs.unobserve(entry.target);
        markRevealed(entry.target);
      });
    }, { threshold: 0.01, rootMargin: "0px 0px -28px 0px" });

function isRevealInView(el) {
  const rect = el.getBoundingClientRect();
  const vw = window.innerWidth || document.documentElement.clientWidth;
  const vh = window.innerHeight || document.documentElement.clientHeight;
  return rect.bottom > 0 && rect.top < vh && rect.right > 0 && rect.left < vw;
}

function prepareReveal(el, type, delay = 0) {
  if (!el || el.dataset.revealBound === "1" || el.dataset.revealDone === "1") return;
  el.dataset.revealBound = "1";
  if (reducedMotion || !revealObserver || isRevealInView(el)) {
    el.dataset.revealDone = "1";
    clearRevealHints(el);
    return;
  }
  const clamped = Math.max(0, Math.min(REVEAL_MAX_DELAY, Math.round(delay)));
  if (clamped > 0) el.style.setProperty("--reveal-delay", `${clamped}ms`);
  el.classList.add(`reveal-${type}`);
  pendingRevealEls.add(el);
  revealObserver.observe(el);
}

function observeGridReveals(selector) {
  const nodes = Array.from(document.querySelectorAll(selector));
  if (!nodes.length) return;
  const rowKey = (el) => Math.round(el.offsetTop / 4) * 4;
  const tops = Array.from(new Set(nodes.map(rowKey))).sort((a, b) => a - b);
  const rowCols = new Map();
  nodes.forEach((el) => {
    const row = Math.max(0, tops.indexOf(rowKey(el)));
    const col = rowCols.get(row) || 0;
    rowCols.set(row, col + 1);
    const delay = Math.min(row * 70 + col * 45, REVEAL_MAX_DELAY);
    prepareReveal(el, "card", delay);
  });
}

function observeReveals() {
  if (revealObserver) {
    pendingRevealEls.forEach((el) => {
      if (el.isConnected) return;
      revealObserver.unobserve(el);
      pendingRevealEls.delete(el);
    });
  }
  document.querySelectorAll("main .section > .section-head").forEach((el) => prepareReveal(el, "head", 0));
  REVEAL_GRID_SELECTORS.forEach(observeGridReveals);
  prepareReveal(document.getElementById("gallery-stage"), "stage", 0);
  prepareReveal(document.querySelector("#gallery .gallery-controls"), "fade", 70);
  prepareReveal(document.querySelector("#gallery .gallery-progress"), "fade", 120);
}

function commitTheme(theme) {
  currentTheme = theme;
  safeStorageSet("sysyqy-theme", theme);
  applyTheme(theme);
}

function finishThemeTransition(token) {
  if (token !== themeTransitionSeq) return;
  if (themeVtCleanupTimer !== null) {
    clearTimeout(themeVtCleanupTimer);
    themeVtCleanupTimer = null;
  }
  activeThemeTransition = null;
  resumeThemeAux();
}

function switchTheme(nextTheme) {
  if (nextTheme !== "light" && nextTheme !== "dark") return;
  if (nextTheme === currentTheme) return;
  if (activeThemeTransition) {
    const prev = activeThemeTransition;
    activeThemeTransition = null;
    try { prev.skipTransition(); } catch {}
  }
  const token = ++themeTransitionSeq;
  currentTheme = nextTheme;
  if (themeVtCleanupTimer !== null) {
    clearTimeout(themeVtCleanupTimer);
    themeVtCleanupTimer = null;
  }
  if (typeof pauseGalleryAuto === "function") pauseGalleryAuto();
  if (!canUseThemeVt()) {
    resumeThemeAux();
    commitTheme(nextTheme);
    return;
  }
  writeThemeVtVars();
  pauseThemeAux();
  let vt;
  try {
    vt = document.startViewTransition(() => {
      if (token !== themeTransitionSeq) return;
      commitTheme(nextTheme);
    });
  } catch {
    resumeThemeAux();
    commitTheme(nextTheme);
    return;
  }
  activeThemeTransition = vt;
  const done = () => finishThemeTransition(token);
  if (vt.ready && typeof vt.ready.catch === "function") vt.ready.catch(() => {});
  if (vt.finished) vt.finished.then(done, done);
  themeVtCleanupTimer = setTimeout(done, THEME_VT_FALLBACK_MS);
}

darkMedia.addEventListener("change", (e) => {
  if (!safeStorageGet("sysyqy-theme")) {
    currentTheme = e.matches ? "dark" : "light";
    applyTheme(currentTheme);
    if (typeof restartGalleryAuto === "function") restartGalleryAuto();
  }
});

if (themeBtn) {
  themeBtn.addEventListener("click", () => {
    const next = currentTheme === "dark" ? "light" : "dark";
    switchTheme(next);
  });
}

/* 无干扰快捷键：非输入状态下按 T 快速切换深浅主题 */
document.addEventListener("keydown", (e) => {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
  const t = e.target;
  if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
  if (e.key === "t" || e.key === "T") {
    e.preventDefault();
    if (e.repeat) return;
    const next = currentTheme === "dark" ? "light" : "dark";
    switchTheme(next);
  }
});

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) refreshEventTimes();
});

let resizeTimer = null;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    setActiveNav(activeSection, true);
    if (aboutTabHighlighter) aboutTabHighlighter.refresh(true);
    if (skillHighlighter) skillHighlighter.refresh(true);
    if (projectFilterHighlighter) projectFilterHighlighter.refresh(true);
    if (mobileNavHighlighter) mobileNavHighlighter.refresh(true);
    measureSections();
    requestAnimationFrame(applyScrollState);
  }, 120);
}, { passive: true });

initEventsToggle();
initGallery();
initGalleryWall();
initLightbox();
applyTheme(currentTheme);
bindSpotlight(document);
renderContent();
setActiveNav("home", true);
measureSections();
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => {
    setActiveNav(activeSection, true);
    if (aboutTabHighlighter) aboutTabHighlighter.refresh(true);
    if (skillHighlighter) skillHighlighter.refresh(true);
    if (projectFilterHighlighter) projectFilterHighlighter.refresh(true);
    if (mobileNavHighlighter) mobileNavHighlighter.refresh(true);
    measureSections();
  });
}
loadContent();
loadActivity();
loadRecentEvents();
loadGitHub(false);
