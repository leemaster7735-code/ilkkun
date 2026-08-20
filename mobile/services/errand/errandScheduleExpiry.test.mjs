/**
 * 심부름 시작일·시작시각 만료 — 목록 자동 숨김
 */
import assert from 'node:assert/strict';
import test from 'node:test';

function toH24FromAmPm(h12, ampm) {
  const ap = String(ampm || '').trim();
  if (!Number.isFinite(h12) || h12 < 1 || h12 > 12) return null;
  if (ap === '오전') return h12 === 12 ? 0 : h12;
  if (ap === '오후') return h12 === 12 ? 12 : h12 + 12;
  return null;
}

function getErrandTaskStartDateTime(item) {
  const startIso = String(item.errandTaskStartDate || item.errandTaskEndDate || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startIso)) return null;
  const [y, mo, d] = startIso.split('-').map(Number);
  const ap = String(item.errandTaskTimeAmPm || '').trim();
  const h12 = parseInt(String(item.errandTaskTimeHour ?? '').replace(/\D/g, ''), 10);
  const mi = parseInt(String(item.errandTaskTimeMinute ?? '').replace(/\D/g, ''), 10);
  const h24 = toH24FromAmPm(h12, ap);
  if (h24 != null && Number.isFinite(mi) && mi >= 0 && mi <= 59) {
    return new Date(y, mo - 1, d, h24, mi, 0, 0);
  }
  return new Date(y, mo - 1, d, 23, 59, 59, 999);
}

function isErrandImmediateAvailable(item) {
  const v = item?.errandReservation;
  return v === true || v === 'true' || v === 1 || v === '1';
}

function isErrandScheduleExpired(item, now) {
  if (!item || typeof item !== 'object') return false;
  const taskAt = getErrandTaskStartDateTime(item);
  if (!taskAt || !Number.isFinite(taskAt.getTime())) return false;
  return now.getTime() >= taskAt.getTime();
}

test('시작 시각이 지나면 목록 만료 (2026-07-15 19:34 vs 20:49)', () => {
  const item = {
    errandTaskStartDate: '2026-07-15',
    errandTaskEndDate: '2026-07-20', // 종료일이 미래여도 시작 시각 기준
    errandTaskTimeAmPm: '오후',
    errandTaskTimeHour: '07',
    errandTaskTimeMinute: '34',
  };
  const now = new Date(2026, 6, 15, 20, 49, 0, 0);
  assert.equal(isErrandScheduleExpired(item, now), true);
});

test('시작 시각 전이면 목록 유지', () => {
  const item = {
    errandTaskStartDate: '2026-07-15',
    errandTaskEndDate: '2026-07-15',
    errandTaskTimeAmPm: '오후',
    errandTaskTimeHour: '07',
    errandTaskTimeMinute: '34',
  };
  const now = new Date(2026, 6, 15, 19, 33, 0, 0);
  assert.equal(isErrandScheduleExpired(item, now), false);
});

test('즉시가능+일정 — 일정 지나면 목록 만료', () => {
  const item = {
    errandReservation: true,
    errandTaskStartDate: '2026-07-15',
    errandTaskTimeAmPm: '오후',
    errandTaskTimeHour: '07',
    errandTaskTimeMinute: '34',
  };
  const now = new Date(2026, 6, 15, 20, 49, 0, 0);
  assert.equal(isErrandScheduleExpired(item, now), true);
});

test('즉시가능-only(일정 없음)는 만료 안 함', () => {
  const item = { errandReservation: true };
  const now = new Date(2026, 6, 15, 20, 49, 0, 0);
  assert.equal(isErrandScheduleExpired(item, now), false);
});

test('2026-07-17 오전 10:34 — 다음날 목록 제외', () => {
  const item = {
    errandTaskStartDate: '2026-07-17',
    errandTaskTimeAmPm: '오전',
    errandTaskTimeHour: '10',
    errandTaskTimeMinute: '34',
  };
  const now = new Date(2026, 6, 18, 9, 0, 0, 0);
  assert.equal(isErrandScheduleExpired(item, now), true);
});
