import { getItemId } from '../../components/mobile/utils/itemHelpers';
import {
  GUIN_STATUS,
  isRecruitMatchPendingStatus,
  recruitOriginIdleStatusForJobType,
} from '../guin/guinUiCanonical';
/** 매칭 완료로 확정된 슬롯 수 */
export function recruitCompletedSlots(row: Record<string, unknown> | null | undefined): number {
  if (!row) return 0;
  return Math.max(0, Number((row as any).recruitCompletedCount ?? 0));
}

/** 모집 정원(상황판·신청 가능 여부) — posting 은 UI·저장 최소 1 */
export function recruitTotalSlots(row: Record<string, unknown> | null | undefined): number {
  if (!row) return 0;
  const raw = Number((row as any).recruitTotal ?? 0);
  if (isPostingListingRow(row) && (!Number.isFinite(raw) || raw < 1)) return 1;
  return Math.max(0, raw);
}

/** 모집 정원이 찼는지 — 구인 posting 은 매칭완료 건수만, 그 외는 진행+완료 합산 */
export function isRecruitSlotsFull(row: Record<string, unknown> | null | undefined): boolean {
  if (!row) return false;
  if (isPostingListingRow(row)) {
    return isRecruitListingFullyComplete(row);
  }
  const total = recruitTotalSlots(row);
  if (total <= 0) return false;
  return recruitRemainingSlots(row) <= 0;
}

/** 매칭 진행 중(확정대기·협의 등) 슬롯 — 취소·타임아웃 시 감소 */
export function recruitFilledSlots(row: Record<string, unknown> | null | undefined): number {
  if (!row) return 0;
  return Math.max(0, Number((row as any).recruitCurrent ?? 0));
}

/** 남은 모집 인원 = 정원 − 진행 중 − 완료 */
export function recruitRemainingSlots(row: Record<string, unknown> | null | undefined): number {
  if (!row) return 0;
  const total = recruitTotalSlots(row);
  if (total <= 0) return 0;
  return Math.max(0, total - recruitFilledSlots(row) - recruitCompletedSlots(row));
}

/** 정원이 모두 매칭완료 되었는지 — 상황판(라이브 목록)에서 제거 */
export function isRecruitListingFullyComplete(
  row: Record<string, unknown> | null | undefined,
): boolean {
  const total = recruitTotalSlots(row);
  if (total <= 0) return false;
  return recruitCompletedSlots(row) >= total;
}

/**
 * 구인 원글 — 신규 매칭 신청 마감 여부.
 * 진행 중 신청 인원과 무관하게, 매칭완료 건수가 정원에 도달했을 때만 마감.
 */
export function isRecruitPostingApplyClosed(
  row: Record<string, unknown> | null | undefined,
): boolean {
  if (!row) return true;
  if (!isPostingListingRow(row)) return isRecruitSlotsFull(row);
  return isRecruitListingFullyComplete(row);
}

export function isPostingListingRow(row: Record<string, unknown> | null | undefined): boolean {
  return String((row as any)?.type || '').trim() === 'posting';
}

function recruitOriginIdleStatus(row: Record<string, unknown>): string {
  return recruitOriginIdleStatusForJobType(String((row as any).type || '').trim());
}

/** 4메뉴 원글 idle status — MH 패치 등에서 사용 */
export function recruitOriginIdleStatusForRow(row: Record<string, unknown>): string {
  return recruitOriginIdleStatus(row);
}

/**
 * 원글 status·recruitCurrent 불일치 보정 — 취소 후 「매칭중」 잔류 방지.
 * 구인: active=0 → 구인중, active>0 → 매칭중
 */
export function reconcileRecruitOriginListingState<T extends Record<string, unknown>>(row: T): T {
  if (!row || (row as any).isMatchHistory === true) return row;
  const t = String((row as any).type || '').trim();
  if (t !== 'posting' && t !== 'seeker') return row;
  const idle = recruitOriginIdleStatus(row);
  const current = Math.max(0, recruitFilledSlots(row));
  let st = String((row as any).status || '').trim();
  if (st === 'open' || st === 'OPEN') {
    st = GUIN_STATUS.ORIGIN_GUIN_IDLE;
  }
  if ((row as any).matched === false) {
    return {
      ...row,
      status: idle,
      isMatching: false,
      recruitCurrent: 0,
      matched: false,
    } as T;
  }
  const inProgressSt =
    st === GUIN_STATUS.ORIGIN_MATCHING ||
    st === GUIN_STATUS.LEGACY_PENDING ||
    st === GUIN_STATUS.ORIGIN_SCHEDULE ||
    st === GUIN_STATUS.ORIGIN_CONFIRMED ||
    isRecruitMatchPendingStatus(st);

  if (current <= 0 && inProgressSt) {
    return {
      ...row,
      status: idle,
      isMatching: false,
      recruitCurrent: 0,
    } as T;
  }
  if (
    current > 0 &&
    (st === idle ||
      st === GUIN_STATUS.ORIGIN_GUIN_IDLE ||
      st === GUIN_STATUS.ORIGIN_SEEKER_IDLE ||
      st === '')
  ) {
    return {
      ...row,
      status: GUIN_STATUS.ORIGIN_MATCHING,
      isMatching: true,
      recruitCurrent: current,
    } as T;
  }
  if (current <= 0 && !inProgressSt) {
    return {
      ...row,
      status: st === GUIN_STATUS.ORIGIN_MATCH_COMPLETE ? st : idle,
      isMatching: false,
      recruitCurrent: 0,
    } as T;
  }
  return {
    ...row,
    isMatching: current > 0,
    recruitCurrent: current,
  } as T;
}

