/**
 * 심부름 단건 조회(GET /api/errand/:id) 개인정보 보호.
 *
 * 이 라우트는 권한 검사가 없어(공개 상세) 글 id 만 알면 body JSONB 전체가 내려간다.
 * 매칭 당사자(등록자·신청자)가 아니면 연락처·이메일·주민등록번호·신분증 사진·개인 주소를
 * 응답에서 제거한다. 지도용 출발·도착 좌표/도로명은 목록에서도 공개되므로 유지한다
 * (라이더가 오퍼를 판단하려면 필요 — 연락처는 매칭 확정 후 별도 화면에서 공개).
 */

import { isErrandNegotiationParticipant } from '../jobUtils.mjs';
import { isErrandCategoryRow } from '../../../services/errand/errandMatchHistoryRules.mjs';

/** 당사자가 아니면 응답에서 제거할 키 */
const OUTSIDER_MASK_KEYS = [
  'phone',
  'phoneNumber',
  'mobile',
  'contact',
  'email',
  'residentId',
  'residentIdFront',
  'residentIdBack',
  'rrn',
  'idPhoto',
  'idCardPhoto',
  'address',
  'addressDetail',
  'applicantPhone',
  'applicantEmail',
  'matchRequesterPhone',
  'matchRequesterEmail',
  'matchRequesterAddress',
  'matchOwnerPhone',
  'matchOwnerEmail',
  'ownerPhone',
  'posterPhone',
];

/**
 * @param {Record<string, unknown> | null | undefined} row
 * @param {string} loginId — Bearer 로그인 id (없으면 비로그인)
 * @returns {Record<string, unknown> | null | undefined}
 */
export function maskErrandDetailForOutsider(row, loginId) {
  if (!row || typeof row !== 'object') return row;
  if (!isErrandCategoryRow(row)) return row;
  const uid = String(loginId || '').trim();
  if (uid && isErrandNegotiationParticipant(row, uid)) return row;

  let masked = null;
  for (const key of OUTSIDER_MASK_KEYS) {
    if (!(key in row)) continue;
    const value = row[key];
    if (value == null || value === '') continue;
    if (!masked) masked = { ...row };
    delete masked[key];
  }
  return masked || row;
}
