/**
 * PC 브라우저에서 모바일 시뮬레이터(고정 390×844)를 쓸지, 기기에서 전체 화면 셸을 쓸지 구분.
 * 짧은 변 &lt; 768 이면서 **모바일/태블릿 UA** 일 때만 "실제 모바일" — 터치만으로는 절대 true 안 함(터치 노트북·PC 오판 방지).
 */
export function isRealMobileShell(): boolean {
  if (typeof window === "undefined") return false;
  const ua = navigator.userAgent;
  const mobileUa =
    /Android|webOS|iPhone|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(ua) || /\biPad\b/i.test(ua);
  /** iPadOS 13+ Safari 가 Mac 을 가장하는 경우 */
  const looksLikeIPad = /Macintosh/i.test(ua) && (navigator.maxTouchPoints ?? 0) > 1;
  if (!mobileUa && !looksLikeIPad) return false;

  const shortSide = Math.min(window.innerWidth, window.innerHeight);
  return shortSide < 768;
}

/** MobileApp 내부 --vh: PC 시뮬레이터일 때만 844 기준, 실제 기기는 100dvh(레이아웃) */
export function isSimulatorVhMode(): boolean {
  return !isRealMobileShell();
}
