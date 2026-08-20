/**
 * SSE recruit_mh_sync → 일당 전용 ilkkun-daily-mh-sync.
 */
import { recruitPageFromOrigin } from '../menuIsolation/recruitOriginSyncRouter';
import { dispatchDailyMhSync, type DailyMhSyncDetail } from './dailyMhSyncEvents';

export type DailyRecruitMhBroadcastPayload = DailyMhSyncDetail & {
  reason?: string;
};

export function forwardDailyMhSyncFromRecruitBroadcast(
  payload: DailyRecruitMhBroadcastPayload | null | undefined,
): void {
  if (!payload || typeof payload !== 'object') return;
  const origin =
    payload.origin && typeof payload.origin === 'object' ? payload.origin : null;
  const mhPage = String(
    (payload.matchHistory as { matchSourcePage?: string } | undefined)?.matchSourcePage ||
      '',
  ).trim();
  const page = recruitPageFromOrigin(origin) || mhPage;
  if (page !== '일당') return;
  dispatchDailyMhSync({
    matchHistoryId: payload.matchHistoryId,
    matchHistory: payload.matchHistory,
    origin: payload.origin,
    cancelled: payload.cancelled,
    matchHistoryIdsToRemove: payload.matchHistoryIdsToRemove,
  });
}
