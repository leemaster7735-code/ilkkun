/**
 * 구인 상세 SSOT — `GET /api/guin/:id` 단건 조회 (목록 행 폴백 허용).
 */
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { MOBILE_LIST_FETCH_TIMEOUT_MS } from '../../constants/mobileTiming';
import { reconcileRecruitOriginListingState } from './guinSlots';
import { guinRepo } from './guinRepoAccess';
import { guinListingFromApi } from './guinDomain';
import { recruitLiveListStatusDisplay } from './guinListCardState';
import { normalizeGuinPostingRow } from './normalizeGuinPosting';
import type { GuinPostingRow } from './guinTypes';

export type FetchGuinListingDetailOpts = {
  listPool?: ReadonlyArray<GuinPostingRow>;
  signal?: AbortSignal;
};

export function mapGuinDetailApiRow(
  raw: Record<string, unknown>,
  listPool?: ReadonlyArray<GuinPostingRow>,
): GuinPostingRow {
  const reconciled = reconcileRecruitOriginListingState(raw);
  const listing = guinListingFromApi(reconciled);
  const pool = listPool ?? [];
  const displayStatus =
    pool.length > 0
      ? recruitLiveListStatusDisplay(listing, pool as Record<string, unknown>[]) ||
        String(listing.status || '')
      : String(listing.status || '');
  const recruitCurrent = Math.max(0, Number(listing.recruitCurrent ?? 0));
  return normalizeGuinPostingRow({
    ...listing,
    status: displayStatus || listing.status,
    isMatching: displayStatus === '매칭중' || recruitCurrent > 0,
  } as GuinPostingRow);
}

function findGuinDetailFallbackInPool(
  id: string,
  listPool?: ReadonlyArray<GuinPostingRow>,
): GuinPostingRow | null {
  const sid = String(id || '').trim();
  if (!sid || !listPool?.length) return null;
  const row = listPool.find((p) => String(getItemId(p)) === sid);
  return row ? mapGuinDetailApiRow(row as Record<string, unknown>, listPool) : null;
}

function isHttpNotFound(err: unknown): boolean {
  const status = Number((err as { status?: number })?.status ?? 0);
  if (status === 404) return true;
  const msg = String((err as { message?: string })?.message || '').toLowerCase();
  return msg.includes('not found') || msg.includes('404');
}

export type FetchGuinListingDetailResult = {
  row: GuinPostingRow;
  /** 단건 API 실패 후 목록 행 폴백 */
  fromListFallback?: boolean;
};

/** `GET /api/guin/:id` — 등록 필드 전체(면접·출근·급여·주소 등). 404 시 listPool 폴백. */
export async function fetchGuinListingDetail(
  id: string,
  opts?: FetchGuinListingDetailOpts,
): Promise<GuinPostingRow> {
  const result = await fetchGuinListingDetailWithMeta(id, opts);
  return result.row;
}

export async function fetchGuinListingDetailWithMeta(
  id: string,
  opts?: FetchGuinListingDetailOpts,
): Promise<FetchGuinListingDetailResult> {
  const sid = String(id || '').trim();
  if (!sid) throw new Error('구인 ID가 필요합니다.');
  try {
    const raw = await guinRepo.getGuinListingDetail(sid, {
      signal: opts?.signal,
      timeout: MOBILE_LIST_FETCH_TIMEOUT_MS,
    });
    return {
      row: mapGuinDetailApiRow(raw as Record<string, unknown>, opts?.listPool),
    };
  } catch (e) {
    if (isHttpNotFound(e)) {
      const fallback = findGuinDetailFallbackInPool(sid, opts?.listPool);
      if (fallback) return { row: fallback, fromListFallback: true };
    }
    throw e;
  }
}

export function guinListingDetailListContextKey(
  id: string,
  postings: ReadonlyArray<GuinPostingRow>,
): string {
  const row = postings.find((p) => String(getItemId(p)) === id);
  if (!row) return 'missing';
  const r = row as Record<string, unknown>;
  return [
    String(r.status || ''),
    Number(r.recruitCurrent ?? 0),
    String(r.updatedAt || ''),
    String(r.interviewStartDate || ''),
    String(r.commuteImmediate || ''),
    String(r.commuteNegotiable || ''),
    String(r.interviewHireAfter || ''),
  ].join('|');
}
