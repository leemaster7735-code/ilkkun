export type AppAlertConfirmHandlers = {
  onYes: () => void;
  onNo?: () => void;
};

export type AppAlertState = {
  open: boolean;
  message: string;
  /** 있으면 예/아니오 확인창 (하드웨어 뒤로가기 종료 등) */
  confirm?: AppAlertConfirmHandlers;
};

export type ShowAppAlertOptions = {
  /** 확인·배경 닫기 후 1회 호출 (예: 다음 알림까지 간격 기록) */
  onClose?: () => void;
};

let state: AppAlertState = { open: false, message: '' };
let pendingOnClose: (() => void) | undefined;
const listeners = new Set<(s: AppAlertState) => void>();

const emit = () => {
  listeners.forEach((fn) => {
    try {
      fn(state);
    } catch {
      /* ignore */
    }
  });
};

export function subscribeAppAlert(fn: (s: AppAlertState) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** 브라우저 기본 alert 대체 — 도메인/URL 없이 본문만 표시 */
export function showAppAlert(message: string, options?: ShowAppAlertOptions): void {
  const text = String(message || '').trim();
  if (!text) return;
  /** FCM 진단 팝업 금지 — AI ON 시 fcmTokens=1/0 알림창 차단 */
  if (/fcmTokens\s*=/i.test(text) || /fcmToken registered/i.test(text) || /^푸시\b/m.test(text) && /fcm/i.test(text)) {
    try {
      console.info('[app-alert-suppressed]', text.slice(0, 200));
    } catch {
      /* ignore */
    }
    return;
  }
  pendingOnClose = options?.onClose;
  state = { open: true, message: text };
  emit();
}

/** 종료 확인 등 예/아니오 창이 떠 있는지 (하드웨어 뒤로가기로 닫을 때) */
export function isAppConfirmDialogOpen(): boolean {
  return Boolean(state.open && state.confirm);
}

/** 예 / 아니오 (네이티브 뒤로가기 종료 확인 등) */
export function showAppConfirm(message: string, handlers: AppAlertConfirmHandlers): void {
  const text = String(message || '').trim();
  if (!text) return;
  pendingOnClose = undefined;
  state = { open: true, message: text, confirm: handlers };
  emit();
}

/** 확인창에서 예(true) / 아니오(false) */
export function resolveAppConfirm(yes: boolean): void {
  const handlers = state.confirm;
  pendingOnClose = undefined;
  state = { open: false, message: '' };
  emit();
  if (!handlers) return;
  try {
    if (yes) handlers.onYes();
    else handlers.onNo?.();
  } catch {
    /* ignore */
  }
}

/** `window.confirm` 대체 — Promise<boolean> */
export function confirmAppAlert(message: string): Promise<boolean> {
  return new Promise((resolve) => {
    showAppConfirm(message, {
      onYes: () => resolve(true),
      onNo: () => resolve(false),
    });
  });
}

export function closeAppAlert(): void {
  const fn = pendingOnClose;
  const handlers = state.confirm;
  const wasConfirm = Boolean(state.open && handlers);
  pendingOnClose = undefined;
  state = { open: false, message: '' };
  emit();
  if (wasConfirm && handlers) {
    try {
      handlers.onNo?.();
    } catch {
      /* ignore */
    }
    return;
  }
  try {
    fn?.();
  } catch {
    /* ignore */
  }
}
