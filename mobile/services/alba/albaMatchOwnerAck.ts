/**
 * 공통 등록자 매칭확정 POST /api/jobs/match-registrant-ack
 */
import { httpClient } from '../api/httpClient';
import { ENDPOINTS } from '../api/endpoints';
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { safeNotifyJobsListRefresh } from './albaListRefresh';
import {
  invalidateJobsListLiveCache,
  invalidateJobsMatchHistoryLiveCache,
} from './albaRepoAccess';
import { ALBA_MH_PAGE_TITLE } from './albaUiCanonical';
import { dispatchAlbaMhSync } from './albaMhSyncEvents';

export type AlbaMatchOwnerAckResponse = {
  ok?: boolean;
  matchHistory?: Record<string, unknown>;
  alreadyAcked?: boolean;
};

export async function syncAlbaMatchOwnerAckToServer(
  matchHistoryRow: Record<string, unknown>,
): Promise<AlbaMatchOwnerAckResponse | null> {
  const mhId = String(getItemId(matchHistoryRow) || '').trim();
  if (!mhId) return null;
  try {
    const body = { matchHistoryId: mhId };
    const raw = await httpClient(ENDPOINTS.ALBA.MATCH_REGISTRANT_ACK, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    invalidateJobsMatchHistoryLiveCache();
    invalidateJobsListLiveCache('아르바이트');
    safeNotifyJobsListRefresh(ALBA_MH_PAGE_TITLE, { immediate: true });
    safeNotifyJobsListRefresh('아르바이트', { immediate: true });
    const parsed =
      raw && typeof raw === 'object' ? (raw as AlbaMatchOwnerAckResponse) : { ok: true };
    if (parsed?.ok !== false && parsed.matchHistory) {
      dispatchAlbaMhSync({
        matchHistoryId: mhId,
        matchHistory: parsed.matchHistory,
      });
    }
    return parsed;
  } catch (e) {
    console.error('[syncAlbaMatchOwnerAckToServer]', e);
    return null;
  }
}
