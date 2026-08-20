/**
 * SSE recruit_mh_sync → 구인 전용 ilkkun-guin-mh-sync (등록자 __own 행 포함).
 */
import { recruitPageFromOrigin } from '../menuIsolation/recruitOriginSyncRouter';
import { dispatchGuinMhSync, type GuinMhSyncDetail } from './guinMhSyncEvents';

export type GuinRecruitMhBroadcastPayload = GuinMhSyncDetail & {
  reason?: string;
};

/** 구인 원글·MH — 등록자 mirror(ownerMatchHistory)까지 GuinContainer·GuinMatchTab 로 전달 */
export function forwardGuinMhSyncFromRecruitBroadcast(
  payload: GuinRecruitMhBroadcastPayload | null | undefined,
): void {
  if (!payload || typeof payload !== 'object') return;
  const origin =
    payload.origin && typeof payload.origin === 'object' ? payload.origin : null;
  const mhPage = String(
    (payload.matchHistory as { matchSourcePage?: string } | undefined)?.matchSourcePage ||
      '',
  ).trim();
  const page = recruitPageFromOrigin(origin) || mhPage;
  if (page !== '구인') return;
  dispatchGuinMhSync({
    matchHistoryId: payload.matchHistoryId,
    matchHistory: payload.matchHistory,
    ownerMatchHistory: payload.ownerMatchHistory,
    origin: payload.origin,
    cancelled: payload.cancelled,
    matchHistoryIdsToRemove: payload.matchHistoryIdsToRemove,
    reason: payload.reason,
  });
}
