/**
 * 홈 배지 — 내 등록 글 카운트 공용(도메인 무관, peek 행만 받음).
 */
import { rowBlockedByLocalDelete } from '../jobs/deletedJobBlocklist';
import type { HomeMenuCountViewer } from './menuHomeBadgeRegistry';

function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function normName(s: string): string {
  return String(s || '')
    .trim()
    .replace(/\s+/g, ' ');
}

export function isMyListingRow(
  row: Record<string, unknown>,
  viewer: HomeMenuCountViewer,
): boolean {
  if ((row as { isMatchHistory?: boolean }).isMatchHistory === true) return false;
  const uid = String(viewer.authUserId || '').trim();
  const authorUid = String(
    (row as { authorUserId?: string }).authorUserId ||
      (row as { userId?: string }).userId ||
      '',
  ).trim();
  if (uid && authorUid && uid === authorUid) return true;
  const un = normName(viewer.userName || '');
  const name = normName(String((row as { name?: string }).name || ''));
  return !!(un && name && un === name);
}

export function listingStillActive(row: Record<string, unknown>): boolean {
  const endDay = String((row as { adEndDate?: string }).adEndDate || '').trim().slice(0, 10);
  if (!endDay) return true;
  return toISODate(new Date()) <= endDay;
}

export function countMyActiveListings(
  rows: ReadonlyArray<Record<string, unknown>>,
  viewer: HomeMenuCountViewer,
  category: string,
): number {
  let n = 0;
  for (const row of rows) {
    if (String((row as { category?: string }).category || '').trim() !== category) continue;
    if (!isMyListingRow(row, viewer)) continue;
    if (rowBlockedByLocalDelete(row)) continue;
    if (!listingStillActive(row)) continue;
    n += 1;
  }
  return n;
}

export function countInProgressMatchTabRows(
  rows: ReadonlyArray<Record<string, unknown>>,
  isComplete: (row: Record<string, unknown>) => boolean,
): number {
  let n = 0;
  for (const row of rows) {
    if ((row as { isMatchHistory?: boolean }).isMatchHistory !== true) continue;
    if (isComplete(row)) continue;
    n += 1;
  }
  return n;
}
