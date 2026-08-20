/**
 * 네이버 지도 SDK(maps.js)가 mousewheel 을 non-passive 로 등록할 때 Chrome 이
 * [Violation] 경고를 띄운다 — 지도 줌 동작상 SDK 내부 구현이라 앱 코드로 제거 불가.
 * DevTools 노이즈만 줄인다(기능·지도 동작은 그대로).
 */
export function installNaverMapDevConsoleFilter(): void {
  if (typeof window === 'undefined') return;
  const w = window as Window & { __ilkkunNaverMapConsoleFilter?: boolean };
  if (w.__ilkkunNaverMapConsoleFilter) return;
  w.__ilkkunNaverMapConsoleFilter = true;

  const shouldMute = (args: unknown[]): boolean => {
    const msg = args.map((a) => String(a ?? '')).join(' ');
    if (!/non-passive event listener/i.test(msg)) return false;
    return /mousewheel|wheel|touchmove|touchstart|scroll-blocking/i.test(msg);
  };

  for (const level of ['warn', 'log'] as const) {
    const orig = console[level].bind(console);
    console[level] = (...args: unknown[]) => {
      if (shouldMute(args)) return;
      orig(...args);
    };
  }
}
