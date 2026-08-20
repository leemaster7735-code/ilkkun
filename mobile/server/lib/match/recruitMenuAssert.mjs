/**
 * 메뉴별 매칭 API — 원글·MH 가 해당 메뉴 DB 스코프인지 검증.
 */
import { jobToMenuKey } from '../jobToMenuKey.mjs';

/**
 * @param {Record<string, unknown>|null|undefined} row
 * @param {{ menuKey: string; sourcePage: string }} spec
 * @param {'origin'|'mh'} kind
 */
function assertRecruitMenuSourcePage(row, spec) {
  const src = String(row.matchSourcePage || row.page || '').trim();
  const cat = String(row.category || '').trim();
  if (src && src !== spec.sourcePage && cat && cat !== spec.sourcePage) {
    throw new Error('MENU_SCOPE_MISMATCH');
  }
  if (src && src !== spec.sourcePage) {
    throw new Error('MENU_SCOPE_MISMATCH');
  }
  if (!src && cat && cat !== spec.sourcePage) {
    throw new Error('MENU_SCOPE_MISMATCH');
  }
}

export function assertRecruitMenuRow(row, spec, kind = 'origin') {
  if (!row || typeof row !== 'object') {
    throw new Error(kind === 'mh' ? 'MATCH_HISTORY_NOT_FOUND' : 'ORIGIN_NOT_FOUND');
  }
  if (kind === 'mh') {
    if (row.isMatchHistory !== true) {
      throw new Error('MATCH_HISTORY_NOT_FOUND');
    }
    /** MH 는 메뉴별 `mobile_jobs_*_match`. 출처 메뉴는 matchSourcePage 로 검증. */
    assertRecruitMenuSourcePage(row, spec);
    return;
  }
  if (row.isMatchHistory === true) {
    throw new Error('ORIGIN_NOT_FOUND');
  }
  const mk = jobToMenuKey(row);
  if (mk !== spec.menuKey) {
    throw new Error('MENU_SCOPE_MISMATCH');
  }
  /** 격리 테이블 키가 맞으면 legacy `category:기타`·page 누락 원글 허용 */
  const src = String(row.matchSourcePage || row.page || '').trim();
  const cat = String(row.category || '').trim();
  if (src && src !== spec.sourcePage) {
    throw new Error('MENU_SCOPE_MISMATCH');
  }
  if (!src && cat && cat !== spec.sourcePage && cat !== '기타') {
    throw new Error('MENU_SCOPE_MISMATCH');
  }
}
