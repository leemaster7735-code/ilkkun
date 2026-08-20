/**
 * 구직 상세 SSOT — `GET /api/gujik/:id` 단건 조회만 사용 (목록 GET·캐시 병합과 분리).
 */
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { MOBILE_LIST_FETCH_TIMEOUT_MS } from '../../constants/mobileTiming';
import { gujikRepo } from './gujikRepoAccess';
import { gujikListingFromApi } from './gujikDomain';
import {
  reconcileRecruitOriginListingState,
  recruitLiveListStatusDisplay,
} from './gujikMatchHelpers';
import { normalizeGujikPostingRow } from './normalizeGujikPosting';
import type { GujikPostingRow } from './gujikTypes';

export type FetchGujikListingDetailOpts = {
  listPool?: ReadonlyArray<GujikPostingRow>;
  signal?: AbortSignal;
};

export function mapGujikDetailApiRow(
  raw: Record<string, unknown>,
  listPool?: ReadonlyArray<GujikPostingRow>,
): GujikPostingRow {
  const reconciled = reconcileRecruitOriginListingState(raw);
  const listing = gujikListingFromApi(reconciled);
  const pool = listPool ?? [];
  const displayStatus =
    pool.length > 0
      ? recruitLiveListStatusDisplay(listing, pool as Record<string, unknown>[]) ||
        String(listing.status || '')
      : String(listing.status || '');
  const recruitCurrent = Math.max(0, Number(listing.recruitCurrent ?? 0));
  return normalizeGujikPostingRow({
    ...listing,
    status: displayStatus || listing.status,
    isMatching: displayStatus === '매칭중' || recruitCurrent > 0,
  } as GujikPostingRow);
}

/** `GET /api/gujik/:id` — 등록 필드 전체 */
export async function fetchGujikListingDetail(
  id: string,
  opts?: FetchGujikListingDetailOpts,
): Promise<GujikPostingRow> {
  const sid = String(id || '').trim();
  if (!sid) throw new Error('구직 ID가 필요합니다.');
  const raw = await gujikRepo.getGujikListingDetail(sid, {
    signal: opts?.signal,
    timeout: MOBILE_LIST_FETCH_TIMEOUT_MS,
  });
  return mapGujikDetailApiRow(raw as Record<string, unknown>, opts?.listPool);
}

export function gujikListingDetailListContextKey(
  id: string,
  postings: ReadonlyArray<GujikPostingRow>,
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
