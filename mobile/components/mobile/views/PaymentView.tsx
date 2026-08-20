import React, { useState, useCallback, useRef, useEffect, useLayoutEffect } from 'react';
import MobileSystemMenuPageHeader from '../common/MobileSystemMenuPageHeader';
import {
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Landmark,
  Check,
  Copy,
  Plus,
  Wallet,
  ShieldCheck,
  Zap,
  X,
  Trash2,
} from 'lucide-react';
import { AppView, UserRole } from '../../../types';
import SpaceLayout from '../layout/SpaceLayout';
import { formatCurrency } from '../utils/formatter';
import {
  getDepositSettings,
  subscribeDepositSettings,
  type DepositSettings,
} from '../../../services/payment/depositSettingsStore';
import { showAppAlert, showAppConfirm } from '../../../services/ui/appAlertStore';
import {
  loadRegisteredCards,
  saveRegisteredCards,
  loadPointBalance,
  savePointBalance,
  subscribePointBalance,
  type StoredCard,
} from '../../../services/payment/paymentClientStore';
import { getStoredAccessToken } from '../../../services/api/authToken';
import { getApiBaseUrl } from '../../../services/api/apiConfig';

/** 전각 숫자 → 반각 (모바일 키보드) */
function normalizeDigitsChars(s: string) {
  return s.replace(/[\uFF10-\uFF19]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
}

function digitsOnly(s: string, max: number) {
  return normalizeDigitsChars(s).replace(/\D/g, '').slice(0, max);
}

/** 카드번호 입력·저장 상한(자리수) */
const MAX_CARD_PAN_DIGITS = 16;

/** 카드번호 표시(최대 16자리), 빈 슬롯은 • 그룹 — 미리보기·카드 UI용 */
function formatCardNumberDisplay(digits: string) {
  const d = digits.slice(0, MAX_CARD_PAN_DIGITS);
  if (!d) return '•••• •••• •••• ••••';
  const parts: string[] = [];
  for (let i = 0; i < d.length; i += 4) {
    parts.push(d.slice(i, i + 4));
  }
  while (parts.length < 4) {
    parts.push('••••');
  }
  return parts.join(' ');
}

/** 실제 `<input>`용: 숫자만 공백 구분(빈 값은 ''). maxLength와 충돌하지 않음 */
function formatCardNumberInputValue(digits: string) {
  const d = digits.slice(0, MAX_CARD_PAN_DIGITS);
  if (!d) return '';
  const parts: string[] = [];
  for (let i = 0; i < d.length; i += 4) {
    parts.push(d.slice(i, i + 4));
  }
  return parts.join(' ');
}

function formatExpiryDisplay(raw: string) {
  const d = digitsOnly(raw, 4);
  if (d.length <= 2) return d;
  return `${d.slice(0, 2)}/${d.slice(2)}`;
}

type RegisteredCard = {
  id: string;
  maskedNumber: string;
  expiry: string;
  holder: string;
  brandLabel: string;
  themeIndex: number;
};

function inferBrandLabel(pan: string): string {
  if (pan.startsWith('4')) return 'Visa';
  if (pan.startsWith('5')) return 'Mastercard';
  if (pan.startsWith('34') || pan.startsWith('37')) return 'AMEX';
  if (pan.startsWith('3')) return 'JCB';
  if (pan.startsWith('9')) return '국내카드';
  return 'CARD';
}

/** 카드 id 기준으로 테마 고정(카드마다 색·질감 구분) */
function cardThemeIndex(id: string, themeCount: number): number {
  let h = 0;
  for (let i = 0; i < id.length; i += 1) {
    h = (h * 31 + id.charCodeAt(i)) >>> 0;
  }
  return h % themeCount;
}

const REGISTERED_CARD_THEMES = [
  {
    shell:
      'border-violet-400/20 bg-gradient-to-br from-slate-700 via-violet-950/95 to-slate-950 shadow-violet-900/40',
    glow: 'bg-violet-400/20',
    dotIdle: 'bg-violet-400/55',
    chip: 'bg-amber-200/90',
    zapClass: 'fill-amber-300 text-amber-300',
  },
  {
    shell:
      'border-emerald-400/20 bg-gradient-to-br from-slate-800 via-emerald-950/90 to-slate-950 shadow-emerald-900/35',
    glow: 'bg-emerald-400/15',
    dotIdle: 'bg-emerald-400/55',
    chip: 'bg-lime-200/85',
    zapClass: 'fill-lime-300 text-lime-300',
  },
  {
    shell:
      'border-rose-400/20 bg-gradient-to-br from-slate-800 via-rose-950/85 to-slate-950 shadow-rose-900/30',
    glow: 'bg-rose-400/18',
    dotIdle: 'bg-rose-400/55',
    chip: 'bg-orange-200/88',
    zapClass: 'fill-orange-300 text-orange-300',
  },
  {
    shell:
      'border-sky-400/20 bg-gradient-to-br from-slate-800 via-sky-950/88 to-slate-950 shadow-sky-900/35',
    glow: 'bg-sky-400/18',
    dotIdle: 'bg-sky-400/55',
    chip: 'bg-yellow-100/90',
    zapClass: 'fill-yellow-300 text-yellow-300',
  },
  {
    shell:
      'border-amber-400/20 bg-gradient-to-br from-slate-800 via-amber-950/80 to-slate-950 shadow-amber-900/25',
    glow: 'bg-amber-400/20',
    dotIdle: 'bg-amber-400/55',
    chip: 'bg-stone-100/92',
    zapClass: 'fill-amber-200 text-amber-200',
  },
  {
    shell:
      'border-fuchsia-400/20 bg-gradient-to-br from-slate-800 via-fuchsia-950/88 to-slate-950 shadow-fuchsia-900/35',
    glow: 'bg-fuchsia-400/16',
    dotIdle: 'bg-fuchsia-400/55',
    chip: 'bg-pink-100/88',
    zapClass: 'fill-pink-300 text-pink-300',
  },
  {
    shell:
      'border-teal-400/20 bg-gradient-to-br from-slate-800 via-teal-950/88 to-slate-950 shadow-teal-900/35',
    glow: 'bg-teal-400/18',
    dotIdle: 'bg-teal-400/55',
    chip: 'bg-teal-100/88',
    zapClass: 'fill-teal-300 text-teal-300',
  },
  {
    shell:
      'border-indigo-400/20 bg-gradient-to-br from-slate-800 via-indigo-950/90 to-slate-950 shadow-indigo-900/35',
    glow: 'bg-indigo-400/16',
    dotIdle: 'bg-indigo-400/55',
    chip: 'bg-indigo-100/85',
    zapClass: 'fill-indigo-300 text-indigo-300',
  },
] as const;

function pickNextThemeIndex(existing: RegisteredCard[]): number {
  const n = REGISTERED_CARD_THEMES.length;
  const used = new Set(
    existing
      .map((c) => c.themeIndex)
      .filter((i) => typeof i === 'number' && i >= 0 && i < n),
  );
  for (let k = 0; k < n; k += 1) {
    if (!used.has(k)) return k;
  }
  return existing.length % n;
}

/** 저장된 카드에 themeIndex 부여·중복 최소화(기존 localStorage 호환) */
function normalizeRegisteredCards(cards: StoredCard[]): RegisteredCard[] {
  const n = REGISTERED_CARD_THEMES.length;
  const used = new Set<number>();
  return cards.map((c) => {
    let ti =
      typeof c.themeIndex === 'number' && c.themeIndex >= 0 && c.themeIndex < n
        ? c.themeIndex
        : cardThemeIndex(c.id, n);
    if (used.has(ti)) {
      let bump = 0;
      while (bump < n && used.has((ti + bump) % n)) bump += 1;
      ti = (ti + bump) % n;
    }
    used.add(ti);
    return {
      id: c.id,
      maskedNumber: c.maskedNumber,
      expiry: c.expiry,
      holder: c.holder,
      brandLabel: c.brandLabel,
      themeIndex: ti,
    };
  });
}

function themeForCard(card: RegisteredCard) {
  const n = REGISTERED_CARD_THEMES.length;
  const ti = ((card.themeIndex % n) + n) % n;
  return REGISTERED_CARD_THEMES[ti];
}

interface PaymentViewProps {
  setCurrentView: (view: AppView) => void;
  userRole: UserRole | null;
  userName?: string;
  toggleMenu?: (open: boolean) => void;
}

const AMOUNTS = [10000, 30000, 50000, 100000, 300000, 500000];

const MAX_WON_DIGITS = 12;

const PaymentView: React.FC<PaymentViewProps> = ({ setCurrentView, userName, toggleMenu }) => {
  const displayLoginName = (() => {
    const cleaned = String(userName || '')
      .replace(/\(테스트\)/g, '')
      .replace(/개인회원|기업회원/g, '')
      .trim();
    return cleaned || '사용자';
  })();

  const [activeTab, setActiveTab] = useState<'bank' | 'card'>('card');
  const [selectedAmount, setSelectedAmount] = useState<number>(50000);
  /** 직접 입력란 표시값(콤마 포함). 프리셋 선택 시 동기화 */
  const [amountCommaInput, setAmountCommaInput] = useState<string>(() => formatCurrency(50000));
  const [showAddCard, setShowAddCard] = useState(false);
  const [newCardNumber, setNewCardNumber] = useState('');
  const [newExpiry, setNewExpiry] = useState('');
  const [newCvc, setNewCvc] = useState('');
  const [newHolder, setNewHolder] = useState('');
  const [cvcFocused, setCvcFocused] = useState(false);
  const [registerError, setRegisterError] = useState('');
  const cardNumberInputRef = useRef<HTMLInputElement>(null);

  const cardDigits = digitsOnly(newCardNumber, MAX_CARD_PAN_DIGITS);
  const expiryDigits = digitsOnly(newExpiry, 4);
  const showCardBack = cvcFocused;

  const onCardNumberChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setNewCardNumber(digitsOnly(e.target.value, MAX_CARD_PAN_DIGITS));
  }, []);

  const onExpiryChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setNewExpiry(digitsOnly(e.target.value, 4));
  }, []);

  const onCvcChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setNewCvc(digitsOnly(e.target.value, 4));
  }, []);

  const [registeredCards, setRegisteredCards] = useState<RegisteredCard[]>(() =>
    normalizeRegisteredCards(loadRegisteredCards()),
  );
  const [selectedCardIndex, setSelectedCardIndex] = useState(0);
  const [pointBalance, setPointBalance] = useState(() => loadPointBalance());
  const [deposit, setDeposit] = useState<DepositSettings>(() => getDepositSettings());
  const cardCarouselRef = useRef<HTMLDivElement>(null);
  const selectedCardIndexRef = useRef(0);
  selectedCardIndexRef.current = selectedCardIndex;

  useEffect(() => {
    setSelectedCardIndex((i) => {
      if (registeredCards.length === 0) return 0;
      return Math.min(i, registeredCards.length - 1);
    });
  }, [registeredCards.length]);

  const scrollCarouselToIndex = useCallback((index: number) => {
    const el = cardCarouselRef.current;
    if (!el || registeredCards.length === 0) return;
    const i = Math.max(0, Math.min(index, registeredCards.length - 1));
    const w = el.clientWidth;
    el.scrollTo({ left: i * w, behavior: 'smooth' });
    setSelectedCardIndex(i);
  }, [registeredCards.length]);

  useEffect(() => {
    const el = cardCarouselRef.current;
    if (!el || registeredCards.length === 0) return;
    const onScroll = () => {
      const w = el.clientWidth;
      if (w <= 0) return;
      const i = Math.round(el.scrollLeft / w);
      setSelectedCardIndex(Math.max(0, Math.min(i, registeredCards.length - 1)));
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [registeredCards.length]);

  /** 카드가 추가·삭제될 때만 스크롤 위치 동기화 (스와이프 중에는 개입하지 않음) */
  useLayoutEffect(() => {
    if (registeredCards.length === 0) return;
    const el = cardCarouselRef.current;
    if (!el) return;
    const w = el.clientWidth;
    if (w <= 0) return;
    const idx = Math.min(selectedCardIndexRef.current, registeredCards.length - 1);
    el.scrollTo({ left: idx * w, behavior: 'auto' });
  }, [registeredCards]);

  useEffect(() => {
    saveRegisteredCards(registeredCards);
  }, [registeredCards]);

  useEffect(() => {
    return subscribeDepositSettings(() => setDeposit(getDepositSettings()));
  }, []);

  /** Node 계정(ilkkun-*) — 서버 저장 포인트와 로컬 표시 동기화(관리자 충전·차감 반영) */
  useEffect(() => {
    const token = getStoredAccessToken();
    if (!token?.startsWith('ilkkun-')) return;
    const ac = new AbortController();
    const base = getApiBaseUrl().replace(/\/$/, '');
    fetch(`${base}/users/me/wallet-balance`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      signal: ac.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { pointBalanceWon?: unknown } | null) => {
        if (!j || typeof j.pointBalanceWon !== 'number' || !Number.isFinite(j.pointBalanceWon)) return;
        const n = Math.max(0, Math.floor(j.pointBalanceWon));
        savePointBalance(n);
        setPointBalance(n);
      })
      .catch(() => {});
    return () => ac.abort();
  }, []);

  useEffect(() => {
    savePointBalance(pointBalance);
  }, [pointBalance]);

  useEffect(() => {
    return subscribePointBalance(() => setPointBalance(loadPointBalance()));
  }, []);

  const handleRegisterCard = () => {
    setRegisterError('');
    const fromDom = cardNumberInputRef.current?.value ?? '';
    const pan = digitsOnly(fromDom || newCardNumber, MAX_CARD_PAN_DIGITS);
    if (pan.length < 13 || pan.length > MAX_CARD_PAN_DIGITS) {
      setRegisterError(
        pan.length === 0
          ? '카드번호를 입력해 주세요. (최대 16자리, 보통 16자리)'
          : `카드번호는 13~16자리여야 합니다. (현재 ${pan.length}자리, 최대 ${MAX_CARD_PAN_DIGITS}자리까지 입력 가능)`,
      );
      return;
    }
    let expDigits = expiryDigits;
    if (expDigits.length !== 4) {
      expDigits = '1228';
    }
    const mm = Number(expDigits.slice(0, 2));
    if (mm < 1 || mm > 12) {
      setRegisterError('유효기간 월은 01~12 사이로 입력해 주세요.');
      return;
    }
    const last4 = pan.slice(-4);
    setRegisteredCards((prev) => {
      const themeIndex = pickNextThemeIndex(prev);
      const card: RegisteredCard = {
        id: `card_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
        maskedNumber: `**** **** **** ${last4}`,
        expiry: formatExpiryDisplay(expDigits),
        holder: (newHolder.trim() || userName || 'MEMBER').slice(0, 24),
        brandLabel: inferBrandLabel(pan),
        themeIndex,
      };
      setSelectedCardIndex(prev.length);
      return [...prev, card];
    });
    setNewCardNumber('');
    setNewExpiry('');
    setNewCvc('');
    setNewHolder('');
    setCvcFocused(false);
    setShowAddCard(false);
  };

  const handleDeleteCard = useCallback((cardId: string) => {
    showAppConfirm('이 카드를 삭제할까요?', {
      onYes: () => {
        setRegisteredCards((prev) => {
          const idx = prev.findIndex((c) => c.id === cardId);
          if (idx < 0) return prev;
          const next = prev.filter((c) => c.id !== cardId);
          setSelectedCardIndex((cur) => {
            if (next.length === 0) return 0;
            if (idx < cur) return cur - 1;
            if (idx === cur) return Math.min(cur, next.length - 1);
            return cur;
          });
          return next;
        });
      },
    });
  }, []);

  const closeAddCardForm = () => {
    setRegisterError('');
    setShowAddCard(false);
    setNewCardNumber('');
    setNewExpiry('');
    setNewCvc('');
    setNewHolder('');
    setCvcFocused(false);
  };

  const renderRegistrationForm = () => (
    <div className="space-y-4">
      {registerError ? (
        <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-center text-[11px] font-medium text-rose-200">
          {registerError}
        </p>
      ) : null}
      <p className="text-center text-[10px] font-medium text-white/35">
        카드 미리보기는 입력과 동일하게 갱신됩니다. CVC 입력 시 뒷면이 보여요.
        <br />
        <span className="text-white/45">카드번호 최대 16자리 · 유효기간 비움 → 등록 시 12/28(데모)</span>
      </p>
      <div className="mx-auto w-full max-w-[340px]" style={{ perspective: '1000px' }}>
        <div
          className="relative aspect-[1.586/1] w-full transition-transform duration-500 ease-out"
          style={{
            transformStyle: 'preserve-3d',
            transform: showCardBack ? 'rotateY(180deg)' : 'rotateY(0deg)',
          }}
        >
          <div
            className="absolute inset-0 flex flex-col justify-between overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-slate-700 via-slate-800 to-slate-900 p-5 shadow-2xl"
            style={{
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
              transform: 'rotateY(0deg)',
            }}
          >
            <div className="absolute right-0 top-0 h-32 w-32 translate-x-1/3 -translate-y-1/3 rounded-full bg-white/10 blur-2xl" />
            <div className="relative z-10 flex items-start justify-between">
              <span className="text-sm font-bold italic tracking-wider text-white/90">
                {cardDigits.length >= 1 ? inferBrandLabel(cardDigits) : 'CARD'}
              </span>
              <Zap size={20} className="fill-yellow-400 text-yellow-400" />
            </div>
            <div className="relative z-10">
              <p className="mb-1 text-[9px] font-bold uppercase tracking-widest text-white/40">카드번호</p>
              <p className="font-mono text-[13px] leading-relaxed tracking-[0.12em] text-white sm:text-[15px]">
                {formatCardNumberDisplay(cardDigits)}
              </p>
            </div>
            <div className="relative z-10 flex items-end justify-between text-xs">
              <div className="flex min-w-0 flex-col">
                <span className="text-[8px] uppercase tracking-wider text-white/40">카드 소유자</span>
                <span className="truncate font-bold uppercase text-white">
                  {(newHolder.trim() || userName || 'NAME').slice(0, 22)}
                </span>
              </div>
              <div className="shrink-0 text-right">
                <span className="text-[8px] uppercase tracking-wider text-white/40">유효기간</span>
                <p className="font-mono text-sm font-bold text-white">
                  {expiryDigits.length > 0 ? formatExpiryDisplay(expiryDigits) : 'MM/YY'}
                </p>
              </div>
            </div>
          </div>
          <div
            className="absolute inset-0 flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-slate-800 via-slate-900 to-black shadow-2xl"
            style={{
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
              transform: 'rotateY(180deg)',
            }}
          >
            <div className="mt-6 h-10 w-full bg-slate-950" />
            <div className="flex flex-1 flex-col justify-center px-5 pb-4 pt-5">
              <div className="ml-auto flex w-[55%] flex-col gap-1">
                <span className="text-right text-[8px] font-bold uppercase tracking-wider text-white/35">CVC</span>
                <div className="rounded-md bg-white/95 py-2 pr-3 text-right font-mono text-lg font-bold tracking-[0.35em] text-slate-900">
                  {newCvc ? '•'.repeat(newCvc.length) : '•••'}
                </div>
              </div>
              <p className="mt-4 text-center text-[9px] text-white/25">서명란은 사용하지 않습니다</p>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-3 rounded-2xl border border-white/10 bg-slate-900/40 p-4">
        <div>
          <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-white/40">카드번호</label>
          <input
            ref={cardNumberInputRef}
            id="ilkkun-payment-card-number"
            type="text"
            inputMode="numeric"
            autoComplete="cc-number"
            placeholder="16자리 숫자 (자동 구분)"
            maxLength={23}
            value={formatCardNumberInputValue(cardDigits)}
            onChange={onCardNumberChange}
            className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-3 font-mono text-sm text-white outline-none placeholder:text-white/25 focus:border-cyan-500/40"
          />
        </div>
        <div>
          <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-white/40">
            카드 소유자 이름
          </label>
          <input
            type="text"
            autoComplete="cc-name"
            placeholder="영문 또는 한글"
            value={newHolder}
            onChange={(e) => setNewHolder(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-3 text-sm text-white outline-none placeholder:text-white/25 focus:border-cyan-500/40"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-white/40">유효기간</label>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="cc-exp"
              placeholder="MM/YY"
              value={formatExpiryDisplay(expiryDigits)}
              onChange={onExpiryChange}
              className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-3 font-mono text-sm text-white outline-none placeholder:text-white/25 focus:border-cyan-500/40"
            />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-white/40">CVC</label>
            <input
              type="password"
              inputMode="numeric"
              autoComplete="cc-csc"
              placeholder="선택"
              maxLength={4}
              value={newCvc}
              onChange={onCvcChange}
              onFocus={() => setCvcFocused(true)}
              onBlur={() => setCvcFocused(false)}
              className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-3 font-mono text-sm text-white outline-none placeholder:text-white/25 focus:border-cyan-500/40"
            />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            className="order-2 rounded-xl border border-white/15 py-3.5 text-xs font-bold text-white/55 transition-colors hover:bg-white/[0.06] sm:order-1"
            onClick={closeAddCardForm}
          >
            취소
          </button>
          <button
            type="button"
            className="order-1 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 py-3.5 text-xs font-bold text-white shadow-lg shadow-cyan-500/20 transition-opacity hover:opacity-95 active:scale-[0.99] sm:order-2"
            onClick={handleRegisterCard}
          >
            카드 등록
          </button>
        </div>
      </div>
    </div>
  );

  const selectedCard = registeredCards[selectedCardIndex] ?? null;
  const canPayWithCard = registeredCards.length > 0 && selectedCard !== null;

  const handleCopy = () => {
    navigator.clipboard.writeText(`${deposit.bank} ${deposit.account}`);
    showAppAlert('계좌번호가 복사되었습니다.');
  };

  const onAmountCommaInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const digits = normalizeDigitsChars(raw).replace(/\D/g, '').slice(0, MAX_WON_DIGITS);
    if (digits === '') {
      setAmountCommaInput('');
      setSelectedAmount(0);
      return;
    }
    const n = Number(digits);
    if (!Number.isFinite(n) || n <= 0) {
      setAmountCommaInput('');
      setSelectedAmount(0);
      return;
    }
    setSelectedAmount(n);
    setAmountCommaInput(formatCurrency(n));
  }, []);

  const selectPresetAmount = useCallback((amount: number) => {
    setSelectedAmount(amount);
    setAmountCommaInput(formatCurrency(amount));
  }, []);

  const handlePayment = () => {
    if (activeTab === 'card' && !canPayWithCard) {
      showAppAlert('결재할 카드를 등록한 뒤 선택해 주세요.');
      return;
    }
    const amount = Math.max(0, Math.floor(selectedAmount));
    if (activeTab === 'card' && selectedCard) {
      setPointBalance((b) => b + amount);
      showAppAlert(
        `선택 카드(${selectedCard.maskedNumber})로 ${formatCurrency(amount)}원이 결재 처리되었습니다.\n${formatCurrency(amount)}P가 충전되었습니다.`,
      );
    } else {
      showAppAlert(
        '입금 신청이 접수되었습니다. 입금 확인 후 포인트가 반영됩니다.\n(무통장 입금은 관리자 확인 후 적립)',
      );
    }
  };

  return (
    <SpaceLayout className="flex min-h-0 h-full flex-1 flex-col p-0">
      {/* Scrollbar hide enforcement */}
      <style>{`
        ::-webkit-scrollbar {
          display: none !important;
          width: 0 !important;
          height: 0 !important;
        }
        * {
          -ms-overflow-style: none !important;
          scrollbar-width: none !important;
        }
      `}</style>

      <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-[#020617]">
        <MobileSystemMenuPageHeader
          title="결재 관리"
          displayLoginName={displayLoginName}
          setCurrentView={setCurrentView}
          onOpenMenu={() => toggleMenu?.(true)}
        />

        {/* Content — min-h-0 + pan-y: 헤더~결재하기 사이 세로 드래그 스크롤 */}
        <div
          className={`scrollbar-hide flex-1 min-h-0 space-y-8 overflow-x-hidden overflow-y-auto overscroll-y-contain px-3 py-4 [touch-action:pan-y] [-webkit-overflow-scrolling:touch] sm:p-6 ${showAddCard ? 'pb-6' : 'pb-4'}`}
        >
          
          {/* 1. Balance Card */}
          <div className="relative w-full h-40 rounded-[2rem] overflow-hidden p-6 flex flex-col justify-between shadow-2xl group">
            <div className="absolute inset-0 bg-gradient-to-br from-indigo-600 via-purple-600 to-blue-800 transition-transform duration-1000 group-hover:scale-105"></div>
            <div className="absolute inset-0 opacity-[0.12] mix-blend-overlay pointer-events-none bg-[radial-gradient(circle_at_30%_25%,rgba(255,255,255,0.2)_0%,transparent_55%),radial-gradient(circle_at_70%_75%,rgba(255,255,255,0.1)_0%,transparent_50%)]"></div>
            <div className="absolute top-[-50%] right-[-20%] w-64 h-64 bg-cyan-400/20 rounded-full blur-3xl"></div>
            
            <div className="relative z-10 flex justify-between items-start">
                <div>
                    <p className="text-xs font-bold text-white/60 uppercase tracking-widest mb-1">
                      보유 포인트
                    </p>
                    <p className="mb-0.5 text-[10px] text-white/35">1P = 1원 (충전 금액과 동일)</p>
                    <div className="flex items-baseline gap-1">
                        <span className="text-3xl font-['Orbitron'] font-bold text-white drop-shadow-md">{formatCurrency(pointBalance)}</span>
                        <span className="text-sm font-bold text-white/80">P</span>
                    </div>
                </div>
                <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center border border-white/20 backdrop-blur-sm">
                    <Wallet size={20} className="text-white" />
                </div>
            </div>

            <div className="relative z-10 flex items-center gap-2 text-[10px] text-white/70 bg-black/20 w-fit px-3 py-1.5 rounded-full backdrop-blur-md border border-white/5">
                <ShieldCheck size={12} className="text-emerald-400" />
                안전하게 보호되고 있습니다.
            </div>
          </div>

          {/* 2. Payment Method Tabs */}
          <div className="bg-slate-900/50 p-1 rounded-2xl border border-white/10 flex relative">
            <button 
                onClick={() => setActiveTab('card')}
                className={`flex-1 py-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all relative z-10 ${activeTab === 'card' ? 'text-white shadow-lg' : 'text-white/40 hover:text-white/60'}`}
            >
                <CreditCard size={16} /> 카드 결제
            </button>
            <button 
                onClick={() => setActiveTab('bank')}
                className={`flex-1 py-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all relative z-10 ${activeTab === 'bank' ? 'text-white shadow-lg' : 'text-white/40 hover:text-white/60'}`}
            >
                <Landmark size={16} /> 무통장 입금
            </button>
            
            {/* Sliding Background */}
            <div 
                className={`absolute top-1 bottom-1 w-[calc(50%-4px)] bg-gradient-to-r from-cyan-600 to-blue-600 rounded-xl transition-transform duration-300 ease-out shadow-lg shadow-cyan-500/20 ${activeTab === 'card' ? 'translate-x-1' : 'translate-x-[100%] ml-1'}`}
            ></div>
          </div>

          {/* 3. Method Details */}
          <div className="animate-[fadeIn_0.3s_ease-out]">
            {activeTab === 'card' ? (
                <div className="space-y-6">
                    <div className="relative px-1">
                      {registeredCards.length > 0 ? (
                        <>
                          <div
                            ref={cardCarouselRef}
                            className="flex w-full snap-x snap-mandatory overflow-x-auto scroll-smooth scrollbar-hide overscroll-x-contain [-webkit-overflow-scrolling:touch]"
                          >
                            {registeredCards.map((card) => {
                              const theme = themeForCard(card);
                              return (
                              <div
                                key={card.id}
                                className="w-full shrink-0 snap-center snap-always px-0"
                              >
                                <div
                                  className={`relative mx-auto flex aspect-[1.58/1] max-w-[min(100%,340px)] flex-col justify-between overflow-hidden rounded-2xl border p-4 shadow-2xl min-[380px]:p-6 ${theme.shell}`}
                                >
                                  <div
                                    className={`absolute right-0 top-0 h-40 w-40 translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl ${theme.glow}`}
                                  />
                                  <div className="relative z-10 flex items-start justify-between gap-2">
                                    <span className="min-w-0 font-bold italic tracking-wider text-white/85">
                                      {card.brandLabel}
                                    </span>
                                    <div className="flex shrink-0 items-center gap-1">
                                      <button
                                        type="button"
                                        aria-label="이 카드 삭제"
                                        onClick={() => handleDeleteCard(card.id)}
                                        className="rounded-lg bg-black/40 p-1.5 text-white/65 transition-colors hover:bg-rose-600/35 hover:text-rose-50 active:scale-95"
                                      >
                                        <Trash2 size={16} strokeWidth={2.25} />
                                      </button>
                                      <Zap size={20} className={theme.zapClass} />
                                    </div>
                                  </div>
                                  <div className="relative z-10 flex items-center gap-3">
                                    <div className={`h-7 w-10 rounded-md shadow-sm ${theme.chip}`} />
                                    <span className="font-mono text-base tracking-widest text-white drop-shadow-md sm:text-lg">
                                      {card.maskedNumber}
                                    </span>
                                  </div>
                                  <div className="relative z-10 flex items-end justify-between text-xs text-white/65">
                                    <div className="flex min-w-0 flex-col">
                                      <span className="text-[8px] uppercase tracking-wider text-white/45">
                                        Card Holder
                                      </span>
                                      <span className="truncate font-bold text-white">
                                        {card.holder}
                                      </span>
                                    </div>
                                    <span className="shrink-0 font-mono text-white/90">
                                      {card.expiry}
                                    </span>
                                  </div>
                                </div>
                              </div>
                              );
                            })}
                          </div>

                          {registeredCards.length > 1 ? (
                            <>
                              <button
                                type="button"
                                aria-label="이전 카드"
                                onClick={() => scrollCarouselToIndex(selectedCardIndex - 1)}
                                disabled={selectedCardIndex <= 0}
                                className="absolute left-1 top-[42%] z-10 -translate-y-1/2 rounded-full bg-black/55 p-2 text-white/90 shadow-lg backdrop-blur-sm transition-opacity disabled:pointer-events-none disabled:opacity-25"
                              >
                                <ChevronLeft size={22} />
                              </button>
                              <button
                                type="button"
                                aria-label="다음 카드"
                                onClick={() => scrollCarouselToIndex(selectedCardIndex + 1)}
                                disabled={selectedCardIndex >= registeredCards.length - 1}
                                className="absolute right-1 top-[42%] z-10 -translate-y-1/2 rounded-full bg-black/55 p-2 text-white/90 shadow-lg backdrop-blur-sm transition-opacity disabled:pointer-events-none disabled:opacity-25"
                              >
                                <ChevronRight size={22} />
                              </button>
                            </>
                          ) : null}

                          <div className="mt-3 flex justify-center gap-1.5">
                            {registeredCards.map((c, i) => {
                              const active = i === selectedCardIndex;
                              const dt = themeForCard(c);
                              return (
                                <button
                                  key={c.id}
                                  type="button"
                                  aria-label={`카드 ${i + 1}번으로 전환`}
                                  onClick={() => scrollCarouselToIndex(i)}
                                  title={c.maskedNumber}
                                  className={`h-1.5 rounded-full transition-all ${
                                    active
                                      ? 'w-6 bg-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.45)]'
                                      : `w-1.5 ${dt.dotIdle} hover:brightness-110`
                                  }`}
                                />
                              );
                            })}
                          </div>

                          <div className="mt-4 box-border w-full max-w-full px-1">
                            <button
                              type="button"
                              onClick={() => {
                                setRegisterError('');
                                setShowAddCard((v) => !v);
                              }}
                              className={`box-border flex w-full max-w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed py-3.5 text-xs font-bold transition-all ${
                                showAddCard
                                  ? 'border-cyan-500/55 bg-cyan-500/10 text-cyan-200'
                                  : 'border-white/25 text-white/45 hover:border-cyan-500/50 hover:bg-cyan-500/5 hover:text-white'
                              }`}
                            >
                              {showAddCard ? <X size={16} /> : <Plus size={16} />}
                              {showAddCard ? '등록 취소' : '다른 카드 등록'}
                            </button>
                          </div>

                          {showAddCard ? (
                            <div className="relative z-[45] mt-4 box-border w-full max-w-full px-1">
                              <div className="rounded-2xl border border-dashed border-white/15 bg-slate-900/50 p-4">
                                {renderRegistrationForm()}
                              </div>
                            </div>
                          ) : null}
                        </>
                      ) : (
                        <div className="mx-auto w-full max-w-[min(100%,360px)] rounded-2xl border border-dashed border-white/15 bg-slate-900/40 p-4 sm:p-5">
                          {!showAddCard ? (
                            <>
                              <div className="flex min-h-[140px] flex-col items-center justify-center gap-2 px-2 py-2 text-center">
                                <CreditCard className="text-white/20" size={36} />
                                <p className="text-sm font-bold text-white/50">등록된 카드가 없습니다</p>
                                <p className="text-[11px] leading-relaxed text-white/35">
                                  <span className="text-cyan-400/90">새 카드 등록</span>을 누른 뒤 번호를 입력하고{' '}
                                  <span className="text-white/50">카드 등록</span>을 누르면 이 영역에 저장된 카드가
                                  표시됩니다.
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setRegisterError('');
                                  setShowAddCard(true);
                                }}
                                className="mt-1 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 py-3.5 text-xs font-bold text-white/50 transition-all hover:border-cyan-500/50 hover:bg-cyan-500/5 hover:text-cyan-200"
                              >
                                <Plus size={16} /> 새 카드 등록
                              </button>
                            </>
                          ) : (
                            <>
                              <div className="mb-3 flex items-center justify-between gap-2 border-b border-white/10 pb-3">
                                <span className="text-xs font-bold text-white/70">새 카드 등록</span>
                                <button
                                  type="button"
                                  onClick={closeAddCardForm}
                                  className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-bold text-white/45 transition-colors hover:bg-white/10 hover:text-white/85"
                                >
                                  <X size={14} /> 닫기
                                </button>
                              </div>
                              <div className="relative z-[45]">{renderRegistrationForm()}</div>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                </div>
            ) : (
                <div className="space-y-4">
                    {/* Bank Account Info */}
                    <div className="bg-slate-800/50 border border-white/10 rounded-3xl p-6 relative overflow-hidden">
                        <div className="absolute top-0 right-0 p-4 opacity-10">
                            <Landmark size={80} className="text-white" />
                        </div>
                        
                        <h3 className="text-sm text-white/50 font-bold mb-4">입금 전용 계좌 (가상계좌)</h3>
                        
                        <div className="space-y-4 relative z-10">
                            <div className="flex justify-between items-center pb-3 border-b border-white/5">
                                <span className="text-xs text-white/60">은행명</span>
                                <span className="text-sm font-bold text-white">{deposit.bank}</span>
                            </div>
                            <div className="flex justify-between items-center pb-3 border-b border-white/5">
                                <span className="text-xs text-white/60">예금주</span>
                                <span className="text-sm font-bold text-white">{deposit.holder}</span>
                            </div>
                            <div>
                                <span className="text-xs text-white/60 block mb-1">계좌번호</span>
                                <div className="flex items-center gap-2">
                                    <span className="text-xl font-mono font-bold text-cyan-400 tracking-wider">{deposit.account}</span>
                                    <button 
                                        onClick={handleCopy}
                                        className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
                                    >
                                        <Copy size={14} />
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                    
                    <div className="p-4 rounded-xl bg-amber-500/5 border border-amber-500/20 flex gap-3">
                        <div className="mt-0.5 min-w-[16px]"><div className="w-4 h-4 rounded-full bg-amber-500/20 text-amber-500 flex items-center justify-center text-[10px] font-bold">!</div></div>
                        <p className="text-[11px] text-amber-200/60 leading-relaxed">
                            반드시 <span className="text-amber-400 font-bold">본인 명의</span>로 입금해주셔야 자동 확인됩니다.<br/>
                            입금 후 충전까지 최대 10분이 소요될 수 있습니다.
                        </p>
                    </div>
                </div>
            )}
          </div>

          {/* 4. 결재 금액 — 직접 입력(콤마) 후 결재; 빠른 금액은 보조 */}
          <div className="space-y-3 pt-4 border-t border-white/5">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <div className="w-1 h-4 bg-cyan-500 rounded-full"></div>
                결재 금액 입력
            </h3>
            <p className="text-[10px] leading-relaxed text-white/40">
              금액을 입력한 뒤 아래에서 <span className="text-cyan-400/90">결재하기</span>를 누르세요. 숫자만 입력해도 천 단위 콤마가 붙습니다.
            </p>
            <div
              className={`flex h-12 items-center rounded-xl border bg-black/40 px-4 transition-all ${
                selectedAmount > 0 ? 'border-cyan-500/40' : 'border-amber-500/30'
              }`}
            >
              <input
                type="text"
                inputMode="numeric"
                autoComplete="off"
                placeholder="금액 입력 (예: 50000)"
                value={amountCommaInput}
                onChange={onAmountCommaInputChange}
                className="w-full bg-transparent text-right font-mono text-sm text-white outline-none placeholder:text-white/25"
              />
              <span className="ml-2 shrink-0 text-sm text-white/45">원</span>
            </div>
            <p className="text-[10px] text-white/35">충전 포인트(P)는 입력한 원화 금액과 1:1로 적립됩니다.</p>

            <h4 className="text-[11px] font-bold uppercase tracking-wider text-white/35">빠른 금액</h4>
            <div className="grid grid-cols-3 gap-3">
              {AMOUNTS.map((amount) => (
                <button
                  key={amount}
                  type="button"
                  onClick={() => selectPresetAmount(amount)}
                  className={`relative overflow-hidden rounded-xl border py-3 text-xs font-bold transition-all ${
                    selectedAmount === amount && amountCommaInput === formatCurrency(amount)
                      ? 'border-cyan-500 bg-cyan-600/20 text-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.15)]'
                      : 'border-white/5 bg-slate-800/50 text-white/40 hover:border-white/10 hover:bg-slate-800'
                  }`}
                >
                  {formatCurrency(amount)}원 ({formatCurrency(amount)}P)
                  {selectedAmount === amount && amountCommaInput === formatCurrency(amount) ? (
                    <div className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-cyan-400 shadow-[0_0_5px_cyan]" />
                  ) : null}
                </button>
              ))}
            </div>
          </div>

        </div>

        {/* 하단 결재 바 — fixed 대신 flex 하단 고정(투명 영역이 스크롤 터치 가로채지 않음) */}
        {!showAddCard ? (
          <div
            className="shrink-0 border-t border-white/10 bg-[#020617]/95 px-4 pt-3 backdrop-blur-md"
            style={{
              paddingBottom: 'max(1rem, calc(env(safe-area-inset-bottom, 0px) + 0.75rem))',
            }}
          >
            <button
              type="button"
              onClick={handlePayment}
              disabled={
                selectedAmount <= 0 ||
                (activeTab === 'card' && !canPayWithCard)
              }
              className="flex min-h-[3.25rem] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-600 to-blue-600 text-base font-bold text-white shadow-[0_0_20px_rgba(6,182,212,0.3)] transition-all hover:shadow-[0_0_30px_rgba(6,182,212,0.5)] active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 touch-manipulation"
            >
              <Check size={20} />
              {formatCurrency(selectedAmount)}원 {activeTab === 'card' ? '결재하기' : '입금신청'}
            </button>
          </div>
        ) : null}

      </div>
    </SpaceLayout>
  );
};

export default PaymentView;
