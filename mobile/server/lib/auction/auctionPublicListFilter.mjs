/**
 * 상품판매 공개 목록 필터 — mobile_jobs_auction 행만.
 */

const AUCTION_CATEGORIES = new Set(['폐업제품', '상품판매', '상품경매']);

function pageLabel(row) {
  return String(row?.matchSourcePage || row?.page || '').trim();
}

export function filterAuctionPublicListRows(list) {
  if (!Array.isArray(list)) return [];
  return list.filter((row) => {
    if (!row || typeof row !== 'object') return false;
    if (row.isMatchHistory === true) return false;
    if (String(row.isDeleted || '').toLowerCase() === 'true') return false;
    if (String(row.status || '').trim() === '매칭완료') return false;
    const cat = String(row.category || '').trim();
    if (AUCTION_CATEGORIES.has(cat)) return true;
    return AUCTION_CATEGORIES.has(pageLabel(row));
  });
}

export const filterCloseoutPublicListRows = filterAuctionPublicListRows;
