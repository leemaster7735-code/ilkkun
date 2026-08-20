/**
 * 메뉴별 등록비·신청비(콜잡 비용) — 포인트 단위.
 *
 * 「현재 포인트」가 차감 포인트보다 작으면 등록 폼 제출·신청(콜잡) 모두 차단합니다.
 * 결제는 매칭 버튼 클릭 → 결제 팝업 → [결제] 클릭 시 포인트가 *예약 차감(hold)* 되고,
 * **매칭완료** 시점에만 실제로 차감(capture)됩니다.
 * 매칭 취소·미완료·만료 시에는 hold 가 해제되어 포인트가 그대로 반환됩니다.
 */

import { loadPointBalance, savePointBalance } from './paymentClientStore';
import { ERRAND_CATEGORY_CANONICAL, ERRAND_SUBPAGE_OR_LIST_CONTEXT } from '@ilkkun/errand-rules';

/** 모든 메뉴 라벨 — 페이지 타이틀 그대로 사용 */
export type FeeMenuKey =
  | typeof ERRAND_CATEGORY_CANONICAL
  | typeof ERRAND_SUBPAGE_OR_LIST_CONTEXT
  | '구인'
  | '구직'
  | '일당'
  | '아르바이트'
  | '부동산'
  | '폐업제품'
  | '맛대맛'
  | '커뮤니티';

export type MenuFeeRule = {
  /** 등록(공고 게시) 1건당 차감 포인트 */
  registerFee: number;
  /** 콜잡(신청/매칭 시도) 1건당 차감 포인트 */
  applyFee: number;
};

/**
 * 기본 수수료표 — 0 P 로 시작합니다(2026-05 운영 시작 시점).
 *
 *   PC 관리자에 「등록·신청 수수료 설정」 UI 가 추가되기 전까지는 모든 메뉴가 **무료**.
 *   추후 PC 관리자에서 메뉴별로 등록비·콜잡비를 입력하면 `saveMenuFee(menu, rule)` 로
 *   `localStorage.ilkkun_menu_fee_config_v1` 에 저장되어 이 기본값을 즉시 덮어씁니다.
 *
 *   ⓘ 화면에는 결제 팝업이 항상 표시되되, 금액이 0 P 이면 「무료」 배지로 표기하고
 *      포인트 부족 차단 로직도 자동으로 비활성됩니다(0 P 는 누구나 통과).
 */
const DEFAULT_MENU_FEES: Record<FeeMenuKey, MenuFeeRule> = {
  [ERRAND_CATEGORY_CANONICAL]: { registerFee: 0, applyFee: 0 },
  [ERRAND_SUBPAGE_OR_LIST_CONTEXT]: { registerFee: 0, applyFee: 0 },
  구인: { registerFee: 0, applyFee: 0 },
  구직: { registerFee: 0, applyFee: 0 },
  일당: { registerFee: 0, applyFee: 0 },
  아르바이트: { registerFee: 0, applyFee: 0 },
  부동산: { registerFee: 0, applyFee: 0 },
  폐업제품: { registerFee: 0, applyFee: 0 },
  맛대맛: { registerFee: 0, applyFee: 0 },
  커뮤니티: { registerFee: 0, applyFee: 0 },
};

const FEE_STORAGE_KEY = 'ilkkun_menu_fee_config_v1';

/** 운영 모드에서 localStorage 에 저장된 사용자 정의 수수료. 없으면 기본 표 사용. */
function loadCustomFees(): Partial<Record<FeeMenuKey, MenuFeeRule>> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(FEE_STORAGE_KEY);
    if (!raw) return {};
    const obj = JSON.parse(raw);
    if (!obj || typeof obj !== 'object') return {};
    return obj as Partial<Record<FeeMenuKey, MenuFeeRule>>;
  } catch {
    return {};
  }
}

export function saveMenuFee(menu: FeeMenuKey, rule: MenuFeeRule): void {
  if (typeof window === 'undefined') return;
  const next = loadCustomFees();
  next[menu] = {
    registerFee: Math.max(0, Math.floor(Number(rule.registerFee) || 0)),
    applyFee: Math.max(0, Math.floor(Number(rule.applyFee) || 0)),
  };
  window.localStorage.setItem(FEE_STORAGE_KEY, JSON.stringify(next));
}

export function getMenuFee(menu: FeeMenuKey | string): MenuFeeRule {
  const k = String(menu || '') as FeeMenuKey;
  const custom = loadCustomFees()[k];
  if (custom) return custom;
  return DEFAULT_MENU_FEES[k] ?? { registerFee: 0, applyFee: 0 };
}

