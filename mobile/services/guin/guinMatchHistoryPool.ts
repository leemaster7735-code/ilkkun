/**
 * 구인 라이브 목록 카드 상태 — 서버·MH 풀·SSE 동기화
 */
import { guinRepo } from './guinRepoAccess';
import {
  guinMhPairRowIds,
  isRecruitJobMatchHistoryRow,
  upsertRecruitMatchHistoryInList,
} from './guinMhRows';
import { filterOutDeletedJobs } from './guinDeletedJobs';
import { filterOutCancelledGuinMatchHistory } from './guinCancelledMatchHistory';
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import type { GuinMhSyncDetail } from './guinMhSyncEvents';
import { mergeGuinMatchPeekRowsIntoList } from './guinMatchConfirm';

export async function fetchGuinActiveMatchHistoryPool(): Promise<Record<string, unknown>[]> {
  const full = await guinRepo.getMatchHistories();
  const list = Array.isArray(full) ? full : [];
  const mh = list.filter((r) => isRecruitJobMatchHistoryRow(r)) as Record<string, unknown>[];
  return filterOutCancelledGuinMatchHistory(
    filterOutDeletedJobs(mh) as Record<string, unknown>[],
  ) as Record<string, unknown>[];
}

export function applyGuinMhSyncToStatusPool(
  pool: ReadonlyArray<Record<string, unknown>>,
  detail: GuinMhSyncDetail,
): Record<string, unknown>[] {
  const removeIds = new Set(
    [
      ...(detail.matchHistoryIdsToRemove || []),
      ...(detail.cancelled && detail.matchHistoryId ? [detail.matchHistoryId] : []),
    ]
      .flatMap((id) => [...guinMhPairRowIds(String(id || '')), String(id || '').trim()])
      .filter(Boolean),
  );
  let next = pool.filter((row) => !removeIds.has(String(getItemId(row))));
  if (detail.matchHistory && typeof detail.matchHistory === 'object' && !detail.cancelled) {
    next = upsertRecruitMatchHistoryInList(next, {
      ...detail.matchHistory,
      isMatchHistory: true,
    }) as Record<string, unknown>[];
  }
  if (detail.ownerMatchHistory && typeof detail.ownerMatchHistory === 'object' && !detail.cancelled) {
    next = upsertRecruitMatchHistoryInList(next, {
      ...detail.ownerMatchHistory,
      isMatchHistory: true,
    }) as Record<string, unknown>[];
  }
  return filterOutCancelledGuinMatchHistory(
    filterOutDeletedJobs(next) as Record<string, unknown>[],
  ) as Record<string, unknown>[];
}

/**   + MH Ǯ + peek ? ī Ī/ߡ SSOT */
export function buildGuinListingStatusPool(
  originRows: ReadonlyArray<Record<string, unknown>>,
  mhRows: ReadonlyArray<Record<string, unknown>>,
): Record<string, unknown>[] {
  const origins = originRows.filter((r) => !(r as { isMatchHistory?: boolean }).isMatchHistory);
  const merged = [...origins, ...mhRows] as Record<string, unknown>[];
  return filterOutCancelledGuinMatchHistory(
    mergeGuinMatchPeekRowsIntoList(merged) as Record<string, unknown>[],
  ) as Record<string, unknown>[];
}
