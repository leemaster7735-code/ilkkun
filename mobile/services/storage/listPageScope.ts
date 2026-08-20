/**
 * 목록·모킹·오프라인 캐시 등 "현재 화면" 단위로 분리할 저장소의 기준 문자열.
 * - `MobileApp`의 `listPageStorageLabel` / `setListPagePersistenceLabel` 이 유일한 갱신 진입점입니다.
 * - 구인/구직 등은 `subPageTitle`, 그 외는 AppView → 고정 라벨(홈·결제·채팅 …)입니다.
 * - 로그인·토큰·회원 프로필·결제 카드·거래채팅(roomKey) 등은 이 모듈을 쓰지 않습니다.
 */

let activeLabel = '';

export function setListPagePersistenceLabel(label: string | null | undefined): void {
  activeLabel = String(label ?? '').trim();
}

export function getListPagePersistenceLabel(): string {
  return activeLabel;
}
