/**
 * Job·공지 등 서버·클라이언트가 공유하는 **표준 카테고리 문자열**.
 * 모바일 `services/errand/errandMatchHistoryRules.mjs` 의 `ERRAND_CATEGORY_CANONICAL` 과 동일해야 함.
 * (REST 경로·필드명은 그대로 — 값만 이 상수로 통일)
 *
 * 변경 후 모노레포 루트에서 `npm run verify:contracts` 또는 `npm run verify:all` 로 `errandMatchHistoryRules.mjs` 와의 정렬을 검증합니다.
 */
export const ERRAND_CATEGORY_CANONICAL = '심부름' as const;
