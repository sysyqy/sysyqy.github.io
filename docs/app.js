const GITHUB_USER = "sysyqy";
const EXCLUDE_REPOS = new Set(["sysyqy", "sysyqy.github.io"]);
const CACHE_KEY = "sysyqy-gh-v9";
const EVENTS_CACHE_KEY = "sysyqy-events-v3";
const REPOS_CACHE_KEY = "sysyqy-repos-v1";
const CACHE_TTL_MS = 60 * 1000;
const REPOS_CACHE_TTL_MS = 5 * 60 * 1000;
const EVENTS_CACHE_TTL_MS = 5 * 60 * 1000;
const FEATURED_REPOS = ["afterglow"];
let liveApiBlocked = false;
const COLLAPSE_LIMIT = 4;
const EVENTS_LIMIT = 6;
const GITHUB_EVENTS_API = `https://api.github.com/users/${GITHUB_USER}/events/public?per_page=20`;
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
  ai: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>',
  git: '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="12" cy="18" r="2.5"/><path d="M6 8.5v2.5c0 2 2 3 6 3s6-1 6-3V8.5M12 14v1.5"/>',
  docs: '<path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/>'
};

const GITHUB_MARK_SOLID_16 = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"/></svg>';

const SOCIAL_ICONS = {
  youtube: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M21.6 7.2a2.7 2.7 0 00-1.9-1.9C18 4.8 12 4.8 12 4.8s-6 0-7.7.5A2.7 2.7 0 002.4 7.2 28.4 28.4 0 002 12a28.4 28.4 0 00.4 4.8 2.7 2.7 0 001.9 1.9c1.7.5 7.7.5 7.7.5s6 0 7.7-.5a2.7 2.7 0 001.9-1.9A28.4 28.4 0 0022 12a28.4 28.4 0 00-.4-4.8zM10 8.7v6.6l5.7-3.3L10 8.7z"/></svg>',
  bilibili: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M17.3 3.5a1 1 0 011.4 1.4L17 6.6h.5A4.5 4.5 0 0122 11.1v3.7a4.5 4.5 0 01-4.5 4.5h-11A4.5 4.5 0 012 14.8v-3.7a4.5 4.5 0 014.5-4.5H7L5.3 4.9a1 1 0 011.4-1.4l2.8 2.9h5l2.8-2.9zM8 10.4a1.3 1.3 0 00-1.3 1.3v1.6a1.3 1.3 0 002.6 0v-1.6A1.3 1.3 0 008 10.4zm8 0a1.3 1.3 0 00-1.3 1.3v1.6a1.3 1.3 0 002.6 0v-1.6A1.3 1.3 0 0016 10.4z"/></svg>',
  xiaohongshu: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="2.5" y="2.5" width="19" height="19" rx="6"/><text x="12" y="16.1" text-anchor="middle" font-size="10.8" font-weight="700" font-family="PingFang SC, Microsoft YaHei, sans-serif" fill="#ffffff">红</text></svg>',
  douyin: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16.6 3c.45 2.15 1.8 3.5 3.9 3.8v2.85a7.3 7.3 0 01-3.9-1.25v6.1a5.95 5.95 0 11-5.95-5.95c.35 0 .68.03 1 .09v3.05a2.95 2.95 0 102 2.81V3h2.95z"/></svg>'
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

const TAG_TONES = {
  "进行中": "is-progress",
  "上线": "is-live",
  "折腾": "is-tinker",
  "沉淀": "is-note"
};

const DEFAULT_CONTENT = {
  profile: {
    signature: "sysyqy",
    serveMotto: "Serve the people",
    motto: "一切优秀的作品  皆始于一个敢迈出的开始\n绝非一步到位的构想",
    bio: "既然随时都可以开始，那为什么不是现在"
  },
  about: [
    {
      icon: "camera",
      title: "摄影与影像",
      desc: "拍鸟，也拍城市和山野里的光影"
    },
    {
      icon: "terminal",
      title: "写点顺手的小工具",
      desc: "嫌重复操作麻烦，随手写点 Python 和脚本解决"
    },
    {
      icon: "cube",
      title: "折腾 AI 与效率流",
      desc: "把不同 AI 工具和日常工作流串起来，少做重复劳动"
    },
    {
      icon: "book",
      title: "记笔记和踩坑教程",
      desc: "把配环境和踩过的坑记成笔记，留着自查"
    }
  ],
  updates: [
    {
      date: "2026.12",
      tag: "进行中",
      title: "打磨 Afterglow 朝霞晚霞物理预报引擎",
      desc: "把云量、气溶胶与大气散射模型串起来，持续校准朝霞与晚霞的预报效果。"
    },
    {
      date: "2026.12",
      tag: "上线",
      title: "升级个人主页与多平台频道聚合",
      desc: "重做极简毛玻璃界面，加入实时 GitHub 动态与各平台内容入口。"
    },
    {
      date: "2026.12",
      tag: "折腾",
      title: "整理 AI 多工具协作流",
      desc: "让不同 AI 工具共用同一份规则与记忆，把重复的杂活交给自动化。"
    },
    {
      date: "2026.11",
      tag: "沉淀",
      title: "归档常用脚本与踩坑笔记",
      desc: "把顺手写的小工具和排障过程整理成可以直接复用的教程。"
    }
  ],
  socials: [
    {
      brand: "youtube",
      name: "YouTube",
      handle: "sysyqy",
      url: "https://www.youtube.com/@sysyqy",
      desc: "把折腾过程拍成视频，聊 AI 工作流和效率工具",
      tags: ["视频教程", "AI 工作流", "上手演示"]
    },
    {
      brand: "bilibili",
      name: "哔哩哔哩",
      handle: "sysyqy",
      url: "https://space.bilibili.com/1076254026",
      desc: "更完整的实机演示和踩坑记录，适合慢慢看",
      tags: ["实机演示", "踩坑复盘", "效率工具"]
    },
    {
      brand: "xiaohongshu",
      name: "小红书",
      handle: "sysyqy",
      url: "https://www.xiaohongshu.com/user/profile/66c89f7d000000001d0213a7",
      desc: "图文笔记和日常灵感，随手记录折腾里的小发现",
      tags: ["图文笔记", "效率心得", "日常灵感"]
    },
    {
      brand: "douyin",
      name: "抖音",
      handle: "sysyqy",
      url: "https://www.douyin.com/user/MS4wLjABAAAAOtWEwr5aElwF272-b5SJ_Mq2UyH5fte8-qaBERSwgA1rcu7qg7MSJba2QMf7UOw6",
      desc: "短平快的工具技巧和生活碎片",
      tags: ["短视频", "工具技巧", "生活记录"]
    }
  ],
  gallery: [],
  skills: [
    { id: "python", name: "Python", cat: "主力语言", desc: "平时最顺手的语言，用来写自动化小脚本、数据整理和快速验证想法，几十分钟就能跑出原型。", chips: ["自动化脚本", "数据处理", "原型开发"] },
    { id: "powershell", name: "PowerShell", cat: "Windows 自动化", desc: "在 Windows 上做批量文件整理、定时备份和系统排障的主力工具，比手动点点点省事得多。", chips: ["Windows", "系统排障", "批处理"] },
    { id: "shell", name: "Shell / Bash", cat: "命令行工具", desc: "写轻量命令行脚本，配合 macOS 和 Linux 环境跑一键初始化与日常自动化任务。", chips: ["Linux", "命令行", "跨平台"] },
    { id: "web", name: "HTML / CSS", cat: "界面与排版", desc: "喜欢干净耐看的极简排版，常用原生 HTML 与 CSS Grid 搭个人页面和项目介绍页。", chips: ["极简排版", "响应式", "浅深双主题"] },
    { id: "js", name: "JavaScript", cat: "前端交互", desc: "给静态页面加顺滑的小交互、Canvas 背景动效，以及对接 GitHub 等公开接口拉取实时数据。", chips: ["Canvas", "交互动效", "接口对接"] },
    { id: "ai", name: "AI 协作", cat: "提效方向", desc: "把日常开发、排障和文档整理跟各类 AI 工具结合起来，摸索好用、不折腾的协作方式。", chips: ["智能体协作", "提示词", "工作流"] },
    { id: "git", name: "Git & GitHub", cat: "代码托管", desc: "用 Git 管理日常代码与笔记版本，用 GitHub Actions 和 Pages 自动更新与部署静态网站。", chips: ["版本控制", "自动部署", "静态托管"] },
    { id: "docs", name: "文档与设计", cat: "表达与沉淀", desc: "习惯把学到的知识和踩过的坑写成结构清晰的 Markdown 文档，配干净的示意图方便回看。", chips: ["Markdown", "矢量图", "知识整理"] }
  ]
};

const state = {
  content: DEFAULT_CONTENT,
  activity: null,
  repos: [],
  projectsSource: "",
  activeCategory: "all",
  activeSkillId: "python",
  expanded: false,
  galleryFilter: "all",
  galleryIndex: 0,
  galleryList: [],
  gallerySuppressClick: false,
  lightboxOpen: false,
  lightboxLastFocus: null,
  renderSigs: {},
  revealedSections: new Set(),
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

  renderAbout();
  renderNow();
  renderGallery();
  renderSocial();
  updateSkillsDrawerLabel();
  observeReveals();
  measureSections();

  const skills = Array.isArray(c.skills) && c.skills.length > 0 ? c.skills : DEFAULT_CONTENT.skills;
  if (!skills.some((s) => s.id === state.activeSkillId)) {
    state.activeSkillId = skills[0].id;
  }
  renderSkills(skills);
  renderSkillDetail(skills, false);
}

/* 关于我：桌面 4 列等宽紧凑网格 / 平板与手机 2×2 四宫格 */
function getAboutItems() {
  const c = state.content || DEFAULT_CONTENT;
  return Array.isArray(c.about) && c.about.length > 0 ? c.about : DEFAULT_CONTENT.about;
}

function renderAbout() {
  const items = getAboutItems();
  const wrap = document.getElementById("about-cards");
  if (!wrap) return;
  const sig = JSON.stringify(items);
  if (state.renderSigs.about === sig) return;
  state.renderSigs.about = sig;

  wrap.innerHTML = items.map((item) => {
    const iconPath = ABOUT_ICONS[item.icon] || ABOUT_ICONS.spark;
    const desc = String(item.desc || "").replace(/[。.\s]+$/g, "");
    return `
      <article class="card about-card" tabindex="0">
        <span class="about-icon-wrap" aria-hidden="true">
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${iconPath}</svg>
        </span>
        <div class="about-text">
          <h3 class="about-title">${escapeHtml(item.title || "")}</h3>
          <p class="about-desc">${escapeHtml(desc)}</p>
        </div>
      </article>
    `;
  }).join("");

  observeReveals();
}

function updateSkillsDrawerLabel() {
  const text = document.getElementById("skills-drawer-text");
  const drawer = document.getElementById("skills-drawer");
  if (!text) return;
  const c = state.content || DEFAULT_CONTENT;
  const skills = Array.isArray(c.skills) && c.skills.length > 0 ? c.skills : DEFAULT_CONTENT.skills;
  const open = drawer && drawer.classList.contains("open");
  text.textContent = `${open ? "收起" : "展开"}技能与工具 · ${skills.length} 项`;
}

function initSkillsDrawer() {
  const drawer = document.getElementById("skills-drawer");
  const toggle = document.getElementById("skills-drawer-toggle");
  const panel = document.getElementById("skills-drawer-panel");
  if (!drawer || !toggle || !panel) return;
  toggle.addEventListener("click", () => {
    const open = !drawer.classList.contains("open");
    drawer.classList.toggle("open", open);
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    panel.setAttribute("aria-hidden", open ? "false" : "true");
    if ("inert" in panel) panel.inert = !open;
    updateSkillsDrawerLabel();
    if (open && skillHighlighter) {
      requestAnimationFrame(() => {
        skillHighlighter.refresh(true);
        setTimeout(() => skillHighlighter && skillHighlighter.refresh(false), 80);
      });
    }
  });
}

let skillHighlighter = null;

function renderSkills(skills) {
  const list = skills || (state.content.skills || DEFAULT_CONTENT.skills);
  const wrap = document.getElementById("skill-tiles");
  if (!wrap) return;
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
      const active = s.id === state.activeSkillId ? "active" : "";
      const iconPath = SKILL_ICONS[s.id] || ABOUT_ICONS.code;
      return `
        <button type="button" class="skill-tile ${active}" data-skill-id="${escapeHtml(s.id)}">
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
      wrap.querySelectorAll(".skill-tile").forEach((b) => b.classList.toggle("active", b === btn));
      if (skillHighlighter) skillHighlighter.move(btn, false);
      renderSkillDetail(list, true);
    });
  });

  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (skillHighlighter) skillHighlighter.refresh(true);
  }));
}

function renderSkillDetail(skills, animate = false) {
  const list = skills || (state.content.skills || DEFAULT_CONTENT.skills);
  const s = list.find((x) => x.id === state.activeSkillId) || list[0];
  if (!s) return;
  const body = document.getElementById("skill-detail-body");
  const updateText = () => {
    document.getElementById("skill-detail-cat").textContent = s.cat || "";
    document.getElementById("skill-detail-name").textContent = s.name || "";
    document.getElementById("skill-detail-desc").textContent = s.desc || "";
    document.getElementById("skill-detail-chips").innerHTML = (s.chips || [])
      .map((c) => `<span class="chip">${escapeHtml(c)}</span>`)
      .join("");
  };
  if (animate && body) {
    body.classList.add("switching");
    setTimeout(() => {
      updateText();
      body.classList.remove("switching");
    }, 120);
  } else {
    updateText();
  }
}

/* 近期在忙 · Now 竖向时间线 */
function renderNow() {
  const c = state.content || DEFAULT_CONTENT;
  const updates = Array.isArray(c.updates) && c.updates.length > 0 ? c.updates : DEFAULT_CONTENT.updates;
  const timeline = document.getElementById("now-timeline");
  if (!timeline) return;
  const sig = JSON.stringify(updates);
  if (state.renderSigs.now === sig) return;
  state.renderSigs.now = sig;
  timeline.innerHTML = updates.map((u) => {
    const tag = String(u.tag || "进展");
    const tone = TAG_TONES[tag] || "";
    return `
      <li class="now-item">
        <span class="now-node" aria-hidden="true"></span>
        <div class="now-row">
          <span class="now-date num">${escapeHtml(u.date || "")}</span>
          <span class="now-tag ${tone}">${escapeHtml(tag)}</span>
        </div>
        <h4 class="now-title">${escapeHtml(u.title || "")}</h4>
        ${u.desc ? `<p class="now-desc">${escapeHtml(u.desc)}</p>` : ""}
      </li>
    `;
  }).join("");
}

/* 摄影集：左右镜像 3D 叠卡 + 液态玻璃分类/控制条 + 进度滑轨 + 胶片缩略图 + 全屏毛玻璃灯箱 */
const GALLERY_FILTERS = [
  { key: "all", label: "全部" },
  { key: "鸟类摄影", label: "鸟类摄影" },
  { key: "风光人文", label: "风光人文" }
];

let galleryFilterHighlighter = null;
let galleryThumbsOpen = false;
let galleryThumbsSuppressClick = false;
let galleryProgressDragging = false;
let galleryWheelAcc = 0;
let galleryWheelLockUntil = 0;
let galleryWheelResetTimer = null;
const galleryPreloadCache = new Map();
const GALLERY_WINDOW_RADIUS = 3;
let lightboxLoadToken = 0;

function getGalleryList() {
  const c = state.content || DEFAULT_CONTENT;
  return Array.isArray(c.gallery) && c.gallery.length > 0 ? c.gallery : DEFAULT_CONTENT.gallery;
}

function getFilteredGallery() {
  const list = getGalleryList();
  if (state.galleryFilter === "all") return list;
  return list.filter((it) => it.category === state.galleryFilter);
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

function pad2(n) {
  return String(n).padStart(2, "0");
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
      buildGalleryStage(true);
      updateGalleryStage();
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

function createGalleryShot(items, idx) {
  const item = items[idx] || {};
  const rawAr = getGalleryRawRatio(item);
  const title = item.title || "未命名作品";
  const thumbSrc = getGalleryThumbSrc(item) || String(item.src || "").trim();
  const el = document.createElement("button");
  el.type = "button";
  el.className = "gallery-shot";
  el.dataset.index = String(idx);
  el.style.setProperty("--raw-ar", rawAr.toFixed(4));
  el.setAttribute("aria-label", `查看作品：${title}`);
  const img = document.createElement("img");
  img.src = thumbSrc;
  img.alt = title;
  img.draggable = false;
  img.loading = "eager";
  img.decoding = "async";
  img.setAttribute("draggable", "false");
  el.appendChild(img);
  return el;
}

/* 虚拟窗口：舞台 DOM 只挂载当前索引前后各 3 张（最多 7 个节点），避免几十张 3D 卡片重绘 */
function mountGalleryWindow(items, cur) {
  const track = document.getElementById("gallery-track");
  if (!track) return;
  const n = items.length;
  if (!n) {
    track.innerHTML = "";
    return;
  }
  const desired = new Map();
  for (let delta = -GALLERY_WINDOW_RADIUS; delta <= GALLERY_WINDOW_RADIUS; delta += 1) {
    const idx = ((cur + delta) % n + n) % n;
    if (!desired.has(idx)) desired.set(idx, delta);
  }
  Array.from(track.querySelectorAll(".gallery-shot")).forEach((el) => {
    const idx = Number(el.dataset.index);
    if (!desired.has(idx)) el.remove();
  });
  desired.forEach((_delta, idx) => {
    if (track.querySelector(`.gallery-shot[data-index="${idx}"]`)) return;
    track.appendChild(createGalleryShot(items, idx));
  });
}

function buildGalleryStage(animateSwap = false) {
  const track = document.getElementById("gallery-track");
  if (!track) return;
  const stage = document.getElementById("gallery-stage");
  const items = getFilteredGallery();
  state.galleryList = items;
  if (state.galleryIndex >= items.length) state.galleryIndex = 0;
  if (state.galleryIndex < 0) state.galleryIndex = Math.max(0, items.length - 1);
  track.classList.remove("is-swapping");
  track.innerHTML = "";
  mountGalleryWindow(items, state.galleryIndex);
  renderGalleryThumbs(items);
  if (stage) {
    stage.classList.remove("is-dragging");
    stage.style.setProperty("--gallery-drag-x", "0px");
    stage.style.setProperty("--gallery-drag-ry", "0deg");
  }
  if (animateSwap) {
    void track.offsetWidth;
    track.classList.add("is-swapping");
  }
}

function preloadGalleryImage(src) {
  const url = String(src || "").trim();
  if (!url || galleryPreloadCache.has(url)) return;
  const img = new Image();
  galleryPreloadCache.set(url, img);
  img.decoding = "async";
  img.src = url;
  if (typeof img.decode === "function") {
    img.decode().catch(() => {});
  }
}

function preloadGalleryNeighbors() {
  const items = state.galleryList || [];
  const n = items.length;
  if (!n) return;
  const cur = state.galleryIndex;
  [0, 1, -1, 2, -2, 3, -3].forEach((delta) => {
    const it = items[((cur + delta) % n + n) % n];
    if (it) preloadGalleryImage(getGalleryThumbSrc(it) || it.src);
  });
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
  if (!thumbs || !statusBtn) return;
  const next = Boolean(open);
  if (galleryThumbsOpen === next) return;
  galleryThumbsOpen = next;
  thumbs.classList.toggle("open", next);
  thumbs.setAttribute("aria-hidden", next ? "false" : "true");
  statusBtn.setAttribute("aria-expanded", next ? "true" : "false");
  if (next) {
    requestAnimationFrame(() => {
      scrollActiveThumbIntoView();
      setTimeout(scrollActiveThumbIntoView, 80);
    });
  }
}

function updateGalleryStage() {
  const track = document.getElementById("gallery-track");
  const statusBtn = document.getElementById("gallery-status");
  const statusText = document.getElementById("gallery-status-text");
  if (!track) return;
  const items = state.galleryList || [];
  const n = items.length;
  if (!n) {
    if (statusText) statusText.textContent = "暂无作品";
    if (statusBtn) statusBtn.setAttribute("aria-label", "暂无作品");
    ["gallery-prev", "gallery-next"].forEach((id) => {
      const b = document.getElementById(id);
      if (b) b.disabled = true;
    });
    updateGalleryProgress(0, 0);
    updateGalleryThumbsActive(-1);
    return;
  }
  state.galleryIndex = ((state.galleryIndex % n) + n) % n;
  const cur = state.galleryIndex;
  mountGalleryWindow(items, cur);
  track.querySelectorAll(".gallery-shot").forEach((el) => {
    const i = Number(el.dataset.index) || 0;
    let d = i - cur;
    if (d > n / 2) d -= n;
    else if (d < -n / 2) d += n;
    el.classList.remove("is-active", "is-left-1", "is-left-2", "is-right-1", "is-right-2", "is-dragging");
    if (d === 0) el.classList.add("is-active");
    else if (d === -1) el.classList.add("is-left-1");
    else if (d === -2) el.classList.add("is-left-2");
    else if (d === 1) el.classList.add("is-right-1");
    else if (d === 2) el.classList.add("is-right-2");
    el.setAttribute("aria-hidden", Math.abs(d) <= 2 ? "false" : "true");
    el.tabIndex = d === 0 ? 0 : -1;
  });
  const label = state.galleryFilter === "all" ? "全部" : state.galleryFilter;
  const text = `${label} · ${pad2(cur + 1)} / ${pad2(n)}`;
  if (statusText && statusText.textContent !== text) {
    statusText.textContent = text;
    if (!galleryProgressDragging) {
      statusText.classList.remove("is-changing");
      void statusText.offsetWidth;
      statusText.classList.add("is-changing");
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
  preloadGalleryNeighbors();
}

function setGalleryIndex(next) {
  const n = (state.galleryList || []).length;
  if (!n) return;
  state.galleryIndex = ((Number(next) || 0) % n + n) % n;
  updateGalleryStage();
}

function stepGallery(dir) {
  const n = (state.galleryList || []).length;
  if (n < 2) return;
  setGalleryIndex(state.galleryIndex + dir);
}

function renderGallery() {
  const list = getGalleryList();
  const sig = JSON.stringify(list);
  if (state.renderSigs.gallery === sig) return;
  state.renderSigs.gallery = sig;
  galleryPreloadCache.clear();
  if (!GALLERY_FILTERS.some((f) => f.key === state.galleryFilter)) state.galleryFilter = "all";
  state.galleryIndex = 0;
  setGalleryThumbsOpen(false);
  renderGalleryFilters();
  buildGalleryStage(false);
  updateGalleryStage();
}

function initGallery() {
  const stage = document.getElementById("gallery-stage");
  const prev = document.getElementById("gallery-prev");
  const next = document.getElementById("gallery-next");
  const track = document.getElementById("gallery-track");
  const statusBtn = document.getElementById("gallery-status");
  const progress = document.getElementById("gallery-progress");
  const progressRail = progress ? progress.querySelector(".gallery-progress-rail") : null;
  const thumbs = document.getElementById("gallery-thumbs");
  const thumbsTrack = document.getElementById("gallery-thumbs-track");
  if (!stage || !track) return;
  if (prev) prev.addEventListener("click", () => stepGallery(-1));
  if (next) next.addEventListener("click", () => stepGallery(1));

  if (statusBtn) {
    statusBtn.addEventListener("click", () => {
      setGalleryThumbsOpen(!galleryThumbsOpen);
    });
  }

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
    if (!(state.galleryList || []).length) return;
    drag = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      dx: 0,
      moved: false,
      active: track.querySelector(".gallery-shot.is-active")
    };
  });

  stage.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy)) {
      drag.moved = true;
      stage.classList.add("is-dragging");
      if (drag.active) drag.active.classList.add("is-dragging");
      // 鼠标显式捕获；触屏已有隐式捕获，交给事件冒泡即可，避免捕获转移触发 lostpointercapture 中断拖拽
      if (e.pointerType === "mouse") {
        try { stage.setPointerCapture(e.pointerId); } catch (err) { /* 忽略捕获失败 */ }
      }
    }
    if (!drag.moved) return;
    drag.dx = dx;
    const max = Math.min(190, Math.max(120, stage.clientWidth * 0.22));
    const damped = Math.sign(dx) * max * Math.tanh(Math.abs(dx) / max);
    stage.style.setProperty("--gallery-drag-x", `${damped.toFixed(2)}px`);
    stage.style.setProperty("--gallery-drag-ry", `${(damped * 0.016).toFixed(3)}deg`);
  });

  const endDrag = (e) => {
    if (!drag || (e && e.pointerId !== undefined && e.pointerId !== drag.id)) return;
    const dx = drag.dx || 0;
    const moved = drag.moved;
    const active = drag.active;
    drag = null;
    stage.classList.remove("is-dragging");
    if (active) active.classList.remove("is-dragging");
    stage.style.setProperty("--gallery-drag-x", "0px");
    stage.style.setProperty("--gallery-drag-ry", "0deg");
    if (!moved) return;
    state.gallerySuppressClick = true;
    setTimeout(() => { state.gallerySuppressClick = false; }, 120);
    const threshold = Math.min(64, Math.max(38, stage.clientWidth * 0.045));
    if (dx <= -threshold) stepGallery(1);
    else if (dx >= threshold) stepGallery(-1);
  };

  stage.addEventListener("pointerup", endDrag);
  stage.addEventListener("pointercancel", endDrag);

  // 触控板横向双指滑：累计位移 + 冷却，避免一次连跳多张
  stage.addEventListener("wheel", (e) => {
    if (state.lightboxOpen) return;
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) * 1.1) return;
    e.preventDefault();
    const now = performance.now();
    galleryWheelAcc += e.deltaX;
    clearTimeout(galleryWheelResetTimer);
    galleryWheelResetTimer = setTimeout(() => { galleryWheelAcc = 0; }, 180);
    if (now < galleryWheelLockUntil) return;
    if (Math.abs(galleryWheelAcc) >= 42) {
      const dir = galleryWheelAcc > 0 ? 1 : -1;
      galleryWheelAcc = 0;
      galleryWheelLockUntil = now + 620;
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
      progress.classList.add("dragging");
      try { progress.setPointerCapture(e.pointerId); } catch (err) { /* 忽略捕获失败 */ }
      applyProgressClientX(e.clientX);
    });
    progress.addEventListener("pointermove", (e) => {
      if (progressPointer === null || e.pointerId !== progressPointer) return;
      applyProgressClientX(e.clientX);
    });
    const endProgress = (e) => {
      if (progressPointer === null || (e && e.pointerId !== undefined && e.pointerId !== progressPointer)) return;
      progressPointer = null;
      galleryProgressDragging = false;
      progress.classList.remove("dragging");
    };
    progress.addEventListener("pointerup", endProgress);
    progress.addEventListener("pointercancel", endProgress);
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
    if (state.lightboxOpen) return;
    if (e.key === "Escape" && galleryThumbsOpen) {
      e.preventDefault();
      setGalleryThumbsOpen(false);
      return;
    }
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    const t = e.target;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
    const sec = document.getElementById("gallery");
    if (!sec) return;
    const rect = sec.getBoundingClientRect();
    if (rect.bottom < window.innerHeight * 0.2 || rect.top > window.innerHeight * 0.85) return;
    e.preventDefault();
    stepGallery(e.key === "ArrowRight" ? 1 : -1);
  });

  window.addEventListener("resize", () => {
    if (galleryFilterHighlighter) galleryFilterHighlighter.refresh(true);
  });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      if (galleryFilterHighlighter) galleryFilterHighlighter.refresh(true);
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

function renderLightbox() {
  const items = state.galleryList && state.galleryList.length ? state.galleryList : getFilteredGallery();
  const total = items.length;
  if (!total) return;
  state.galleryIndex = ((state.galleryIndex % total) + total) % total;
  const idx = state.galleryIndex;
  const item = items[idx] || {};
  const media = document.getElementById("lightbox-media");
  if (media) {
    media.style.setProperty("--lb-ratio", getGalleryRawRatio(item).toFixed(4));
    const thumbSrc = getGalleryThumbSrc(item) || String(item.src || "").trim();
    const fullSrc = String(item.src || "").trim() || thumbSrc;
    const token = ++lightboxLoadToken;
    media.innerHTML = `
      <img class="lightbox-img lightbox-img-preview loaded" src="${escapeHtml(thumbSrc)}" alt="${escapeHtml(item.title || "")}" draggable="false" decoding="async" />
      <img class="lightbox-img lightbox-img-full" src="" alt="" draggable="false" decoding="async" />
    `;
    const preview = media.querySelector(".lightbox-img-preview");
    const full = media.querySelector(".lightbox-img-full");
    if (preview) preview.setAttribute("draggable", "false");
    if (full) {
      const finish = () => {
        if (token !== lightboxLoadToken) return;
        if (!full.naturalWidth) return;
        full.classList.add("loaded");
        if (preview) preview.classList.add("is-replaced");
      };
      const revealFull = () => {
        if (token !== lightboxLoadToken) return;
        if (typeof full.decode === "function") {
          full.decode().then(finish).catch(finish);
        } else {
          finish();
        }
      };
      full.setAttribute("draggable", "false");
      full.addEventListener("load", revealFull, { once: true });
      full.addEventListener("error", () => {
        if (token === lightboxLoadToken) full.remove();
      }, { once: true });
      full.src = fullSrc;
      if (full.complete && full.naturalWidth > 0) revealFull();
    }
    media.classList.remove("swap");
    void media.offsetWidth;
    media.classList.add("swap");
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
  ["lightbox-prev", "lightbox-next"].forEach((id) => {
    const btn = document.getElementById(id);
    if (btn) btn.disabled = total < 2;
  });
}

function openLightbox(index) {
  const items = state.galleryList && state.galleryList.length ? state.galleryList : getFilteredGallery();
  if (!items.length) return;
  setGalleryThumbsOpen(false);
  state.galleryIndex = Math.max(0, Math.min(items.length - 1, Number(index) || 0));
  const activeEl = document.activeElement;
  state.lightboxLastFocus = activeEl && activeEl.closest && activeEl.closest(".gallery-shot")
    ? activeEl
    : document.querySelector(".gallery-shot.is-active");
  const lb = document.getElementById("lightbox");
  if (!lb) return;
  updateGalleryStage();
  renderLightbox();
  state.lightboxOpen = true;
  lb.classList.add("open");
  lb.setAttribute("aria-hidden", "false");
  document.documentElement.classList.add("lightbox-open");
  const closeBtn = document.getElementById("lightbox-close");
  setTimeout(() => { if (closeBtn) closeBtn.focus(); }, 60);
}

function closeLightbox() {
  const lb = document.getElementById("lightbox");
  if (!lb || !state.lightboxOpen) return;
  lightboxLoadToken += 1;
  state.lightboxOpen = false;
  lb.classList.remove("open");
  lb.setAttribute("aria-hidden", "true");
  document.documentElement.classList.remove("lightbox-open");
  ["lightbox-prev", "lightbox-next"].forEach((id) => {
    const btn = document.getElementById(id);
    if (btn) btn.disabled = false;
  });
  const focusTarget = document.querySelector(".gallery-shot.is-active") || state.lightboxLastFocus;
  if (focusTarget && typeof focusTarget.focus === "function") {
    try { focusTarget.focus({ preventScroll: true }); } catch (err) { focusTarget.focus(); }
  }
  state.lightboxLastFocus = null;
}

function stepLightbox(dir) {
  const n = (state.galleryList || []).length;
  if (n < 2) return;
  setGalleryIndex(state.galleryIndex + dir);
  renderLightbox();
}

function initLightbox() {
  const lb = document.getElementById("lightbox");
  if (!lb) return;
  const closeBtn = document.getElementById("lightbox-close");
  const prev = document.getElementById("lightbox-prev");
  const next = document.getElementById("lightbox-next");
  const media = document.getElementById("lightbox-media");
  if (closeBtn) closeBtn.addEventListener("click", closeLightbox);
  if (prev) prev.addEventListener("click", () => stepLightbox(-1));
  if (next) next.addEventListener("click", () => stepLightbox(1));
  lb.addEventListener("click", (e) => {
    const t = e.target;
    if (!t) return;
    if (t === lb || t.closest("[data-lightbox-close]")) {
      closeLightbox();
      return;
    }
    // 点击图片、文字说明与参数条以外的空白处也关闭
    if (t.closest(".lightbox-figure") && !t.closest(".lightbox-media") && !t.closest(".lightbox-caption") && !t.closest(".lightbox-exif")) {
      closeLightbox();
    }
  });
  if (media) {
    let touch = null;
    media.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      touch = { id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    media.addEventListener("pointerup", (e) => {
      if (!touch || e.pointerId !== touch.id) return;
      const dx = e.clientX - touch.x;
      const dy = e.clientY - touch.y;
      touch = null;
      if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy)) stepLightbox(dx < 0 ? 1 : -1);
    });
    media.addEventListener("pointercancel", () => { touch = null; });
  }
  document.addEventListener("keydown", (e) => {
    if (!state.lightboxOpen) return;
    if (e.key === "Escape") {
      e.preventDefault();
      closeLightbox();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      stepLightbox(-1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      stepLightbox(1);
    }
  });
}

/* 我的频道：克制品牌名片卡 + 本地圆形头像，整卡直达 */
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
    const icon = SOCIAL_ICONS[brand] || SOCIAL_ICONS.youtube;
    const name = s.name || SOCIAL_NAMES[brand] || brand;
    const handle = String(s.handle || "sysyqy").replace(/^@/, "");
    const url = s.url || "#";
    const desc = String(s.desc || "").replace(/[。.\s]+$/g, "");
    const avatar = `avatars/${encodeURIComponent(brand)}.webp`;
    return `
      <a class="card card-interactive social-card" data-brand="${escapeHtml(brand)}" href="${escapeHtml(url)}" target="_blank" rel="noopener" aria-label="${escapeHtml(name)} · ${escapeHtml(handle)}">
        <span class="social-head">
          <span class="social-avatar-wrap">
            <img class="social-avatar" src="${avatar}" alt="${escapeHtml(name)} 头像" loading="lazy" decoding="async" draggable="false" onerror="this.onerror=null;this.src='assets/avatar.png';" />
            <span class="social-platform-badge" aria-hidden="true">${icon}</span>
          </span>
          <span class="social-arrow" aria-hidden="true">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17L17 7M9 7h8v8"/></svg>
          </span>
        </span>
        <span class="social-body">
          <span class="social-id-row">
            <span class="social-name">${escapeHtml(name)}</span>
            <span class="social-handle">@${escapeHtml(handle)}</span>
          </span>
          <span class="social-desc">${escapeHtml(desc)}</span>
        </span>
      </a>
    `;
  }).join("");

  bindSpotlight(grid);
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
      .filter(Boolean)
      .slice(0, EVENTS_LIMIT);
    if (snapEvents.length) renderEvents(snapEvents, "fallback");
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
  document.getElementById("activity-updated").textContent = updExact ? `更新于 ${updExact}` : "每 3 小时自动同步";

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

function renderEvents(items, mode = "live") {
  const listEl = document.getElementById("events-list");
  if (!listEl) return;
  const badge = document.getElementById("events-source-badge");
  const badgeText = document.getElementById("events-source-text");
  if (badge) badge.classList.toggle("is-fallback", mode !== "live");
  if (badgeText) badgeText.textContent = mode === "live" ? "实时同步" : "定时快照";

  if (!items.length) {
    listEl.innerHTML = `<li class="event-empty">暂无公开动态，<a href="https://github.com/${GITHUB_USER}" target="_blank" rel="noopener">去 GitHub 看看</a></li>`;
    return;
  }

  listEl.innerHTML = items.map((ev) => {
    const kind = ev.kind || "动态";
    const kindKey = ev.type || "push";
    const icon = EVENT_ICONS[kindKey] || EVENT_ICONS.push;
    const title = ev.title || (kindKey === "push" ? "推送了新的提交" : "更新了仓库");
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
        </a>
      </li>
    `;
  }).join("");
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
  const picked = rawList
    .filter((ev) => ev && (ev.type === "PushEvent" || ev.type === "CreateEvent" || ev.type === "ReleaseEvent"))
    .slice(0, EVENTS_LIMIT);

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

  return {
    items: mapped.map((x) => x.item).slice(0, EVENTS_LIMIT),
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
          renderEvents(cached.items, "live");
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
    renderEvents(live.items, "live");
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
  const fallback = fallbackRaw.map(normalizeStoredEvent).filter(Boolean).slice(0, EVENTS_LIMIT);
  if (fallback.length) {
    renderEvents(fallback, "fallback");
    return;
  }
  if (cached && Array.isArray(cached.items) && cached.items.length) {
    renderEvents(cached.items, "fallback");
    return;
  }
  renderEvents([], "fallback");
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

function renderToolbar() {
  const toolbar = document.getElementById("works-toolbar");
  const cats = Array.from(new Set(state.repos.map((r) => r.category)));
  const show = cats.length >= 2 || state.repos.length >= 3;
  toolbar.classList.toggle("visible", show);
  if (!show) return;

  const pillsEl = document.getElementById("filter-pills");
  const items = [{ id: "all", label: "全部" }, ...cats.map((c) => ({ id: c, label: c }))];
  pillsEl.innerHTML = items.map((it) => {
    const active = state.activeCategory === it.id ? "active" : "";
    return `<button type="button" class="pill ${active}" data-cat="${escapeHtml(it.id)}">${escapeHtml(it.label)}</button>`;
  }).join("");

  pillsEl.querySelectorAll("[data-cat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.activeCategory = btn.dataset.cat || "all";
      state.expanded = false;
      renderToolbar();
      renderProjects();
    });
  });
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
    grid.innerHTML = `<div class="card card-sm repo-card solo" style="cursor:default;min-height:110px;padding:24px;justify-content:center;align-items:center;color:var(--text-muted);">暂无公开项目，点击右上角刷新重试</div>`;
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
    const previewUrl = p.preview || `https://opengraph.githubassets.com/1/${GITHUB_USER}/${encodeURIComponent(p.name)}`;
    const descText = p.desc || "公开仓库，点击查看代码与更新记录";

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
          <img class="repo-preview-img" src="${escapeHtml(previewUrl)}" alt="" loading="lazy" decoding="async" draggable="false" referrerpolicy="no-referrer" onload="this.classList.add('loaded')" onerror="this.remove()" />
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

