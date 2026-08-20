/**
 * 아르바이트 공개 목록 필터 — mobile_jobs_alba 행만. posting·seeker 모두.
 */

function pageLabel(row) {
  return String(row?.matchSourcePage || row?.page || '').trim();
}

export function filterAlbaPublicListRows(list) {
  if (!Array.isArray(list)) return [];
  return list.filter((row) => {
    if (!row || typeof row !== 'object') return false;
    if (row.isMatchHistory === true) return false;
    if (String(row.isDeleted || '').toLowerCase() === 'true') return false;
    if (String(row.status || '').trim() === '매칭완료') return false;

    const pay = String(row.payType || '').trim();
    const emp = String(row.employmentType || '').trim();
    if (pay === '일당' || pay === '희망일당' || emp === '일당') return false;
    if (emp === '아르바이트') return true;
    if (emp === '임시직') return pay === '시급' || pay === '희망시급' || pay === '주급';
    const page = pageLabel(row);
    const cat = String(row.category || '').trim();
    return pay === '시급' || pay === '희망시급' || page === '아르바이트' || cat === '아르바이트';
  });
}
