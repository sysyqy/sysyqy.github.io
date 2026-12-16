import { openGalleryFromTimeline } from "./album.js";
import { state } from "./state.js";
import { escapeHtml } from "./utils.js";

/* 来时路：按 content.json 的 timeline 节点渲染手动里程碑与年度照片节点 */
const FALLBACK_NODES = [
  { date: "2008.08.12", title: "起点", text: "" },
  { date: "2023", title: "加入 GitHub", text: "开始写下第一批顺手小工具。" }
];

function formatMonth(takenAt) {
  const value = String(takenAt || "");
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return value || "拍摄时间未记录";
  return `${m[1]}.${m[2]}.${m[3]}`;
}

function renderPhotoCard(photo) {
  const src = photo && photo.src ? String(photo.src) : "";
  const thumb = photo && (photo.thumb || photo.src) ? String(photo.thumb || photo.src) : "";
  if (!src || !thumb) return "";
  const taken = formatMonth(photo.takenAt);
  const location = photo.location ? String(photo.location) : "";
  const meta = location ? `${taken} · ${location}` : taken;
  const title = (photo && photo.title) || meta;
  return `<button type="button" class="timeline-photo" data-timeline-src="${escapeHtml(src)}" aria-label="在相册中查看 ${escapeHtml(meta)} 的照片" title="${escapeHtml(title)}">
    <span class="timeline-photo-media">
      <img src="${escapeHtml(thumb)}" alt="" loading="lazy" decoding="async" draggable="false" />
    </span>
    <span class="timeline-photo-meta">${escapeHtml(meta)}</span>
  </button>`;
}

function renderNode(node, index) {
  const date = escapeHtml(String(node && node.date ? node.date : ""));
  const title = escapeHtml(String(node && node.title ? node.title : ""));
  const text = String(node && node.text ? node.text : "").trim();
  const autoYear = Number.isInteger(node && node.autoYear) ? node.autoYear : null;
  const photos = Array.isArray(node && node.photos) ? node.photos.filter(Boolean) : [];
  const isYear = autoYear !== null || photos.length > 0;
  const count = Number.isInteger(node && node.count) ? node.count : photos.length;
  const delay = Math.min(index, 9) * 55;
  if (isYear) {
    const photosHtml = photos.length
      ? `<div class="timeline-photos">${photos.map(renderPhotoCard).join("")}</div>`
      : `<p class="timeline-empty">这一年暂时没有可展示的精选照片。</p>`;
    const countChip = count > 0 ? `<span class="timeline-count num">${count} 张</span>` : "";
    const titleHtml = title && title !== date ? `<h3 class="timeline-card-title">${title}</h3>` : "";
    return `<article class="timeline-item timeline-item-year${index % 2 === 1 ? " is-right" : ""}" role="listitem" data-timeline-kind="year" data-timeline-year="${escapeHtml(String(autoYear ?? ""))}" style="--timeline-delay:${delay}ms;">
      <span class="timeline-dot" aria-hidden="true"></span>
      <div class="timeline-card timeline-card-year">
        <header class="timeline-card-head">
          <span class="timeline-year-chip num">${date}</span>
          ${titleHtml}
          ${countChip}
        </header>
        ${text ? `<p class="timeline-text">${escapeHtml(text)}</p>` : ""}
        ${photosHtml}
      </div>
    </article>`;
  }
  return `<article class="timeline-item timeline-item-text${index % 2 === 1 ? " is-right" : ""}" role="listitem" data-timeline-kind="milestone" style="--timeline-delay:${delay}ms;">
    <span class="timeline-dot" aria-hidden="true"></span>
    <div class="timeline-card timeline-card-text">
      <header class="timeline-card-head">
        <span class="timeline-year-chip num">${date}</span>
        <h3 class="timeline-card-title">${title}</h3>
      </header>
      ${text ? `<p class="timeline-text">${escapeHtml(text)}</p>` : ""}
    </div>
  </article>`;
}

export function renderTimeline() {
  const track = document.getElementById("timeline-track");
  if (!track) return;
  const timeline = state.content && state.content.timeline;
  const rawNodes = timeline && Array.isArray(timeline.nodes) ? timeline.nodes : null;
  const nodes = rawNodes && rawNodes.length ? rawNodes : FALLBACK_NODES;
  track.innerHTML = nodes.map(renderNode).filter(Boolean).join("");
}

export function initTimeline() {
  const track = document.getElementById("timeline-track");
  if (!track) return;
  renderTimeline();
  track.addEventListener("click", (e) => {
    const btn = e.target && e.target.closest ? e.target.closest(".timeline-photo") : null;
    if (!btn) return;
    const src = btn.dataset.timelineSrc || "";
    if (!src) return;
    openGalleryFromTimeline(src);
  });
}