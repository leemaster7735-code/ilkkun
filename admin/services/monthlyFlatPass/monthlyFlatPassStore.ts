/**
 * PC 관리자 — 월정액(무제한 등록) 패스 등록·조회
 * 현재는 localStorage 기준. 모바일·서버 연동 시 `@ilkkun/api` 계약 및
 * `mobile/docs/MOBILE_LISTING_FEE_MONTHLY_PASS_API.md` 를 따름.
 */

import {
  MONTHLY_FLAT_PASS_RECORDS_LOCAL_STORAGE_KEY,
  listingVatWonFromSupply,
  type MonthlyFlatMemberKind,
  type MonthlyFlatPassRecord,
} from '@ilkkun/api';

const STORAGE_KEY = MONTHLY_FLAT_PASS_RECORDS_LOCAL_STORAGE_KEY;
const CHANGE_EVENT = 'ilkkun-monthly-flat-pass-changed';

export type { MonthlyFlatMemberKind, MonthlyFlatPassRecord };

function safeParse(raw: string | null): MonthlyFlatPassRecord[] {
  if (raw == null || raw === '') return [];
  try {
    const j = JSON.parse(raw) as unknown;
    if (!Array.isArray(j)) return [];
    const out: MonthlyFlatPassRecord[] = [];
    for (const row of j) {
      if (!row || typeof row !== 'object') continue;
      const r = row as Record<string, unknown>;
      const id = String(r.id || '').trim();
      if (!id) continue;
      const mk = String(r.memberKind || '') === '기업회원' ? '기업회원' : '개인회원';
      let exV = Math.max(0, Math.floor(Number(r.monthlyFeeExVatWon) || 0));
      let vat = Math.max(0, Math.floor(Number(r.monthlyVatWon) || 0));
      const legacyWon = Math.max(0, Math.floor(Number((r as { monthlyFeeWon?: unknown }).monthlyFeeWon) || 0));
      if (exV <= 0 && legacyWon > 0) {
        exV = legacyWon;
      }
      if (exV > 0 && vat <= 0) {
        vat = listingVatWonFromSupply(exV);
      }
      let tot = Math.max(0, Math.floor(Number(r.monthlyFeeTotalWon) || 0));
      if (tot <= 0 && (exV > 0 || vat > 0)) {
        tot = exV + vat;
      }
      out.push({
        id,
        memberKind: mk,
        loginId: String(r.loginId || '').trim(),
        personName: String(r.personName || '').trim(),
        tradeName: String(r.tradeName || '').trim(),
        phone: String(r.phone || '').trim(),
        monthlyFeeExVatWon: exV,
        monthlyVatWon: vat,
        monthlyFeeTotalWon: tot,
        periodStartYmd: String(r.periodStartYmd || '').slice(0, 10),
        periodEndYmd: String(r.periodEndYmd || '').slice(0, 10),
        registeredAtMs: Math.max(0, Math.floor(Number(r.registeredAtMs) || 0)),
      });
    }
    return out.sort((a, b) => b.registeredAtMs - a.registeredAtMs);
  } catch {
    return [];
  }
}

export function getMonthlyFlatPassRecords(): MonthlyFlatPassRecord[] {
  if (typeof localStorage === 'undefined') return [];
  return safeParse(localStorage.getItem(STORAGE_KEY));
}

export function setMonthlyFlatPassRecords(next: MonthlyFlatPassRecord[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* quota */
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function addMonthlyFlatPassRecord(rec: Omit<MonthlyFlatPassRecord, 'id' | 'registeredAtMs'> & { id?: string }): MonthlyFlatPassRecord {
  const id = rec.id?.trim() || `mfp_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  const full: MonthlyFlatPassRecord = {
    ...rec,
    id,
    registeredAtMs: Date.now(),
  };
  const all = getMonthlyFlatPassRecords();
  setMonthlyFlatPassRecords([full, ...all]);
  return full;
}

export function removeMonthlyFlatPassRecord(id: string): void {
  const all = getMonthlyFlatPassRecords().filter((r) => r.id !== id);
  setMonthlyFlatPassRecords(all);
}

export function subscribeMonthlyFlatPass(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const h = () => onChange();
  window.addEventListener(CHANGE_EVENT, h);
  window.addEventListener('storage', h);
  return () => {
    window.removeEventListener(CHANGE_EVENT, h);
    window.removeEventListener('storage', h);
  };
}

/** YYYY-MM-DD 문자열이 구간 [fromYmd, toYmd] 안에 있으면 true (끝점 포함) */
export function ymdInInclusive(ymd: string, fromYmd: string, toYmd: string): boolean {
  const y = ymd.trim().slice(0, 10);
  const a = fromYmd.trim().slice(0, 10);
  const b = toYmd.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(y)) return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(a) || !/^\d{4}-\d{2}-\d{2}$/.test(b)) return true;
  return y >= a && y <= b;
}

/** 기간이 검색 구간과 겹치는 레코드(월회원 집계용) */
export function recordOverlapsSearchRange(
  r: MonthlyFlatPassRecord,
  searchFromYmd: string,
  searchToYmd: string,
): boolean {
  const sf = searchFromYmd.trim().slice(0, 10);
  const st = searchToYmd.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(sf) || !/^\d{4}-\d{2}-\d{2}$/.test(st)) return true;
  const rs = r.periodStartYmd.slice(0, 10);
  const re = r.periodEndYmd.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(rs) || !/^\d{4}-\d{2}-\d{2}$/.test(re)) return false;
  return !(re < sf || rs > st);
}

export function aggregateInRange(
  rows: MonthlyFlatPassRecord[],
  searchFromYmd: string,
  searchToYmd: string,
): { count: number; feeSum: number } {
  const filtered = rows.filter((r) => recordOverlapsSearchRange(r, searchFromYmd, searchToYmd));
  const feeSum = filtered.reduce((s, r) => s + (Number(r.monthlyFeeTotalWon) || 0), 0);
  return { count: filtered.length, feeSum };
}

export function filterInfoRows(
  rows: MonthlyFlatPassRecord[],
  opts: {
    regFromYmd: string;
    regToYmd: string;
    nameQ: string;
    tradeQ: string;
  },
): MonthlyFlatPassRecord[] {
  const nq = opts.nameQ.trim().toLowerCase();
  const tq = opts.tradeQ.trim().toLowerCase();
  return rows.filter((r) => {
    const regYmd = new Date(r.registeredAtMs).toISOString().slice(0, 10);
    if (!ymdInInclusive(regYmd, opts.regFromYmd, opts.regToYmd)) return false;
    if (nq && !r.personName.toLowerCase().includes(nq)) return false;
    if (tq && !r.tradeName.toLowerCase().includes(tq)) return false;
    return true;
  });
}

/** 시작일 기준 한 달 후 전일(대략 30일) — ISO 날짜 */
export function addOneMonthEndYmd(startYmd: string): string {
  const s = startYmd.slice(0, 10);
  const d = new Date(`${s}T12:00:00`);
  if (Number.isNaN(d.getTime())) return s;
  const e = new Date(d);
  e.setMonth(e.getMonth() + 1);
  e.setDate(e.getDate() - 1);
  return e.toISOString().slice(0, 10);
}
