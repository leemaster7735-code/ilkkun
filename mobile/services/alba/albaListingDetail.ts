/**
 * 아르바이트 상세 SSOT — `GET /api/alba/:id` 단건 조회만 사용 (목록 GET·캐시 병합과 분리).
 */
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { MOBILE_LIST_FETCH_TIMEOUT_MS } from '../../constants/mobileTiming';
import { albaRepo } from './albaRepoAccess';
import { albaListingFromApi } from './albaDomain';
import { reconcileRecruitOriginListingState, recruitLiveListStatusDisplay } from './albaMatchHelpers';
import { normalizeAlbaPostingRow } from './normalizeAlbaPosting';
import type { AlbaPostingRow } from './albaTypes';

export type FetchAlbaListingDetailOpts = {
  listPool?: ReadonlyArray<AlbaPostingRow>;
  signal?: AbortSignal;
};

export function mapAlbaDetailApiRow(
  raw: Record<string, unknown>,
  listPool?: ReadonlyArray<AlbaPostingRow>,
): AlbaPostingRow {
  const reconciled = reconcileRecruitOriginListingState(raw);
  const listing = albaListingFromApi(reconciled);
  const pool = listPool ?? [];
  const displayStatus =
    pool.length > 0
      ? recruitLiveListStatusDisplay(listing, pool as Record<string, unknown>[]) ||
        String(listing.status || '')
      : String(listing.status || '');
  const recruitCurrent = Math.max(0, Number(listing.recruitCurrent ?? 0));
  return normalizeAlbaPostingRow({
    ...listing,
    status: displayStatus || listing.status,
    isMatching: displayStatus === '매칭중' || recruitCurrent > 0,
  } as AlbaPostingRow);
}

/** `GET /api/alba/:id` — 등록 필드 전체 */
export async function fetchAlbaListingDetail(
  id: string,
  opts?: FetchAlbaListingDetailOpts,
): Promise<AlbaPostingRow> {
  const sid = String(id || '').trim();
  if (!sid) throw new Error('아르바이트 ID가 필요합니다.');
  const raw = await albaRepo.getAlbaListingDetail(sid, {
    signal: opts?.signal,
    timeout: MOBILE_LIST_FETCH_TIMEOUT_MS,
  });
  return mapAlbaDetailApiRow(raw as Record<string, unknown>, opts?.listPool);
}

export function albaListingDetailListContextKey(
  id: string,
  postings: ReadonlyArray<AlbaPostingRow>,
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
  ].join('|');
}
