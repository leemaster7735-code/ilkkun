/**
 * 구직 목록 — 서버 GET 직후 로컬 등록·수정 행이 사라지지 않도록 병합.
 */
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { preserveRecruitListingIdentityFields } from './gujikMatchHelpers';
import { filterOutDeletedJobs } from './gujikDeletedJobs';
import {
  loadPendingLocalListingsForMerge,
  prunePendingLocalListingsPresentOnServer,
} from './gujikPendingListings';
import type { GujikPostingRow } from './gujikTypes';
import { normalizeGujikPostingRow } from './normalizeGujikPosting';
import { shouldShowOnGujikLiveList, isGujikMenuSegmentRow } from './gujikListingVisibility';

const LOCAL_CREATE_PROTECT_MS = 120_000;

/** 서버 목록 + session pending + 최근 로컬 state */
export function mergeGujikPostingsList(
  prev: GujikPostingRow[],
  serverRows: GujikPostingRow[],
): GujikPostingRow[] {
  const server = (serverRows || []).filter((r) =>
    isGujikMenuSegmentRow(r as Record<string, unknown>),
  ) as GujikPostingRow[];
  try {
    prunePendingLocalListingsPresentOnServer(server as Record<string, unknown>[]);
  } catch {
    /* ignore */
  }

  const seen = new Set(server.map((r) => String(getItemId(r))));
  const out: GujikPostingRow[] = [...server];
  const now = Date.now();

  for (const p of loadPendingLocalListingsForMerge()) {
    if (!isGujikMenuSegmentRow(p)) continue;
    const id = String(getItemId(p));
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.unshift(p as GujikPostingRow);
  }

  const serverReceipts = new Set(
    server.map((r) => String((r as any).listingReceiptNo || '').trim()).filter(Boolean),
  );

  for (const p of prev || []) {
    if (!isGujikMenuSegmentRow(p as Record<string, unknown>)) continue;
    const id = String(getItemId(p));
    if (!id) continue;
    const receipt = String((p as any).listingReceiptNo || '').trim();
    const pending = (p as any)._gujikLocalPending === true;
    const lts = Number((p as any)._localUpdatedAt || 0);
    const recent = lts > 0 && now - lts <= LOCAL_CREATE_PROTECT_MS;
    if (!pending && !recent) continue;
    if (seen.has(id)) continue;
    if (receipt && serverReceipts.has(receipt)) continue;
    seen.add(id);
    out.unshift(p);
  }

  const filtered = filterOutDeletedJobs(out as Record<string, unknown>[]) as GujikPostingRow[];
  const prevById = new Map(
    (prev || []).map((p) => [String(getItemId(p)), p as Record<string, unknown>]),
  );
  return filtered
    .map((r) => {
      const id = String(getItemId(r));
      const merged = preserveRecruitListingIdentityFields(
        r as Record<string, unknown>,
        prevById.get(id),
      );
      return normalizeGujikPostingRow(merged as GujikPostingRow);
    })
    .filter((r) => shouldShowOnGujikLiveList(r as Record<string, unknown>));
}
