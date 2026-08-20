/**
 * 구인 공개 목록 필터 — mobile_jobs_guin 행만 대상으로 한다.
 * 다른 메뉴 테이블·공용 jobsRoutes 필터를 쓰지 않는다.
 */

const OTHER_PAGES = new Set([
  '구직',
  '일당',
  '아르바이트',
  '심부름',
  '부동산',
  '상품판매',
  '상품경매',
  '폐업제품',
  '맛대맛',
]);

function pageLabel(row) {
  return String(row?.matchSourcePage || row?.page || '').trim();
}

function isGuinListingRow(row) {
  if (!row || typeof row !== 'object') return false;
  if (row.isMatchHistory === true) return false;
  if (String(row.isDeleted || '').toLowerCase() === 'true') return false;
  if (String(row.status || '').trim() === '매칭완료') return false;

  const page = pageLabel(row);
  if (page && OTHER_PAGES.has(page)) return false;

  const cat = String(row.category || '').trim();
  if (OTHER_PAGES.has(cat)) return false;

  const pay = String(row.payType || '').trim();
  const emp = String(row.employmentType || '').trim();
  if (pay === '일당' || pay === '희망일당' || emp === '일당') return false;
  if (emp === '아르바이트' || pay === '시급' || pay === '희망시급') return false;

  return true;
}

/**
 * @param {unknown[]} list
 * @param {'posting'|'seeker'} wantType
 */
export function filterGuinPublicListRows(list, wantType = 'posting') {
  if (!Array.isArray(list)) return [];
  const wantSeeker = String(wantType || '').trim() === 'seeker';
  return list.filter((row) => {
    if (!isGuinListingRow(row)) return false;
    const t = String(row.type || '').trim();
    if (wantSeeker) return t === 'seeker';
    return t === 'posting' || t === '';
  });
}
