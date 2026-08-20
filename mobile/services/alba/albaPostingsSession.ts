/**
 * APK WebView — 아르바이트 목록 state 가 모달·알림 후 리마운트될 때 카드 유지.
 */
import type { AlbaPostingRow } from './albaTypes';
import { filterOutDeletedJobs } from './albaDeletedJobs';

const KEY = 'ilkkun_alba_v2_postings_v1';
const MAX_ROWS = 40;
const MAX_AGE_MS = 10 * 60 * 1000;

export function loadAlbaPostingsFromSession(): AlbaPostingRow[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.sessionStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { savedAt?: number; rows?: AlbaPostingRow[] };
    const savedAt = Number(parsed?.savedAt || 0);
    if (!savedAt || Date.now() - savedAt > MAX_AGE_MS) return [];
    const rows = parsed?.rows;
    if (!Array.isArray(rows)) return [];
    return filterOutDeletedJobs(rows as Record<string, unknown>[]) // deleted jobs must not reappear from session
      .slice(0, MAX_ROWS) as AlbaPostingRow[];
  } catch {
    return [];
  }
}

export function saveAlbaPostingsToSession(rows: AlbaPostingRow[]): void {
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
