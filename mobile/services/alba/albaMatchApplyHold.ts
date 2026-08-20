/**
 * 아르바이트·구직·일당·아르바이트 — 매칭 신청 시 콜잡 포인트 hold.
 * 심부름 전용 `errandApplyPointHold*` 와 필드명을 분리한다.
 */

export const ALBA_MATCH_APPLY_HOLD_ID_KEY = 'albaMatchApplyHoldId' as const;
export const ALBA_MATCH_APPLY_HOLD_AMOUNT_KEY = 'albaMatchApplyHoldAmount' as const;

const LEGACY_RECRUIT_HOLD_ID_KEY = 'errandApplyPointHoldId';
const LEGACY_RECRUIT_HOLD_AMOUNT_KEY = 'errandApplyPointHoldAmount';

export function readAlbaMatchApplyHoldId(
  row: Record<string, unknown> | null | undefined,
): string {
  if (!row) return '';
  return String(
    row[ALBA_MATCH_APPLY_HOLD_ID_KEY] ?? row[LEGACY_RECRUIT_HOLD_ID_KEY] ?? '',
  ).trim();
}

export function readAlbaMatchApplyHoldAmount(
  row: Record<string, unknown> | null | undefined,
): number {
  if (!row) return 0;
  const n = Number(
    row[ALBA_MATCH_APPLY_HOLD_AMOUNT_KEY] ?? row[LEGACY_RECRUIT_HOLD_AMOUNT_KEY] ?? 0,
  );
  return Math.max(0, Math.floor(n) || 0);
}

export function albaMatchApplyHoldPatch(
  holdId: string,
  amount: number,
): Record<string, string | number> {
  if (!holdId || amount <= 0) return {};
  return {
    [ALBA_MATCH_APPLY_HOLD_ID_KEY]: holdId,
    [ALBA_MATCH_APPLY_HOLD_AMOUNT_KEY]: amount,
  };
}

export function stripAlbaMatchApplyHold<T extends Record<string, unknown>>(job: T): T {
  const o = { ...job } as Record<string, unknown>;
  delete o[ALBA_MATCH_APPLY_HOLD_ID_KEY];
  delete o[ALBA_MATCH_APPLY_HOLD_AMOUNT_KEY];
  delete o[LEGACY_RECRUIT_HOLD_ID_KEY];
  delete o[LEGACY_RECRUIT_HOLD_AMOUNT_KEY];
  return o as T;
}

export function withAlbaMatchApplyHold(
  job: Record<string, unknown>,
  holdId: string,
  amount: number,
): Record<string, unknown> {
  return {
    ...stripAlbaMatchApplyHold(job),
    ...albaMatchApplyHoldPatch(holdId, amount),
  };
}
