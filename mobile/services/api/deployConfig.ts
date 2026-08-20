/**
 * 배포 / 서버 추가 시 여기서 관련 함수·환경변수를 한 번에 확인합니다.
 *
 * | 역할 | 프론트(Vite·브라우저) | 서버(Node `server/`) |
 * |------|------------------------|----------------------|
 * | API (REST) | `VITE_CONFIG_API_BASE_URL` → `getApiBaseUrl()` | `PORT`, 리버스프록시로 `/api` |
 * | WebSocket | `getWsUrl()` (API 호스트 기준) | 동일 호스트 `/ws` |
 * | 사용자 파일·사진 URL | `VITE_PUBLIC_ASSET_BASE_URL` 또는 `localStorage ilkkun_asset_base` → `getPublicAssetBaseUrl()` | 업로드 후 JSON에 넣을 때 `ILKKUN_PUBLIC_BASE_URL` + `absolutePublicFileUrl()` (`server/publicUrl.mjs`) |
 *
 * 파일 전용 서버를 나중에 붙이면:
 * 1. `.env`에 `VITE_PUBLIC_ASSET_BASE_URL=https://파일서버도메인` (프론트 빌드)
 * 2. 서버 `.env`에 `ILKKUN_PUBLIC_BASE_URL` 동일 값 (저장 URL이 절대경로여야 할 때)
 * 3. API 베이스는 그대로 `getApiBaseUrl()` — 파일만 다른 호스트를 쓰는 패턴
 */
export { getApiBaseUrl, getWsUrl } from './apiConfig';
export {
  getPublicAssetBaseUrl,
  resolveBackendMediaUrl,
  resolveBannerImageSrc,
} from './mediaUrl';
