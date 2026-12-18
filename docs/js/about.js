import { escapeHtml, prefersReducedMotion, trimEndPeriod } from "./utils.js";
import { DEFAULT_CONTENT, emitAppEvent, state } from "./state.js";
import { createLiquidHighlighter } from "./liquid.js";
import { focusProjectCard, selectProjectCategory } from "./social-projects.js";
export const ABOUT_ICONS = {
  camera: '<path d="M4 8.5A2.5 2.5 0 016.5 6h1.6l1.2-2h5.4l1.2 2h1.6A2.5 2.5 0 0120 8.5v9A2.5 2.5 0 0117.5 20h-11A2.5 2.5 0 014 17.5v-9z"/><circle cx="12" cy="13" r="3.4"/>',
  terminal: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M8 10l3 2.5L8 15M13 15h3"/>',
  cube: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 016.5 3H12v18H6.5A2.5 2.5 0 014 18.5v-13z"/><path d="M20 5.5A2.5 2.5 0 0017.5 3H12v18h5.5a2.5 2.5 0 002.5-2.5v-13z"/>',
  code: '<path d="M8 7L3 12l5 5M16 7l5 5-5 5M13.5 4.5l-3 15"/>',
  spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z"/>',
  heart: '<path d="M12 20.5s-7-4.5-9-9.2C1.6 7.8 4 4.5 7.4 4.5c2 0 3.5 1.1 4.6 2.6 1.1-1.5 2.6-2.6 4.6-2.6 3.4 0 5.8 3.3 4.4 6.8-2 4.7-9 9.2-9 9.2z"/>'
};

export const SKILL_ICONS = {
  python: '<path d="M8 7a4 4 0 014-4h2a3 3 0 013 3v4H9a3 3 0 00-3 3v2"/><path d="M16 17a4 4 0 01-4 4h-2a3 3 0 01-3-3v-4h8a3 3 0 003-3V9"/>',
  powershell: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M8 10l3 2.5L8 15M13 15h3"/>',
  shell: '<path d="M5 7l5 5-5 5M12 17h7"/>',
  web: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 9h18M9 21V9"/>',
  js: '<path d="M8 7L3 12l5 5M16 7l5 5-5 5M13.5 4.5l-3 15"/>',
  git: '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="12" cy="18" r="2.5"/><path d="M6 8.5v2.5c0 2 2 3 6 3s6-1 6-3V8.5M12 14v1.5"/>',
};

/* 关于我：3 张等宽切换卡 + 固定高度详情面板 */
export const ABOUT_ARROW = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8"/></svg>';
export const ABOUT_DOWN_ARROW = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M7 14l5 5 5-5"/></svg>';
export let aboutTabHighlighter = null;
export let skillHighlighter = null;

export function getAboutItems() {
  const c = state.content || DEFAULT_CONTENT;
  return Array.isArray(c.about) && c.about.length > 0 ? c.about : DEFAULT_CONTENT.about;
}

export function getSkills() {
  const c = state.content || DEFAULT_CONTENT;
  return Array.isArray(c.skills) && c.skills.length > 0 ? c.skills : DEFAULT_CONTENT.skills;
}


export function ensureActiveAbout(items) {
  if (!items.some((item) => item && item.id === state.activeAboutId)) {
    state.activeAboutId = items[0] ? items[0].id : null;
  }
}

export function ensureActiveSkill(skills) {
  if (!skills.some((item) => item && item.id === state.activeSkillId)) {
    state.activeSkillId = skills[0] ? skills[0].id : null;
  }
}

export function aboutLinkHtml(link) {
  if (!link || !link.label) return "";
  const cleanLabel = String(link.label).replace(/[↓↘→↗]+$/g, "").trim();
  if (link.category || link.action === "project-category") {
    const category = link.category || "教程笔记";
    const target = link.href || "#projects";
    return `<div class="about-panel-foot"><button type="button" class="about-link about-link-btn" data-project-category="${escapeHtml(category)}" data-project-target="${escapeHtml(target)}"><span>${escapeHtml(cleanLabel)}</span>${ABOUT_DOWN_ARROW}</button></div>`;
  }
  if (!link.href) return "";
  return `<div class="about-panel-foot"><a class="about-link" href="${escapeHtml(link.href)}"><span>${escapeHtml(cleanLabel)}</span>${ABOUT_ARROW}</a></div>`;
}

export function aboutRecordsHtml(item) {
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

export function aboutPanelHtml(item, index) {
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
          <div class="skill-related" id="skill-related" aria-label="关联开源项目"></div>
        </div>
      </div>
      ${aboutLinkHtml(item.link || { label: "查看开源项目", href: "#projects" })}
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

export function updateAboutPanel(animate = true) {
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

  view.classList.remove("is-leaving", "is-entering");
  view.dataset.aboutId = item.id || "";
  view.innerHTML = aboutPanelHtml(item, index);
  if (item.id === "tools") {
    const skills = getSkills();
    ensureActiveSkill(skills);
    renderSkills(skills);
    renderSkillDetail(skills, false);
  }
  if (animate && !prefersReducedMotion()) {
    view.classList.add("is-entering");
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (view.isConnected) view.classList.remove("is-entering");
      });
    });
  }
}

export function selectAboutTab(target, { focus = false, animate = true } = {}) {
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
  const view = document.getElementById("about-panel-view");
  if (changed || !view || view.dataset.aboutId !== item.id) {
    updateAboutPanel(animate && changed);
    if (view) view.dataset.aboutId = item.id || "";
  }
}

