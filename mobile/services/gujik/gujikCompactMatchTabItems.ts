/**
 * 매칭내역 페이지 — 전체 jobs 목록을 state 에 넣지 않고 MH + 필요한 원글만 유지(렉 완화).
 */

function isMatchHistoryRow(r: Record<string, unknown> | null | undefined): boolean {
  if (!r) return false;
  if (r.isMatchHistory === true) return true;
  return (
    String(r.isMatchHistory ?? '')
      .trim()
      .toLowerCase() === 'true'
  );
}

export function compactGujikMatchTabItems(
  rows: ReadonlyArray<Record<string, unknown>>,
): Record<string, unknown>[] {
  if (!rows.length) return [];
  const mh: Record<string, unknown>[] = [];
  const originIds = new Set<string>();
  const originReceipts = new Set<string>();
  for (const r of rows) {
    if (!isMatchHistoryRow(r)) continue;
    mh.push({ ...r, isMatchHistory: true });
    const oid = String(r.matchOriginId || '').trim();
    if (oid) originIds.add(oid);
    const rc = String(r.listingReceiptNo || '').trim();
    if (rc) originReceipts.add(rc);
  }
  if (!originIds.size && !originReceipts.size) return mh.length ? mh : [...rows];
  const origins: Record<string, unknown>[] = [];
  const seenOriginIds = new Set<string>();
  for (const r of rows) {
    if (r?.isMatchHistory === true) continue;
    const id = String(r?.id ?? '').trim();
    const rc = String(r?.listingReceiptNo || '').trim();
    const byId = id && originIds.has(id);
    const byReceipt = rc && originReceipts.has(rc);
    if (!byId && !byReceipt) continue;
    const dedupeKey = id || rc;
    if (dedupeKey && seenOriginIds.has(dedupeKey)) continue;
    if (dedupeKey) seenOriginIds.add(dedupeKey);
    origins.push(r);
  }
  return [...mh, ...origins];
}
