import { compactGujikMatchTabItems } from './gujikCompactMatchTabItems';
import { normalizeGujikMatchPendingStatus } from './gujikMatchProgressStatus';
import { filterOutCancelledGujikMatchHistory } from './gujikCancelledMatchHistory';
import {
  dedupeRecruitMatchHistoryRows,
  enrichRecruitMatchHistoryOwnerSnapshots,
  findOriginListing,
  isRecruitMatchHistoryListRow,
  sortRecruitMatchHistoryRowsForViewer,
} from './gujikMhRows';
import { getItemId } from '../../components/mobile/utils/itemHelpers';

const GUJIK_MATCH_TAB_TITLE = '구직';

/** 구직매칭 탭 목록에 없는 원글 origin id 조회해 카드·필터에 사용 */
export async function hydrateMissingGujikMatchTabOrigins(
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

/** 구직매칭 탭 목록 — 구직 전용 */
export function prepareGujikMatchTabRows(
  rows: ReadonlyArray<Record<string, unknown>>,
): Record<string, unknown>[] {
  let data = compactGujikMatchTabItems(rows).map((r) =>
    normalizeGujikMatchPendingStatus(r, GUJIK_MATCH_TAB_TITLE),
  );
  data = enrichRecruitMatchHistoryOwnerSnapshots(data);
  data = filterOutCancelledGujikMatchHistory(data);
  data = dedupeRecruitMatchHistoryRows(data);
  data = sortRecruitMatchHistoryRowsForViewer(data);
  return data.filter((row) => {
    const src = String(row.matchSourcePage || '').trim();
    if (src && src !== '구직') return false;
    if (row.isMatchHistory) return true;
    return String(row.type || '').trim() === 'posting' || String(row.type || '').trim() === 'seeker';
  });
}
