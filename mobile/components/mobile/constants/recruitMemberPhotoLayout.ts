/**
 * 구인·구직·일당·아르바이트 — 개인(증명)·기업(매장) 대표 사진 크기.
 * 목록·상세·매칭·등록·수정 전역 통일 (기존 대비 Tailwind 2단계 확대).
 */

/**
 * 개인 증명·기업 매장·서류 공통 프레임 (회원가입 = 구인 목록·상세와 동일).
 * 정사각 160×160. 표시는 object-cover 로 박스를 꽉 채운다.
 * 카드에서 사진 하단 ↔ 평점 하단을 items-end 로 맞춤.
 */
export const RECRUIT_MEMBER_PHOTO_BOX = 'h-40 w-40 shrink-0';

/** 목록·상세·매칭 — 사진 열 폭 */
export const RECRUIT_MEMBER_PHOTO_COL = 'w-40 shrink-0 self-end';

/** 회원가입 — 구인 목록·상세와 동일 규격 */
export const RECRUIT_SIGNUP_MEMBER_PHOTO_BOX = RECRUIT_MEMBER_PHOTO_BOX;

/** 등록·수정 모달 상단 회원정보 — compact (was w-24 h-24) */
export const RECRUIT_REGISTER_MEMBER_PHOTO_BOX = 'w-32 h-32';
export const RECRUIT_REGISTER_MEMBER_PHOTO_COL = 'w-32 shrink-0';

/** 등록·수정 모달 — 구형 레이아웃 박스 (was 7.2rem) */
export const RECRUIT_REGISTER_MEMBER_PHOTO_LEGACY_BOX = 'w-[9.2rem] h-[9.2rem]';
export const RECRUIT_REGISTER_MEMBER_PHOTO_LEGACY_COL = 'w-[9.2rem] shrink-0';

/** resolveSharpBackendMediaUrl displayPx — Retina 선명도 힌트 */
export const RECRUIT_MEMBER_PHOTO_DISPLAY_PX = 160;
export const RECRUIT_REGISTER_MEMBER_PHOTO_DISPLAY_PX = 128;