/** 구인 목록 `모집인원 N명` 칩 — 잔여 정원이 있으면 활성(신청 0건이어도 파란색) */
export function recruitHeadcountBadgeActive(row: Record<string, unknown> | null | undefined): boolean {
  return recruitRemainingSlots(row) > 0;
}

/** 구인·4메뉴 상황판: `모집인원 N명`(매칭완료 건만 카운트). 그 외: `인원 completed/total명` */
export function formatRecruitHeadcountParts(
  row: Record<string, unknown> | null | undefined,
): { completed: number; total: number } {
  if (!row) return { completed: 0, total: 0 };
  const total = recruitTotalSlots(row);
  const completed = recruitCompletedSlots(row);
  const denom = total > 0 ? total : Math.max(1, Number((row as any).recruitTotal ?? 1));
  return { completed, total: denom };
}

export function formatRecruitHeadcountLabel(
  row: Record<string, unknown> | null | undefined,
  opts?: { postingListStyle?: boolean; situationBoard?: boolean },
): string {
  if (!row) return '—';
  const total = recruitTotalSlots(row);
  const completed = recruitCompletedSlots(row);
  if (opts?.postingListStyle || opts?.situationBoard) {
    return `모집인원 ${completed}/${total}명`;
  }
  const denom = total > 0 ? total : Math.max(1, Number((row as any).recruitTotal ?? 1));
  return `인원 ${completed}/${denom}명`;
}

/** 구인·4메뉴 MH 1건 매칭완료 시 원글 슬롯 갱신 */
export function applyRecruitOriginSlotOnMatchComplete(
  origin: Record<string, unknown>,
  completeMeta?: { matchCompletedAt?: string | number; reviewEligible?: boolean },
): Record<string, unknown> {
  const total = Math.max(1, Number((origin as any).recruitTotal ?? 1));
  const completed = Math.min(total, recruitCompletedSlots(origin) + 1);
  const inProgress = Math.max(0, recruitFilledSlots(origin) - 1);
  const allDone = completed >= total;
  const idle = recruitOriginIdleStatus(origin);
  const completedAt =
    completeMeta?.matchCompletedAt != null && completeMeta.matchCompletedAt !== ''
      ? completeMeta.matchCompletedAt
      : new Date().toISOString();
  return {
    ...origin,
    recruitCompletedCount: completed,
    recruitCurrent: inProgress,
    status: allDone ? '매칭완료' : inProgress > 0 ? '매칭중' : idle,
    isMatching: inProgress > 0,
    ...(allDone
      ? {
          reviewEligible: completeMeta?.reviewEligible ?? true,
          matchCompletedAt: completedAt,
        }
      : {}),
  };
}

/** 상세·모달 매칭 버튼 비활성 사유 */
export function recruitMatchDisabledReason(row: Record<string, unknown> | null | undefined): string {
  if (!row) return '';
  if (isRecruitPostingApplyClosed(row)) return '모집 인원이 모두 찼습니다.';
  return '';
}

/** 구인 상세 — 정원 마감 시 버튼 라벨 */
export function recruitMatchDisabledButtonLabel(
  pageTitle: string,
  row: Record<string, unknown> | null | undefined,
): string {
  if (!recruitMatchDisabledReason(row)) return '매칭불가';
  const menu = String(pageTitle || '').trim();
  if (menu === '구인' || menu === '구인상세') return '구인매칭불가';
  return '매칭불가';
}

/** 구인 원글 PATCH·병합 시 상호명·매장명이 신청자명으로 덮이지 않도록 */
export function pickRecruitListingIdentityPatch(
  row: Record<string, unknown> | null | undefined,
): Record<string, unknown> {
  if (!row) return {};
  const name =
    String((row as any).name || '').trim() ||
    String((row as any).storeName || '').trim() ||
    String((row as any).companyName || '').trim() ||
    String((row as any).tradeName || '').trim();
  const storeName =
    String((row as any).storeName || '').trim() ||
    String((row as any).companyName || '').trim();
  const companyName =
    String((row as any).companyName || '').trim() ||
    String((row as any).storeName || '').trim();
  const tradeName = String((row as any).tradeName || '').trim();
  const patch: Record<string, unknown> = {};
  if (name) patch.name = name;
  if (storeName) patch.storeName = storeName;
  if (companyName) patch.companyName = companyName;
  if (tradeName) patch.tradeName = tradeName;
  return patch;
}

