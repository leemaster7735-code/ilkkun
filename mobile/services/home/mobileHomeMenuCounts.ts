/**
 * 홈 대시보드 타일 배지 — 앱 셸 API.
 * 건수는 GET /api/mobile/me/home-menu-counts (DB). 기기에서 목록 합산하지 않음.
 */
import '../menuIsolation/menuHomeBadgeBootstrap';
import { httpClient } from '../api/httpClient';
import { ENDPOINTS } from '../api/endpoints';
import {
  getMobileHomeBadgeCounts as getLocalZeroBadgeCounts,
  type HomeMenuCountViewer,
} from '../menuIsolation/menuHomeBadgeRegistry';

export type { HomeMenuCountViewer };

export async function getMobileHomeBadgeCounts(
  viewer: HomeMenuCountViewer,
): Promise<Record<string, number>> {
  if (!viewer.authUserId && !viewer.userName) return {};
  try {
    const raw = await httpClient(ENDPOINTS.HOME.MENU_COUNTS, { method: 'GET' });
    const counts =
      raw && typeof raw === 'object' && (raw as { counts?: unknown }).counts &&
      typeof (raw as { counts: unknown }).counts === 'object'
        ? ((raw as { counts: Record<string, unknown> }).counts)
        : (raw as Record<string, unknown>);
    const out: Record<string, number> = {};
    if (counts && typeof counts === 'object') {
      for (const [k, v] of Object.entries(counts)) {
        const n = Number(v);
        if (Number.isFinite(n) && n > 0) out[k] = n;
      }
    }
    return out;
  } catch {
    return getLocalZeroBadgeCounts(viewer);
  }
}

/** @deprecated fetchMobileHomeMenuCounts — getMobileHomeBadgeCounts 사용 */
export async function fetchMobileHomeMenuCounts(
  viewer: HomeMenuCountViewer,
): Promise<Record<string, number>> {
  return getMobileHomeBadgeCounts(viewer);
}
