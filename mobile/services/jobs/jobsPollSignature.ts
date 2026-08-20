/**
 * 목록 silent 폴링 시 서버 응답이 실질적으로 같으면 setItems·대규모 리렌더 생략.
 * 알고리즘 단일 소스: `@ilkkun/api` listSigV1 (verify:contracts).
 */
export { computeListSigV1 as jobsPollSignature } from '@ilkkun/api/jobs/listSigV1';

/** @deprecated 이름 호환 — 신규 코드는 computeListSigV1 또는 jobsPollSignature 사용 */
export { computeListSigV1 } from '@ilkkun/api/jobs/listSigV1';