export function renderAbout() {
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

  if (wrap.dataset.projectJumpBound !== "1") {
    wrap.dataset.projectJumpBound = "1";
    wrap.addEventListener("click", (e) => {
      const btn = e.target && e.target.closest ? e.target.closest("[data-project-category]") : null;
      if (!btn) return;
      e.preventDefault();
      const category = btn.dataset.projectCategory || "教程笔记";
      const targetSel = btn.dataset.projectTarget || "#projects";
      selectProjectCategory(category);
      const target = document.querySelector(targetSel);
      if (target) {
        target.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
      }
    });
  }
  updateAboutPanel(false);
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (aboutTabHighlighter) aboutTabHighlighter.refresh(true);
  }));
  emitAppEvent("reveals:refresh");
}

export function selectSkill(skillId) {
  const list = getSkills();
  const target = list.find((skill) => skill.id === skillId);
  if (!target) return;
  state.activeSkillId = target.id;
  const wrap = document.getElementById("skill-tiles");
  let activeBtn = null;
  if (wrap) {
    wrap.querySelectorAll(".skill-tile").forEach((btn) => {
      const on = btn.dataset.skillId === target.id;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      if (on) activeBtn = btn;
    });
  }
  if (skillHighlighter && activeBtn) skillHighlighter.move(activeBtn, false);
  renderSkillDetail(list, false);
}

export function renderSkills(skills) {
  const list = skills || getSkills();
  const wrap = document.getElementById("skill-tiles");
  if (!wrap) return;
  ensureActiveSkill(list);
  const sig = JSON.stringify(list.map((s) => [s.id, s.name]));
  if (state.renderSigs.skills !== sig || !wrap.querySelector(".skill-tile")) {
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
  const buttons = Array.from(wrap.querySelectorAll(".skill-tile"));
  buttons.forEach((btn) => {
    const on = btn.dataset.skillId === state.activeSkillId;
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    if (btn.dataset.skillBound === "1") return;
    btn.dataset.skillBound = "1";
    btn.addEventListener("click", () => selectSkill(btn.dataset.skillId));
  });
  const activeBtn = buttons.find((btn) => btn.dataset.skillId === state.activeSkillId) || buttons[0];
  if (skillHighlighter && activeBtn) skillHighlighter.move(activeBtn, true);
  if (wrap.dataset.skillKeysBound !== "1") {
    wrap.dataset.skillKeysBound = "1";
    wrap.addEventListener("keydown", (e) => {
      if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(e.key)) return;
      const btn = e.target && e.target.closest ? e.target.closest(".skill-tile") : null;
      if (!btn) return;
      const all = Array.from(wrap.querySelectorAll(".skill-tile"));
      const current = all.indexOf(btn);
      if (current < 0) return;
      e.preventDefault();
      let next = current;
      if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = (current - 1 + all.length) % all.length;
      else if (e.key === "ArrowRight" || e.key === "ArrowDown") next = (current + 1) % all.length;
      else if (e.key === "Home") next = 0;
      else if (e.key === "End") next = all.length - 1;
      const target = all[next];
      if (!target) return;
      target.focus();
      target.click();
    });
  }
}

export function renderSkillDetail(skills, animate = false) {
  const list = skills || getSkills();
  const s = list.find((x) => x.id === state.activeSkillId) || list[0];
  if (!s) return;
  const body = document.getElementById("skill-detail-body");
  const catEl = document.getElementById("skill-detail-cat");
  const nameEl = document.getElementById("skill-detail-name");
  const descEl = document.getElementById("skill-detail-desc");
  const chipsEl = document.getElementById("skill-detail-chips");
  const relatedEl = document.getElementById("skill-related");
  if (!body || !catEl || !nameEl || !descEl || !chipsEl) return;

  body.classList.remove("is-leaving", "is-entering");
  catEl.textContent = s.cat || "";
  nameEl.textContent = s.name || "";
  descEl.textContent = s.desc || "";
  chipsEl.innerHTML = (s.chips || [])
    .map((c) => `<span class="chip">${escapeHtml(c)}</span>`)
    .join("");
  if (relatedEl) {
    const related = Array.isArray(s.related) ? s.related.filter((r) => r && r.repo) : [];
    relatedEl.innerHTML = related.map((r) => `
      <button type="button" class="skill-related-pill" data-repo="${escapeHtml(r.repo)}" title="在下方开源项目里定位 ${escapeHtml(r.repo)}">
        <span>${escapeHtml(r.label || r.repo)}</span>
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6"/></svg>
      </button>
    `).join("");
    if (relatedEl.dataset.bound !== "1") {
      relatedEl.dataset.bound = "1";
      relatedEl.addEventListener("click", (e) => {
        const pill = e.target && e.target.closest ? e.target.closest(".skill-related-pill") : null;
        if (!pill) return;
        focusProjectCard(pill.dataset.repo || "");
      });
    }
  }
  if (animate && !prefersReducedMotion()) {
    body.classList.add("is-entering");
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (body.isConnected) body.classList.remove("is-entering");
      });
    });
  }
}

export function refreshAboutHighlighters(instant = false) {
  if (aboutTabHighlighter) aboutTabHighlighter.refresh(instant);
  if (skillHighlighter) skillHighlighter.refresh(instant);
}
