import type { GuinPostingRow } from './guinTypes';

/** 목록·카드 표시 — recruitTotal 0 방지, 구인 posting 정규화 */
export function normalizeGuinPostingRow(row: GuinPostingRow): GuinPostingRow {
  const r = row as Record<string, unknown>;
  const isPosting =
    String(r.type || '').trim() === 'posting' || String(r.type || '').trim() === '';
  const total = isPosting
    ? Math.max(1, Math.min(5, Number(r.recruitTotal || 1)))
    : Math.max(1, Number(r.recruitTotal || 1));
  const cur = Math.max(0, Number(r.recruitCurrent ?? 0));
  const completed = Math.max(0, Number(r.recruitCompletedCount ?? 0));
  const idleStatus = isPosting ? '구인중' : String(r.status || '').trim() || '대기중';
  const stRaw = String(r.status || '').trim();
  const status =
    isPosting && cur === 0 && completed === 0
      ? stRaw === '매칭중' || stRaw === '매칭완료'
        ? stRaw
        : '구인중'
      : stRaw || idleStatus;
  return {
    ...row,
    type: isPosting ? 'posting' : row.type,
    recruitTotal: total,
    recruitCurrent: cur,
    recruitCompletedCount: completed,
    status,
  } as GuinPostingRow;
}
