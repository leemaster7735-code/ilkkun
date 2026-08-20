/**
 * 구인 목록 — 서버 GET 직후 로컬 등록·수정 행이 사라지지 않도록 병합.
 */
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { preserveRecruitListingIdentityFields } from './guinSlots';
import { filterOutDeletedJobs, rowBlockedByLocalDelete } from './guinDeletedJobs';
import {
  loadPendingLocalListingsForMerge,
  prunePendingLocalListingsPresentOnServer,
} from './guinPendingListings';
import type { GuinPostingRow } from './guinTypes';
import { normalizeGuinPostingRow } from './normalizeGuinPosting';
import { shouldShowOnGuinLiveList } from './guinListingVisibility';

function isGuinPosting(row: Record<string, unknown>): boolean {
  if ((row as any).isMatchHistory) return false;
  const t = String((row as any).type || '').trim();
  return t === 'posting' || t === '';
}

/**   + session pending +     */
export function mergeGuinPostingsList(
  prev: GuinPostingRow[],
  serverRows: GuinPostingRow[],
): GuinPostingRow[] {
  const server = (serverRows || []).filter((r) =>
    isGuinPosting(r as Record<string, unknown>),
  ).filter(
    (r) =>
      !rowBlockedByLocalDelete(r as Record<string, unknown>) &&
      shouldShowOnGuinLiveList(r as Record<string, unknown>),
  ) as GuinPostingRow[];
  try {
    prunePendingLocalListingsPresentOnServer(server as Record<string, unknown>[]);
  } catch {
    /* ignore */
  }

  const seen = new Set(server.map((r) => String(getItemId(r))));
  const out: GuinPostingRow[] = [...server];

  for (const p of loadPendingLocalListingsForMerge()) {
    if (!isGuinPosting(p)) continue;
    if (!shouldShowOnGuinLiveList(p)) continue;
    const id = String(getItemId(p));
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.unshift(p as GuinPostingRow);
  }

  const JUST_REGISTERED_MS = 2 * 60 * 1000;

  function keepPrevLocalGuinRow(p: Record<string, unknown>): boolean {
    if ((p as { _guinLocalPending?: boolean })._guinLocalPending === true) return true;
    const ts = Number((p as { _localUpdatedAt?: unknown })._localUpdatedAt || 0);
    return ts > 0 && Date.now() - ts < JUST_REGISTERED_MS;
  }

  const serverReceipts = new Set(
    server.map((r) => String((r as any).listingReceiptNo || '').trim()).filter(Boolean),
  );

  for (const p of prev || []) {
    if (!isGuinPosting(p as Record<string, unknown>)) continue;
    if (!shouldShowOnGuinLiveList(p as Record<string, unknown>)) continue;
    const id = String(getItemId(p));
    if (!id) continue;
    const receipt = String((p as any).listingReceiptNo || '').trim();
    if (!keepPrevLocalGuinRow(p as Record<string, unknown>)) continue;
    if (seen.has(id)) continue;
    if (receipt && serverReceipts.has(receipt)) continue;
    seen.add(id);
    out.unshift(p);
  }

  const filtered = filterOutDeletedJobs(out as Record<string, unknown>[]) as GuinPostingRow[];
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
      return normalizeGuinPostingRow(merged as GuinPostingRow);
    })
    .filter((r) => shouldShowOnGuinLiveList(r as Record<string, unknown>));
}
