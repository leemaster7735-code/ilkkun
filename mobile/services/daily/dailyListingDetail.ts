/**
 * 일당 상세 SSOT — `GET /api/daily/:id` 단건 조회만 사용 (목록 GET·캐시 병합과 분리).
 */
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { MOBILE_LIST_FETCH_TIMEOUT_MS } from '../../constants/mobileTiming';
import { dailyWageRepo } from './dailyRepoAccess';
import { dailyListingFromApi } from './dailyDomain';
import { reconcileRecruitOriginListingState, recruitLiveListStatusDisplay } from './dailyMatchHelpers';
import { normalizeDailyPostingRow } from './normalizeDailyPosting';
import type { DailyPostingRow } from './dailyTypes';

export type FetchDailyListingDetailOpts = {
  /** 목록 풀 — 매칭중/구인중 등 표시 상태 파생용(상세 본문 필드는 API 단건이 SSOT) */
  listPool?: ReadonlyArray<DailyPostingRow>;
  signal?: AbortSignal;
};

export function mapDailyDetailApiRow(
  raw: Record<string, unknown>,
  listPool?: ReadonlyArray<DailyPostingRow>,
): DailyPostingRow {
  const reconciled = reconcileRecruitOriginListingState(raw);
  const listing = dailyListingFromApi(reconciled);
  const pool = listPool ?? [];
  const displayStatus =
    pool.length > 0
      ? recruitLiveListStatusDisplay(listing, pool as Record<string, unknown>[]) ||
        String(listing.status || '')
      : String(listing.status || '');
  const recruitCurrent = Math.max(0, Number(listing.recruitCurrent ?? 0));
  return normalizeDailyPostingRow({
    ...listing,
    status: displayStatus || listing.status,
    isMatching: displayStatus === '매칭중' || recruitCurrent > 0,
  } as DailyPostingRow);
}

/** `GET /api/daily/:id` — 등록 필드 전체(면접·출근·급여 등) */
export async function fetchDailyListingDetail(
  id: string,
  opts?: FetchDailyListingDetailOpts,
): Promise<DailyPostingRow> {
  const sid = String(id || '').trim();
  if (!sid) throw new Error('일당 ID가 필요합니다.');
  const raw = await dailyWageRepo.getDailyWageListingDetail(sid, {
    signal: opts?.signal,
    timeout: MOBILE_LIST_FETCH_TIMEOUT_MS,
  });
  return mapDailyDetailApiRow(raw as Record<string, unknown>, opts?.listPool);
}

export function dailyListingDetailListContextKey(
  id: string,
  postings: ReadonlyArray<DailyPostingRow>,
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
