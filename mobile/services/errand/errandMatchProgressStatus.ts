/**
 * 심부름 MH 진행 상태 — recruitMatchProgressStatus 미사용.
 */
import { inferErrandMatchHistoryStatus } from './errandMatchHistoryRules';

export type ErrandProgressStep =
  | '확정대기'
  | '매칭중'
  | '일정협의중'
  | '매칭확정'
  | '매칭완료'
  | '매칭실패';

export function resolveErrandMatchProgressStep(
  row: Record<string, unknown> | null | undefined,
): ErrandProgressStep {
  if (!row) return '확정대기';
  return inferErrandMatchHistoryStatus(row) as ErrandProgressStep;
}

export function isErrandMatchFullyComplete(
  row: Record<string, unknown> | null | undefined,
): boolean {
  if (!row) return false;
  const st = String(row.status || '').trim();
  if (st === '매칭완료') return true;
  if (Number(row.errandCompletedAt || 0) > 0) return true;
  return Boolean(row.errandPosterCompleteDone && row.errandRunnerCompleteDone);
}

export function isErrandMatchCancelDisabled(
  row: Record<string, unknown> | null | undefined,
): boolean {
  if (!row) return true;
  if (isErrandMatchFullyComplete(row)) return true;
  const st = String(row.status || '').trim();
  return st === '매칭확정';
}

export function errandMatchProgressLabel(
  row: Record<string, unknown> | null | undefined,
): string {
  return resolveErrandMatchProgressStep(row);
}
