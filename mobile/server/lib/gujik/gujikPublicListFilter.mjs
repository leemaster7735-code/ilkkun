/**
 * 구직 공개 목록 필터 — mobile_jobs_search 행만.
 */

function pageLabel(row) {
  return String(row?.matchSourcePage || row?.page || '').trim();
}

export function filterGujikPublicListRows(list) {
  if (!Array.isArray(list)) return [];
  return list.filter((row) => {
    if (!row || typeof row !== 'object') return false;
    if (row.isMatchHistory === true) return false;
    if (String(row.isDeleted || '').toLowerCase() === 'true') return false;
    if (String(row.status || '').trim() === '매칭완료') return false;

    const page = pageLabel(row);
    const cat = String(row.category || '').trim();
    if (page === '심부름' || cat === '심부름') return false;
    if (cat === '폐업제품' || cat === '상품판매' || cat === '상품경매') return false;
    if (page === '일당' || page === '아르바이트' || page === '구인') return false;

    const t = String(row.type || '').trim();
    return t === 'seeker' || page === '구직' || cat === '구직';
  });
}
