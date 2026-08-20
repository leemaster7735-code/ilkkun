import { compactDailyMatchTabItems } from './dailyCompactMatchTabItems';
import { normalizeDailyMatchPendingStatus } from './dailyMatchProgressStatus';
import { filterOutCancelledDailyMatchHistory } from './dailyCancelledMatchHistory';
import {
  dedupeRecruitMatchHistoryRows,
  enrichRecruitMatchHistoryOwnerSnapshots,
  findOriginListing,
  isRecruitMatchHistoryListRow,
  sortRecruitMatchHistoryRowsForViewer,
} from './dailyMhRows';
import { getItemId } from '../../components/mobile/utils/itemHelpers';

const DAILY_MATCH_TAB_TITLE = '일당';

/** 일당매칭 탭 목록에 없는 원글 origin id 조회해 카드·필터에 사용 */
export async function hydrateMissingDailyMatchTabOrigins(
  rows: ReadonlyArray<Record<string, unknown>>,
  fetchOriginById: (id: string) => Promise<Record<string, unknown>>,
): Promise<Record<string, unknown>[]> {
  const base = [...rows];
  const needed = new Set<string>();
  for (const row of base) {
    if (!isRecruitMatchHistoryListRow(row)) continue;
    const oid = String((row as { matchOriginId?: unknown }).matchOriginId || '').trim();
    if (!oid || findOriginListing(base, oid)) continue;
    needed.add(oid);
  }
  if (!needed.size) return base;
  const fetched = (
    await Promise.all(
      [...needed].map(async (oid) => {
        try {
          const origin = await fetchOriginById(oid);
          if (!origin || typeof origin !== 'object') return null;
          return {
            ...origin,
            id: getItemId(origin) || oid,
            isMatchHistory: false,
          } as Record<string, unknown>;
        } catch {
          return null;
        }
      }),
    )
  ).filter((row): row is Record<string, unknown> => row != null);
  return fetched.length ? [...fetched, ...base] : base;
}

/** 일당매칭 탭 목록 — 일당 전용 */
export function prepareDailyMatchTabRows(
  rows: ReadonlyArray<Record<string, unknown>>,
): Record<string, unknown>[] {
  let data = compactDailyMatchTabItems(rows).map((r) =>
    normalizeDailyMatchPendingStatus(r, DAILY_MATCH_TAB_TITLE),
  );
  data = enrichRecruitMatchHistoryOwnerSnapshots(data);
  data = filterOutCancelledDailyMatchHistory(data);
  data = dedupeRecruitMatchHistoryRows(data);
  data = sortRecruitMatchHistoryRowsForViewer(data);
  return data.filter((row) => {
    const src = String(row.matchSourcePage || '').trim();
    if (src && src !== '일당') return false;
    if (row.isMatchHistory) return true;
    return String(row.type || '').trim() === 'posting' || String(row.type || '').trim() === 'seeker';
  });
}
