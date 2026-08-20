/**
 * SSE recruit_mh_sync → 아르바이트 전용 ilkkun-alba-mh-sync.
 */
import { recruitPageFromOrigin } from '../menuIsolation/recruitOriginSyncRouter';
import { dispatchAlbaMhSync, type AlbaMhSyncDetail } from './albaMhSyncEvents';

export type AlbaRecruitMhBroadcastPayload = AlbaMhSyncDetail & {
  reason?: string;
};

export function forwardAlbaMhSyncFromRecruitBroadcast(
  payload: AlbaRecruitMhBroadcastPayload | null | undefined,
): void {
  if (!payload || typeof payload !== 'object') return;
  const origin =
    payload.origin && typeof payload.origin === 'object' ? payload.origin : null;
  const mhPage = String(
    (payload.matchHistory as { matchSourcePage?: string } | undefined)?.matchSourcePage ||
      '',
  ).trim();
  const page = recruitPageFromOrigin(origin) || mhPage;
  if (page !== '아르바이트') return;
  dispatchAlbaMhSync({
    matchHistoryId: payload.matchHistoryId,
    matchHistory: payload.matchHistory,
    origin: payload.origin,
    cancelled: payload.cancelled,
    matchHistoryIdsToRemove: payload.matchHistoryIdsToRemove,
  });
}