function bindSpotlight(scope = document) {
  if (!fineHover) return;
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

/* 桌面端背景点阵：鼠标附近少量点微亮涨大，停住后回落并停帧 */
function initDotField() {
  const canvas = document.getElementById("dot-grid-live");
  if (!canvas) return;
  if (!fineHover || reducedMotion) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const STEP = 24;
  const RADIUS = 132;
  const IDLE_MS = 80;
  const dots = new Map();
  let width = 0;
  let height = 0;
  let running = false;
  let rafId = 0;
  let lastTs = 0;
  let pointerX = -9999;
  let pointerY = -9999;
  let lastMove = 0;
  let hasPointer = false;
  let activeColor = "46, 109, 164";
  let dirty = null;

  const readColor = () => {
    const value = getComputedStyle(document.documentElement).getPropertyValue("--dot-live-rgb").trim();
    if (value) activeColor = value;
  };

  const clearDirty = () => {
    if (!dirty) return;
    ctx.clearRect(dirty.x1, dirty.y1, dirty.x2 - dirty.x1, dirty.y2 - dirty.y1);
    dirty = null;
  };

  const resize = () => {
    width = window.innerWidth;
    height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    dots.clear();
    dirty = null;
  };

  const frame = (ts) => {
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000 || 0.016));
    lastTs = ts;
    const moving = hasPointer && ts - lastMove < IDLE_MS;

    if (moving) {
      dots.forEach((dot) => { dot.tx = 0; });
      const gx0 = Math.floor((pointerX - RADIUS) / STEP);
      const gx1 = Math.ceil((pointerX + RADIUS) / STEP);
      const gy0 = Math.floor((pointerY - RADIUS) / STEP);
      const gy1 = Math.ceil((pointerY + RADIUS) / STEP);
      for (let gx = gx0; gx <= gx1; gx += 1) {
        for (let gy = gy0; gy <= gy1; gy += 1) {
          const x = gx * STEP;
          const y = gy * STEP;
          const dist = Math.hypot(x - pointerX, y - pointerY);
          if (dist > RADIUS) continue;
          const norm = 1 - dist / RADIUS;
          const strength = norm * norm * (3 - 2 * norm);
          const key = `${gx},${gy}`;
          let dot = dots.get(key);
          if (!dot) {
            dot = { x, y, v: 0, tx: 0 };
            dots.set(key, dot);
          }
          dot.tx = strength;
        }
      }
    }

    dots.forEach((dot, key) => {
      if (!moving) dot.tx = 0;
      const rate = dot.tx > dot.v ? 24 : 22;
      dot.v += (dot.tx - dot.v) * (1 - Math.exp(-dt * rate));
      if (dot.tx === 0 && dot.v < 0.01) dots.delete(key);
    });

    clearDirty();
    if (dots.size) {
      let x1 = Infinity;
      let y1 = Infinity;
      let x2 = -Infinity;
      let y2 = -Infinity;
      const prefix = `rgba(${activeColor},`;
      dots.forEach((dot) => {
        if (dot.v < 0.01) return;
        ctx.fillStyle = `${prefix}${(0.10 + dot.v * 0.42).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(dot.x, dot.y, 1 + dot.v * 0.85, 0, Math.PI * 2);
        ctx.fill();
        if (dot.v > 0.22) {
          ctx.fillStyle = `${prefix}${(dot.v * 0.07).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(dot.x, dot.y, 4 + dot.v * 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
        x1 = Math.min(x1, dot.x - 12);
        y1 = Math.min(y1, dot.y - 12);
        x2 = Math.max(x2, dot.x + 12);
        y2 = Math.max(y2, dot.y + 12);
      });
      if (x1 !== Infinity) {
        dirty = { x1: Math.floor(x1), y1: Math.floor(y1), x2: Math.ceil(x2), y2: Math.ceil(y2) };
      }
    }

    if (!moving && dots.size === 0) {
      running = false;
      rafId = 0;
      canvas.dataset.state = "idle";
      return;
    }
    rafId = requestAnimationFrame(frame);
  };

  const start = () => {
    if (running) return;
    running = true;
    lastTs = performance.now();
    canvas.dataset.state = "active";
    readColor();
    rafId = requestAnimationFrame(frame);
  };

  const onMove = (e) => {
    if (e.pointerType && e.pointerType !== "mouse") return;
    if (e.clientX < 0 || e.clientY < 0 || e.clientX > width || e.clientY > height) return;
    pointerX = e.clientX;
    pointerY = e.clientY;
    lastMove = performance.now();
    hasPointer = true;
    if (!running) start();
  };

  const onLeave = () => {
    hasPointer = false;
    lastMove = 0;
  };

  resize();
  canvas.dataset.state = "idle";
  let resizeTimer = 0;
  window.addEventListener("pointermove", onMove, { passive: true });
  window.addEventListener("blur", onLeave);
  document.documentElement.addEventListener("pointerleave", onLeave);
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resize, 120);
  }, { passive: true });

  window.SysyqyDotField = {
    isRunning: () => running,
    refresh: readColor
  };
}

