/* PWA — Vite /assets/* 는 SW 밖으로 빼야 배포가 즉시 반영됨 (구 SW가 예전 번들 캐시 방지) */
/* npm run build 후 scripts/stamp-sw-cache.mjs 가 dist/sw.js 에서 고유 버전으로 치환 */
const CACHE_VERSION = "v1.0.9-dev";
const CACHE_STATIC = `static-${CACHE_VERSION}`;
const CACHE_API = `api-${CACHE_VERSION}`;
const CACHE_IMG = `img-${CACHE_VERSION}`;

const STATIC_ASSETS = [
  "/",
  "/manifest.json",
];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_STATIC).then((cache) => cache.addAll(STATIC_ASSETS)).catch(() => {})
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((k) => ![CACHE_STATIC, CACHE_API, CACHE_IMG].includes(k))
        .map((k) => caches.delete(k))
    );
    await self.clients.claim();
  })());
});

async function cacheFirst(request) {
  const cache = await caches.open(CACHE_STATIC);
  const cached = await cache.match(request);
  if (cached) return cached;
  const fresh = await fetch(request);
  cache.put(request, fresh.clone());
  return fresh;
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE_API);
  try {
    const fresh = await fetch(request);
    if (request.method === "GET" && fresh && fresh.ok) {
      cache.put(request, fresh.clone());
    }
    return fresh;
  } catch (e) {
    const cached = await cache.match(request);
    if (cached) return cached;
    throw e;
  }
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE_IMG);
  const cached = await cache.match(request);

  const fetchPromise = fetch(request)
    .then((fresh) => {
      if (fresh && fresh.ok) cache.put(request, fresh.clone());
      return fresh;
    })
    .catch(() => null);

  return cached || fetchPromise || Response.error();
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);

  if (url.origin !== self.location.origin) return;

  // 해시 번들·앱 셸·SW 자체는 캐시/가로채기 금지 (루트·/mobile/ 서브경로 모두)
  const p = url.pathname;
  const isHashedOrShell =
    p.includes("/assets/") ||
    /\/index\.html$/i.test(p) ||
    /\/sw\.js$/i.test(p);
  if (isHashedOrShell) {
    event.respondWith(fetch(req));
    return;
  }

  if (req.mode === "navigate") {
    event.respondWith(fetch(req));
    return;
  }

  if (/\.(js|css|woff2|woff|ttf|ico)$/.test(url.pathname)) {
    event.respondWith(networkFirst(req));
    return;
  }

  if (/\.(png|jpg|jpeg|webp|gif|svg)$/.test(url.pathname)) {
    // 배너·업로드 이미지는 SWR 이면 구 PNG 가 화면에 오래 남음(관리자 교체 후에도 폰만 옛 이미지)
    if (url.pathname.startsWith("/banners/") || url.pathname.startsWith("/uploads/")) {
      event.respondWith(networkFirst(req));
      return;
    }
    event.respondWith(staleWhileRevalidate(req));
    return;
  }

  if (req.method === "GET" && (url.pathname.startsWith("/api") || url.pathname.includes("/api/"))) {
    // 광고 API는 SW Cache API에 넣지 않음 — 빈 banners·구버전이 networkFirst 캐시에 남아
    // PC에서 저장 후에도 모바일 웹에 광고가 안 나오는 문제 방지
    if (
      url.pathname.startsWith("/api/mobile-banners") ||
      url.pathname.startsWith("/api/mobile-page-banners") ||
      url.pathname.startsWith("/api/guin") ||
      url.pathname.startsWith("/api/gujik") ||
      url.pathname.startsWith("/api/daily") ||
      url.pathname.startsWith("/api/alba") ||
      // 심부름 목록·상세 — SW networkFirst 캐시가 슬림/빈 본문을 붙잡으면
      // 앱(WebView·미등록 SW)과 웹의 의뢰내용·제시금액 UI가 어긋남
      url.pathname.startsWith("/api/errand")
    ) {
      event.respondWith(fetch(req));
      return;
    }
    event.respondWith(networkFirst(req));
    return;
  }
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

/** 푸시 탭 시 앱으로 포커스 + 대상 화면 이동(클라이언트가 `ILKKUN_OPEN_VIEW` 처리) */
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = (event.notification.data && typeof event.notification.data === "object")
    ? event.notification.data
    : {};
  const target = data.target || "notice";
  const roomKey = data.roomKey ? String(data.roomKey) : "";
  const channel = data.channel ? String(data.channel) : "";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      if (clientList.length > 0) {
        const c = clientList[0];
        try {
          c.postMessage({
            type: "ILKKUN_OPEN_VIEW",
            view: target,
            roomKey: roomKey || undefined,
            channel: channel || undefined,
          });
        } catch {
          /* ignore */
        }
        return c.focus();
      }
      try {
        const u = new URL(self.location.href);
        if (target === "tradeChat") {
          u.searchParams.set("openTradeChat", "1");
          if (roomKey) u.searchParams.set("openTradeChatRoomKey", roomKey);
          if (channel) u.searchParams.set("openTradeChatChannel", channel);
        } else if (target === "guinMatch") {
          u.searchParams.set("openGuinMatch", "1");
        } else {
          u.searchParams.set("openNotice", "1");
        }
        const q = u.searchParams.toString();
        return self.clients.openWindow(`${u.origin}${u.pathname}${q ? `?${q}` : ""}`);
      } catch {
        let q =
          target === "tradeChat"
            ? "openTradeChat=1"
            : target === "guinMatch"
              ? "openGuinMatch=1"
              : "openNotice=1";
        if (target === "tradeChat" && roomKey) {
          q += `&openTradeChatRoomKey=${encodeURIComponent(roomKey)}`;
        }
        if (target === "tradeChat" && channel) {
          q += `&openTradeChatChannel=${encodeURIComponent(channel)}`;
        }
        return self.clients.openWindow(`${self.location.origin}/?${q}`);
      }
    })
  );
});
