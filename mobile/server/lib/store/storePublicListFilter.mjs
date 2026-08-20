/**
 * 부동산 공개 목록 필터 — mobile_jobs_store 행만.
 */

const STORE_CATEGORIES = new Set(['부동산', '매장 양도양수']);

function pageLabel(row) {
  return String(row?.matchSourcePage || row?.page || '').trim();
}

export function filterStorePublicListRows(list) {
  if (!Array.isArray(list)) return [];
  return list.filter((row) => {
    if (!row || typeof row !== 'object') return false;
    if (row.isMatchHistory === true) return false;
    if (String(row.isDeleted || '').toLowerCase() === 'true') return false;
    if (String(row.status || '').trim() === '매칭완료') return false;
    const cat = String(row.category || '').trim();
    if (STORE_CATEGORIES.has(cat)) return true;
    return STORE_CATEGORIES.has(pageLabel(row));
  });
}

export const filterStoreTransferPublicListRows = filterStorePublicListRows;
