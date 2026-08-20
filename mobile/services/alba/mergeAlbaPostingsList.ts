/**
 * 아르바이트 목록 — 서버 GET 직후 로컬 등록·수정 행이 사라지지 않도록 병합.
 */
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { preserveRecruitListingIdentityFields } from './albaMatchHelpers';
import { filterOutDeletedJobs } from './albaDeletedJobs';
import {
  loadPendingLocalListingsForMerge,
  prunePendingLocalListingsPresentOnServer,
} from './albaPendingListings';
import type { AlbaPostingRow } from './albaTypes';
import { normalizeAlbaPostingRow } from './normalizeAlbaPosting';
import { shouldShowOnAlbaLiveList } from './albaListingVisibility';

const LOCAL_CREATE_PROTECT_MS = 120_000;

function isAlbaOriginRow(row: Record<string, unknown>): boolean {
  if ((row as any).isMatchHistory) return false;
  const t = String((row as any).type || '').trim();
  return t === 'posting' || t === 'seeker' || t === '';
}

/** 서버 목록 + session pending + 최근 로컬 state */
export function mergeAlbaPostingsList(
  prev: AlbaPostingRow[],
  serverRows: AlbaPostingRow[],
): AlbaPostingRow[] {
  const server = (serverRows || []).filter((r) =>
    isAlbaOriginRow(r as Record<string, unknown>),
  ) as AlbaPostingRow[];
  try {
    prunePendingLocalListingsPresentOnServer(server as Record<string, unknown>[]);
  } catch {
    /* ignore */
  }

  const seen = new Set(server.map((r) => String(getItemId(r))));
  const out: AlbaPostingRow[] = [...server];
  const now = Date.now();

  for (const p of loadPendingLocalListingsForMerge()) {
    if (!isAlbaOriginRow(p)) continue;
    const id = String(getItemId(p));
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.unshift(p as AlbaPostingRow);
  }

  const serverReceipts = new Set(
    server.map((r) => String((r as any).listingReceiptNo || '').trim()).filter(Boolean),
  );

  for (const p of prev || []) {
    if (!isAlbaOriginRow(p as Record<string, unknown>)) continue;
    const id = String(getItemId(p));
    if (!id) continue;
    const receipt = String((p as any).listingReceiptNo || '').trim();
    const pending = (p as any)._albaLocalPending === true;
    const lts = Number((p as any)._localUpdatedAt || 0);
    const recent = lts > 0 && now - lts <= LOCAL_CREATE_PROTECT_MS;
    if (!pending && !recent) continue;
    if (seen.has(id)) continue;
    if (receipt && serverReceipts.has(receipt)) continue;
    seen.add(id);
    out.unshift(p);
  }

  const filtered = filterOutDeletedJobs(out as Record<string, unknown>[]) as AlbaPostingRow[];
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
      return normalizeAlbaPostingRow(merged as AlbaPostingRow);
    })
    .filter((r) => shouldShowOnAlbaLiveList(r as Record<string, unknown>));
}
