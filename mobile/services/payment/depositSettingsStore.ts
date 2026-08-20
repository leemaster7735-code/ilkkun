/**
 * 무통장 입금 안내 — `mobile.payment.bank-deposit` 원격 설정(우선) + localStorage 캐시.
 * PC 관리자「관리자계좌등록」·모바일 관리자 패널 저장 모두 동일 doc 으로 동기화됩니다.
 */
import { getDoc, setDoc, subscribeDoc } from '../config/configStore';
import type { ConfigEnvelope } from '../config/configTypes';
import { DOC_MOBILE_BANK_DEPOSIT, type BankDepositConfigPayload } from './bankDepositConfigDoc';

export type DepositSettings = {
  bank: string;
  account: string;
  holder: string;
};

const STORAGE_KEY = 'ilkkun_mobile_deposit_settings_v1';
const STORAGE_KEY_LEGACY = 'ilkkun_admin_deposit_settings_v1';

const DEFAULT: DepositSettings = {
  bank: '신한은행',
  account: '110-123-456789',
  holder: '(주)일꾼 플랫폼',
};

function normalizePayload(p: Partial<BankDepositConfigPayload> | null | undefined): DepositSettings | null {
  if (!p || typeof p !== 'object') return null;
  const bank = typeof p.bank === 'string' ? p.bank.trim() : '';
  const account = typeof p.account === 'string' ? p.account.trim() : '';
  const holder = typeof p.holder === 'string' ? p.holder.trim() : '';
  if (!bank && !account && !holder) return null;
  return {
    bank: bank || DEFAULT.bank,
    account: account || DEFAULT.account,
    holder: holder || DEFAULT.holder,
  };
}

function readFromEnvelope(): DepositSettings | null {
  const env = getDoc<BankDepositConfigPayload>(DOC_MOBILE_BANK_DEPOSIT);
  return normalizePayload(env?.data);
}

function readFromLocalStorageOnly(): DepositSettings | null {
  if (typeof window === 'undefined') return null;
  try {
    let raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      raw = window.localStorage.getItem(STORAGE_KEY_LEGACY);
      if (raw) {
        window.localStorage.setItem(STORAGE_KEY, raw);
        window.localStorage.removeItem(STORAGE_KEY_LEGACY);
      }
    }
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<DepositSettings>;
    return normalizePayload({ bank: p.bank, account: p.account, holder: p.holder });
  } catch {
    return null;
  }
}

function read(): DepositSettings {
  if (typeof window === 'undefined') return { ...DEFAULT };
  return readFromEnvelope() ?? readFromLocalStorageOnly() ?? { ...DEFAULT };
}

export function getDepositSettings(): DepositSettings {
  return read();
}

export function setDepositSettings(next: DepositSettings): void {
  if (typeof window === 'undefined') return;
  const payload: DepositSettings = {
    bank: next.bank.trim() || DEFAULT.bank,
    account: next.account.trim() || DEFAULT.account,
    holder: next.holder.trim() || DEFAULT.holder,
  };
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));

  const prev = getDoc<BankDepositConfigPayload>(DOC_MOBILE_BANK_DEPOSIT);
  const env: ConfigEnvelope<BankDepositConfigPayload> = {
    id: DOC_MOBILE_BANK_DEPOSIT,
    version: (prev?.version || 0) + 1,
    updatedAt: Date.now(),
    data: {
      bank: payload.bank,
      account: payload.account,
      holder: payload.holder,
    },
  };
  setDoc(DOC_MOBILE_BANK_DEPOSIT, env);

  window.dispatchEvent(new CustomEvent('ilkkun-deposit-settings'));
}

export function subscribeDepositSettings(cb: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const fn = () => cb();
  window.addEventListener('ilkkun-deposit-settings', fn);
  window.addEventListener('storage', fn);
  const unsubCfg = subscribeDoc(DOC_MOBILE_BANK_DEPOSIT, fn);
  return () => {
    window.removeEventListener('ilkkun-deposit-settings', fn);
    window.removeEventListener('storage', fn);
    unsubCfg();
  };
}
