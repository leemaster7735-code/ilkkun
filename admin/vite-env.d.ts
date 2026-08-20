/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 우선 사용할 모델 ID (예: gemini-2.5-flash). 미설정 시 2.5 → 2.0 → 1.5 순으로 시도 */
  readonly VITE_GEMINI_MODEL?: string;
  readonly VITE_GEMINI_API_KEY?: string;
  readonly VITE_USE_MOCK?: string;
  readonly VITE_CONFIG_API_BASE_URL?: string;
  /** 신규가입·회원 관리 API 베이스 (미설정 시 VITE_CONFIG_API_BASE_URL → 코드 기본 호스트) */
  readonly VITE_ADMIN_API_BASE_URL?: string;
  /** 선택: 관리자 API Bearer 토큰 */
  readonly VITE_ADMIN_API_BEARER?: string;
  readonly VITE_KAKAO_JAVASCRIPT_KEY?: string;
  readonly VITE_NAVER_MAP_NCP_CLIENT_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
