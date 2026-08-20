/**
 * 심부름 목록 마감일(등록 필수) — 협상용 errandDeadlineAt 과 분리.
 */

export const ERRAND_LISTING_UNFILLED_STATUS = '미체결';
export const ERRAND_LISTING_UNFILLED_ERRAND_STATUS = 'unfilled';

/** 매칭·완료 진행 중이면 마감으로 미체결 전환하지 않음 */
const LIVE_MATCH_STATUSES = new Set([
  '매칭중',
  '확정대기',
  '일정협의중',
  '매칭확정',
  '매칭완료',
]);

export function combineErrandListingDeadlineLocalDateTime(dateIso, ampm, hour12, minute) {
  const d = String(dateIso || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
  const ap = String(ampm || '').trim() === '오후' ? '오후' : '오전';
  let h12 = parseInt(String(hour12 ?? '').replace(/\D/g, ''), 10);
  let min = parseInt(String(minute ?? '').replace(/\D/g, ''), 10);
  if (!Number.isFinite(h12) || h12 < 1 || h12 > 12) return null;
  if (!Number.isFinite(min) || min < 0 || min > 59) return null;
  let h24 = h12 % 12;
  if (ap === '오후') h24 += 12;
  const [y, m, day] = d.split('-').map((x) => parseInt(x, 10));
  const dt = new Date(y, m - 1, day, h24, min, 0, 0);
  if (Number.isNaN(dt.getTime())) return null;
  return dt;
}

export function resolveErrandListingDeadlineAtMs(row) {
  if (!row || typeof row !== 'object') return 0;
  const raw = Number(row.errandListingDeadlineAt);
  if (Number.isFinite(raw) && raw > 0) return raw;
  const dt = combineErrandListingDeadlineLocalDateTime(
    String(row.errandListingDeadlineDate || ''),
    String(row.errandListingDeadlineTimeAmPm || ''),
    String(row.errandListingDeadlineTimeHour || ''),
    String(row.errandListingDeadlineTimeMinute || ''),
  );
  return dt ? dt.getTime() : 0;
}

export function isErrandListingUnfilledStatus(row) {
  const st = String(row?.status || '').trim();
  const es = String(row?.errandStatus || '').trim();
  return st === ERRAND_LISTING_UNFILLED_STATUS || es === ERRAND_LISTING_UNFILLED_ERRAND_STATUS;
}

/** 공개 목록에 보이면 안 되는 마감·미체결 원글 */
export function shouldHideErrandListingFromPublic(row, nowMs = Date.now()) {
  if (!row || row.isMatchHistory === true) return false;
  if (isErrandListingUnfilledStatus(row)) return true;
  const st = String(row.status || '').trim();
  if (LIVE_MATCH_STATUSES.has(st)) return false;
  const es = String(row.errandStatus || '').trim();
  if (es === 'matching' || es === 'matched') return false;
  const deadline = resolveErrandListingDeadlineAtMs(row);
  return deadline > 0 && deadline <= nowMs;
}

/** 대기중/open 계열만 미체결로 전환 가능 */
export function canExpireErrandListingToUnfilled(row, nowMs = Date.now()) {
  if (!row || row.isMatchHistory === true) return false;
  if (isErrandListingUnfilledStatus(row)) return false;
  const st = String(row.status || '').trim();
  if (LIVE_MATCH_STATUSES.has(st)) return false;
  const es = String(row.errandStatus || '').trim();
  if (es === 'matching' || es === 'matched') return false;
  const statusOk = !st || st === '대기중' || st === '구인중';
  const errandStatusOk = !es || es === 'open';
  if (!statusOk || !errandStatusOk) return false;
  const deadline = resolveErrandListingDeadlineAtMs(row);
  return deadline > 0 && deadline <= nowMs;
}

export function errandListingDeadlineDayKeyKst(row) {
  const ts = resolveErrandListingDeadlineAtMs(row);
  if (!ts) return null;
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(ts));
}
