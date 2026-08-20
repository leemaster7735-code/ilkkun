/**
 * 등록비(건당등록비)·매칭비(건당매칭비용) **서버 확정 결제**.
 *
 * 원칙
 *  - 금액은 항상 관리자 설정에서 서버가 계산한다. 클라이언트가 보낸 금액은 쓰지 않는다.
 *  - 결제 = 포인트 차감 + `mobile_fee_charges` 행 1건. 멱등 키로 중복 차감을 막는다.
 *  - 등록·매칭 신청 API 는 결제 행이 없으면 **402** 로 거절한다(게이트).
 *  - 환급은 **매칭 신청자 본인 취소**에만. 등록비·등록자는 환급하지 않는다.
 *
 * 안전장치
 *  - 요금이 0원이면 결제 행 없이 통과(관리자가 아직 금액을 안 넣은 상태).
 *  - 038 마이그레이션 전이면 게이트가 열린 상태로 동작(등록 전체 중단 방지).
 */
import crypto from 'node:crypto';

import { JOBS_PUBLIC_API_MENUS } from '../menuRegistry.mjs';
import {
  ERRAND_CATEGORY_CANONICAL,
  ERRAND_SUBPAGE_OR_LIST_CONTEXT,
} from '../../../services/errand/errandMatchHistoryRules.mjs';
import { getListingCategoryRulesResolved } from '../listingCategoryRulesUtils.mjs';
import { MATCH_FEE_RULE_KEYS, resolveMatchFeeForCategory } from './matchFeeRulesUtils.mjs';
import {
  claimFeeChargeRefund,
  feeChargesTableReady,
  findFeeChargeById,
  findFeeChargeByIdempotencyKey,
  findLiveFeeCharge,
  findLiveMatchFeeChargeByOrigin,
  findRecentUnusedFeeCharge,
  insertFeeCharge,
  markFeeChargeConsumed,
  revertFeeChargeRefund,
  setFeeChargeRefundLedgerId,
} from './feeChargeStore.mjs';

/** 등록비 대상 7개 메뉴 (카테고리 표기) */
export const LISTING_FEE_CATEGORY_KEYS = [
  '구인',
  '구직',
  '일당',
  '아르바이트',
  '부동산',
  '상품판매',
  ERRAND_CATEGORY_CANONICAL,
];

/** 매칭비 대상 5개 메뉴 */
export const MATCH_FEE_CATEGORY_KEYS = MATCH_FEE_RULE_KEYS;

const MENU_KEY_TO_CATEGORY = new Map(
  JOBS_PUBLIC_API_MENUS.map((m) => [String(m.menuKey), String(m.name)]),
);
MENU_KEY_TO_CATEGORY.set('recruit', '구인');
MENU_KEY_TO_CATEGORY.set('search', '구직');
MENU_KEY_TO_CATEGORY.set('closeout', '상품판매');
MENU_KEY_TO_CATEGORY.set('storeTransfer', '부동산');

/** 레거시·표기 변형 → 표준 카테고리 키 */
const CATEGORY_ALIASES = new Map([
  [ERRAND_SUBPAGE_OR_LIST_CONTEXT, ERRAND_CATEGORY_CANONICAL],
  ['심부름완료', ERRAND_CATEGORY_CANONICAL],
  ['상품경매', '상품판매'],
  ['점포거래', '부동산'],
  ['부동산·점포', '부동산'],
]);

/**
 * 메뉴 키·카테고리 문자열 어느 쪽이 와도 수수료 표의 카테고리 키로 정규화.
 * @param {{ menuKey?: string, category?: string }} input
 * @returns {string} 정규화된 카테고리 키(못 찾으면 '')
 */
export function resolveFeeCategoryKey(input = {}) {
  const raw = String(input.category || '').trim();
  const aliased = CATEGORY_ALIASES.get(raw) || raw;
  if (LISTING_FEE_CATEGORY_KEYS.includes(aliased)) return aliased;
  const byMenu = MENU_KEY_TO_CATEGORY.get(String(input.menuKey || '').trim()) || '';
  const byMenuAliased = CATEGORY_ALIASES.get(byMenu) || byMenu;
  if (LISTING_FEE_CATEGORY_KEYS.includes(byMenuAliased)) return byMenuAliased;
  return '';
}

export function isMatchFeeCategory(categoryKey) {
  return MATCH_FEE_CATEGORY_KEYS.includes(String(categoryKey || '').trim());
}

export function buildFeeIdempotencyKey({ kind, menuKey, targetId, loginId }) {
  return [
    String(kind || '').trim(),
    String(menuKey || '').trim(),
    String(targetId || '').trim(),
    String(loginId || '').trim().toLowerCase(),
  ].join(':');
}

