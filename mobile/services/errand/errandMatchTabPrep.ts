import { isErrandOriginListingRow } from '@ilkkun/errand-rules';
import { dedupeErrandMatchHistoryRows } from './errandMatchHelpers';
import { filterOutCancelledErrandMatchHistory } from './errandCancelledMatchHistory';
import { isErrandMatchTabRow } from './errandMatchHelpers';

/** 심부름 매칭 탭 목록 — SubPageViewMatchHistoryUtils 미사용 */
export function prepareErrandMatchTabRows(
  rows: ReadonlyArray<Record<string, unknown>>,
): Record<string, unknown>[] {
  let data = rows.filter((row) => isErrandMatchTabRow(row));
  data = filterOutCancelledErrandMatchHistory(data);
  data = dedupeErrandMatchHistoryRows(data);
  return data;
}

export function splitErrandMatchTabStorage(rows: ReadonlyArray<Record<string, unknown>>): {
  mh: Record<string, unknown>[];
  origins: Record<string, unknown>[];
} {
  const origins = rows.filter((row) => isErrandOriginListingRow(row));
  const mh = rows.filter((row) => isErrandMatchTabRow(row));
  return { mh, origins };
}

export function mergeErrandMatchTabStorage(
  mh: ReadonlyArray<Record<string, unknown>>,
  origins: ReadonlyArray<Record<string, unknown>>,
): Record<string, unknown>[] {
  return [...prepareErrandMatchTabRows(mh), ...origins];
}
