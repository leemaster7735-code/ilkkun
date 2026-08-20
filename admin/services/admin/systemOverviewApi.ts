/**
 * PC 대시보드 시스템 개요 — Node `mobile/server/index.mjs`
 *   GET /api/admin/system-overview
 *
 * 인증: `VITE_ADMIN_API_BEARER` (및 `ILKKUN_ADMIN_TOKEN`과 동일 권장)
 */
import { mergeNodeAdminAuthHeaders } from '../api/adminBearerResolve';
import { mergeFetchHeaderRecords } from '../api/mergeFetchHeaderRecords';
import { getMemberAdminApiBase, isMemberSignupApiEnabled } from './memberSignupApi';

function buildHeaders(): HeadersInit {
  const h: Record<string, string> = {
    Accept: 'application/json',
  };
  mergeNodeAdminAuthHeaders(h);
  return h;
}

async function adminFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const base = getMemberAdminApiBase();
  const url = `${base}${path.startsWith('/') ? '' : '/'}${path}`;
  const res = await fetch(url, {
    ...init,
    headers: mergeFetchHeaderRecords(buildHeaders() as Record<string, string>, init?.headers),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status} ${res.statusText} ${text}`.trim());
  }
  return (await res.json()) as T;
}

export type SystemOverviewHealthAxis = { axis: string; score: number };

export type SystemOverviewGpu = { name: string };

export type SystemOverviewDisk = {
  mountPath: string;
  fsType: string;
  fsLabel?: string;
  mediaHint?: string;
  /** Linux `df` 1열 (예: /dev/sda4) */
  source?: string | null;
  totalBytes: number;
  freeBytes: number;
  usedBytes: number;
  usedPercent: number;
};

export type SystemOverviewResponse = {
  hostname: string;
  platform: string;
  cpuModel: string;
  cpuCores: number;
  cpuUsagePercent: number | null;
  memory: { totalBytes: number; usedBytes: number; usagePercent: number };
  gpus: SystemOverviewGpu[];
  disk: SystemOverviewDisk | null;
  /** 프로브한 마운트별 용량(기본 Linux: /, /home, /backup). `ILKKUN_SYSTEM_OVERVIEW_MOUNTS` 로 재정의 가능 */
  disks?: SystemOverviewDisk[];
  loadAverage: number[] | null;
  healthRadar: SystemOverviewHealthAxis[];
  hourlyConcurrent: { name: string; concurrent: number; shadow: number }[];
  activeMobileSessions: number;
  node: {
    rss: number;
    heapUsed: number;
    heapTotal: number;
    external: number;
    uptimeSec: number;
  };
  serverTime: string;
};

export function isSystemOverviewApiEnabled(): boolean {
  return isMemberSignupApiEnabled();
}

export async function fetchSystemOverview(signal?: AbortSignal): Promise<SystemOverviewResponse> {
  return adminFetch<SystemOverviewResponse>('/api/admin/system-overview', { signal });
}
