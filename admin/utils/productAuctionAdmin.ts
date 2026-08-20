/**
 * PC 관리자 상품경매 화면 — 모바일 `closureAuctionPage.ts`·`SubPageView` 분류 규칙과 맞춤.
 */

import { isErrandCategoryRow } from '@ilkkun/errand-rules';

export function isProductAuctionCategory(cat: unknown): boolean {
  const c = String(cat || '').trim();
  return c === '폐업제품' || c === '상품판매' || c === '상품경매';
}

export function auctionEndOfDayMs(iso: string): number {
  const d = new Date(`${iso}T23:59:59`);
  return d.getTime();
}

export function getAuctionCountdownParts(
  endMs: number,
  nowMs: number,
): { kind: 'closed' } | { kind: 'open'; d: number; h: number; m: number; s: number } {
  const diff = endMs - nowMs;
  if (diff <= 0) return { kind: 'closed' };
  const sec = Math.floor(diff / 1000);
  return {
    kind: 'open',
    d: Math.floor(sec / 86400),
    h: Math.floor((sec % 86400) / 3600),
    m: Math.floor((sec % 3600) / 60),
    s: sec % 60,
  };
}

export function formatAuctionCountdown(endMs: number, nowMs: number): string {
  const parts = getAuctionCountdownParts(endMs, nowMs);
  if (parts.kind === 'closed') return '마감됨';
  const { d, h, m, s } = parts;
  return `${d}일 ${h}시간 ${String(m).padStart(2, '0')}분 ${String(s).padStart(2, '0')}초`;
}

export function getAuctionStartDigits(item: Record<string, unknown>): string {
  return String(item.payAmount ?? '').replace(/\D/g, '');
}

export function getAuctionCurrentDigits(item: Record<string, unknown>): string {
  const cur = String(item.auctionCurrentPrice ?? '').replace(/\D/g, '');
  if (cur) return cur;
  return getAuctionStartDigits(item);
}

export function getAuctionListingStartIso(item: Record<string, unknown>): string | null {
  const s = item.adStartDate;
  if (typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const createdAt = item.createdAt;
  if (typeof createdAt === 'string' || typeof createdAt === 'number') {
    const d = new Date(createdAt);
    if (!isNaN(d.getTime())) return d.toISOString().split('T')[0];
  }
  const date = item.date;
  if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)) return date;
  return null;
}

export function defaultAuctionEndFromStartInclusive7(startIso: string): string {
  const d = new Date(`${startIso}T12:00:00`);
  if (isNaN(d.getTime())) return startIso;
  d.setDate(d.getDate() + 6);
  return d.toISOString().split('T')[0];
}

export function getAuctionListingEndIso(item: Record<string, unknown>): string | null {
  const e = item.adEndDate;
  if (typeof e === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e)) return e;
  const start = getAuctionListingStartIso(item);
  if (start) return defaultAuctionEndFromStartInclusive7(start);
  return null;
}

/** 모바일 `isProductAuctionMatchHistoryRow` 와 동일 */
export function isProductAuctionMatchHistoryRow(item: Record<string, unknown>): boolean {
  if (isErrandCategoryRow(item)) return false;
  const oid = String(item?.matchOriginId ?? '').trim();
  if (!oid) return false;
  if (item?.isAuctionMatchHistory === true) return true;
  return String(item?.category ?? '').trim() === '폐업제품';
}

function numMs(v: unknown): number {
  if (typeof v === 'number' && Number.isFinite(v) && v > 0) return v;
  if (typeof v === 'string') {
    const n = Date.parse(v);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

export function auctionCountdownClosed(item: Record<string, unknown>, nowMs: number): boolean {
  const endIso = getAuctionListingEndIso(item);
  if (!endIso) return false;
  return getAuctionCountdownParts(auctionEndOfDayMs(endIso), nowMs).kind === 'closed';
}

export function isTerminalAuctionListing(item: Record<string, unknown>): boolean {
  const o = String(item.auctionOutcome || '').trim();
  const au = !!item.auctionAutoDeliveryUnsold;
  return o === 'sold' || o === 'unsold' || au;
}

export function isLiveAuctionRow(item: Record<string, unknown>, nowMs: number): boolean {
  if (isProductAuctionMatchHistoryRow(item)) return false;
  if (!isProductAuctionCategory(item.category)) return false;
  if (isTerminalAuctionListing(item)) return false;
  return !auctionCountdownClosed(item, nowMs);
}

export function partitionAuctionMonitorRows(
  rows: Record<string, unknown>[],
  nowMs: number,
): { live: Record<string, unknown>[]; completed: Record<string, unknown>[] } {
  const all = rows.filter((r) => isProductAuctionCategory(r.category));
  const live: Record<string, unknown>[] = [];
  const completed: Record<string, unknown>[] = [];
  const mhOriginConsumed = new Set<string>();

  for (const row of all) {
    if (isProductAuctionMatchHistoryRow(row)) {
      const oid = String(row.matchOriginId ?? '').trim();
      if (oid) mhOriginConsumed.add(oid);
      completed.push(row);
    }
  }

  for (const row of all) {
    if (isProductAuctionMatchHistoryRow(row)) continue;
    const id = String(row.id ?? '').trim();
    if (isLiveAuctionRow(row, nowMs)) {
      live.push(row);
      continue;
    }
    if (id && mhOriginConsumed.has(id)) continue;
    completed.push(row);
  }

  return { live, completed };
}

export function completionTimestampMs(row: Record<string, unknown>, nowMs: number): number {
  const explicit =
    numMs(row.auctionTradeCompletedAt) ||
    numMs(row.matchedAt) ||
    numMs(row.auctionSoldAt) ||
    numMs(row.updatedAt);
  if (explicit) return explicit;
  const endIso = getAuctionListingEndIso(row);
  if (endIso && auctionCountdownClosed(row, nowMs)) return auctionEndOfDayMs(endIso);
  return 0;
}

export function completionDayKeyKst(row: Record<string, unknown>, nowMs: number): string | null {
  const ts = completionTimestampMs(row, nowMs);
  if (!ts) {
    const endIso = getAuctionListingEndIso(row);
    return endIso && /^\d{4}-\d{2}-\d{2}$/.test(endIso) ? endIso : null;
  }
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(ts));
}

export function todayKeyKst(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function outcomeLabel(row: Record<string, unknown>, nowMs: number): string {
  const au = !!row.auctionAutoDeliveryUnsold;
  const st = String(row.status || '').trim();
  if (row.auctionOutcome === 'sold' && !au) {
    if (row.auctionTradeCompletedAt || st === '매칭완료') return '낙찰·거래완료';
    return '낙찰';
  }
  if (row.auctionOutcome === 'unsold' || au) return '유찰';
  if (auctionCountdownClosed(row, nowMs)) return '경매마감';
  return '종료';
}

export function formatWonFromDigits(digits: string): string {
  const n = Number(String(digits || '').replace(/\D/g, ''));
  if (!Number.isFinite(n) || n <= 0) return '—';
  return `${n.toLocaleString('ko-KR')}원`;
}
