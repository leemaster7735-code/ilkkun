/**
 * SSE recruit_mh_sync → 구직 전용 ilkkun-gujik-mh-sync.
 */
import { recruitPageFromOrigin } from '../menuIsolation/recruitOriginSyncRouter';
import { dispatchGujikMhSync, type GujikMhSyncDetail } from './gujikMhSyncEvents';

export type GujikRecruitMhBroadcastPayload = GujikMhSyncDetail & {
  reason?: string;
};

export function forwardGujikMhSyncFromRecruitBroadcast(
  payload: GujikRecruitMhBroadcastPayload | null | undefined,
): void {
  if (!payload || typeof payload !== 'object') return;
  const origin =
    payload.origin && typeof payload.origin === 'object' ? payload.origin : null;
  const mhPage = String(
    (payload.matchHistory as { matchSourcePage?: string } | undefined)?.matchSourcePage ||
      '',
  ).trim();
  const page = recruitPageFromOrigin(origin) || mhPage;
  if (page !== '구직') return;
  dispatchGujikMhSync({
    matchHistoryId: payload.matchHistoryId,
    matchHistory: payload.matchHistory,
    origin: payload.origin,
    cancelled: payload.cancelled,
    matchHistoryIdsToRemove: payload.matchHistoryIdsToRemove,
  });
}
