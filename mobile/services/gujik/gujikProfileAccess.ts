/**
 * 구직 전용 프로필 경계 — 메뉴 코드는 `services/profile/` 을 직접 import 하지 않습니다.
 */
export {
  memberSignupAddressFromProfile,
  memberSignupAddressFromStoredProfile,
  memberSignupAddressFromUserInfo,
  memberSignupGeoFromProfile,
  parseMemberSignupGeo,
  fetchMemberSignupAddress,
  fetchMemberSignupAddressBundle,
  type MemberSignupAddressBundle,
  type MemberSignupGeo,
} from '../profile/memberSignupAddressLine';
