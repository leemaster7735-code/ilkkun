/**
 * 심부름 MH 실시간 동기화 — recruitMatchSyncEvents 구독(이벤트 버스는 공유, 핸들러는 심부름만).
 *
 * ⚠ 구인 `dispatchRecruitMhSync` 는 bust 새로고침을 함께 쏘므로, 심부름 매칭 직후
 * 서버 MH 가 아직 없을 때 진행 탭 목록이 비는 원인이 된다. 심부름은 in-process 이벤트만 발행한다.
 */
import {
  isErrandCategoryRow,
  isErrandMatchHistoryRow,
  isLikelyErrandMatchHistoryRow,
} from '@ilkkun/errand-rules';
import {
  subscribeRecruitMhSync,
  type RecruitMhSyncDetail,
  RECRUIT_MH_SYNC_EVENT,
} from '../matchHistory/recruitMatchSyncEvents';
import { queueRecruitOriginPatch } from '../menuIsolation/recruitOriginSyncRouter';
import { unmarkErrandMatchHistoryCancelled } from './errandCancelledMatchHistory';
import { unmarkJobDeletedLocally } from './errandDeletedJobs';
import { errandMatchHistoryMergeKey } from './errandMatchHelpers';
import { getItemId } from '../../components/mobile/utils/itemHelpers';

export type ErrandMhSyncDetail = RecruitMhSyncDetail;

function restoreErrandMatchHistoryListingVisibility(
  row: Record<string, unknown> | null | undefined,
): void {
  if (!row || typeof row !== 'object') return;
  unmarkErrandMatchHistoryCancelled(row);
  const id = String(getItemId(row) || '').trim();
  if (id) unmarkJobDeletedLocally(id);
  const mergeKey = errandMatchHistoryMergeKey(row);
  if (mergeKey) unmarkJobDeletedLocally(mergeKey);
}

function isErrandOriginForMhSync(origin: Record<string, unknown>): boolean {
  if (isErrandCategoryRow(origin)) return true;
  const page = String(origin.matchSourcePage || origin.page || '').trim();
  if (page.includes('심부')) return true;
  const cat = String(origin.category || '').trim();
  return cat.includes('심부름');
}

export function detailTouchesErrand(detail: RecruitMhSyncDetail): boolean {
  const mh = detail.matchHistory;
  if (mh && (isErrandMatchHistoryRow(mh) || isLikelyErrandMatchHistoryRow(mh))) return true;
  const origin = detail.origin;
  if (origin) {
    const cat = String((origin as { category?: string }).category || '').trim();
    if (cat.includes('심부름')) return true;
  }
  const src = String((mh as { matchSourcePage?: string } | undefined)?.matchSourcePage || '').trim();
  if (src.includes('심부름')) return true;
  if (detail.cancelled || (detail.matchHistoryIdsToRemove?.length ?? 0) > 0) return true;
  return false;
}

export function dispatchErrandMhSync(detail: ErrandMhSyncDetail): void {
  if (typeof window === 'undefined') return;
  if (!detail.cancelled && detail.matchHistory && typeof detail.matchHistory === 'object') {
    restoreErrandMatchHistoryListingVisibility(detail.matchHistory);
  }
  if (
    !detail.cancelled &&
    detail.ownerMatchHistory &&
    typeof detail.ownerMatchHistory === 'object'
  ) {
    restoreErrandMatchHistoryListingVisibility(detail.ownerMatchHistory);
  }
  const origin =
    detail.origin && typeof detail.origin === 'object' ? detail.origin : null;
  /** 심부름 원글은 구인 origin sync 큐로 보내지 않는다 — guin 세션 오염·런타임 오류 방지 */
  if (origin && !isErrandOriginForMhSync(origin)) {
    queueRecruitOriginPatch(origin);
  }
  window.dispatchEvent(new CustomEvent(RECRUIT_MH_SYNC_EVENT, { detail }));
}

export function subscribeErrandMhSync(handler: (detail: ErrandMhSyncDetail) => void): () => void {
  return subscribeRecruitMhSync((detail) => {
    if (!detailTouchesErrand(detail)) return;
    handler(detail);
  });
}
