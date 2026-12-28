import { applySnapshotProjects } from "./social-projects.js?v=20261227d";
import { animateNumber, cleanEventTitle, curateEvents, escapeHtml, fetchWithTimeout, formatLocalDateTime, hideTooltip, relativeTime, safeStorageGet, safeStorageSet, showTooltip, trimEndPeriod } from "./utils.js";
import { EVENTS_CACHE_KEY, EVENTS_CACHE_TTL_MS, EVENTS_COLLAPSED, EVENTS_LIMIT, GITHUB_EVENTS_API, GITHUB_USER, MAX_EVENTS_PER_REPO, emitAppEvent, state } from "./state.js";
import { getCurrentTheme } from "./theme.js?v=20261227d";
import { measureSections } from "./topbar.js";
let liveApiBlocked = false;
let activityReqSeq = 0;
let eventsReqSeq = 0;
let eventsAbort = null;

/* 近期实况默认收起的条数：和左侧动态卡的折叠思路一致，超出的条目由展开按钮接管。
   展开状态不写进 state.js（那个文件不归本模块改），模块内自持一份即可。 */
const NOW_COLLAPSED = 3;
let nowExpanded = false;
let nowTotal = 0;

function isAbortError(err) {
  return Boolean(err && (err.name === "AbortError" || err.code === 20));
}

export const EVENT_ICONS = {
  push: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M3 12h6M15 12h6"/></svg>',
  create: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  release: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.6 13.4l-7.2 7.2a2 2 0 01-2.8 0L3 13V3h10l7.6 7.6a2 2 0 010 2.8z"/><circle cx="7.5" cy="7.5" r="1.2" fill="currentColor" stroke="none"/></svg>'
};

