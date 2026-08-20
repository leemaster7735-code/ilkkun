import type { UserRegistrationData } from '../../types';

const STORAGE_KEY = 'ilkkun_admin_bank_deposit_records_v1';

export type BankDepositMemberKind = 'Worker' | 'Employer';

export type BankDepositRecord = {
  id: string;
  createdAt: string;
  /** 관리자가 입력한 입금일 YYYY-MM-DD */
  depositYmd: string;
  memberKind: BankDepositMemberKind;
  memberId: string;
  memberNo: string;
  /** 개인: 성명 / 기업: 대표 성명 */
  displayName: string;
  /** 기업회원 상호 */
  tradeName?: string;
  /** 개인: 주민번호(관리자 입력값, 내역에서는 마스킹 표시) */
  residentId?: string;
  phone: string;
  amountWon: number;
  /** 입금 확인용 사진 data URL 또는 기존 프로필 URL */
  proofPhoto?: string | null;
  businessNumber?: string;
};

function safeParse(raw: string | null): BankDepositRecord[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw) as unknown;
    return Array.isArray(v) ? (v as BankDepositRecord[]) : [];
  } catch {
    return [];
  }
}

export function loadBankDepositRecords(): BankDepositRecord[] {
  try {
    return safeParse(localStorage.getItem(STORAGE_KEY));
  } catch {
    return [];
  }
}

export function saveBankDepositRecord(record: BankDepositRecord): void {
  const prev = loadBankDepositRecords();
  const next = [record, ...prev];
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
}

export function sumBankDepositAmountWon(): number {
  return loadBankDepositRecords().reduce((acc, r) => {
    const n = Number(r.amountWon);
    return acc + (Number.isFinite(n) ? n : 0);
  }, 0);
}

export function maskResidentIdForDisplay(raw: string | undefined): string {
  const s = String(raw ?? '').replace(/\s/g, '');
  if (!s) return '—';
  if (s.length <= 6) return `${s}******`;
  return `${s.slice(0, 6)}-*******`;
}

/** API 없을 때 검색 연습용 샘플 회원 */
export const DEMO_BANK_SETTLEMENT_MEMBERS: UserRegistrationData[] = [
  {
    id: 'demo_worker_01',
    memberNo: 'P-240001',
    name: '박현장',
    phone: '010-2345-6789',
    role: 'Worker',
    address: '서울 강남구 역삼동',
    date: new Date().toISOString(),
    status: 'Active',
    color: 'blue',
    registrationNumberFront: '900101',
    registrationNumberBack: '1234567',
    images: { profile: 'https://randomuser.me/api/portraits/men/32.jpg' },
  },
  {
    id: 'demo_employer_01',
    memberNo: 'C-880012',
    name: '이대표',
    tradeName: '맛있는식당 역삼점',
    phone: '02-555-0199',
    role: 'Employer',
    address: '서울 강남구 테헤란로',
    date: new Date().toISOString(),
    status: 'Active',
    color: 'purple',
    business: { number: '123-45-67890', name: '맛있는식당 역삼점', address: '서울 강남구', phone: '02-555-0199' },
    images: { businessReg: 'https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?w=200&auto=format&fit=crop' },
  },
];
