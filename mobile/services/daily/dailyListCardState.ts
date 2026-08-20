import { DAILY_STATUS, isRecruitMatchPendingStatus } from './dailyUiCanonical';
import {
  reconcileRecruitOriginListingState,
  recruitFilledSlots,
} from './dailyMatchHelpers';
import {
  type RecruitActiveMhCountIndex,
  recruitActiveApplicantCount,
  recruitActiveApplicantCountIndexed,
} from './dailyMhRows';

/** 구직 원글: 신청이 있으면 목록 상태는 매칭중으로 표시 */
export function recruitLiveListStatusDisplay(
  row: Record<string, unknown> | null | undefined,
  allItems?: ReadonlyArray<Record<string, unknown>>,
  mhCountIndex?: RecruitActiveMhCountIndex | null,
  opts?: { mhPoolLoaded?: boolean },
): string {
  if (!row) return '';
  const tEarly = String((row as any).type || '').trim();
  const activeApplicantsEarly = mhCountIndex
    ? recruitActiveApplicantCountIndexed(row, mhCountIndex, opts)
    : recruitActiveApplicantCount(row, allItems);
  if (
    (tEarly === 'posting' || tEarly === 'seeker') &&
    !(row as any).isMatchHistory &&
    activeApplicantsEarly > 0
  ) {
    return DAILY_STATUS.ORIGIN_MATCHING;
  }
  const reconciled = reconcileRecruitOriginListingState(row);
  const st = String((reconciled as any).status || '').trim();
  const t = String((reconciled as any).type || '').trim();
  const idle = t === 'posting' ? DAILY_STATUS.ORIGIN_GUIN_IDLE : DAILY_STATUS.ORIGIN_SEEKER_IDLE;
  const activeApplicants = activeApplicantsEarly;
  const originSlots = Math.max(0, recruitFilledSlots(reconciled));
  const explicitIdle =
    originSlots <= 0 &&
    (st === DAILY_STATUS.ORIGIN_GUIN_IDLE ||
      st === DAILY_STATUS.ORIGIN_SEEKER_IDLE ||
      st === idle);
  if (explicitIdle && activeApplicants <= 0) {
    return idle;
  }
  if (
    st === DAILY_STATUS.CANCELLED ||
    st === DAILY_STATUS.CANCELLED_SHORT ||
    (reconciled as any).matchLost === true
  ) {
    return idle;
  }
  /** 원글 슬롯 0 + 신청 0 + idle 상태 — stale MH 잔여 무시(MH pool enrich 전) */
  if (
    (t === 'posting' || t === 'seeker') &&
    !(reconciled as any).isMatchHistory &&
    originSlots <= 0 &&
    activeApplicants <= 0 &&
    (st === idle ||
      st === DAILY_STATUS.ORIGIN_GUIN_IDLE ||
      st === DAILY_STATUS.ORIGIN_SEEKER_IDLE)
  ) {
    return idle;
  }
  if (
    (t === 'posting' || t === 'seeker') &&
    !(reconciled as any).isMatchHistory &&
    activeApplicants > 0
  ) {
    return DAILY_STATUS.ORIGIN_MATCHING;
  }
  if (
    (t === 'posting' || t === 'seeker') &&
    !(reconciled as any).isMatchHistory &&
    activeApplicants <= 0 &&
    (st === DAILY_STATUS.ORIGIN_MATCHING ||
      st === DAILY_STATUS.LEGACY_PENDING ||
      st === DAILY_STATUS.ORIGIN_SCHEDULE ||
      st === DAILY_STATUS.ORIGIN_CONFIRMED ||
      isRecruitMatchPendingStatus(st))
  ) {
    return idle;
  }
  return st || idle;
}

/** 구직 목록 카드·상세 — MH pool·원글 슬롯 기준 단일 SSOT */
export function recruitDailyCardDisplayState(
  row: Record<string, unknown> | null | undefined,
  allItems?: ReadonlyArray<Record<string, unknown>>,
  mhCountIndex?: RecruitActiveMhCountIndex | null,
  opts?: { mhPoolLoaded?: boolean },
): { status: string; isMatching: boolean } {
  if (!row) {
    return { status: DAILY_STATUS.ORIGIN_GUIN_IDLE, isMatching: false };
  }
  const displayStatus =
    recruitLiveListStatusDisplay(row, allItems, mhCountIndex, opts) ||
    DAILY_STATUS.ORIGIN_GUIN_IDLE;
  const matching = displayStatus === DAILY_STATUS.ORIGIN_MATCHING;
  return { status: displayStatus, isMatching: matching };
}

