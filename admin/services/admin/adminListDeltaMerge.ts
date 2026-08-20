/**
 * 관리자 목록 — 전체 교체 대신 id 기준 델타 병합(깜빡임·렌더 부담 감소)
 */
export function mergeAdminRowsById<T extends { id: string }>(
  prev: T[],
  next: T[],
  opts?: { removeMissing?: boolean },
): T[] {
  if (!next.length) return opts?.removeMissing ? [] : prev;
  const nextMap = new Map(next.map((r) => [String(r.id), r]));
  const out: T[] = [];
  const seen = new Set<string>();

  for (const row of prev) {
    const id = String(row.id);
    const hit = nextMap.get(id);
    if (hit) {
      out.push(hit);
      seen.add(id);
    } else if (!opts?.removeMissing) {
      out.push(row);
    }
  }

  for (const row of next) {
    const id = String(row.id);
    if (!seen.has(id)) {
      out.push(row);
      seen.add(id);
    }
  }

  return out;
}
