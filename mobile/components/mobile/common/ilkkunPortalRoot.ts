export const ILKKUN_PORTAL_ROOT_ID = 'ilkkun-portal-root';

/**
 * 앱 셸(`MobileLayoutWrapper`) 안의 `#ilkkun-portal-root` 를 우선 사용.
 * index.html 에 동일 id 가 있으면 getElementById 가 빈 body 노드를 잡아
 * PC 시뮬레이터·매칭채팅 fixed 오버레이가 프레임 밖으로 늘어남.
 */
export function getIlkkunPortalRoot(): HTMLElement {
  if (typeof document === 'undefined') return null as unknown as HTMLElement;
  const inApp = document.querySelector(`#root #${ILKKUN_PORTAL_ROOT_ID}`) as HTMLElement | null;
  if (inApp) return inApp;
  return document.getElementById(ILKKUN_PORTAL_ROOT_ID) ?? document.body;
}
