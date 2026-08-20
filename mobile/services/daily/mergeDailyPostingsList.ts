/**
 * 일당 목록 — 서버 GET 직후 로컬 등록·수정 행이 사라지지 않도록 병합.
 */
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { preserveRecruitListingIdentityFields } from './dailyMatchHelpers';
import { filterOutDeletedJobs } from './dailyDeletedJobs';
import {
  loadPendingLocalListingsForMerge,
  prunePendingLocalListingsPresentOnServer,
} from './dailyPendingListings';
import type { DailyPostingRow } from './dailyTypes';
import { normalizeDailyPostingRow } from './normalizeDailyPosting';
import { shouldShowOnDailyLiveList } from './dailyListingVisibility';

const LOCAL_CREATE_PROTECT_MS = 120_000;

const DAILY_SCHEDULE_FIELD_KEYS = [
  'interviewStartDate',
  'interviewEndDate',
  'interviewTime',
  'interviewHireAfter',
  'postingScheduleType',
  'commuteImmediate',
  'commuteNegotiable',
  'commuteStartDate',
  'commuteEndDate',
] as const;

/** 오프라인 캐시·ifSig 304 병합 시 면접·출근 필드가 빠지면 로컬 스냅샷 유지 */
function preserveDailyScheduleFields<T extends Record<string, unknown>>(
  next: T,
  prev?: Record<string, unknown> | null,
): T {
  if (!prev) return next;
  const out = { ...next } as T & Record<string, unknown>;
  for (const key of DAILY_SCHEDULE_FIELD_KEYS) {
    const nextVal = (next as Record<string, unknown>)[key];
    const prevVal = (prev as Record<string, unknown>)[key];
    const isBoolKey = key === 'interviewHireAfter' || key === 'commuteImmediate' || key === 'commuteNegotiable';
    const nextMissing =
      nextVal == null ||
      (typeof nextVal === 'string' && !String(nextVal).trim()) ||
      (isBoolKey && nextVal !== true && String(nextVal).toLowerCase() !== 'true');
    const prevPresent =
      prevVal != null &&
      (isBoolKey
        ? prevVal === true || String(prevVal).toLowerCase() === 'true'
        : String(prevVal).trim() !== '');
    if (nextMissing && prevPresent) {
      out[key] = prevVal;
    }
  }
  return out;
}

function isDailyOriginRow(row: Record<string, unknown>): boolean {
  if ((row as any).isMatchHistory) return false;
  const t = String((row as any).type || '').trim();
  return t === 'posting' || t === 'seeker' || t === '';
}

/** 서버 목록 + session pending + 최근 로컬 state */
export function mergeDailyPostingsList(
  prev: DailyPostingRow[],
  serverRows: DailyPostingRow[],
): DailyPostingRow[] {
  const server = (serverRows || []).filter((r) =>
    isDailyOriginRow(r as Record<string, unknown>),
  ) as DailyPostingRow[];
  try {
    prunePendingLocalListingsPresentOnServer(server as Record<string, unknown>[]);
  } catch {
    /* ignore */
  }

  const seen = new Set(server.map((r) => String(getItemId(r))));
  const out: DailyPostingRow[] = [...server];
  const now = Date.now();

  for (const p of loadPendingLocalListingsForMerge()) {
    if (!isDailyOriginRow(p)) continue;
    const id = String(getItemId(p));
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.unshift(p as DailyPostingRow);
  }

  const serverReceipts = new Set(
    server.map((r) => String((r as any).listingReceiptNo || '').trim()).filter(Boolean),
  );

  for (const p of prev || []) {
    if (!isDailyOriginRow(p as Record<string, unknown>)) continue;
    const id = String(getItemId(p));
    if (!id) continue;
    const receipt = String((p as any).listingReceiptNo || '').trim();
    const pending = (p as any)._dailyLocalPending === true;
    const lts = Number((p as any)._localUpdatedAt || 0);
    const recent = lts > 0 && now - lts <= LOCAL_CREATE_PROTECT_MS;
    if (!pending && !recent) continue;
    if (seen.has(id)) continue;
    if (receipt && serverReceipts.has(receipt)) continue;
    seen.add(id);
    out.unshift(p);
  }

  const filtered = filterOutDeletedJobs(out as Record<string, unknown>[]) as DailyPostingRow[];
  const prevById = new Map(
    (prev || []).map((p) => [String(getItemId(p)), p as Record<string, unknown>]),
  );
  return filtered
    .map((r) => {
      const id = String(getItemId(r));
      const merged = preserveDailyScheduleFields(
        preserveRecruitListingIdentityFields(
          r as Record<string, unknown>,
          prevById.get(id),
        ),
        prevById.get(id),
      );
      return normalizeDailyPostingRow(merged as DailyPostingRow);
    })
    .filter((r) => shouldShowOnDailyLiveList(r as Record<string, unknown>));
}
