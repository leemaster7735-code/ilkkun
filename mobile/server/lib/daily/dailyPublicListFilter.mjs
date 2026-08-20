/**
 * 일당 공개 목록 필터 — mobile_jobs_daily 행만. posting·seeker 모두.
 */

function pageLabel(row) {
  return String(row?.matchSourcePage || row?.page || '').trim();
}

export function filterDailyPublicListRows(list) {
  if (!Array.isArray(list)) return [];
  return list.filter((row) => {
    if (!row || typeof row !== 'object') return false;
    if (row.isMatchHistory === true) return false;
    if (String(row.isDeleted || '').toLowerCase() === 'true') return false;
    if (String(row.status || '').trim() === '매칭완료') return false;

    const emp = String(row.employmentType || '').trim();
    if (emp === '아르바이트' || emp === '임시직') return false;

    const pay = String(row.payType || '').trim();
    const page = pageLabel(row);
    const cat = String(row.category || '').trim();
    return (
      pay === '일당' ||
      pay === '희망일당' ||
      emp === '일당' ||
      page === '일당' ||
      cat === '일당'
    );
  });
}
