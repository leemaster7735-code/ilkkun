/**
 * MobileApp systemLogout — memberSessionGate 등 비 UI 경로에서 통합 로그아웃 시 호출.
 */
let systemLogoutHandler: (() => void) | null = null;

export function registerUnifiedLogoutSystemHandler(handler: () => void): () => void {
  systemLogoutHandler = handler;
  return () => {
    if (systemLogoutHandler === handler) systemLogoutHandler = null;
  };
}

export function getUnifiedLogoutSystemHandler(): (() => void) | undefined {
  return systemLogoutHandler ?? undefined;
}
