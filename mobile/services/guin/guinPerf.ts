/** DEV 에서만 콘솔 경고 · 서버 샘플은 VITE_MENU_PERF_REPORT=1 */
import { reportMenuPerfSample } from '../perf/menuPerfReporter';
import {
  isMenuPerfConsoleVerbose,
  isMenuPerfServerReportEnabled,
  MENU_PERF_CONSOLE_WARN_MS,
} from '../perf/menuPerfMode';

function nowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

export function measureRecruitOp<T>(label: string, fn: () => T): T {
  const trace = isMenuPerfConsoleVerbose() || isMenuPerfServerReportEnabled();
  if (!trace) return fn();
  const t0 = nowMs();
  const result = fn();
  const ms = nowMs() - t0;
  if (isMenuPerfConsoleVerbose() && ms >= MENU_PERF_CONSOLE_WARN_MS) {
    console.warn(`[guin-perf] ${label} ${ms.toFixed(1)}ms`);
  }
  const menuGuess = String(label || '').split(/[:/]/)[0] || 'guin';
  reportMenuPerfSample({ source: 'guin', menuKey: menuGuess, label, ms });
  return result;
}
