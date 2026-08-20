/**
 * 구인 라이브 목록 노출 — 모집 완료·광고 기간·실시간완료 이관 전 모바일 필터.
 * PC 관리자 「실시간완료」 API 연동 시 서버가 동일 규칙으로 status/플래그를 내려주면 맞춥니다.
 */
import { isRecruitListingFullyComplete, recruitCompletedSlots } from './guinSlots';
import { isJobDeletedLocally, rowBlockedByLocalDelete } from './guinDeletedJobs';
import { isListingAlba, isListingDailyWage } from '../../components/mobile/utils/jobListingKind';

export type GuinListingArchiveHint =
  | 'live'
  | 'admin_realtime_complete'
  | 'purge_no_match';

function endOfDayMs(isoDate: string): number | null {
  const s = String(isoDate || '').trim();
  if (!s) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 23, 59, 59, 999).getTime();
}

export function isGuinAdPeriodEnded(row: Record<string, unknown>): boolean {
  const endMs = endOfDayMs(String((row as any).adEndDate || ''));
  if (endMs == null) return false;
  return Date.now() > endMs;
}

/** id만 있고 본문이 비어 있는 유령 행 — 오프라인 캐시·APK 잔여 제거 */
export function isHollowGuinListingRow(
  row: Record<string, unknown> | null | undefined,
): boolean {
  if (!row || typeof row !== 'object') return true;
  const id = String((row as any).id || '').trim();
  if (!id) return true;
  const name = String(
    (row as any).name ||
      (row as any).storeName ||
      (row as any).tradeName ||
      (row as any).companyName ||
      '',
  ).trim();
  const receipt = String((row as any).listingReceiptNo || '').trim();
  const image = String((row as any).image || (row as any).storeMainPhoto || '').trim();
  return !name && !receipt && !image;
}

/** 구인 탭(라이브)에 노출할지 */
export function shouldShowOnGuinLiveList(
  row: Record<string, unknown> | null | undefined,
): boolean {
  if (!row || typeof row !== 'object') return false;
  if ((row as any).isMatchHistory === true) return false;
  if ((row as any).isDeleted === true) return false;
  if (rowBlockedByLocalDelete(row)) return false;
  if (isJobDeletedLocally(String((row as any).id || '').trim())) return false;
  if (isHollowGuinListingRow(row)) return false;
  if ((row as any).hideFromGuinList === true) return false;
  if ((row as any).archivedToAdminRealtime === true) return false;
  const page = String((row as any).matchSourcePage || (row as any).page || '').trim();
  if (page === '구직' || page === '아르바이트' || page === '일당') return false;
  if (isListingDailyWage(row as { payType?: string; employmentType?: string })) return false;
  if (isListingAlba(row as { payType?: string; employmentType?: string })) return false;
  if (String((row as any).guinListPhase || '').trim() === 'admin_realtime_complete') {
    return false;
  }

  const total = Math.max(1, Number((row as any).recruitTotal ?? 1));
  const completed = recruitCompletedSlots(row);
  if (isRecruitListingFullyComplete(row)) return false;
  if (completed >= total) return false;

  const ended = isGuinAdPeriodEnded(row);
  if (ended) return false;

  return true;
}

export function guinListingArchiveHint(
  row: Record<string, unknown>,
): GuinListingArchiveHint {
  const total = Math.max(1, Number((row as any).recruitTotal ?? 1));
  const completed = recruitCompletedSlots(row);
  const ended = isGuinAdPeriodEnded(row);
  if (ended && completed === 0) return 'purge_no_match';
  if (ended && completed > 0) return 'admin_realtime_complete';
  if (completed >= total || isRecruitListingFullyComplete(row)) {
    return 'admin_realtime_complete';
  }
  return 'live';
}

/** 구인 목록(라이브)에 카드를 띄울지 — recruitUiCanonical 과 동일 */
export function isGuinLiveListVisible(row: Record<string, unknown> | null | undefined): boolean {
  return shouldShowOnGuinLiveList(row);
}