/* 通用液态玻璃滑动高亮组件：顶栏导航与技能选中态共用；后续摄影分类栏 / 手机导航可直接复用 */
function createLiquidHighlighter(container, pill, itemSelector) {
  let lastX = 0;
  let lastY = 0;
  let hasMoved = false;
  let glideTimer = null;
  if (!container || !pill) {
    return { move() {}, refresh() {} };
  }

  const move = (target, instant = false) => {
    if (!target) return;
    const w = target.offsetWidth;
    const h = target.offsetHeight;
    if (w <= 0 || h <= 0) return;
    const x = target.offsetLeft;
    const y = target.offsetTop;

    if (instant || !hasMoved) {
      lastX = x;
      lastY = y;
      hasMoved = true;
      pill.style.transition = "none";
      pill.style.width = `${w}px`;
      pill.style.height = `${h}px`;
      pill.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      pill.classList.add("ready");
      void pill.offsetWidth;
      pill.style.transition = "";
      return;
    }

    const travel = Math.abs(x - lastX) + Math.abs(y - lastY);
    lastX = x;
    lastY = y;
    const stretchX = 1 + Math.min(0.18, travel / 760);
    const squashY = Math.max(0.88, 1 - (stretchX - 1) * 0.6);

    pill.classList.add("ready");
    pill.classList.remove("gliding");
    void pill.offsetWidth;
    pill.classList.add("gliding");

    pill.style.width = `${w}px`;
    pill.style.height = `${h}px`;
    pill.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${stretchX.toFixed(3)}, ${squashY.toFixed(3)})`;
    clearTimeout(glideTimer);
    glideTimer = setTimeout(() => {
      pill.style.transform = `translate3d(${x}px, ${y}px, 0) scale(1, 1)`;
    }, 180);
  };

  const refresh = (instant = false) => {
    const target = container.querySelector(`${itemSelector}.active`) || container.querySelector(itemSelector);
    if (!target) return;
    move(target, instant || !pill.classList.contains("ready"));
  };

  return { move, refresh };
}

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

/* 深浅主题切换：只切 data-theme 与图标，颜色过渡完全交给 CSS 轻量完成 */
const root = document.documentElement;
const themeIcon = document.getElementById("theme-icon");
const themeBtn = document.getElementById("theme-toggle");
const metaThemeColor = document.getElementById("meta-theme-color");
const darkMedia = window.matchMedia("(prefers-color-scheme: dark)");

function getPreferredTheme() {
  const param = new URLSearchParams(window.location.search).get("theme");
  if (param === "light" || param === "dark") return param;
  const saved = safeStorageGet("sysyqy-theme");
  if (saved === "light" || saved === "dark") return saved;
  return darkMedia.matches ? "dark" : "light";
}

function applyTheme(theme) {
  root.setAttribute("data-theme", theme);
  if (metaThemeColor) {
    metaThemeColor.setAttribute("content", theme === "dark" ? "#0b0b0f" : "#f2f2f7");
  }
  themeIcon.innerHTML = theme === "dark"
    ? '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>'
    : '<path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/>';
  if (window.SysyqyDotField) window.SysyqyDotField.refresh();
}

let currentTheme = getPreferredTheme();
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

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

/* 进场动效：GPU 属性 + 单次触发，完成后立刻清空延迟与 will-change，绝不回滚重播 */
function clearRevealHints(el) {
  el.style.removeProperty("--reveal-delay");
  el.style.removeProperty("transition-delay");
  el.style.removeProperty("will-change");
}

function finishReveal(el) {
  el.classList.remove("reveal-item", "is-visible");
  clearRevealHints(el);
  el.dataset.revealDone = "1";
}

function markRevealed(el) {
  if (!el || el.dataset.revealDone === "1" || el.classList.contains("is-visible")) return;
  let finished = false;
  const done = (e) => {
    if (e && e.target !== el) return;
    if (finished) return;
    finished = true;
    el.removeEventListener("transitionend", done);
    finishReveal(el);
  };
  el.addEventListener("transitionend", done);
  el.classList.add("is-visible");
  setTimeout(() => {
    if (finished) return;
    finished = true;
    el.removeEventListener("transitionend", done);
    finishReveal(el);
  }, 1100);
}

/* 各区块一次性滚动错峰进场：进入视口触发一次后立即 unobserve，已显示元素永不再隐藏 */
const revealObserver = (reducedMotion || typeof IntersectionObserver === "undefined")
  ? null
  : new IntersectionObserver((entries, obs) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        obs.unobserve(entry.target);
        const sec = entry.target.closest(".section");
        if (sec && sec.id) state.revealedSections.add(sec.id);
        markRevealed(entry.target);
      });
    }, { threshold: 0.01, rootMargin: "0px 0px -28px 0px" });

function observeReveals() {
  ["about", "activity", "gallery", "social", "projects"].forEach((id) => {
    const sec = document.getElementById(id);
    if (!sec) return;
    const items = [];
    sec.querySelectorAll(".section-head").forEach((el) => items.push({ el, delay: 0 }));
    sec.querySelectorAll(".card").forEach((el, idx) => {
      items.push({ el, delay: Math.min(idx * 55, 220) });
    });
    const alreadyRevealed = state.revealedSections.has(id);
    items.forEach(({ el, delay }) => {
      if (el.dataset.revealBound === "1" || el.dataset.revealDone === "1") return;
      el.dataset.revealBound = "1";
      if (reducedMotion || !revealObserver || alreadyRevealed) {
        clearRevealHints(el);
        el.dataset.revealDone = "1";
        return;
      }
      el.style.setProperty("--reveal-delay", `${delay}ms`);
      el.classList.add("reveal-item");
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight - 28 && rect.bottom > 0) {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            state.revealedSections.add(id);
            markRevealed(el);
          });
        });
        return;
      }
      revealObserver.observe(el);
    });
  });
}

/* 轻量主题切换：无全屏 View Transition 裁剪，只走 CSS 底色过渡，切换即响应 */
function switchTheme(nextTheme) {
  if (nextTheme !== "light" && nextTheme !== "dark") return;
  currentTheme = nextTheme;
  safeStorageSet("sysyqy-theme", nextTheme);
  applyTheme(nextTheme);
}

darkMedia.addEventListener("change", (e) => {
  if (!safeStorageGet("sysyqy-theme")) {
    currentTheme = e.matches ? "dark" : "light";
    applyTheme(currentTheme);
  }
});

themeBtn.addEventListener("click", () => {
  const next = currentTheme === "dark" ? "light" : "dark";
  switchTheme(next);
});

/* 无干扰快捷键：非输入状态下按 T 快速切换深浅主题 */
document.addEventListener("keydown", (e) => {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
  if (state.lightboxOpen) return;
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
    if (skillHighlighter) skillHighlighter.refresh(true);
    if (mobileNavHighlighter) mobileNavHighlighter.refresh(true);
    measureSections();
    requestAnimationFrame(applyScrollState);
  }, 120);
}, { passive: true });

initSkillsDrawer();
initGallery();
initLightbox();
applyTheme(currentTheme);
initDotField();
bindSpotlight(document);
renderContent();
setActiveNav("home", true);
measureSections();
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => {
    setActiveNav(activeSection, true);
    if (mobileNavHighlighter) mobileNavHighlighter.refresh(true);
    measureSections();
  });
}
loadContent();
loadActivity();
loadRecentEvents();
loadGitHub(false);