/** 서버 매칭비 설정 → 로컬 수수료표(`applyFee`) 반영. 실패 시 기존 값 유지 */
export function applyServerMatchFeeRules(
  rules: Record<string, { feeWon?: number } | undefined> | null | undefined,
): void {
  if (!rules || typeof rules !== 'object' || typeof window === 'undefined') return;
  const next = loadCustomFees();
  let changed = false;
  for (const [key, row] of Object.entries(rules)) {
    const feeWon = Math.max(0, Math.floor(Number(row?.feeWon) || 0));
    const k = key as FeeMenuKey;
    const prev = next[k] ?? DEFAULT_MENU_FEES[k] ?? { registerFee: 0, applyFee: 0 };
    if (prev.applyFee === feeWon && next[k]) continue;
    next[k] = { registerFee: prev.registerFee, applyFee: feeWon };
    changed = true;
    /** 심부름은 '심부름'·'심부룸' 두 표기가 모두 조회되므로 함께 맞춘다 */
    if (key === ERRAND_CATEGORY_CANONICAL) {
      const alt = ERRAND_SUBPAGE_OR_LIST_CONTEXT as FeeMenuKey;
      const prevAlt = next[alt] ?? DEFAULT_MENU_FEES[alt];
      next[alt] = { registerFee: prevAlt.registerFee, applyFee: feeWon };
    }
  }
  if (!changed) return;
  window.localStorage.setItem(FEE_STORAGE_KEY, JSON.stringify(next));
  window.dispatchEvent(new CustomEvent('ilkkun-payment-fee-rules'));
}

/**
 * 구직매칭 결제 표시용: `applyFee`를 공급가(결재 포인트)로 보고 부가세 10%·합계 산출.
 * 포인트 hold/차감은 `total` 기준으로 맞춥니다.
 */
export function recruitApplySupplyVatTotal(supplyPoints: number): { supply: number; vat: number; total: number } {
  const supply = Math.max(0, Math.floor(Number(supplyPoints) || 0));
  const vat = Math.floor(supply * 0.1);
  return { supply, vat, total: supply + vat };
}

const RECRUIT_PAYMENT_MENUS = ['구인', '구직', '일당', '아르바이트'] as const;

/** 구인·4메뉴 등록 결제 팝업 제목 */
export function recruitRegisterPaymentTitle(
  menu: string,
  mode: 'job' | 'seeker' = 'job',
): string {
  const m = String(menu || '').trim();
  const isSeeker = mode === 'seeker';
  if (m === '구인') return '구인등록결제';
  if (m === '구직') return '구직등록결제';
  if (m === '일당') return isSeeker ? '일당구직결제' : '일당구인결제';
  if (m === '아르바이트') return isSeeker ? '아르바이트구직결제' : '아르바이트구인결제';
  if ((RECRUIT_PAYMENT_MENUS as readonly string[]).includes(m)) return `${m}등록결제`;
  return `${m || '글'}등록결제`;
}

/** 구인·4메뉴 매칭 신청 결제 팝업 제목 */
export function recruitMatchPaymentTitle(menu: string): string {
  const m = String(menu || '').trim();
  if (m === '구인') return '구인매칭결제';
  if (m === '구직') return '구직매칭결제';
  if (m === '일당') return '일당매칭결제';
  if (m === '아르바이트') return '아르바이트매칭결제';
  if ((RECRUIT_PAYMENT_MENUS as readonly string[]).includes(m)) return `${m}매칭결제`;
  return `${m || '글'}매칭결제`;
}

/* ─────────────────────────────  포인트 hold(에스크로)  ───────────────────────────── */

export type PointHold = {
  /** hold ID — 통상 진행내역 행 ID(matchHistory clone id) 또는 등록 사전 hold ID */
  id: string;
  /** 어떤 메뉴 어떤 단계에서 hold 됐는지 */
  menu: FeeMenuKey | string;
  reason: 'register' | 'apply';
  amount: number;
  /** 보조 표시용 — 매칭원본 listing 의 접수번호 */
  refReceiptNo?: string;
  /** 보조 표시용 — 매칭 행 ID 의 부모 listing ID */
  refOriginId?: string;
  createdAt: number;
  /** 해제 사유 — undefined 면 아직 활성 hold */
  releasedAt?: number;
  releaseReason?: 'captured' | 'refunded';
};

/** 레거시 통합 키 — 읽기 폴백·shared 스코프 */
const HOLDS_KEY_LEGACY = 'ilkkun_payment_point_holds_v1';

const HOLD_MENU_SCOPES = [
  'guin',
  'gujik',
  'daily',
  'alba',
  'errand',
  'auction',
  'storeTransfer',
  'shared',
] as const;

