/**
 * 행의 matchSourcePage/page 로 메뉴별 삭제 차단 목록에 기록.
 * 진행내역·공용 헬퍼에서 공용 deletedJobBlocklist 대신 사용.
 */
import {
  markJobDeletedLocally as markGuin,
  unmarkJobDeletedLocally as unmarkGuin,
  isJobDeletedLocally as isGuin,
} from '../guin/guinDeletedJobs';
import {
  markJobDeletedLocally as markGujik,
  unmarkJobDeletedLocally as unmarkGujik,
  isJobDeletedLocally as isGujik,
} from '../gujik/gujikDeletedJobs';
import {
  markJobDeletedLocally as markDaily,
  unmarkJobDeletedLocally as unmarkDaily,
  isJobDeletedLocally as isDaily,
} from '../daily/dailyDeletedJobs';
import {
  markJobDeletedLocally as markAlba,
  unmarkJobDeletedLocally as unmarkAlba,
  isJobDeletedLocally as isAlba,
} from '../alba/albaDeletedJobs';
import {
  markJobDeletedLocally as markErrand,
  unmarkJobDeletedLocally as unmarkErrand,
  isJobDeletedLocally as isErrand,
} from '../errand/errandDeletedJobs';
import {
  markJobDeletedLocally as markAuction,
  unmarkJobDeletedLocally as unmarkAuction,
  isJobDeletedLocally as isAuction,
} from '../auction/auctionDeletedJobs';
import { createMenuDeletedJobs } from './createMenuDeletedJobs';

const progressApi = createMenuDeletedJobs('progress');
const storeApi = createMenuDeletedJobs('storeTransfer');

function pageLabelOf(row: Record<string, unknown> | null | undefined): string {
  if (!row) return '';
  return String(
    (row as { matchSourcePage?: unknown }).matchSourcePage ||
      (row as { page?: unknown }).page ||
      (row as { category?: unknown }).category ||
      '',
  ).trim();
}

function isRealEstatePage(page: string): boolean {
  return (
    page.includes('부동산') ||
    page.includes('양도') ||
    page.includes('임대') ||
    page.includes('점포') ||
    page.includes('상가')
  );
}

function markForPage(page: string, id: string): void {
  if (page === '구인') markGuin(id);
  else if (page === '구직') markGujik(id);
  else if (page === '일당') markDaily(id);
  else if (page === '아르바이트') markAlba(id);
  else if (page.includes('심부름')) markErrand(id);
  else if (page === '폐업제품' || page === '상품경매' || page === '상품판매') markAuction(id);
  else if (isRealEstatePage(page)) storeApi.markJobDeletedLocally(id);
  else progressApi.markJobDeletedLocally(id);
}

/** 진행내역·동기 이벤트 — 행 메타로 메뉴별 차단 */
export function markJobDeletedLocallyForRow(
  rowOrId: Record<string, unknown> | string | number | null | undefined,
  pageHint?: string,
): void {
  if (rowOrId != null && typeof rowOrId === 'object') {
    const id = String((rowOrId as { id?: unknown }).id ?? '').trim();
    if (!id) return;
    markForPage(pageLabelOf(rowOrId) || String(pageHint || '').trim(), id);
    return;
  }
  const id = String(rowOrId ?? '').trim();
  if (!id) return;
  markForPage(String(pageHint || '').trim(), id);
}

/** 어느 메뉴 차단 목록에든 있으면 true (목록 필터용) */
export function isJobDeletedLocally(id: string | number | null | undefined): boolean {
  const s = String(id ?? '').trim();
  if (!s) return false;
  return (
    isGuin(s) ||
    isGujik(s) ||
    isDaily(s) ||
    isAlba(s) ||
    isErrand(s) ||
    isAuction(s) ||
    storeApi.isJobDeletedLocally(s) ||
    progressApi.isJobDeletedLocally(s)
  );
}

export function unmarkJobDeletedLocally(id: string | number | null | undefined): boolean {
  const s = String(id ?? '').trim();
  if (!s) return false;
  let any = false;
  any = unmarkGuin(s) || any;
  any = unmarkGujik(s) || any;
  any = unmarkDaily(s) || any;
  any = unmarkAlba(s) || any;
  any = unmarkErrand(s) || any;
  any = unmarkAuction(s) || any;
  any = storeApi.unmarkJobDeletedLocally(s) || any;
  any = progressApi.unmarkJobDeletedLocally(s) || any;
  return any;
}

export function filterOutDeletedJobs<T extends Record<string, unknown>>(
  rows: T[],
  getId: (row: T) => unknown = (r) => (r as { id?: unknown })?.id,
): T[] {
  return rows.filter((r) => !isJobDeletedLocally(getId(r) as string | number));
}
