/**
 * 로그인·세션 프로필 — 필수 공용 (메뉴 비종속).
 * 메뉴 데이터(목록·매칭·채팅방)는 각 메뉴 *Platform / *ChatStore 를 사용.
 */
export {
  loadMemberProfile,
  readCurrentLoginId,
  formatPersonalMemberNoDisplay,
  formatCompanyMemberNoDisplay,
  saveMemberProfile,
  type MemberProfile,
} from '../profile/memberProfileStore';
export {
  resolveMemberRepImageUrl,
  resolveEffectiveLoginId,
} from '../profile/memberRepImage';
