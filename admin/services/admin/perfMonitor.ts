/**
 * PC 관리자 — 모바일 메뉴별 latency 모니터링 (비즈니스 로직 격리).
 */
import { mergeNodeAdminAuthHeaders } from '../api/adminBearerResolve';
import { mergeFetchHeaderRecords } from '../api/mergeFetchHeaderRecords';
import { getMemberAdminApiBase, isMemberSignupApiEnabled } from './memberSignupApi';

export const PERF_ALERT_THRESHOLD_MS = 50;

export type MenuPerfModule = 'repoAccess' | 'sseEvent' | 'render';

export type MenuPerfAggRow = {
  menuKey: string;
  source: string;
  module: string;
  count: number;
  sumMs: number;
  maxMs: number;
  avgMs: number;
  slowCount: number;
  lastAt: number;
  topLabel?: string;
  topLabelMs?: number;
};

export type MenuPerfModuleAgg = {
  module: string;
  count: number;
  sumMs: number;
  maxMs: number;
  avgMs: number;
  slowCount: number;
};

export type MenuPerfSummary = {
  thresholdMs: number;
  totalSamples: number;
  sinceMs: number;
  menus: MenuPerfAggRow[];
  modules: MenuPerfModuleAgg[];
  alerts: MenuPerfAggRow[];
  updatedAt: number;
};

export type MenuPerfSampleRow = {
  source: string;
  module: string;
  menuKey: string;
  label: string;
  ms: number;
  at: number;
};

const MENU_KEY_LABEL: Record<string, string> = {
  guin: '구인',
  gujik: '구직',
  daily: '일당',
  alba: '아르바이트',
  store: '부동산',
  auction: '상품판매',
  errand: '심부름',
  match: '매칭(레거시)',
  legacy: '레거시',
  unknown: '미분류',
};

const MODULE_LABEL: Record<string, string> = {
  repoAccess: 'Repo 접근 (repoAccess)',
  sseEvent: 'SSE 이벤트 (sseEvent)',
  render: 'Render·연산 (render)',
  recruit: 'Render·연산 (render)',
  realtime: 'SSE 이벤트 (sseEvent)',
  repo: 'Repo 접근 (repoAccess)',
};

function buildHeaders(): HeadersInit {
  const h: Record<string, string> = { Accept: 'application/json' };
  mergeNodeAdminAuthHeaders(h);
  return h;
}

function adminBase(): string {
  if (!isMemberSignupApiEnabled()) return '';
  return getMemberAdminApiBase();
}

async function adminGetJson<T>(path: string, signal?: AbortSignal): Promise<T | null> {
  const base = adminBase();
  if (!base) return null;
  const url = `${base}${path.startsWith('/') ? '' : '/'}${path}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: mergeFetchHeaderRecords(buildHeaders() as Record<string, string>),
    signal,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status} ${text}`.trim());
  }
  return (await res.json()) as T;
}

export function menuPerfMenuLabel(menuKey: string): string {
  const k = String(menuKey || '').trim();
  return MENU_KEY_LABEL[k] || k || '미분류';
}

export function menuPerfModuleLabel(module: string): string {
  const m = String(module || '').trim();
  return MODULE_LABEL[m] || m || '기타';
}

/** @deprecated use menuPerfModuleLabel */
export function menuPerfSourceLabel(source: string): string {
  return menuPerfModuleLabel(source);
}

export function isMenuPerfAlert(row: MenuPerfAggRow, thresholdMs = PERF_ALERT_THRESHOLD_MS): boolean {
  return row.maxMs >= thresholdMs || row.avgMs >= thresholdMs;
}

export async function fetchMenuPerfSummary(
  opts?: { sinceMs?: number; thresholdMs?: number; signal?: AbortSignal },
): Promise<MenuPerfSummary | null> {
  const sinceMs = Number(opts?.sinceMs) || 0;
  const thresholdMs = Number(opts?.thresholdMs) || PERF_ALERT_THRESHOLD_MS;
  const q = new URLSearchParams();
  if (sinceMs > 0) q.set('sinceMs', String(sinceMs));
  q.set('thresholdMs', String(thresholdMs));
  return adminGetJson<MenuPerfSummary>(`/api/admin/menu-perf/summary?${q}`, opts?.signal);
}

export async function fetchMenuPerfSlowSamples(
  opts?: { sinceMs?: number; thresholdMs?: number; limit?: number; signal?: AbortSignal },
): Promise<MenuPerfSampleRow[]> {
  const sinceMs = Number(opts?.sinceMs) || 0;
  const thresholdMs = Number(opts?.thresholdMs) || PERF_ALERT_THRESHOLD_MS;
  const limit = Number(opts?.limit) || 80;
  const q = new URLSearchParams();
  if (sinceMs > 0) q.set('sinceMs', String(sinceMs));
  q.set('thresholdMs', String(thresholdMs));
  q.set('limit', String(limit));
  const body = await adminGetJson<{ samples?: MenuPerfSampleRow[] }>(
    `/api/admin/menu-perf/slow-samples?${q}`,
    opts?.signal,
  );
  return Array.isArray(body?.samples) ? body.samples : [];
}

/** 임계치 초과 시 관리자 토스트·콘솔용 상세 메시지 */
export function formatMenuPerfAlerts(alerts: MenuPerfAggRow[], thresholdMs = PERF_ALERT_THRESHOLD_MS): string {
  if (!alerts.length) return '';
  const lines = alerts.slice(0, 6).map((a) => {
    const menu = menuPerfMenuLabel(a.menuKey);
    const mod = menuPerfModuleLabel(a.module || a.source);
    const op = a.topLabel ? ` · op=${a.topLabel}` : '';
    return `${menu} · ${mod}: avg ${a.avgMs}ms / max ${a.maxMs}ms${op}`;
  });
  return `지연 경고 (≥${thresholdMs}ms)\n${lines.join('\n')}`;
}

export function formatSlowSampleLogLine(row: MenuPerfSampleRow, thresholdMs = PERF_ALERT_THRESHOLD_MS): string {
  const menu = menuPerfMenuLabel(row.menuKey);
  const mod = menuPerfModuleLabel(row.module || row.source);
  return `[menu-perf][ALERT] menu=${menu} module=${mod} op=${row.label} ${row.ms.toFixed(1)}ms (≥${thresholdMs}ms)`;
}

export function logMenuPerfAlertsToConsole(alerts: MenuPerfAggRow[], slowSamples: MenuPerfSampleRow[]): void {
  if (!alerts.length && !slowSamples.length) return;
  for (const row of slowSamples.slice(0, 12)) {
    console.warn(formatSlowSampleLogLine(row));
  }
}
