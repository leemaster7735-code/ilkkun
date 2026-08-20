import { isErrandIsolationTableOriginRow } from '../../services/errand/errandMatchHistoryRules.mjs';

function isProductAuctionCategory(cat) {
  const c = String(cat || '').trim();
  return c === '폐업제품' || c === '상품판매' || c === '상품경매';
}

/**
 * @param {unknown[]} list
 * @param {'guin'|'auction'|'errand'|'match'|'alba'|'storeTransfer'|'lease'|'daily'|undefined} menuSegment
 * @param {Function} isErrandCategoryRow
 */
export function filterJobsListForMenuSegment(list, menuSegment, isErrandCategoryRow) {
  if (!menuSegment || menuSegment === 'match') return list;
  if (!Array.isArray(list)) return [];
  return list.filter((j) => {
    if (!j || typeof j !== 'object') return false;
    if (menuSegment !== 'match' && j.isMatchHistory === true) return false;

    /** 매칭완료(종료) 원글은 공개 라이브 목록에서 제외.
     *  recruitCompletedCount 등 슬롯 수치가 어긋난 레거시·고아 행(소유자 id 누락 등)도
     *  status 로 확실히 숨겨, 완료된 글이 "구인중/매칭중"처럼 계속 노출되는 것을 막는다.
     *  매칭 탭(menuSegment==='match')은 위에서 이미 반환되어 영향 없음. */
    if (String(j.status || '').trim() === '매칭완료') return false;

    const cat = String(j.category || '').trim();

    if (menuSegment === 'guin') {
      if (isErrandCategoryRow(j)) return false;
      if (isProductAuctionCategory(cat)) return false;
      const pay = String(j.payType || '').trim();
      const emp = String(j.employmentType || '').trim();
      const page = String(j.page || j.matchSourcePage || '').trim();
      if (pay === '일당' || pay === '희망일당' || emp === '일당' || page === '일당' || cat === '일당') {
        return false;
      }
      if (emp === '아르바이트' || page === '아르바이트' || cat === '아르바이트') return false;
      if (pay === '시급' || pay === '희망시급') return false;
      if (page === '구직' || cat === '구직') return false;
      const t = String(j.type || '').trim();
      if (t === 'seeker') return false;
      return true;
    }

    if (menuSegment === 'auction') {
      return isProductAuctionCategory(cat);
    }

    if (menuSegment === 'alba') {
      const pay = String(j.payType || '').trim();
      const emp = String(j.employmentType || '').trim();
      const page = String(j.page || j.matchSourcePage || '').trim();
      if (pay === '일당' || pay === '희망일당' || emp === '일당') return false;
      if (emp === '아르바이트') return true;
      if (emp === '임시직') return pay === '시급' || pay === '희망시급' || pay === '주급';
      return pay === '시급' || pay === '희망시급' || page === '아르바이트' || cat === '아르바이트';
    }

    if (menuSegment === 'daily') {
      const pay = String(j.payType || '').trim();
      const emp = String(j.employmentType || '').trim();
      const page = String(j.page || j.matchSourcePage || '').trim();
      if (emp === '아르바이트' || emp === '임시직') return false;
      return pay === '일당' || pay === '희망일당' || emp === '일당' || page === '일당' || cat === '일당';
    }

    if (menuSegment === 'gujik') {
      if (isErrandCategoryRow(j)) return false;
      if (isProductAuctionCategory(cat)) return false;
      const page = String(j.page || j.matchSourcePage || '').trim();
      const t = String(j.type || '').trim();
      return t === 'seeker' || page === '구직' || cat === '구직';
    }

    if (menuSegment === 'storeTransfer') {
      return cat === '부동산' || cat === '매장 양도양수';
    }

    
    if (menuSegment === 'errand') {
      return isErrandIsolationTableOriginRow(j);
    }

    return true;
  });
}
