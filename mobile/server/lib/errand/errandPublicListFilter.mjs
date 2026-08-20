/**
 * GET /api/errand 공개 목록 — 심부름 전용 행 필터 (fiveMenuApiAliases errand 분기와 동일 정책, 메뉴 독립 SSOT).
 */
import { isErrandIsolationTableOriginRow } from '../../../services/errand/errandMatchHistoryRules.mjs';
import { shouldHideErrandListingFromPublic } from '../../../services/errand/errandListingDeadline.mjs';

/**
 * @param {unknown[]} list
 * @returns {Record<string, unknown>[]}
 */
export function filterErrandPublicListRows(list) {
  if (!Array.isArray(list)) return [];
  const nowMs = Date.now();
  return list.filter((j) => {
    if (!j || typeof j !== 'object') return false;
    if (j.isMatchHistory === true) return false;
    if (String(j.status || '').trim() === '매칭완료') return false;
    if (shouldHideErrandListingFromPublic(j, nowMs)) return false;
    return isErrandIsolationTableOriginRow(j);
  });
}
