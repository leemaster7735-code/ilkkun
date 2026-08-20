import { compactGuinMatchTabItems } from './guinCompactMatchTabItems';
import { normalizeGuinMatchPendingStatus } from './guinMatchProgressStatus';
import { filterOutCancelledGuinMatchHistory } from './guinCancelledMatchHistory';
import {
  dedupeRecruitMatchHistoryRows,
  enrichRecruitMatchHistoryOwnerSnapshots,
  findOriginListing,
  isRecruitMatchHistoryListRow,
  sortRecruitMatchHistoryRowsForViewer,
} from './guinMhRows';
import { getItemId } from '../../components/mobile/utils/itemHelpers';

const GUIN_MATCH_TAB_TITLE = '구인';

/** 구인매칭 ?????이?목록???는(보?·??) ????id ?조회???록??카드·?터???용 */
export async function hydrateMissingGuinMatchTabOrigins(
  rows: ReadonlyArray<Record<string, unknown>>,
  fetchOriginById: (id: string) => Promise<Record<string, unknown>>,
): Promise<Record<string, unknown>[]> {
  const base = [...rows];
  const needed = new Set<string>();
  for (const row of base) {
    if (!isRecruitMatchHistoryListRow(row)) continue;
    const oid = String((row as any).matchOriginId || '').trim();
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

/** 구인매칭 ??목록 ??SubPageViewMatchHistoryUtils ???구인 ?용 */
export function prepareGuinMatchTabRows(
  rows: ReadonlyArray<Record<string, unknown>>,
): Record<string, unknown>[] {
  let data = compactGuinMatchTabItems(rows).map((r) =>
    normalizeGuinMatchPendingStatus(r, GUIN_MATCH_TAB_TITLE),
  );
  data = enrichRecruitMatchHistoryOwnerSnapshots(data);
  data = filterOutCancelledGuinMatchHistory(data);
  data = dedupeRecruitMatchHistoryRows(data);
  data = sortRecruitMatchHistoryRowsForViewer(data);
  return data.filter((row) => {
    const src = String(row.matchSourcePage || '').trim();
    if (src && src !== '구인') return false;
    if (row.isMatchHistory) return true;
    return String(row.type || '').trim() === 'posting' || String(row.type || '').trim() === 'seeker';
  });
}
