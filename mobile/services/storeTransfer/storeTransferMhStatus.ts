/**
 * 부동산 진행 MH 상태 어휘 — 메뉴 격리(구인 등 import 금지).
 */
export const STORE_TRANSFER_MH_STATUS = {
  MATCHING: '매칭중',
  PROGRESS_DONE: '진행완료',
  FINAL_DONE: '최종완료',
  OTHER_DONE: '타완료',
} as const;

export type StoreTransferMhStatus =
  (typeof STORE_TRANSFER_MH_STATUS)[keyof typeof STORE_TRANSFER_MH_STATUS];

export function isStoreTransferTerminalMhStatus(status: string): boolean {
  const st = String(status || '').trim();
  return (
    st === STORE_TRANSFER_MH_STATUS.PROGRESS_DONE ||
    st === STORE_TRANSFER_MH_STATUS.FINAL_DONE ||
    st === STORE_TRANSFER_MH_STATUS.OTHER_DONE ||
    st === '매칭완료' ||
    st === '완료' ||
    st === '거래완료'
  );
}

export function isStoreTransferOtherDoneStatus(status: string): boolean {
  return String(status || '').trim() === STORE_TRANSFER_MH_STATUS.OTHER_DONE;
}

export function isStoreTransferFinalDoneStatus(status: string): boolean {
  return String(status || '').trim() === STORE_TRANSFER_MH_STATUS.FINAL_DONE;
}

/** 타완료는 목록 클릭·상세 진입 불가 */
export function isStoreTransferMhRowClickable(row: Record<string, unknown>): boolean {
  return !isStoreTransferOtherDoneStatus(String((row as { status?: string }).status || ''));
}
