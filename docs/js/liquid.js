import { onAppEvent } from "./state.js";
import { showToast } from "./utils.js";

/* 通用液态玻璃分段控制器：点击直达 + 长按/拖滑放大预览 + 移出回弹
   位置在布局变化时缓存，滚动驱动的高亮切换只写 transform，不读布局 */
const liquidControllerMap = new WeakMap();
let activeLiquidPress = null;

export function createLiquidHighlighter(container, pill, itemSelector) {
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
    glideRaf: 0,
    settleTimer: null,
    suppressTimer: null,
    metricRaf: 0,
    itemMetrics: new Map(),
    pressApi: null,
    api: null,
    update: null
  };

  const refreshMetrics = () => {
    state.itemMetrics.clear();
    const items = state.container.querySelectorAll(state.itemSelector);
    items.forEach((item) => {
      state.itemMetrics.set(item, {
        x: item.offsetLeft,
        y: item.offsetTop,
        w: item.offsetWidth,
        h: item.offsetHeight
      });
    });
  };

  const scheduleMetricsRefresh = () => {
    if (state.metricRaf) return;
    state.metricRaf = requestAnimationFrame(() => {
      state.metricRaf = 0;
      if (!state.press) refreshMetrics();
    });
  };

  const measure = (target) => {
    let metric = state.itemMetrics.get(target);
    if (!metric) {
      metric = {
        x: target.offsetLeft,
        y: target.offsetTop,
        w: target.offsetWidth,
        h: target.offsetHeight
      };
      state.itemMetrics.set(target, metric);
    }
    return metric;
  };

  const clearLensTarget = () => {
    if (state.previewTarget) {
      state.previewTarget.classList.remove("is-lens-target");
      state.previewTarget = null;
    }
    state.container.querySelectorAll(".is-lens-target").forEach((el) => el.classList.remove("is-lens-target"));
  };

  const setLensTarget = (target) => {
    if (state.previewTarget === target) return;
    clearLensTarget();
    if (target) {
      state.previewTarget = target;
      target.classList.add("is-lens-target");
    }
  };

  // 尺寸变化只在落位瞬间写一次 width/height，视觉形变全部交给 transform 过渡，避免逐帧布局
  const setPillGeometry = (target, sx = 1, sy = 1, morph = false) => {
    const p = state.pill;
    if (!p || !target) return false;
    const m = measure(target);
    if (m.w <= 0 || m.h <= 0) return false;
    if (morph && p.classList.contains("ready") && state.hasMoved) {
      const pRect = p.getBoundingClientRect();
      const cRect = state.container.getBoundingClientRect();
      if (pRect.width > 0.5 && pRect.height > 0.5 && cRect.width > 0) {
        const curCx = pRect.left - cRect.left + pRect.width / 2;
        const curCy = pRect.top - cRect.top + pRect.height / 2;
        const invX = Math.max(0.2, Math.min(5, pRect.width / m.w));
        const invY = Math.max(0.2, Math.min(5, pRect.height / m.h));
        p.style.transition = "none";
        p.style.width = `${m.w}px`;
        p.style.height = `${m.h}px`;
        p.style.transform = `translate3d(${curCx - m.w / 2}px, ${curCy - m.h / 2}px, 0) scale(${invX}, ${invY})`;
        // 先把起点姿态提交到计算样式，再恢复 CSS 过渡并滑向目标姿态
        void p.offsetWidth;
        p.style.transition = "";
        p.style.transform = `translate3d(${m.x}px, ${m.y}px, 0) scale(${sx}, ${sy})`;
        p.classList.add("ready");
        state.hasMoved = true;
        return true;
      }
    }
    p.style.width = `${m.w}px`;
    p.style.height = `${m.h}px`;
    p.style.transform = `translate3d(${m.x}px, ${m.y}px, 0) scale(${sx}, ${sy})`;
    p.classList.add("ready");
    state.hasMoved = true;
    return true;
  };

  const move = (target, instant = false) => {
    if (!target || !target.isConnected) return;
    if (state.press) cancelPress(false);
    clearLensTarget();
    const p = state.pill;
    if (!p) return;
    p.classList.remove("is-pressing");
    const m = measure(target);
    if (m.w <= 0 || m.h <= 0) return;
    state.activeTarget = target;
    if (instant || !state.hasMoved) {
      clearTimeout(state.settleTimer);
      cancelAnimationFrame(state.glideRaf);
      state.glideRaf = 0;
      p.classList.remove("is-settling", "gliding");
      p.style.transition = "none";
      setPillGeometry(target, 1, 1);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (state.pill === p && !state.press) p.style.transition = "";
        });
      });
      return;
    }
    if (p.classList.contains("is-settling")) {
      p.classList.remove("is-settling");
      clearTimeout(state.settleTimer);
    }
    p.classList.remove("gliding");
    cancelAnimationFrame(state.glideRaf);
    state.glideRaf = requestAnimationFrame(() => {
      state.glideRaf = 0;
      if (state.pill === p && !state.press) p.classList.add("gliding");
    });
    clearTimeout(state.glideTimer);
    state.glideTimer = setTimeout(() => {
      if (state.pill) state.pill.classList.remove("gliding");
    }, 360);
    setPillGeometry(target, 1, 1, true);
  };

  const refresh = (instant = false) => {
    if (state.press || !state.pill) return;
    refreshMetrics();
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
    }, 420);
  };

  const findItemAt = (clientX, clientY, press) => {
    const rect = press && press.rect ? press.rect : state.container.getBoundingClientRect();
    if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) return null;
    const scrollLeft = press ? press.scrollLeft : state.container.scrollLeft;
    const scrollTop = press ? press.scrollTop : state.container.scrollTop;
    const localX = clientX - rect.left + scrollLeft;
    const localY = clientY - rect.top + scrollTop;
    let nearest = null;
    let best = Infinity;
    state.itemMetrics.forEach((m, item) => {
      if (!item.isConnected || m.w <= 0 || m.h <= 0) return;
      if (localX >= m.x && localX <= m.x + m.w && localY >= m.y && localY <= m.y + m.h) {
        nearest = item;
        best = 0;
        return;
      }
      if (best === 0) return;
      const dx = localX < m.x ? m.x - localX : (localX > m.x + m.w ? localX - (m.x + m.w) : 0);
      const dy = localY < m.y ? m.y - localY : (localY > m.y + m.h ? localY - (m.y + m.h) : 0);
      const dist = dx + dy;
      if (dist < best) {
        best = dist;
        nearest = item;
      }
    });
    return nearest;
  };

  const releaseCapture = (press) => {
    if (!press || !press.captureEl || typeof press.captureEl.releasePointerCapture !== "function") return;
    try {
      if (press.captureEl.hasPointerCapture && press.captureEl.hasPointerCapture(press.id)) {
        press.captureEl.releasePointerCapture(press.id);
      }
    } catch {
      // 指针已经失效时忽略释放异常
    }
  };

  const cancelPress = (blockClick = true) => {
    const press = state.press;
    if (!press) return;
    state.press = null;
    if (activeLiquidPress === state.pressApi) activeLiquidPress = null;
    releaseCapture(press);
    clearLensTarget();
    finishSettle();
    if (blockClick) blockClickOnce();
    const base = press.base && press.base.isConnected
      ? press.base
      : state.container.querySelector(`${state.itemSelector}.active`);
    if (base) setPillGeometry(base, 1, 1, true);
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
      const target = findItemAt(ev.clientX, ev.clientY, press);
      if (!target) return;
      if (target !== press.target) {
        press.target = target;
        setLensTarget(target);
        setPillGeometry(target, 1.08, 1.15, true);
      }
    },
    up(ev) {
      const press = state.press;
      if (!press || ev.pointerId !== press.id) return;
      state.press = null;
      if (activeLiquidPress === state.pressApi) activeLiquidPress = null;
      releaseCapture(press);
      clearLensTarget();
      finishSettle();
      const target = findItemAt(ev.clientX, ev.clientY, press);
      if (!target) {
        blockClickOnce();
        const base = press.base && press.base.isConnected
          ? press.base
          : state.container.querySelector(`${state.itemSelector}.active`);
        if (base) setPillGeometry(base, 1, 1, true);
        return;
      }
      setPillGeometry(target, 1, 1, true);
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
    cancelAnimationFrame(state.glideRaf);
    state.glideRaf = 0;
    clearLensTarget();
    if (state.pill) {
      state.pill.classList.remove("is-pressing", "is-settling", "gliding");
      state.pill.style.transition = "";
    }
    state.pill = nextPill;
    state.itemSelector = nextSelector || state.itemSelector;
    state.hasMoved = false;
    state.activeTarget = null;
    state.press = null;
    state.suppressClick = false;
    if (nextPill) nextPill.classList.remove("is-pressing", "is-settling", "gliding");
    refreshMetrics();
  };

  state.api = { move, refresh, cancel: () => pressApi.cancel() };

  const onPointerDown = (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const target = e.target && e.target.closest ? e.target.closest(state.itemSelector) : null;
    if (!target || !state.container.contains(target)) return;
    if (activeLiquidPress && activeLiquidPress !== state.pressApi) activeLiquidPress.cancel();
    if (state.press) cancelPress();
    refreshMetrics();
    const rect = state.container.getBoundingClientRect();
    const active = state.container.querySelector(`${state.itemSelector}.active`);
    const base = active || state.activeTarget || target;
    let captureEl = null;
    try {
      if (typeof target.setPointerCapture === "function") {
        target.setPointerCapture(e.pointerId);
        captureEl = target;
      }
    } catch {
      captureEl = null;
    }
    state.press = {
      id: e.pointerId,
      pointerType: e.pointerType || "mouse",
      source: target,
      target,
      base,
      captureEl,
      startX: e.clientX,
      startY: e.clientY,
      rect,
      scrollLeft: state.container.scrollLeft,
      scrollTop: state.container.scrollTop,
      moved: false
    };
    state.activeTarget = base;
    clearTimeout(state.suppressTimer);
    state.suppressClick = false;
    clearTimeout(state.settleTimer);
    clearTimeout(state.glideTimer);
    if (state.pill) {
      state.pill.classList.remove("is-settling", "gliding");
      state.pill.classList.add("is-pressing");
    }
    setLensTarget(target);
    setPillGeometry(target, 1.08, 1.15, true);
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
  state.container.addEventListener("lostpointercapture", (e) => {
    const press = state.press;
    if (!press || press.id !== e.pointerId) return;
    cancelPress();
  });
  state.container.addEventListener("contextmenu", (e) => {
    if (state.press) e.preventDefault();
  });
  state.container.addEventListener("dragstart", (e) => {
    e.preventDefault();
  });
  state.container.classList.add("liquid-seg");

  liquidControllerMap.set(container, state);
  refreshMetrics();
  onAppEvent("layout:changed", scheduleMetricsRefresh);
  if (typeof ResizeObserver !== "undefined") {
    const resizeObserver = new ResizeObserver(scheduleMetricsRefresh);
    resizeObserver.observe(container);
    state.resizeObserver = resizeObserver;
  }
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