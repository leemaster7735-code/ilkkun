type ScreenLike = {
  left: number;
  top: number;
  width: number;
  height: number;
  availWidth?: number;
  availHeight?: number;
};

type ScreenDetailsLike = {
  screens: ScreenLike[];
  currentScreen: ScreenLike;
};

type WindowWithScreens = Window & {
  getScreenDetails?: () => Promise<ScreenDetailsLike>;
};

/**
 * 스크립트로 연 팝업 창을 다음 물리 화면(모니터)으로 옮깁니다.
 * Chromium 계열의 Window Management API(`getScreenDetails`)가 있을 때만 동작합니다.
 */
export async function moveWindowToNextMonitor(
  target: Window = window,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const w = target as WindowWithScreens;
  if (typeof w.getScreenDetails !== 'function') {
    return {
      ok: false,
      message:
        '이 브라우저는 다중 모니터 배치 API를 지원하지 않습니다. (Chrome 최신 버전에서 시도해 주세요.)',
    };
  }
  try {
    const details = await w.getScreenDetails();
    const screens = details.screens;
    if (!screens?.length) {
      return { ok: false, message: '화면 정보를 가져오지 못했습니다.' };
    }
    if (screens.length < 2) {
      return { ok: false, message: '연결된 모니터가 하나뿐입니다.' };
    }
    const cur = details.currentScreen;
    const idx = Math.max(
      0,
      screens.findIndex(
        (s) =>
          s.left === cur.left &&
          s.top === cur.top &&
          s.width === cur.width &&
          s.height === cur.height,
      ),
    );
    const next = screens[(idx + 1) % screens.length];
    const margin = 32;
    const aw = next.availWidth ?? next.width;
    const ah = next.availHeight ?? next.height;
    const nw = Math.max(640, Math.min(aw - margin, target.outerWidth || 1280));
    const nh = Math.max(480, Math.min(ah - margin, target.outerHeight || 800));
    target.moveTo(next.left + Math.floor((aw - nw) / 2), next.top + Math.floor((ah - nh) / 2));
    target.resizeTo(Math.floor(nw), Math.floor(nh));
    return { ok: true };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return {
      ok: false,
      message:
        msg.includes('denied') || msg.includes('Permission')
          ? '다중 화면 권한이 거부되었습니다. 주소창의 권한 아이콘에서 허용해 주세요.'
          : `화면 이동에 실패했습니다: ${msg}`,
    };
  }
}