/** 관리자 설정 기준 요금 계산 — 등록비는 부가세 포함 합계, 매칭비도 동일 규칙 */
export async function resolveRequiredFee({ kind, categoryKey }, deps) {
  const key = String(categoryKey || '').trim();
  if (!key) return { supplyWon: 0, vatWon: 0, totalWon: 0 };
  if (kind === 'match') {
    if (!isMatchFeeCategory(key)) return { supplyWon: 0, vatWon: 0, totalWon: 0 };
    const { supplyWon, vatWon, totalWon } = await resolveMatchFeeForCategory(key, deps);
    return { supplyWon, vatWon, totalWon };
  }
  const payload = await getListingCategoryRulesResolved(deps);
  const supplyWon = Math.max(0, Math.floor(Number(payload?.rules?.[key]?.feeWon) || 0));
  const vatWon = Math.floor(supplyWon * 0.1);
  return { supplyWon, vatWon, totalWon: supplyWon + vatWon };
}

function feeLabel(kind) {
  return kind === 'match' ? '건당매칭비용' : '건당등록비';
}

/**
 * 결제창 견적 — 금액·잔액·이미 결제한 건 여부.
 */
export async function quoteFee({ kind, categoryKey, targetId, originId, loginId }, ctx) {
  const { deps, pool, registrationApi } = ctx;
  const fee = await resolveRequiredFee({ kind, categoryKey }, deps);
  const balanceWon = await registrationApi.getMemberPointBalanceWon(loginId).catch(() => 0);
  let paidChargeId;
  if (fee.totalWon > 0 && (await feeChargesTableReady(pool))) {
    const existing =
      (targetId ? await findLiveFeeCharge(pool, { kind, targetId, loginId }) : null) ||
      (kind === 'match' && originId
        ? await findLiveMatchFeeChargeByOrigin(pool, { originId, loginId })
        : null);
    if (existing) paidChargeId = existing.id;
  }
  return {
    kind,
    menuKey: categoryKey,
    supplyWon: fee.supplyWon,
    vatWon: fee.vatWon,
    totalWon: fee.totalWon,
    balanceWon,
    insufficient: fee.totalWon > 0 && balanceWon < fee.totalWon && !paidChargeId,
    ...(paidChargeId ? { paidChargeId } : {}),
  };
}

/**
 * 포인트 결제 실행. 멱등 — 같은 (종류·메뉴·대상·회원) 은 1회만 차감된다.
 *
 * @returns {Promise<{ ok: true, charge: object, balanceWon: number, reused?: boolean, free?: boolean }
 *                  | { ok: false, code: string, message: string, quote?: object }>}
 */
