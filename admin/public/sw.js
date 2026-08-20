/*
 * /sw.js  — 관리자 SPA 전용 *킬 스위치* Service Worker.
 *
 *   배경: 이전 admin 빌드가 cache-first 정책으로 index.html / *.js / *.css 를
 *         캐시했고, CACHE_VERSION 이 빌드마다 갱신되지 않아 *Edge·Chrome 에 영구
 *         활성된 구 SW* 가 새 배포를 차단하는 문제가 있었습니다.
 *         (관리자는 운영 도구이므로 *항상 최신* 이 안전합니다 — PWA 오프라인 불필요)
 *
 *   동작:
 *     1) 설치되자마자 skipWaiting() — 대기 없이 즉시 활성.
 *     2) 활성화 시 *모든 cache* 삭제 + clients.claim() 으로 현재 탭 인계.
 *     3) fetch 핸들러 *없음* → 브라우저가 SW 우회로 그대로 네트워크에 요청.
 *     4) 활성화 직후 *self.registration.unregister()* 로 자기 자신 해제 →
 *        다음 방문부터 SW 자체가 사라져 캐시 간섭 가능성 0.
 *     5) 열려 있는 모든 admin 탭에 reload 신호 (postMessage) 를 보내고
 *        ServiceWorker 자체가 controllerchange 를 트리거해 Edge 가 즉시
 *        새 자원으로 재요청하게 합니다.
 *
 *   결과: 한 번만 새 sw.js 가 로드되면 그 이후로는 admin 의 어떤 캐시도
 *         남지 않고, SW 자체가 unregister 되어 *완전한 일반 SPA 동작* 으로
 *         돌아갑니다.
 */
self.addEventListener('install', (event) => {
  // 새 SW 가 즉시 활성 단계로 진입하도록 함 (대기 없음)
  self.skipWaiting();
  event.waitUntil(Promise.resolve());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      } catch (_e) {
        /* ignore */
      }
      try {
        await self.clients.claim();
      } catch (_e) {
        /* ignore */
      }
      // 열려 있는 모든 admin 탭을 reload 시켜 새 자원으로 재요청.
      try {
        const allClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        for (const client of allClients) {
          try {
            client.postMessage({ type: 'ILKKUN_ADMIN_SW_RELOAD' });
          } catch (_e) {
            /* ignore */
          }
        }
      } catch (_e) {
        /* ignore */
      }
      // 마지막에 자기 자신 해제 — 다음 방문부터 SW 가 등록되어 있지 않은 상태가 됨.
      try {
        await self.registration.unregister();
      } catch (_e) {
        /* ignore */
      }
    })(),
  );
});

// fetch 핸들러를 *등록하지 않음* → 브라우저가 SW 를 우회해 직접 네트워크에 요청.
// (등록만 해 두고 빈 응답을 돌려주면 모든 자원이 깨지므로, 핸들러 자체를 두지 않는 것이 안전)

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
