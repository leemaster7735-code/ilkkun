/**
 * 심부름 원글 신청 인원 — `errandApplyCount` 단일 진실.
 * 옛 데이터의 `recruitCurrent` 는 읽기 fallback 만 허용(신규 저장 금지).
 */
export function readErrandApplyCount(
  row: Record<string, unknown> | null | undefined,
): number {
  if (!row) return 0;
  const n = Number((row as { errandApplyCount?: unknown }).errandApplyCount);
  if (Number.isFinite(n) && (row as { errandApplyCount?: unknown }).errandApplyCount != null) {
    return Math.max(0, Math.floor(n));
  }
  const legacy = Number((row as { recruitCurrent?: unknown }).recruitCurrent ?? 0);
  return Math.max(0, Math.floor(legacy) || 0);
}

export function patchErrandApplyCount(nextCount: number): {
  errandApplyCount: number;
} {
  return { errandApplyCount: Math.max(0, Math.floor(nextCount) || 0) };
}