export async function chargeFee({ kind, categoryKey, targetId, originId, loginId }, ctx) {
  const { deps, pool, registrationApi } = ctx;
  const uid = String(loginId || '').trim().toLowerCase();
  const target = String(targetId || '').trim();
  if (!uid) return { ok: false, code: 'UNAUTHORIZED', message: '앱 로그인이 필요합니다.' };
  if (!target) return { ok: false, code: 'BAD_TARGET', message: '결제 대상 id 가 필요합니다.' };
  if (!categoryKey) return { ok: false, code: 'BAD_MENU', message: '메뉴 구분이 올바르지 않습니다.' };
  if (kind === 'match' && !String(originId || '').trim()) {
    return { ok: false, code: 'BAD_ORIGIN', message: '원글 id 가 필요합니다.' };
  }

  const fee = await resolveRequiredFee({ kind, categoryKey }, deps);
  if (fee.totalWon <= 0) {
    /** 관리자가 요금을 0으로 둔 상태 — 결제 없이 진행 */
    return { ok: true, free: true, charge: null, balanceWon: await registrationApi.getMemberPointBalanceWon(uid) };
  }
  if (!pool || !(await feeChargesTableReady(pool))) {
    console.warn('[fee] mobile_fee_charges 표가 없어 결제를 거절합니다(038 마이그레이션 필요).');
    return {
      ok: false,
      code: 'FEE_TABLE_UNAVAILABLE',
      message: '결제 시스템을 준비 중입니다. 잠시 후 다시 시도해 주세요.',
    };
  }

  const idempotencyKey = buildFeeIdempotencyKey({ kind, menuKey: categoryKey, targetId: target, loginId: uid });
  const prior = await findFeeChargeByIdempotencyKey(pool, idempotencyKey);
  if (prior && prior.status !== 'refunded') {
    return {
      ok: true,
      reused: true,
      charge: prior,
      balanceWon: await registrationApi.getMemberPointBalanceWon(uid),
    };
  }
  /** 같은 원글에 이미 매칭비를 냈다면(매칭내역 id 만 달라진 재시도) 재사용 */
  if (kind === 'match') {
    const live = await findLiveMatchFeeChargeByOrigin(pool, { originId, loginId: uid });
    if (live) {
      return {
        ok: true,
        reused: true,
        charge: live,
        balanceWon: await registrationApi.getMemberPointBalanceWon(uid),
      };
    }
  }

  const chargeId = crypto.randomUUID();
  const memo = `${feeLabel(kind)} ${categoryKey} (${fee.supplyWon.toLocaleString('ko-KR')}원+VAT ${fee.vatWon.toLocaleString('ko-KR')}원)`;
  const debit = await registrationApi.applyMemberPointDelta({
    loginId: uid,
    direction: 'debit',
    amountWon: fee.totalWon,
    idempotencyKey: `fee:${idempotencyKey}`,
    kind: kind === 'match' ? 'match_fee' : 'listing_fee',
    refId: chargeId,
    memo,
  });
  if (!debit.ok) {
    return {
      ok: false,
      code: debit.code === 'INSUFFICIENT' ? 'INSUFFICIENT_POINT' : debit.code,
      message: debit.message,
      quote: {
        kind,
        menuKey: categoryKey,
        ...fee,
        balanceWon: Math.max(0, Math.floor(Number(debit.pointBalanceWon) || 0)),
        insufficient: true,
      },
    };
  }

  let created;
  try {
    created = await insertFeeCharge(pool, {
      id: chargeId,
      kind,
      menuKey: categoryKey,
      loginId: uid,
      targetId: target,
      originId: originId || null,
      supplyWon: fee.supplyWon,
      vatWon: fee.vatWon,
      totalWon: fee.totalWon,
      status: 'paid',
      idempotencyKey,
      ledgerId: debit.ledgerId,
      memo,
      body: { categoryKey, kind },
    });
  } catch (e) {
    console.error('[fee] 결제 행 저장 실패 — 포인트 즉시 반환', e?.message || e);
    await registrationApi
      .applyMemberPointDelta({
        loginId: uid,
        direction: 'credit',
        amountWon: fee.totalWon,
        idempotencyKey: `fee-rollback:${idempotencyKey}`,
        kind: 'etc',
        refId: chargeId,
        memo: `${feeLabel(kind)} 결제 실패 반환`,
      })
      .catch(() => {});
    return { ok: false, code: 'CHARGE_SAVE_FAILED', message: '결제 처리에 실패했습니다. 다시 시도해 주세요.' };
  }

  return {
    ok: true,
    charge: created.charge,
    balanceWon: debit.pointBalanceWon,
    ...(created.created ? {} : { reused: true }),
  };
}

/**
 * 등록 게이트 — 글 등록 전에 결제 행이 있어야 한다.
 * @returns {Promise<{ allowed: true, charge?: object } | { allowed: false, status: number, body: object }>}
 */
export async function assertListingFeePaid({ menuKey, category, jobId, chargeId, loginId }, ctx) {
  const { deps, pool } = ctx;
  const categoryKey = resolveFeeCategoryKey({ menuKey, category });
  if (!categoryKey) return { allowed: true };
  const fee = await resolveRequiredFee({ kind: 'listing', categoryKey }, deps);
  if (fee.totalWon <= 0) return { allowed: true };
  if (!pool || !(await feeChargesTableReady(pool))) {
    return {
      allowed: false,
      status: 503,
      body: {
        code: 'FEE_TABLE_UNAVAILABLE',
        message: '결제 시스템을 준비 중입니다. 잠시 후 다시 시도해 주세요.',
      },
    };
  }
  const uid = String(loginId || '').trim().toLowerCase();
  if (!uid) {
    return {
      allowed: false,
      status: 401,
      body: { message: '앱 로그인이 필요합니다.', code: 'UNAUTHORIZED' },
    };
  }
  /**
   * 글 id 는 서버에서 확정되므로 클라이언트는 결제 때 만든 `feeChargeId` 를 보낸다.
   * 결제 확인을 누르지 않은 채 등록되지 않도록, 미사용 결제 폴백은 쓰지 않는다.
   */
  const charge =
    (chargeId ? await findFeeChargeById(pool, { id: chargeId, kind: 'listing', loginId: uid }) : null) ||
    (jobId
      ? await findLiveFeeCharge(pool, { kind: 'listing', targetId: String(jobId || ''), loginId: uid })
      : null);
  if (!charge) {
    return {
      allowed: false,
      status: 402,
      body: {
        code: 'LISTING_FEE_REQUIRED',
        message: `${categoryKey} 등록비 결제가 필요합니다.`,
        fee: { ...fee, kind: 'listing', menuKey: categoryKey },
      },
    };
  }
  return { allowed: true, charge };
}

/**
 * 매칭 신청 게이트 — 매칭내역 생성 전에 결제 행이 있어야 한다.
 * 매칭내역 id 가 재시도로 바뀔 수 있어 (원글, 신청자) 조합도 함께 본다.
 */
