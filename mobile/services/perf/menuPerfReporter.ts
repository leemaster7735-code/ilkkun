/**
 * 모바일 클라이언트 → Node perf 샘플 전송 (fire-and-forget, 비즈니스 로직 비블로킹).
 */
import {
  isMenuPerfServerReportEnabled,
  logMenuPerfAlert,
  menuPerfModuleFromSource,
  type MenuPerfSource,
} from './menuPerfMode';

export type { MenuPerfSource, MenuPerfModule } from './menuPerfMode';
export { menuPerfModuleFromSource, menuPerfModuleLabel } from './menuPerfMode';

export type MenuPerfSample = {
  source: MenuPerfSource;
  module: string;
  menuKey: string;
  label: string;
  ms: number;
  at: number;
};

const MENU_LABEL_TO_KEY: Record<string, string> = {
  구인: 'guin',
  구직: 'gujik',
  일당: 'daily',
  아르바이트: 'alba',
  부동산: 'store',
  상품판매: 'auction',

  심부름: 'errand',
  match: 'match',
};

function resolveMenuKey(raw: string | undefined): string {
  const t = String(raw || '').trim();
  if (!t) return 'unknown';
  if (MENU_LABEL_TO_KEY[t]) return MENU_LABEL_TO_KEY[t];
  if (/^[a-z_]+$/.test(t)) return t;
  return t.slice(0, 32);
}

function apiBase(): string {
  try {
    const b = String(import.meta.env.VITE_CONFIG_API_BASE_URL || '').trim();
    if (b) return b.replace(/\/$/, '');
  } catch {
    /* ignore */
  }
  return '';
}

export function reportMenuPerfSample(
  sample: Omit<MenuPerfSample, 'at' | 'module'> & {
    at?: number;
    module?: string;
  },
): void {
  const menuKey = resolveMenuKey(sample.menuKey);
  const module = sample.module || menuPerfModuleFromSource(sample.source);
  logMenuPerfAlert(menuKey, module as import('./menuPerfMode').MenuPerfModule, sample.label, sample.ms);
  if (!isMenuPerfServerReportEnabled()) return;
  const payload: MenuPerfSample = {
    ...sample,
    menuKey,
    module,
    at: sample.at ?? Date.now(),
  };
  const base = apiBase();
  if (!base) return;
  try {
    void fetch(`${base}/api/menu-perf/samples`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => {
      /* ignore */
    });
  } catch {
    /* ignore */
  }
}

export function measureRepoAccess<T>(
  menuKey: string,
  label: string,
  fn: () => T | Promise<T>,
): T | Promise<T> {
  const t0 =
    typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();
  const done = (result: T) => {
    const ms =
      (typeof performance !== 'undefined' && typeof performance.now === 'function'
        ? performance.now()
        : Date.now()) - t0;
    reportMenuPerfSample({ source: 'repo', menuKey, label, ms });
    return result;
  };
  try {
    const result = fn();
    if (result != null && typeof (result as Promise<T>).then === 'function') {
      return (result as Promise<T>).then(done);
    }
    return done(result);
  } catch (e) {
    const ms =
      (typeof performance !== 'undefined' && typeof performance.now === 'function'
        ? performance.now()
        : Date.now()) - t0;
    reportMenuPerfSample({ source: 'repo', menuKey, label, ms });
    throw e;
  }
}
