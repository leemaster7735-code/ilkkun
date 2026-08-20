/// <reference types="vite/client" />

/** vite.config.ts define — 빈 문자열일 수 있음 */
declare const __ILKKUN_NAVER_MAP_CLIENT_ID_BUILD__: string;

interface ImportMetaEnv {
  readonly VITE_NAVER_MAP_NCP_CLIENT_ID?: string;
  /** 예: https://admin.ilkkun.store — 설정 시 gotoAdmin() 이 해당 호스트의 admin.html 로 이동 */
  readonly VITE_PC_ADMIN_ORIGIN?: string;
}