export async function assertMatchFeePaid({ menuKey, category, matchHistoryId, originId, chargeId, loginId }, ctx) {
  const { deps, pool } = ctx;
  const categoryKey = resolveFeeCategoryKey({ menuKey, category });
  if (!categoryKey || !isMatchFeeCategory(categoryKey)) return { allowed: true };
  const fee = await resolveRequiredFee({ kind: 'match', categoryKey }, deps);
  if (fee.totalWon <= 0) return { allowed: true };
  if (!pool || !(await feeChargesTableReady(pool))) return { allowed: true };
  const uid = String(loginId || '').trim().toLowerCase();
  if (!uid) {
    return {
      allowed: false,
      status: 401,
      body: { message: '앱 로그인이 필요합니다.', code: 'UNAUTHORIZED' },
    };
  }
  const charge =
    (chargeId ? await findFeeChargeById(pool, { id: chargeId, kind: 'match', loginId: uid }) : null) ||
    (matchHistoryId
      ? await findLiveFeeCharge(pool, { kind: 'match', targetId: String(matchHistoryId), loginId: uid })
      : null) ||
    (await findLiveMatchFeeChargeByOrigin(pool, { originId, loginId: uid })) ||
    /** 구버전 앱은 `matchFeeChargeId` 를 못 싣는다 — 방금 낸 미사용 결제로 통과시킨다 */
    (await findRecentUnusedFeeCharge(pool, { kind: 'match', menuKey: categoryKey, loginId: uid }));
  if (!charge) {
    return {
      allowed: false,
      status: 402,
      body: {
        code: 'MATCH_FEE_REQUIRED',
        message: `${categoryKey} 건당매칭비용 결제가 필요합니다.`,
        fee: { ...fee, kind: 'match', menuKey: categoryKey },
      },
    };
  }
  return { allowed: true, charge };
}

/** 등록·매칭 신청이 실제로 저장된 뒤 결제 행을 `consumed` 로 표시 */
export async function consumeFeeCharge(pool, charge, patch = {}) {
  if (!charge?.id) return;
  await markFeeChargeConsumed(pool, charge.id, patch);
}

/**
 * 매칭 신청 취소 환급 — **신청자 본인 취소만** 포인트를 되돌린다.
 *
 * 등록자(글 주인)가 취소하면 신청자의 결제는 유지된다(요구사항: 등록자는 환급 없음).
 * `claimFeeChargeRefund` 의 조건부 UPDATE 로 동시 취소에도 1회만 환급된다.
 *
 * @returns {Promise<{ refunded: boolean, amountWon?: number, chargeId?: string }>}
 */
export async function refundMatchFeeForApplicantCancel(
  { originId, matchHistoryId, chargeId, applicantLoginId, reason },
  ctx,
) {
  const { pool, registrationApi } = ctx;
  const uid = String(applicantLoginId || '').trim().toLowerCase();
  if (!pool || !uid) return { refunded: false };
  if (!(await feeChargesTableReady(pool))) return { refunded: false };

  let charge = null;
  try {
    charge =
      (chargeId ? await findFeeChargeById(pool, { id: chargeId, kind: 'match', loginId: uid }) : null) ||
      (matchHistoryId
        ? await findLiveFeeCharge(pool, { kind: 'match', targetId: String(matchHistoryId), loginId: uid })
        : null) ||
      (originId ? await findLiveMatchFeeChargeByOrigin(pool, { originId, loginId: uid }) : null);
  } catch (e) {
    console.warn('[fee] 환급 대상 조회 실패', e?.message || e);
    return { refunded: false };
  }
  if (!charge || charge.kind !== 'match' || charge.totalWon <= 0) return { refunded: false };

  const claimed = await claimFeeChargeRefund(pool, charge.id, {
    reason: String(reason || '매칭 신청 취소'),
  }).catch((e) => {
    console.warn('[fee] 환급 상태 전이 실패', e?.message || e);
    return false;
  });
  if (!claimed) return { refunded: false };

  const credit = await registrationApi.applyMemberPointDelta({
    loginId: uid,
    direction: 'credit',
    amountWon: charge.totalWon,
    idempotencyKey: `fee-refund:${charge.id}`,
    kind: 'match_fee_refund',
    refId: charge.id,
    memo: `건당매칭비용 환급 (${charge.menuKey})`,
  });
  if (!credit.ok) {
    console.error('[fee] 환급 포인트 반환 실패 — 상태 원복', credit.message);
    await revertFeeChargeRefund(pool, charge.id);
    return { refunded: false };
  }
  await setFeeChargeRefundLedgerId(pool, charge.id, credit.ledgerId);
  return { refunded: true, amountWon: charge.totalWon, chargeId: charge.id };
}