/* 近期实况：直接跟随公开仓库的最近更新时间 */
export function findLatestRepoEvent(repoName) {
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

/* 把实况列表用到的真实仓库来源合并去重：公开仓库快照、归一化项目记录、以及事件池里出现过的公开仓库。
   三个来源都来自已经落地的 activity.json 快照或 GitHub 公开接口，不在这里补造仓库名、链接或时间。 */
function collectNowRepos() {
  const merged = new Map();

  const seedRepo = (raw) => {
    if (!raw || typeof raw !== "object" || !raw.name) return;
    const name = String(raw.name).trim();
    if (!name) return;
    // 快照或接口记录里显式标成 fork / archived / private 的仓库不进实况；事件池里的同名记录不带这些标记，按公开事件保留。
    if (raw.fork || raw.archived || raw.private) return;
    const key = name.toLowerCase();
    const url = String(raw.html_url || raw.url || `https://github.com/${GITHUB_USER}/${name}`);
    const desc = trimEndPeriod(raw.description != null ? raw.description : (raw.desc || ""));
    const updatedAt = String(raw.pushed_at || raw.updated_at || raw.updatedAt || raw.updated || "");
    const prev = merged.get(key);
    if (!prev) {
      merged.set(key, { name, url, desc, updatedAt, eventTitle: "" });
      return;
    }
    if ((Date.parse(updatedAt) || 0) > (Date.parse(prev.updatedAt) || 0)) {
      if (url) prev.url = url;
      prev.updatedAt = updatedAt || prev.updatedAt;
    }
    if (desc && !prev.desc) prev.desc = desc;
  };

  (Array.isArray(state.publicRepos) ? state.publicRepos : []).forEach(seedRepo);
  (Array.isArray(state.repos) ? state.repos : []).forEach(seedRepo);

  // 事件池覆盖不到的仓库（例如只有项目快照、没有最近推送记录的），用最近一次公开事件的时间和标题补齐状态文案。
  const eventPools = [state.events, (state.activity && Array.isArray(state.activity.recentEvents) ? state.activity.recentEvents : [])];
  eventPools.forEach((pool) => {
    if (!Array.isArray(pool)) return;
    pool.forEach((ev) => {
      if (!ev) return;
      const repo = String(ev.repo || "").split("/").pop();
      if (!repo) return;
      const key = repo.toLowerCase();
      const title = cleanEventTitle(ev.title || "");
      const time = String(ev.time || ev.created_at || "");
      const url = String(ev.url || `https://github.com/${GITHUB_USER}/${repo}`);
      const prev = merged.get(key);
      if (!prev) {
        merged.set(key, { name: repo, url, desc: "", updatedAt: time, eventTitle: title });
        return;
      }
      if (title && !prev.eventTitle) prev.eventTitle = title;
      if ((Date.parse(time) || 0) > (Date.parse(prev.updatedAt) || 0)) {
        prev.updatedAt = time;
        if (url) prev.url = url;
      }
    });
  });

  return Array.from(merged.values())
    .sort((a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0))
    .slice(0, 12);
}

/* 展开按钮只在右侧卡片里建一次，样式类复用左侧的 events-foot / events-more，结构和左侧保持一致。 */
function ensureNowToggle(card) {
  if (!card) return null;
  let foot = card.querySelector(".events-foot.now-foot");
  if (foot) return foot;
  foot = document.createElement("div");
  foot.className = "events-foot now-foot";
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "events-more";
  btn.id = "now-toggle";
  btn.setAttribute("aria-controls", "now-timeline");
  btn.addEventListener("click", () => {
    nowExpanded = !nowExpanded;
    syncNowState(nowTotal);
    measureSections();
  });
  foot.appendChild(btn);
  card.appendChild(foot);
  return foot;
}

/* 同步右侧实况的折叠态、按钮文案与 aria 属性；条目不多时把按钮藏掉，和左侧动态卡同一规则。 */
function syncNowState(total) {
  nowTotal = total;
  const timeline = document.getElementById("now-timeline");
  const card = timeline ? timeline.closest(".activity-now-card") : null;
  const toggle = card ? card.querySelector("#now-toggle") : null;
  if (timeline) {
    timeline.classList.toggle("is-collapsed", !nowExpanded);
    timeline.classList.toggle("is-expanded", nowExpanded);
  }
  if (toggle) {
    toggle.hidden = total <= NOW_COLLAPSED;
    toggle.textContent = nowExpanded ? "收起" : "展开更多项目";
    toggle.setAttribute("aria-expanded", nowExpanded ? "true" : "false");
  }
}

export function renderNow() {
  const timeline = document.getElementById("now-timeline");
  if (!timeline) return;
  const card = timeline.closest(".activity-now-card");
  const repos = collectNowRepos();
  const items = repos.map((r) => Object.assign({}, r, {
    status: r.desc || r.eventTitle || findLatestRepoEvent(r.name) || "公开仓库"
  }));
  const sig = JSON.stringify(items.map((r) => ({ name: r.name, url: r.url, updatedAt: r.updatedAt, status: r.status })));
  if (state.renderSigs.now === sig) {
    syncNowState(items.length);
    return;
  }
  state.renderSigs.now = sig;

  if (!items.length) {
    timeline.innerHTML = `<li class="now-empty">正在同步近期项目…</li>`;
    ensureNowToggle(card);
    syncNowState(0);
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
  ensureNowToggle(card);
  syncNowState(items.length);
  emitAppEvent("reveals:refresh");
}

/* 渲染活跃动态与同源项目兜底 */
export function renderActivity(data) {
  if (!data) return;
  state.activity = data;

  // 先用本地快照渲染公开动态，避免匿名接口限流或超时期间长时间停在“正在同步”
  if (!state.eventsLive) {
    const snapEvents = (Array.isArray(data.recentEvents) ? data.recentEvents : [])
      .map(normalizeStoredEvent)
      .filter(Boolean);
    if (snapEvents.length) renderEvents(snapEvents);
  }

  const kpi = (id, value) => {
    const el = document.getElementById(id);
    if (el) animateNumber(el, value);
  };
  kpi("kpi-commits", data.totalCommits ?? 0);
  kpi("kpi-contribs", data.totalContributions ?? 0);
  const kpiIfNotLive = (id, value) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (state.projectsSource !== "live" || el.textContent === "--") animateNumber(el, value);
  };
  kpiIfNotLive("kpi-stars", data.totalStars ?? 0);
  kpiIfNotLive("kpi-repos", data.publicProjects ?? 0);
  kpiIfNotLive("kpi-forks", data.totalForks ?? 0);
  kpiIfNotLive("kpi-followers", data.followers ?? 0);
  if (data.createdAt) {
    const yr = String(data.createdAt).slice(0, 4);
    const sinceWrap = document.getElementById("profile-since");
    const sinceSpan = sinceWrap ? sinceWrap.querySelector("span") : null;
    if (sinceSpan && yr) sinceSpan.textContent = `${yr}年加入GitHub`;
    if (sinceWrap) sinceWrap.title = `加入于 ${formatLocalDateTime(data.createdAt)}`;
  }

  const updExact = formatLocalDateTime(data.updatedAt);
  const updatedEl = document.getElementById("activity-updated");
  if (updatedEl) updatedEl.textContent = updExact ? `更新于 ${updExact}` : "同步自 GitHub";

  applySnapshotProjects(data);

  renderHeatmap(data);
  renderTrendCurve(data);
  renderLanguages(data);
}

/* 活跃动态：热力图 + 趋势曲线 + 语言分布 */
/* 站点贡献日期统一按 UTC+8（东八区）聚合，避免 UTC 零点跨日错位 */
export function localDateKey(input) {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return "";
  const cst = new Date(d.getTime() + 8 * 60 * 60 * 1000);
  const pad = (n) => String(n).padStart(2, "0");
  return `${cst.getUTCFullYear()}-${pad(cst.getUTCMonth() + 1)}-${pad(cst.getUTCDate())}`;
}

export function renderHeatmap(data) {
  const weeks = Array.isArray(data.weeks) ? data.weeks : [];
  const svg = document.getElementById("heatmap-svg");
  const summaryEl = document.getElementById("heatmap-summary");
  if (!weeks.length) {
    if (summaryEl) summaryEl.textContent = "暂无贡献记录";
    return;
  }
  if (!svg) return;

  const flat = weeks.flat();
  const maxCount = Math.max(1, ...flat.map((d) => Number(d.count) || 0));
  const total = Number(data.totalContributions) || 0;
  const best = data.bestDay || { date: "", count: 0 };
  state.heatmapBaseTotal = total;
  state.heatmapBoost = 0;

  if (summaryEl) summaryEl.innerHTML = `近一年贡献 <strong>${total}</strong> 次`;
  const commitsEl = document.getElementById("hm-commits");
  const streakEl = document.getElementById("hm-streak");
  const bestEl = document.getElementById("hm-best");
  if (commitsEl) commitsEl.textContent = `${data.totalCommits ?? 0} 次`;
  if (streakEl) streakEl.textContent = `${data.currentStreak ?? 0} 天`;
  if (bestEl) bestEl.textContent = best.count > 0 ? `${best.count} 次 (${best.date.slice(5).replaceAll("-", ".")})` : "0 次";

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
      const text = `${target.dataset.date.replaceAll("-", ".")} · ${target.dataset.count} 次贡献`;
      hoverHint.textContent = text;
      showTooltip(text, e.clientX, e.clientY);
    } else if (activeCell) {
      showTooltip(`${activeCell.dataset.date.replaceAll("-", ".")} · ${activeCell.dataset.count} 次贡献`, e.clientX, e.clientY);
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
export function applyLiveTodayHeatmap(pushCount) {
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

export function buildSmoothPath(pts) {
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

export function renderTrendCurve(data) {
  const series = Array.isArray(data.recent30) ? data.recent30 : [];
  const svg = document.getElementById("curve-svg");
  if (!svg || !series.length) return;
  const summaryEl = document.getElementById("curve-summary");

  const total30 = series.reduce((s, d) => s + (Number(d.count) || 0), 0);
  const maxVal = Math.max(1, ...series.map((d) => Number(d.count) || 0));
  const niceMax = maxVal <= 4 ? 4 : Math.ceil(maxVal / 5) * 5;
  const activeDays = series.filter((d) => (Number(d.count) || 0) > 0).length;

  if (summaryEl) summaryEl.innerHTML = `近 30 天公开动态 <strong>${total30}</strong> 次 · 活跃 ${activeDays} 天`;

  const W = 540, H = 154;
  const padL = 32, padR = 14, padT = 22, padB = 26;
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
    return `<text x="${p.x.toFixed(1)}" y="${H - 6}" text-anchor="${anchor}" fill="var(--text-muted)" font-size="11" font-family="var(--font-sans)">${p.date.slice(5).replaceAll("-", ".")}</text>`;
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
    if (guide) {
      guide.setAttribute("x1", p.x.toFixed(1));
      guide.setAttribute("x2", p.x.toFixed(1));
      guide.setAttribute("visibility", "visible");
    }
    if (dot) {
      dot.setAttribute("cx", p.x.toFixed(1));
      dot.setAttribute("cy", p.y.toFixed(1));
      dot.setAttribute("visibility", "visible");
    }
    const text = `${p.date.replaceAll("-", ".")} · ${p.count} 次贡献`;
    if (hint) hint.textContent = text;
    showTooltip(text, e.clientX, e.clientY);
  };

  svg.onpointerleave = () => {
    if (guide) guide.setAttribute("visibility", "hidden");
    if (dot) dot.setAttribute("visibility", "hidden");
    if (hint) hint.textContent = "公开动态走势";
    hideTooltip();
  };
}

export function readableLangColor(name, hex) {
  const dark = getCurrentTheme() === "dark";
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

export function renderLanguages(data) {
  if (!data) return;
  const langs = Array.isArray(data.languages) ? data.languages : [];
  const bar = document.getElementById("lang-bar");
  const list = document.getElementById("lang-list");
  const pills = document.getElementById("activity-pills");

  if (langs.length) {
    if (bar) {
      bar.innerHTML = langs
        .map((l) => {
          const c = readableLangColor(l.name, l.color);
          return `<span class="lang-seg" style="width:${l.pct}%;background:${escapeHtml(c)};" title="${escapeHtml(l.name)} ${l.pct}%"></span>`;
        })
        .join("");
    }
    if (list) {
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
    }
  } else {
    if (bar) bar.innerHTML = "";
    if (list) list.innerHTML = `<span style="font-size:13px;color:var(--text-muted);">暂无公开语言统计</span>`;
  }

  if (pills) {
    const items = [`最长连续 <strong>${data.longestStreak ?? 0}</strong> 天`];
    if (Number(data.totalPRs) > 0) items.push(`合并请求 <strong>${data.totalPRs}</strong>`);
    if (Number(data.totalIssues) > 0) items.push(`议题 <strong>${data.totalIssues}</strong>`);
    pills.innerHTML = items.map((html) => `<span class="mini-pill">${html}</span>`).join("");
  }
}

/* 将 GitHub 公开事件规整成前端统一结构 */
export function normalizeGitHubEvent(ev) {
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
export function normalizeStoredEvent(ev) {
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

export function syncEventsListState() {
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

export function renderEvents(items) {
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

export async function fetchLiveEvents(signal) {
  if (liveApiBlocked) throw new Error("events api cached as limited");
  const headers = { Accept: "application/vnd.github+json" };
  const resp = await fetchWithTimeout(GITHUB_EVENTS_API, { headers, signal });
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
      const cr = await fetchWithTimeout(`https://api.github.com/repos/${repoFull}/commits/${head}`, { headers, signal });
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

export async function loadRecentEvents(force = false) {
  const listEl = document.getElementById("events-list");
  if (!listEl) return;
  const seq = ++eventsReqSeq;
  if (eventsAbort) eventsAbort.abort();
  const controller = new AbortController();
  const signal = controller.signal;
  eventsAbort = controller;
  if (force) liveApiBlocked = false;
  let cached = null;

  const isStale = () => seq !== eventsReqSeq || signal.aborted;

  try {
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

    if (!force) {
      if (!state.activity && activityPromise) {
        try {
          await activityPromise;
        } catch {
          // 快照加载失败时继续尝试缓存或实时接口
        }
      }
      if (isStale()) return;
      const fallbackRaw = state.activity && Array.isArray(state.activity.recentEvents) ? state.activity.recentEvents : [];
      const fallback = fallbackRaw.map(normalizeStoredEvent).filter(Boolean);
      if (fallback.length) {
        renderEvents(fallback);
      } else if (cached && Array.isArray(cached.items) && cached.items.length) {
        renderEvents(cached.items);
      }
      const backoffUntil = Number(safeStorageGet("sysyqy-gh-backoff-until") || 0);
      if (Number.isFinite(backoffUntil) && backoffUntil > Date.now()) {
        if (!fallback.length && (!cached || !cached.items || !cached.items.length)) renderEvents([]);
        return;
      }
    }

    try {
      const live = await fetchLiveEvents(signal);
      if (isStale()) return;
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
    } catch (err) {
      if (err && err.message === "rate-limited") {
        safeStorageSet("sysyqy-gh-backoff-until", String(Date.now() + 15 * 60 * 1000));
      }
      if (isStale() || isAbortError(err)) return;
      // 匿名访问 403/429 或网络失败：静默降级，不向界面暴露报错
    }
    if (isStale()) return;

    if (!state.activity && activityPromise) {
      try {
        await activityPromise;
      } catch {
        // 忽略，继续尝试缓存
      }
    }
    if (isStale()) return;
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
  } finally {
    if (eventsAbort === controller) eventsAbort = null;
  }
}

export function initEventsToggle() {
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

export function refreshEventTimes() {
  document.querySelectorAll(".event-time[data-time]").forEach((el) => {
    const text = relativeTime(el.dataset.time);
    if (text) el.textContent = text;
  });
}

export let activityPromise = null;
let activityController = null;

export function loadActivity(force = false) {
  const seq = ++activityReqSeq;
  if (activityController) activityController.abort();
  const controller = new AbortController();
  const signal = controller.signal;
  activityController = controller;
  activityPromise = (async () => {
    try {
      const dataUrl = force ? `data/activity.json?_t=${Date.now()}` : "data/activity.json";
      const resp = await fetchWithTimeout(dataUrl, { cache: force ? "no-store" : "default", signal });
      if (!resp.ok) throw new Error("activity load failed");
      const data = await resp.json();
      if (seq !== activityReqSeq || signal.aborted) return data;
      const prev = state.activity;
      const unchanged = !force && prev && data && prev.updatedAt === data.updatedAt && prev.totalContributions === data.totalContributions;
      if (!unchanged) renderActivity(data);
      return data;
    } catch (err) {
      if (seq === activityReqSeq && !signal.aborted && !isAbortError(err)) {
        const summary = document.getElementById("heatmap-summary");
        if (summary && !state.activity) summary.textContent = "数据同步中";
      }
      return null;
    } finally {
      if (activityController === controller) activityController = null;
    }
  })();
  return activityPromise;
}
