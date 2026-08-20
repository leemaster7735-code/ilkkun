/**
 * 심부름 목록 poll·reload — 변경 없을 때 setState 스킵(리렌더·merge 발열 방지).
 */
import { getItemId } from '../../components/mobile/utils/itemHelpers';

function rowPollSig(row: Record<string, unknown>): string {
  const id = String(getItemId(row) ?? '').trim();
  const r = row as Record<string, unknown>;
  return [
    id,
    String(r.status ?? ''),
    String(r.matchStatus ?? ''),
    String(r.applyCount ?? r.applicantCount ?? ''),
    String(r.pendingApplicantCount ?? ''),
    String(r.matchOriginId ?? ''),
    String(r.updatedAt ?? r._localUpdatedAt ?? ''),
    String(r.errandDispatchStatus ?? ''),
    String(r.listingDeadline ?? ''),
  ].join('\u001f');
}

/** merge 후 목록 — 순서·표시 필드 동일하면 true */
export function errandMergedListUnchanged(
  prev: ReadonlyArray<Record<string, unknown>>,
  next: ReadonlyArray<Record<string, unknown>>,
): boolean {
  if (prev.length !== next.length) return false;
  for (let i = 0; i < prev.length; i += 1) {
    if (rowPollSig(prev[i]!) !== rowPollSig(next[i]!)) return false;
  }
  return true;
}
