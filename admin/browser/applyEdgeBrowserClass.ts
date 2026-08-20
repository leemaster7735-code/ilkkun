/** Chromium Microsoft Edge — `Edg/` in UA (Chrome 는 `Chrome/` 만, Edge 는 `Edg/` 포함) */
export function applyEdgeBrowserClass(): void {
  if (typeof document === 'undefined' || typeof navigator === 'undefined') return;
  if (!/\bEdg\//.test(navigator.userAgent)) return;
  document.documentElement.classList.add('is-edge');
}
