/* 站点本地缓存：页面与代码网络优先（更新不卡），数据文件先给缓存再后台更新（书架不等网络），缩略图与字体缓存优先（二次打开毫秒直出） */
const SW_VERSION = "20261220c";
const SHELL_CACHE = `sysyqy-shell-${SW_VERSION}`;
const THUMB_CACHE = "sysyqy-thumbs-v1";
const FONT_CACHE = "sysyqy-fonts-v1";
const PHOTO_CACHE = "sysyqy-photos-v1";
const CACHE_WHITELIST = new Set([SHELL_CACHE, THUMB_CACHE, FONT_CACHE, PHOTO_CACHE]);
const MAX_SHELL = 120;
const MAX_THUMBS = 320;
const MAX_FONTS = 24;
const MAX_PHOTOS = 64;

async function trimCache(cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length <= maxEntries) return;
  const removeCount = keys.length - maxEntries;
  for (let i = 0; i < removeCount; i += 1) {
    await cache.delete(keys[i]);
  }
}

async function cacheFirst(request, cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response && response.ok) {
    await cache.put(request, response.clone());
    await trimCache(cacheName, maxEntries);
  }
  return response;
}

const NETWORK_FIRST_TIMEOUT = 1500;

/* 页面：有缓存时最多等网络 1.5 秒，超时先给缓存并后台继续更新；
   代码与样式：必须等网络新版本，失败才回退缓存，避免新旧 HTML/JS 混用造成偶发交互异常。 */
async function networkFirst(request) {
  const cache = await caches.open(SHELL_CACHE);
  const cachedPromise = cache.match(request);
  const networkPromise = fetch(request).then((response) => {
    if (response && response.ok) {
      return cache
        .put(request, response.clone())
        .then(() => trimCache(SHELL_CACHE, MAX_SHELL))
        .then(() => response);
    }
    return response;
  });
  const cached = await cachedPromise;
  if (cached) {
    networkPromise.catch(() => {});
    if (request.mode === "navigate") {
      const timeout = new Promise((resolve) => setTimeout(() => resolve(null), NETWORK_FIRST_TIMEOUT));
      const fresh = await Promise.race([networkPromise.catch(() => null), timeout]);
      return fresh || cached;
    }
    try {
      return await networkPromise;
    } catch (err) {
      return cached;
    }
  }
  try {
    return await networkPromise;
  } catch (err) {
    if (request.mode === "navigate") {
      const fallback = (await cache.match("./index.html")) || (await cache.match("./"));
      if (fallback) return fallback;
    }
    throw err;
  }
}

/* 数据文件：有缓存先交缓存，页面立刻能画出来，网络回来的新版本顺手写回缓存 */
async function staleWhileRevalidate(request) {
  const cache = await caches.open(SHELL_CACHE);
  const cached = await cache.match(request);
  const refresh = fetch(request).then((response) => {
    if (!response || !response.ok) return response;
    return cache
      .put(request, response.clone())
      .then(() => trimCache(SHELL_CACHE, MAX_SHELL))
      .then(() => response);
  });
  if (cached) {
    refresh.catch(() => {});
    return cached;
  }
  try {
    return await refresh;
  } catch (err) {
    const fallback = await cache.match(request);
    if (fallback) return fallback;
    throw err;
  }
}

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((names) => Promise.all(
      names.map((name) => (CACHE_WHITELIST.has(name) ? null : caches.delete(name)))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const path = url.pathname;

  if (path.includes("/photos/thumbs/")) {
    event.respondWith(cacheFirst(request, THUMB_CACHE, MAX_THUMBS));
    return;
  }
  if (path.includes("/fonts/") && /\.(?:woff2?|ttf|otf)$/i.test(path)) {
    event.respondWith(cacheFirst(request, FONT_CACHE, MAX_FONTS));
    return;
  }
  if (path.includes("/photos/") && /\.(?:webp|jpe?g|png|avif)$/i.test(path)) {
    event.respondWith(cacheFirst(request, PHOTO_CACHE, MAX_PHOTOS));
    return;
  }
  const isData = path.includes("/data/") && /\.json$/i.test(path);
  if (isData) {
    event.respondWith(staleWhileRevalidate(request));
    return;
  }
  const isDocument = request.mode === "navigate" || path.endsWith("/") || /\.html?$/i.test(path);
  const isTextAsset = /\.(?:css|js|mjs|json|webmanifest)$/i.test(path);
  if (isDocument || isTextAsset) {
    event.respondWith(networkFirst(request));
  }
});
