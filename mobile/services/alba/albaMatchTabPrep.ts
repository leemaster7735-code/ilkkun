import { compactAlbaMatchTabItems } from './albaCompactMatchTabItems';
import { normalizeAlbaMatchPendingStatus } from './albaMatchProgressStatus';
import { filterOutCancelledAlbaMatchHistory } from './albaCancelledMatchHistory';
import {
  dedupeRecruitMatchHistoryRows,
  enrichRecruitMatchHistoryOwnerSnapshots,
  isRecruitMatchHistoryListRow,
  findOriginListing,
} from './albaMatchHelpers';
import { sortRecruitMatchHistoryRowsForViewer } from './albaMhRows';
import { getItemId } from '../../components/mobile/utils/itemHelpers';

const ALBA_MATCH_TAB_TITLE = '아르바이트';

/** 아르바이트 매칭 탭 — 목록에 없는 원글 id 조회해 카드·필터에 사용 */
export async function hydrateMissingAlbaMatchTabOrigins(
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

/** 아르바이트매칭 탭 목록 — SubPageViewMatchHistoryUtils 대신 아르바이트 전용 */
export function prepareAlbaMatchTabRows(
  rows: ReadonlyArray<Record<string, unknown>>,
): Record<string, unknown>[] {
  let data = compactAlbaMatchTabItems(rows).map((r) =>
    normalizeAlbaMatchPendingStatus(r, ALBA_MATCH_TAB_TITLE),
  );
  data = enrichRecruitMatchHistoryOwnerSnapshots(data);
  data = filterOutCancelledAlbaMatchHistory(data);
  data = dedupeRecruitMatchHistoryRows(data);
  data = sortRecruitMatchHistoryRowsForViewer(data);
  return data.filter((row) => {
    const src = String(row.matchSourcePage || '').trim();
    if (src && src !== '아르바이트') return false;
    if (row.isMatchHistory) return true;
    return String(row.type || '').trim() === 'posting' || String(row.type || '').trim() === 'seeker';
  });
}