/** 목록·취소 후 병합 — 서버 행에 상호명 등이 비면 로컬 스냅샷 유지 */
export function preserveRecruitListingIdentityFields<T extends Record<string, unknown>>(
  next: T,
  prev?: Record<string, unknown> | null,
): T {
  if (!prev) return next;
  const pick = (nKey: string, pKey?: string) => {
    const nv = String((next as any)[nKey] ?? '').trim();
    if (nv) return nv;
    return String((prev as any)[pKey || nKey] ?? '').trim();
  };
  const name =
    pick('name') || pick('storeName') || pick('tradeName') || pick('companyName');
  const storeName = pick('storeName') || pick('companyName');
  const tradeName = pick('tradeName');
  const companyName = pick('companyName') || pick('storeName');
  const image = pick('image') || pick('storeMainPhoto');
  const storeMainPhoto = pick('storeMainPhoto', 'storeMainPhoto');
  const pickNum = (nKey: string, pKey?: string) => {
    const nv = Number((next as any)[nKey]);
    if (Number.isFinite(nv) && nv > 0) return nv;
    const pv = Number((prev as any)[pKey || nKey]);
    return Number.isFinite(pv) && pv > 0 ? pv : undefined;
  };
  const recruitTotal = pickNum('recruitTotal');
  const recruitCompletedCount = (() => {
    const nv = Number((next as any).recruitCompletedCount);
    if (Number.isFinite(nv) && nv >= 0) return nv;
    const pv = Number((prev as any).recruitCompletedCount);
    return Number.isFinite(pv) && pv >= 0 ? pv : undefined;
  })();
  const recruitCurrent = (() => {
    const nv = Number((next as any).recruitCurrent);
    if (Number.isFinite(nv) && nv >= 0) return nv;
    const pv = Number((prev as any).recruitCurrent);
    return Number.isFinite(pv) && pv >= 0 ? pv : undefined;
  })();
  return {
    ...next,
    ...(name ? { name } : {}),
    ...(storeName ? { storeName } : {}),
    ...(tradeName ? { tradeName } : {}),
    ...(companyName ? { companyName } : {}),
    ...(image ? { image } : {}),
    ...(storeMainPhoto ? { storeMainPhoto } : {}),
    ...(recruitTotal != null ? { recruitTotal } : {}),
    ...(recruitCompletedCount != null ? { recruitCompletedCount } : {}),
    ...(recruitCurrent != null ? { recruitCurrent } : {}),
  } as T;
}

/** 매칭내역 취소 — 원글 PATCH 시 등록자 상호·매장명 유지 */
export function buildRecruitOriginCancelPatch(
  origin: Record<string, unknown>,
  resetStatus: string,
): Record<string, unknown> {
  const current = Number((origin as any).recruitCurrent || 0);
  const nextCurrent = Math.max(0, current - 1);
  const patch: Record<string, unknown> = {
    id: getItemId(origin),
    status: nextCurrent > 0 ? '매칭중' : resetStatus,
    isMatching: nextCurrent > 0,
    recruitCurrent: nextCurrent,
    matchedAt: null,
    matchedPartner: null,
    matchWindowExpiresAt: null,
  };
  const name =
    String((origin as any).name || '').trim() ||
    String((origin as any).storeName || '').trim() ||
    String((origin as any).tradeName || '').trim() ||
    String((origin as any).companyName || '').trim();
  if (name) patch.name = name;
  const storeName =
    String((origin as any).storeName || '').trim() ||
    String((origin as any).companyName || '').trim();
  if (storeName) patch.storeName = storeName;
  const tradeName = String((origin as any).tradeName || '').trim();
  if (tradeName) patch.tradeName = tradeName;
  const companyName =
    String((origin as any).companyName || '').trim() ||
    String((origin as any).storeName || '').trim();
  if (companyName) patch.companyName = companyName;
  if (nextCurrent === 0) {
    patch.matchRequesterName = null;
    patch.matchRequesterUserId = null;
    patch.matchRequesterRole = null;
  }
  return patch;
}

/** 매칭 취소 — 서버 origin 이 취소 패치보다 늦게 반영돼도 status·recruitCurrent 는 로컬 취소값 우선 */
export function mergeRecruitOriginAfterMatchCancel(
  cancelPatch: Record<string, unknown>,
  serverOrigin?: Record<string, unknown> | null,
): Record<string, unknown> {
  const oid =
    String(getItemId(cancelPatch)).trim() ||
    (serverOrigin ? String(getItemId(serverOrigin)).trim() : '');
  const base =
    serverOrigin && typeof serverOrigin === 'object'
      ? { ...serverOrigin, ...cancelPatch }
      : { ...cancelPatch };
  return reconcileRecruitOriginListingState(
    preserveRecruitListingIdentityFields(
      {
        ...base,
        ...(oid ? { id: oid } : {}),
        isMatchHistory: false,
      } as Record<string, unknown>,
      cancelPatch,
    ) as Record<string, unknown>,
  );
}
