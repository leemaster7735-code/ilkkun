import { httpClient } from './httpClient';
import { ENDPOINTS } from './endpoints';

export type AdminRealtimeMapStoreRow = {
  id: string | number;
  segment: string;
  name: string;
  address: string;
  latitude?: number | null;
  longitude?: number | null;
  category?: string;
  status?: string;
};

/** `RealtimeMonitorMap` 폴리라인과 동일 shape */
export type AdminRealtimeMapLine = {
  id: string;
  from: { lat: number; lng: number };
  to: { lat: number; lng: number };
  kind?: string;
  segment?: string;
};

export type AdminRealtimeMapBundle = {
  stores: AdminRealtimeMapStoreRow[];
  members: AdminRealtimeMapStoreRow[];
  lines: AdminRealtimeMapLine[];
  serverTime?: string;
};

/**
 * PC 관리자·모바일 실시간관제 지도용 통합 JSON.
 * 서버에 `ILKKUN_ADMIN_TOKEN`이 있으면 `Authorization: Bearer <동일값>` 또는 `X-Ilkkun-Admin-Token` 필요.
 */
export async function fetchAdminRealtimeMapBundle(): Promise<AdminRealtimeMapBundle> {
  const adminTok =
    typeof localStorage !== 'undefined' ? localStorage.getItem('ilkkun_admin_api_token')?.trim() : '';
  const headers: Record<string, string> = {};
  if (adminTok) {
    headers.Authorization = `Bearer ${adminTok}`;
    headers['X-Ilkkun-Admin-Token'] = adminTok;
  }
  const raw = await httpClient(ENDPOINTS.ADMIN.REALTIME_MAP_BUNDLE, { method: 'GET', headers });
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const stores = Array.isArray(o.stores) ? (o.stores as AdminRealtimeMapStoreRow[]) : [];
  const members = Array.isArray(o.members) ? (o.members as AdminRealtimeMapStoreRow[]) : [];
  const lines = Array.isArray(o.lines) ? (o.lines as AdminRealtimeMapLine[]) : [];
  return {
    stores,
    members,
    lines,
    serverTime: typeof o.serverTime === 'string' ? o.serverTime : undefined,
  };
}
