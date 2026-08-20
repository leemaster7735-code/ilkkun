
// src/pwa/registerServiceWorker.ts
type SWUpdateCallback = (reg: ServiceWorkerRegistration) => void;

export function registerServiceWorker(onUpdate?: SWUpdateCallback) {
  if (!("serviceWorker" in navigator)) return;

  // PWA/SW는 https 또는 localhost에서만
  const isLocalhost =
    location.hostname === "localhost" ||
    location.hostname === "127.0.0.1" ||
    location.hostname.endsWith(".local");

  if (location.protocol !== "https:" && !isLocalhost) return;

  window.addEventListener("load", async () => {
    try {
      // /mobile/ 서브경로 배포 시 절대경로 /sw.js 는 도메인 루트로 가서 404·잘못된 SW 가 될 수 있음 → 문서 URL 기준
      const swUrl = new URL("sw.js", document.baseURI).href;
      const reg = await navigator.serviceWorker.register(swUrl);
      void reg.update();

      reg.addEventListener("updatefound", () => {
        const sw = reg.installing;
        if (!sw) return;

        sw.addEventListener("statechange", () => {
          // 새 SW가 설치되고, 기존 SW가 있는 경우 → 업데이트 가능 상태
          if (sw.state === "installed" && navigator.serviceWorker.controller) {
            onUpdate?.(reg);
          }
        });
      });
    } catch (e) {
      // 등록 실패는 앱을 깨지 않게 조용히 처리
      console.warn("SW registration failed:", e);
    }
  });
}

// 업데이트 적용(사용자 동의 후 호출)
export async function applyServiceWorkerUpdate(reg: ServiceWorkerRegistration) {
  if (!reg.waiting) return;
  reg.waiting.postMessage({ type: "SKIP_WAITING" });

  // 새 SW가 활성화되면 새로고침
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    window.location.reload();
  });
}
