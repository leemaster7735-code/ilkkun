/**
 * APK WebView — 일당 목록 state 가 모달·알림 후 리마운트될 때 카드 유지.
 */
import type { DailyPostingRow } from './dailyTypes';

const KEY = 'ilkkun_daily_v2_postings_v1';
const MAX_ROWS = 40;
const MAX_AGE_MS = 10 * 60 * 1000;

export function loadDailyPostingsFromSession(): DailyPostingRow[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.sessionStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { savedAt?: number; rows?: DailyPostingRow[] };
    const savedAt = Number(parsed?.savedAt || 0);
    if (!savedAt || Date.now() - savedAt > MAX_AGE_MS) return [];
    const rows = parsed?.rows;
    return Array.isArray(rows) ? rows.slice(0, MAX_ROWS) : [];
  } catch {
    return [];
  }
}

export function saveDailyPostingsToSession(rows: DailyPostingRow[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(
      KEY,
      JSON.stringify({ savedAt: Date.now(), rows: rows.slice(0, MAX_ROWS) }),
    );
  } catch {
    /* quota */
  }
}
