/**
 * 일당 라이브 목록 노출 — 모집 완료·광고 기간·실시간완료 이관 전 모바일 필터.
 * PC 관리자 「실시간완료」 API 연동 시 서버가 동일 규칙으로 status/플래그를 내려주면 맞춥니다.
 */
import { DAILY_STATUS, DAILY_LIVE_MATCH_ACTIVE_STATUSES } from './dailyUiCanonical';
import {
  isRecruitListingFullyComplete,
  recruitCompletedSlots,
} from './dailyMatchHelpers';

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

export function isDailyAdPeriodEnded(row: Record<string, unknown>): boolean {
  const endMs = endOfDayMs(String((row as any).adEndDate || ''));
  if (endMs == null) return false;
  return Date.now() > endMs;
}

/** 일당 탭 원글(posting) — matchSourcePage/page 가 일당 인 행 */
export function isDailyOriginRowOriginRow(row: Record<string, unknown> | null | undefined): boolean {
  if (!row || typeof row !== 'object') return false;
  if ((row as any).isMatchHistory === true) return false;
  const page = String((row as any).matchSourcePage || (row as any).page || '').trim();
  if (page && page !== '일당') return false;
  const t = String((row as any).type || '').trim();
  return t === 'posting' || t === 'seeker' || t === '';
}

/** 매칭완료·모집 정원 충족 — 일당 라이브 목록에서만 제거(PC 실시간완료에는 유지) */
export function isDailyOriginDoneForLiveList(
  row: Record<string, unknown> | null | undefined,
): boolean {
  if (!isDailyOriginRowOriginRow(row)) return false;
  const st = String((row as any).status || '').trim();
  if (
    st === '매칭완료' ||
    st === DAILY_STATUS.ORIGIN_MATCH_COMPLETE ||
    st === DAILY_STATUS.GUIN_CONFIRMED
  ) {
    return true;
  }
  const total = Math.max(1, Number((row as any).recruitTotal ?? 1));
  const completed = recruitCompletedSlots(row);
  return isRecruitListingFullyComplete(row) || completed >= total;
}

/** 일당 라이브·실시간매칭 노출 */
export function isDailyLiveListVisible(
  row: Record<string, unknown> | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!row || typeof row !== 'object' || row.isMatchHistory === true) return false;
  if (
    row.isDeleted === true ||
    String(row.isDeleted || '').toLowerCase() === 'true' ||
    row.hideFromMatchList === true ||
    row.archivedToAdminRealtime === true
  ) {
    return false;
  }
  if (!isDailyOriginRowOriginRow(row)) return false;
  if (isDailyOriginDoneForLiveList(row)) return false;
  if (isDailyAdPeriodEnded(row)) return false;
  const phase = String((row as { dailyListPhase?: unknown }).dailyListPhase || '').trim();
  if (phase === 'admin_realtime_complete' || phase === 'purged_no_match') return false;
  if ((row as { hideFromDailyList?: unknown }).hideFromDailyList === true) return false;
  const st = String(row.status || '').trim();
  if ((row as { isMatching?: unknown }).isMatching === true) return true;
  if (Math.max(0, Number(row.recruitCurrent ?? 0)) > 0) return true;
  if (DAILY_LIVE_MATCH_ACTIVE_STATUSES.has(st) || st === '매칭중') return true;
  if (
    st === DAILY_STATUS.ORIGIN_GUIN_IDLE ||
    st === DAILY_STATUS.ORIGIN_SEEKER_IDLE ||
    st === '구인중' ||
    st === '대기중' ||
    st === ''
  ) {
    return true;
  }
  const createdMs = new Date(String(row.createdAt || (row as { date?: unknown }).date || 0)).getTime();
  return Number.isFinite(createdMs) && createdMs > 0 && nowMs - createdMs < 30 * 60 * 1000;
}

/** 일당 목록(라이브)에 카드를 띄울지 — PC 관리자 실시간매칭 원글 규칙과 동일 */
export function shouldShowOnDailyLiveList(
  row: Record<string, unknown> | null | undefined,
): boolean {
  return isDailyLiveListVisible(row);
}

export function dailyListingArchiveHint(
  row: Record<string, unknown>,
): GuinListingArchiveHint {
  const total = Math.max(1, Number((row as any).recruitTotal ?? 1));
  const completed = recruitCompletedSlots(row);
  const ended = isDailyAdPeriodEnded(row);
  if (ended && completed === 0) return 'purge_no_match';
  if (ended && completed > 0) return 'admin_realtime_complete';
  if (completed >= total || isRecruitListingFullyComplete(row)) {
    return 'admin_realtime_complete';
  }
  return 'live';
}
