/* 站点本地缓存：带版本号资源与媒体缓存优先，无版本静态资产与常规数据走秒开后静默更新（stale-while-revalidate），导航 450ms 超时兜底 */
const SW_VERSION = "20261227c";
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

const NETWORK_FIRST_TIMEOUT = 450;

/* 有缓存时 0ms 直接返回，后台静默 fetch 更新缓存；无缓存时直连网络并写入 */
async function staleWhileRevalidate(request, cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const networkPromise = fetch(request).then((response) => {
    if (response && response.ok) {
      return cache
        .put(request, response.clone())
        .then(() => trimCache(cacheName, maxEntries))
        .then(() => response);
    }
    return response;
  }).catch(() => null);
  if (cached) {
    networkPromise.catch(() => {});
    return cached;
  }
  const fresh = await networkPromise;
  if (fresh) return fresh;
  return fetch(request);
}

/* 页面：有缓存时最多等网络 450ms，超时先给缓存并后台继续更新 */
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

/* 数据文件：每次向服务器要最新版本（no-cache 跳过 HTTP 缓存），成功就写回缓存；
   网络失败时回退到上次的缓存，保证离线也能画出来 */
async function networkFirstData(request) {
  const cache = await caches.open(SHELL_CACHE);
  const cached = await cache.match(request);
  try {
    const response = await fetch(request, { cache: "no-cache" });
    if (response && response.ok) {
      await cache.put(request, response.clone());
      await trimCache(SHELL_CACHE, MAX_SHELL);
    }
    return response;
  } catch (err) {
    if (cached) return cached;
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
  const isData = (path.includes("/data/") && /\.json$/i.test(path)) || path.endsWith("/content.json");
  if (isData) {
    if (url.searchParams.has("_t")) {
      event.respondWith(networkFirstData(request));
    } else {
      event.respondWith(staleWhileRevalidate(request, SHELL_CACHE, MAX_SHELL));
    }
    return;
  }
  const isVersionedAsset = url.searchParams.has("v") && (
    /\.(?:css|js|mjs)$/i.test(path) ||
    path.includes("/assets/previews/") ||
    path.includes("/avatars/")
  );
  if (isVersionedAsset) {
    event.respondWith(cacheFirst(request, SHELL_CACHE, MAX_SHELL));
    return;
  }
  const isDocument = request.mode === "navigate" || path.endsWith("/") || /\.html?$/i.test(path);
  const isTextAsset = /\.(?:css|js|mjs|json|webmanifest)$/i.test(path);
  const isPreviewOrAvatar = path.includes("/assets/previews/") || path.includes("/avatars/");
  if (isDocument) {
    event.respondWith(networkFirst(request));
    return;
  }
  if (isTextAsset || isPreviewOrAvatar) {
    event.respondWith(staleWhileRevalidate(request, SHELL_CACHE, MAX_SHELL));
  }
});
