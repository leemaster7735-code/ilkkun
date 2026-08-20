/**
 * 구인·구직·일당·아르바이트 — 매칭 신청 시 콜잡 포인트 hold.
 * 심부름 전용 `errandApplyPointHold*` 와 필드명을 분리한다.
 */

export const GUIN_MATCH_APPLY_HOLD_ID_KEY = 'guinMatchApplyHoldId' as const;
export const GUIN_MATCH_APPLY_HOLD_AMOUNT_KEY = 'guinMatchApplyHoldAmount' as const;

const LEGACY_RECRUIT_HOLD_ID_KEY = 'errandApplyPointHoldId';
const LEGACY_RECRUIT_HOLD_AMOUNT_KEY = 'errandApplyPointHoldAmount';

export function readGuinMatchApplyHoldId(
  row: Record<string, unknown> | null | undefined,
): string {
  if (!row) return '';
  return String(
    row[GUIN_MATCH_APPLY_HOLD_ID_KEY] ?? row[LEGACY_RECRUIT_HOLD_ID_KEY] ?? '',
  ).trim();
}

export function readGuinMatchApplyHoldAmount(
  row: Record<string, unknown> | null | undefined,
): number {
  if (!row) return 0;
  const n = Number(
    row[GUIN_MATCH_APPLY_HOLD_AMOUNT_KEY] ?? row[LEGACY_RECRUIT_HOLD_AMOUNT_KEY] ?? 0,
  );
  return Math.max(0, Math.floor(n) || 0);
}

export function guinMatchApplyHoldPatch(
  holdId: string,
  amount: number,
): Record<string, string | number> {
  if (!holdId || amount <= 0) return {};
  return {
    [GUIN_MATCH_APPLY_HOLD_ID_KEY]: holdId,
    [GUIN_MATCH_APPLY_HOLD_AMOUNT_KEY]: amount,
  };
}

export function stripGuinMatchApplyHold<T extends Record<string, unknown>>(job: T): T {
  const o = { ...job } as Record<string, unknown>;
  delete o[GUIN_MATCH_APPLY_HOLD_ID_KEY];
  delete o[GUIN_MATCH_APPLY_HOLD_AMOUNT_KEY];
  delete o[LEGACY_RECRUIT_HOLD_ID_KEY];
  delete o[LEGACY_RECRUIT_HOLD_AMOUNT_KEY];
  return o as T;
}

export function withGuinMatchApplyHold(
  job: Record<string, unknown>,
  holdId: string,
  amount: number,
): Record<string, unknown> {
  return {
    ...stripGuinMatchApplyHold(job),
    ...guinMatchApplyHoldPatch(holdId, amount),
  };
}