function menuToHoldScope(menu: string): string {
  const m = String(menu || '').trim();
  if (m === '구인') return 'guin';
  if (m === '구직') return 'gujik';
  if (m === '일당') return 'daily';
  if (m === '아르바이트') return 'alba';
  if (m.includes('심부름')) return 'errand';
  if (m === '폐업제품' || m === '상품판매' || m === '상품경매') return 'auction';
  if (m.includes('부동산') || m.includes('양도')) return 'storeTransfer';
  if (m.includes('임대') || m.includes('점포') || m.includes('상가')) return 'storeTransfer';
  return 'shared';
}

function holdsStorageKey(scope: string): string {
  return scope === 'shared' ? HOLDS_KEY_LEGACY : `ilkkun_payment_point_holds_${scope}_v1`;
}

function loadHoldsForScope(scope: string): PointHold[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(holdsStorageKey(scope));
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? (arr as PointHold[]) : [];
  } catch {
    return [];
  }
}

function saveHoldsForScope(scope: string, holds: PointHold[]): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(holdsStorageKey(scope), JSON.stringify(holds));
  window.dispatchEvent(new CustomEvent('ilkkun-payment-holds'));
}

/** 계정 가용 포인트 계산용 — 전 메뉴 hold 합산 (잔액은 계정 공용) */
function loadAllHolds(): PointHold[] {
  const out: PointHold[] = [];
  const seen = new Set<string>();
  for (const scope of HOLD_MENU_SCOPES) {
    for (const h of loadHoldsForScope(scope)) {
      const id = String(h?.id || '').trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      out.push(h);
    }
  }
  return out;
}

/** 활성 hold 의 합계 — 화면에 「가용 포인트」 표기 시 차감용 */
export function getActiveHoldsTotal(): number {
  return loadAllHolds()
    .filter((h) => !h.releasedAt)
    .reduce((s, h) => s + Math.max(0, Math.floor(h.amount || 0)), 0);
}

/** 활성 hold 만 조회 */
export function listActiveHolds(): PointHold[] {
  return loadAllHolds().filter((h) => !h.releasedAt);
}

/**
 * 포인트 예약 차감. 잔액에서 즉시 빼고(가용 = 실잔액 - hold), hold 레코드를 만든다.
 * 잔액 부족 시 throw.
 */
export function holdPoints(
  input: Omit<PointHold, 'createdAt' | 'releasedAt' | 'releaseReason'>,
): PointHold {
  const balance = loadPointBalance();
  const amount = Math.max(0, Math.floor(Number(input.amount) || 0));
  if (balance < amount) {
    throw new Error(`포인트가 부족합니다. (잔액 ${balance.toLocaleString('ko-KR')}P, 필요 ${amount.toLocaleString('ko-KR')}P)`);
  }
  savePointBalance(balance - amount);
  const rec: PointHold = {
    ...input,
    amount,
    createdAt: Date.now(),
  };
  const scope = menuToHoldScope(String(input.menu || ''));
  const all = loadHoldsForScope(scope);
  all.push(rec);
  saveHoldsForScope(scope, all);
  return rec;
}

/** hold 해제(매칭 미완료·취소·만료) — 잔액으로 반환. 메뉴별 저장소에서 id 검색 */
export function releaseHold(id: string, reason: 'refunded' | 'captured' = 'refunded'): boolean {
  const hid = String(id || '').trim();
  if (!hid) return false;
  for (const scope of HOLD_MENU_SCOPES) {
    const all = loadHoldsForScope(scope);
    const idx = all.findIndex((h) => h.id === hid && !h.releasedAt);
    if (idx < 0) continue;
    const h = all[idx];
    if (reason === 'refunded') {
      savePointBalance(loadPointBalance() + Math.max(0, Math.floor(h.amount || 0)));
    }
    all[idx] = { ...h, releasedAt: Date.now(), releaseReason: reason };
    saveHoldsForScope(scope, all);
    return true;
  }
  return false;
}

/** 매칭완료 — 실제 차감(잔액 되돌리지 않음, 소멸 처리) */
export function capturePointHold(id: string): boolean {
  return releaseHold(id, 'captured');
}

/** 매칭 미완료/취소 — 환불 */
export function refundPointHold(id: string): boolean {
  return releaseHold(id, 'refunded');
}

/** holdId 로 특정 hold 조회 (활성·해제 모두 포함) */
export function getPointHold(id: string): PointHold | null {
  return loadAllHolds().find((h) => h.id === id) || null;
}

/** UI 구독 — hold·잔액 변동 모두 */
export function subscribePointHolds(cb: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const fn = () => cb();
  window.addEventListener('ilkkun-payment-holds', fn);
  window.addEventListener('ilkkun-payment-points', fn);
  window.addEventListener('storage', fn);
  return () => {
    window.removeEventListener('ilkkun-payment-holds', fn);
    window.removeEventListener('ilkkun-payment-points', fn);
    window.removeEventListener('storage', fn);
  };
}
