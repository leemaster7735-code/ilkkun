/**
 * 심부름 목록 — 원글 GET 후 로컬 MH·낙관적 매칭 상태 유지.
 * AI ON 시 Host notify → reload 가 MH 행을 지워 「대기중」으로 되돌리는 회귀 방지.
 */
import {
  errandActivePendingApplicantCount,
  isErrandMatchHistoryRow,
} from '@ilkkun/errand-rules';
import { readErrandApplyCount, patchErrandApplyCount } from './errandApplyCount';
import { filterOutDeletedJobs } from './errandDeletedJobs';
import { filterOutCancelledErrandMatchHistory } from './errandCancelledMatchHistory';
import { getErrandOriginListingId } from './errandOriginListingId';
import { mergeErrandListOriginWithLocalPrev } from './errandListingDisplay';
import { getItemId } from '../../components/mobile/utils/itemHelpers';

/** MH 풀 — 삭제·취소 세션 키 제외 후 진행 건수 집계 */
export function filterErrandListMhPoolForCount(
  mhRows: ReadonlyArray<Record<string, unknown>>,
): Record<string, unknown>[] {
  return filterOutCancelledErrandMatchHistory(
    filterOutDeletedJobs(mhRows as Record<string, unknown>[]) as Record<string, unknown>[],
  ) as Record<string, unknown>[];
}

/** 심부름진행 건수 → 원글 status·신청 수 정렬 */
export function syncErrandOriginListingStatusFromProgressCount(
  origin: Record<string, unknown>,
  inProgressCount: number,
): Record<string, unknown> {
  const n = Math.max(0, Math.floor(inProgressCount) || 0);
  if (n > 0) {
    return {
      ...origin,
      status: '매칭중',
      isMatching: true,
      ...patchErrandApplyCount(n),
    };
  }
  return {
    ...origin,
    status: '대기중',
    isMatching: false,
    matchedAt: undefined,
    matchedPartner: undefined,
    matchWindowExpiresAt: undefined,
    matchRequesterName: undefined,
    matchRequesterUserId: undefined,
    ...patchErrandApplyCount(0),
  };
}

function countErrandOriginInProgressFromMhPool(
  oid: string,
  mhPool: ReadonlyArray<Record<string, unknown>>,
): number {
  const pool = filterErrandListMhPoolForCount(mhPool);
  return errandActivePendingApplicantCount(oid, pool as any[]);
}

function localOriginNewer(
  prev: Record<string, unknown>,
  next: Record<string, unknown>,
): boolean {
  const p = Number((prev as { _localUpdatedAt?: number })._localUpdatedAt || 0);
  const n = Number((next as { _localUpdatedAt?: number })._localUpdatedAt || 0);
  return p > n;
}

function isErrandListMhRow(row: Record<string, unknown>): boolean {
  return !!row && typeof row === 'object' && isErrandMatchHistoryRow(row);
}

/** 서버·peek·pending·prev MH id 기준 병합 — prev·로컬이 더 새우면 유지 */
export function mergeErrandListMhRows(
  serverMh: ReadonlyArray<Record<string, unknown>>,
  extraMh: ReadonlyArray<Record<string, unknown>> = [],
): Record<string, unknown>[] {
  const byId = new Map<string, Record<string, unknown>>();
  const ingest = (row: Record<string, unknown>) => {
    if (!isErrandListMhRow(row)) return;
    const id = String(getItemId(row) || '').trim();
    if (!id) return;
    const prev = byId.get(id);
    if (!prev || localOriginNewer(row, prev)) byId.set(id, row);
  };
  for (const row of serverMh) ingest(row as Record<string, unknown>);
  for (const row of extraMh) ingest(row as Record<string, unknown>);
  return [...byId.values()];
}

