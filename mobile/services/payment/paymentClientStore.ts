/** 모바일 결제 화면용 클라이언트 저장(등록 카드·포인트). 서버 연동 시 교체 가능 */

export type StoredCard = {
  id: string;
  maskedNumber: string;
  expiry: string;
  holder: string;
  brandLabel: string;
  /** 결제 화면 카드 배경 테마(0..n-1). 없으면 클라이언트에서 보정 */
  themeIndex?: number;
};

const CARDS_KEY = 'ilkkun_payment_registered_cards_v1';
const POINTS_KEY = 'ilkkun_payment_point_balance_v1';

function safeParseCards(raw: string | null): StoredCard[] {
  if (!raw) return [];
  try {
    const a = JSON.parse(raw) as unknown;
    if (!Array.isArray(a)) return [];
    return a.filter(
      (x) =>
        x &&
        typeof x === 'object' &&
        typeof (x as StoredCard).id === 'string' &&
        typeof (x as StoredCard).maskedNumber === 'string',
    ) as StoredCard[];
  } catch {
    return [];
  }
}

export function loadRegisteredCards(): StoredCard[] {
  if (typeof window === 'undefined') return [];
  return safeParseCards(window.localStorage.getItem(CARDS_KEY));
}

export function saveRegisteredCards(cards: StoredCard[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CARDS_KEY, JSON.stringify(cards));
    window.dispatchEvent(new CustomEvent('ilkkun-payment-cards'));
  } catch {
    /* 할당량·비공개 모드 등 */
  }
}

export function subscribeRegisteredCards(cb: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const fn = () => cb();
  window.addEventListener('ilkkun-payment-cards', fn);
  window.addEventListener('storage', fn);
  return () => {
    window.removeEventListener('ilkkun-payment-cards', fn);
    window.removeEventListener('storage', fn);
  };
}

export function loadPointBalance(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(POINTS_KEY);
    if (raw == null) return 0;
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

export function savePointBalance(points: number): void {
  if (typeof window === 'undefined') return;
  const n = Math.max(0, Math.floor(Number(points) || 0));
  window.localStorage.setItem(POINTS_KEY, String(n));
  window.dispatchEvent(new CustomEvent('ilkkun-payment-points'));
}

export function subscribePointBalance(cb: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const fn = () => cb();
  window.addEventListener('ilkkun-payment-points', fn);
  window.addEventListener('storage', fn);
  return () => {
    window.removeEventListener('ilkkun-payment-points', fn);
    window.removeEventListener('storage', fn);
  };
}
