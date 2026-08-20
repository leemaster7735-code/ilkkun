/**
 * 심부름진행(Match Tab) — peek·pending 전역 MH 캐시 즉시 병합.
 * 서버 GET 전에도 방금 신청한 MH가 목록에 보이도록 한다.
 */
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { filterOutDeletedJobs } from './errandDeletedJobs';
import { peekErrandMatchHistories } from './errandMatchTabApi';
import { readErrandPendingMatchHistories } from './errandPendingMatchHistory';

function ingestMh(
  byId: Map<string, Record<string, unknown>>,
  row: Record<string, unknown>,
): void {
  const id = String(getItemId(row) || '').trim();
  if (!id) return;
  byId.set(id, { ...row, isMatchHistory: true });
}

/** sessionStorage pending + peek cache (+ 선택적 추가 MH) 병합 */
export function mergeGlobalErrandMhCache(
  extra: ReadonlyArray<Record<string, unknown>> = [],
): Record<string, unknown>[] {
  const byId = new Map<string, Record<string, unknown>>();
  for (const row of peekErrandMatchHistories()) ingestMh(byId, row);
  for (const row of readErrandPendingMatchHistories()) ingestMh(byId, row);
  for (const row of extra) ingestMh(byId, row);
  return filterOutDeletedJobs([...byId.values()]) as Record<string, unknown>[];
}
