/**
 * 메뉴 성능 모니터링 모드 — 운영/개발 분리.
 *
 * - 상세 콘솔 로그: 개발 모드(DEV)에서만
 * - 서버 샘플 전송·관리자 대시보드: VITE_MENU_PERF_REPORT=1 일 때만 (운영 opt-in)
 */
export const MENU_PERF_ALERT_THRESHOLD_MS = 50;

/** recruit 내부 연산 — 콘솔 경고 최소 ms (DEV 전용) */
export const MENU_PERF_CONSOLE_WARN_MS = 8;

/** SSE 핸들러 — 콘솔 info 최소 ms (DEV 전용) */
export const MENU_PERF_SSE_CONSOLE_MS = 6;

export type MenuPerfModule = 'repoAccess' | 'sseEvent' | 'render';

export type MenuPerfSource = 'repo' | 'realtime' | 'recruit';

const SOURCE_TO_MODULE: Record<MenuPerfSource, MenuPerfModule> = {
  repo: 'repoAccess',
  realtime: 'sseEvent',
  recruit: 'render',
};

export function menuPerfModuleFromSource(source: string): MenuPerfModule {
  const s = String(source || '').trim() as MenuPerfSource;
  return SOURCE_TO_MODULE[s] ?? 'render';
}

export function menuPerfModuleLabel(module: MenuPerfModule): string {
  if (module === 'repoAccess') return 'Repo 접근';
  if (module === 'sseEvent') return 'SSE 이벤트';
  return 'Render·연산';
}

/** 개발 모드에서만 콘솔 상세 로그 */
export function isMenuPerfConsoleVerbose(): boolean {
  try {
    return Boolean(import.meta.env.DEV);
  } catch {
    return false;
  }
}

/** 관리자 대시보드용 서버 샘플 전송 — 명시적 opt-in 만 */
export function isMenuPerfServerReportEnabled(): boolean {
  try {
    return String(import.meta.env.VITE_MENU_PERF_REPORT || '').trim() === '1';
  } catch {
    return false;
  }
}

export function logMenuPerfAlert(
  menuKey: string,
  module: MenuPerfModule,
  label: string,
  ms: number,
): void {
  if (!isMenuPerfConsoleVerbose()) return;
  if (ms < MENU_PERF_ALERT_THRESHOLD_MS) return;
  console.warn(
    `[menu-perf][ALERT] menu=${menuKey} module=${module} op=${label} ${ms.toFixed(1)}ms (≥${MENU_PERF_ALERT_THRESHOLD_MS}ms)`,
  );
}