/** 서버 원글 목록 + 기존 MH·낙관적 status 병합 */
export function mergeErrandListOriginsWithMatchHistories(
  origins: ReadonlyArray<Record<string, unknown>>,
  prev: ReadonlyArray<Record<string, unknown>>,
  mhPool: ReadonlyArray<Record<string, unknown>> = [],
): Record<string, unknown>[] {
  const mhRows = mergeErrandListMhRows(
    mhPool,
    prev.filter(
      (r): r is Record<string, unknown> =>
        !!r && typeof r === 'object' && isErrandMatchHistoryRow(r),
    ),
  );
  const originIds = new Set(
    origins.map((o) => getErrandOriginListingId(o)).filter(Boolean),
  );

  const mergedOrigins = origins.map((origin) => {
    const oid = getErrandOriginListingId(origin);
    const prevOrigin = prev.find(
      (r) =>
        !isErrandMatchHistoryRow(r) &&
        getErrandOriginListingId(r as Record<string, unknown>) === oid,
    ) as Record<string, unknown> | undefined;
    if (!prevOrigin) return { ...origin };

    const prevStatus = String(prevOrigin.status || '').trim();
    const nextStatus = String(origin.status || '').trim();
    const prevApply = readErrandApplyCount(prevOrigin);
    const nextApply = readErrandApplyCount(origin);
    /** 매칭 취소 후 신청자 0 — 목록 카드는 반드시 대기중으로 내려간다 */
    if (nextApply === 0 && prevStatus === '매칭중') {
      return {
        ...mergeErrandListOriginWithLocalPrev(prevOrigin, origin as Record<string, unknown>),
        status: nextStatus === '매칭중' ? '대기중' : origin.status,
        isMatching: false,
        ...patchErrandApplyCount(0),
      };
    }
    if (
      localOriginNewer(prevOrigin, origin) ||
      (prevStatus === '매칭중' && nextStatus !== '매칭중')
    ) {
      const keepMatching = prevStatus === '매칭중' && prevApply > 0 && nextApply > 0;
      const base = mergeErrandListOriginWithLocalPrev(prevOrigin, origin as Record<string, unknown>);
      return {
        ...base,
        status: keepMatching ? '매칭중' : origin.status,
        errandApplyCount: keepMatching
          ? Math.max(prevApply, nextApply)
          : nextApply || prevApply,
        isMatching: keepMatching ? true : origin.isMatching,
      };
    }
    return mergeErrandListOriginWithLocalPrev(prevOrigin, origin as Record<string, unknown>);
  });

  const keptMh = mhRows.filter((mh) => {
    const oid = String(mh.matchOriginId || '').trim();
    return oid !== '' && originIds.has(oid);
  });
  const seenMh = new Set(keptMh.map((r) => String(getItemId(r)).trim()).filter(Boolean));

  /** 등록 직후 GET 이 아직 새 원글을 포함하지 않을 때 prev 낙관적 행 유지 */
  const prevOnlyOrigins = filterOutDeletedJobs(
    prev
      .filter(
        (r): r is Record<string, unknown> =>
          !!r &&
          typeof r === 'object' &&
          !isErrandMatchHistoryRow(r) &&
          !!getErrandOriginListingId(r as Record<string, unknown>) &&
          !originIds.has(getErrandOriginListingId(r as Record<string, unknown>)),
      )
      .map((r) => ({ ...r })),
  );

  const withoutMhDupes = (rows: Record<string, unknown>[]) =>
    rows.filter((o) => {
      const id = String(getItemId(o)).trim();
      return !id || !seenMh.has(id);
    });

  const allMhForCount = filterErrandListMhPoolForCount(keptMh);

  const countForOrigin = (origin: Record<string, unknown>): number => {
    const oid = getErrandOriginListingId(origin);
    if (!oid) return readErrandApplyCount(origin);
    const fromMh = countErrandOriginInProgressFromMhPool(oid, allMhForCount);
    if (allMhForCount.length === 0) return readErrandApplyCount(origin);
    return fromMh;
  };

  const finalOrigins = withoutMhDupes(mergedOrigins).map((origin) => {
    const oid = getErrandOriginListingId(origin);
    if (!oid) return origin;
    return syncErrandOriginListingStatusFromProgressCount(origin, countForOrigin(origin));
  });

  const finalPrevOnly = withoutMhDupes(prevOnlyOrigins).map((origin) => {
    const oid = getErrandOriginListingId(origin);
    if (!oid) return origin;
    return syncErrandOriginListingStatusFromProgressCount(origin, countForOrigin(origin));
  });

  return [
    ...keptMh,
    ...finalPrevOnly,
    ...finalOrigins,
  ];
}

/** 목록 카드 대기중/매칭중 — 심부름진행(MH) 건수만 SSOT (0=대기중, 1+=매칭중) */
export function resolveErrandOriginInProgressMatchCount(
  origin: Record<string, unknown>,
  items: ReadonlyArray<Record<string, unknown>>,
): number {
  if (origin && Object.prototype.hasOwnProperty.call(origin, 'errandApplyCount')) {
    const n = Number((origin as { errandApplyCount?: unknown }).errandApplyCount);
    return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
  }
  const oid = getErrandOriginListingId(origin);
  if (!oid) return 0;
  const mhRows = items.filter(
    (r): r is Record<string, unknown> =>
      !!r && typeof r === 'object' && isErrandMatchHistoryRow(r),
  );
  return countErrandOriginInProgressFromMhPool(oid, mhRows);
}
