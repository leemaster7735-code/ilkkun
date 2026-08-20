/** 무통장 입금 안내 — 모바일 결제·PC 관리자 공통 원격 설정 doc id */
export const DOC_MOBILE_BANK_DEPOSIT = 'mobile.payment.bank-deposit';

export type BankDepositConfigPayload = {
  holder: string;
  bank: string;
  account: string;
};
