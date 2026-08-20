import type { LiveMatchingAdminPayload } from '../admin/liveMatchingAdminApi';
import { isErrandCategoryRow } from '@ilkkun/errand-rules';

type AnyJob = Record<string, unknown>;

function tradeKindFromCat(cat: string): '부동산' | '폐업제품' | null {
  if (cat === '부동산' || cat.includes('부동산') || cat.includes('양도') || cat.includes('임대') || cat.includes('점포') || cat.includes('상가')) return '부동산';
  if (cat === '폐업제품' || cat === '상품판매' || cat === '상품경매') return '폐업제품';
  return null;
}

/**
 * 모바일 `GET /api/admin/live-matching` 행을 관제 지도용 postings/seekers 로 변환합니다.
 * - 거래류(부동산·폐업제품): 주소만 있으면 trade 핀 후보
 * - 구인/구직/일당/알바/심부름 매칭: `target` + 양쪽 `loc` 있을 때 화살표 후보 (`isMatching: true`)
 */
export function liveMatchingPayloadToMonitorJobs(payload: LiveMatchingAdminPayload): {
  postings: AnyJob[];
  seekers: AnyJob[];
} {
  const rows = [...(payload.personal ?? []), ...(payload.corporate ?? [])];
  const postings: AnyJob[] = [];
  const seekers: AnyJob[] = [];

  for (const r of rows) {
    const cat = String(r.category ?? '').trim();
    const loc = String(r.loc ?? '').trim();
    const tgt = r.target;
    const tgtLoc = tgt ? String(tgt.loc ?? '').trim() : '';
    const ext = r as Record<string, unknown>;

    const trKind = tradeKindFromCat(cat);
    if (trKind && loc) {
      const catNorm =
        trKind === '부동산' ? '부동산' : '폐업제품';
      const row: AnyJob = {
        id: `live-m-${r.id}`,
        category: catNorm,
        name: r.name,
        title: r.name,
        address: loc,
        image: r.image,
        status: r.status,
      };
      const auctionFrom = String(ext.auctionFromAddress ?? ext.departureAddress ?? '').trim();
      const auctionTo = String(
        ext.auctionTradeAddress ?? ext.tradeLocationAddress ?? ext.auctionToAddress ?? '',
      ).trim();
      if (trKind === '폐업제품') {
        if (auctionFrom && auctionTo && auctionFrom !== auctionTo) {
          row.address = auctionFrom;
          row.tradeLocationAddress = auctionTo;
        } else if (tgtLoc && loc !== tgtLoc) {
          row.address = loc;
          row.tradeLocationAddress = tgtLoc;
        }
      }
      postings.push(row);
      continue;
    }

    if (!tgt || !loc || !tgtLoc) continue;

    const isErrand = isErrandCategoryRow({ category: cat });

    if (r.role === 'Employer') {
      const job: AnyJob = {
        id: `live-p-${r.id}`,
        category: cat || '구인',
        name: r.name,
        title: r.name,
        employmentType: String(r.employmentType ?? ''),
        payType: String(ext.payType ?? ''),
        isMatching: true,
        matchCounterpartName: tgt.name,
        matchCounterpartAddress: tgtLoc,
        image: r.image,
        matchReason: String(ext.matchReason ?? ext.matchingReason ?? r.status ?? '').trim() || undefined,
      };
      if (isErrand) {
        job.errandDepartureRoad = loc;
        job.errandDestinationRoad = tgtLoc;
        job.address = loc;
      } else {
        job.address = loc;
      }
      postings.push(job);
    } else {
      seekers.push({
        id: `live-s-${r.id}`,
        type: 'seeker',
        category: cat || '구직',
        name: r.name,
        address: loc,
        isMatching: true,
        matchCounterpartName: tgt.name,
        matchCounterpartAddress: tgtLoc,
        image: r.image,
        matchReason: String(ext.matchReason ?? ext.matchingReason ?? r.status ?? '').trim() || undefined,
      });
    }
  }

  return { postings, seekers };
}

export function mergeMonitorJobsById<T extends Record<string, unknown>>(base: T[], extra: T[]): T[] {
  const map = new Map<string, T>();
  for (const x of base) map.set(String(x.id ?? ''), x);
  for (const x of extra) {
    const k = String(x.id ?? '');
    if (k) map.set(k, x);
  }
  return [...map.values()];
}
