/**
 * VITE_ENABLE_SW !== 'true' 이면 Service Worker·Cache Storage 를 비움.
 * @returns true 이면 예전 SW가 잡고 있던 세션이므로 한 번 location.reload() 권장
 */
export async function stripServiceWorkerUnlessEnabled(swEnabled: boolean): Promise<boolean> {
  if (typeof window === 'undefined' || swEnabled) return false;

  let needReload = !!navigator.serviceWorker?.controller;

  try {
    const regs = await navigator.serviceWorker?.getRegistrations?.();
    if (regs && regs.length > 0) needReload = true;
    await Promise.all((regs ?? []).map((r) => r.unregister()));
  } catch {
    /* ignore */
  }

  try {
    const keys = await caches?.keys?.();
    if (keys && keys.length > 0) needReload = true;
    if (keys?.length) await Promise.all(keys.map((k) => caches.delete(k)));
  } catch {
    /* ignore */
  }

  return needReload;
}
