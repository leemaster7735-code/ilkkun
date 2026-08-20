/** 등록 모달 오버레이 — 공통 진입 애니메이션(깜박·뜀 방지) */
export const REGISTER_MODAL_OVERLAY_CLASS =
  'absolute inset-0 z-[100] flex min-h-0 max-h-full overscroll-none bg-black/95 register-modal-overlay-enter';

export function preloadRegisterModalModule(loader: () => Promise<unknown>): void {
  try {
    void loader();
  } catch {
    /* ignore */
  }
}
