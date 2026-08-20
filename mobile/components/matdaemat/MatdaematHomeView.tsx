/**
 * 맛대맛 — AI 검색 기반 배달 앱 (모바일 우선).
 * Dark Mode #121212 / 강조 #ff6b00 · Framer Motion
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AnimatePresence,
  LayoutGroup,
  motion,
  useReducedMotion,
} from 'framer-motion';
import {
  Home,
  Mic,
  Search,
  Send,
  Sparkles,
} from 'lucide-react';
import { IlkkunRocketTopBarLogo } from '@ilkkun/rocket-brand';
import { AppView } from '../../types';
import MatdaematDeliveryOrderSheet from './MatdaematDeliveryOrderSheet';
import MdmMenuBoard from './MdmMenuBoard';
import {
  MDM_ACCENT,
  MDM_BORDER,
  MdmSlideStoreCard,
} from './mdmDisplay';
import {
  DOKKAEBI_DEALS,
  OPEN_STORES,
  searchMdmByFilter,
  storeToOrderTarget,
  tickerToOrderTarget,
  menuDescription,
  type MdmOrderTarget,
} from '../../services/matdaemat/matdaematMockData';
import {
  type MdmSearchResult,
  type MdmStore,
  type MdmTickerItem,
} from '../../services/matdaemat/matdaematMockData';
import { resolveMdmSearchIntent } from '../../services/matdaemat/matdaematVoiceSearch';
import {
  findBestMdmStoreHit,
  findExactMdmStoreHit,
  mdmStoreSearchHitToOrderTarget,
  searchMdmByStoreName,
} from '../../services/matdaemat/matdaematStoreSearch';
import { startMdmSpeech, preloadMdmSpeech, type MdmSpeechSession } from '../../services/matdaemat/matdaematSpeech';
import {
  matchMdmMenuCategory,
  type MdmMenuCategory,
} from '../../services/matdaemat/mdmMenuCategories';
import {
  ensureNativeMicrophonePermission,
  NATIVE_MIC_PERMISSION_DENIED_KO,
} from '../../services/native/nativeAppPermissions';
type Props = {
  setCurrentView: (view: AppView) => void;
  promoAdOpen?: boolean;
  onPromoAdOpen?: () => void;
  onPromoAdClose?: () => void;
};

const ACCENT = MDM_ACCENT;
const BG = '#121212';
const QUICK_FILTERS = ['피자', '치킨', '야식', '도깨비할인', '오픈상점'] as const;

/** AI 음식 주문 — "메뉴"만 메뉴판 열기 (카테고리 키워드는 상점 목록으로) */
function isMdmMenuBoardIntent(query: string): boolean {
  const t = query.trim().replace(/\s+/g, '').toLowerCase();
  return t === '메뉴' || t === '메뉴판' || t === 'menu';
}

/* ── 세로 티커 ── */

function VerticalTicker({
  label,
  section,
  items,
  reduce,
  paused,
  onItemClick,
}: {
  label: string;
  section: 'dokkaebi' | 'open';
  items: MdmTickerItem[];
  reduce: boolean | null;
  /** 메뉴판 백드롭·탭 숨김·배달주문 시트 등 — 무한 스크롤 정지(발열) */
  paused?: boolean;
  onItemClick: (item: MdmTickerItem) => void;
}) {
  const loop = useMemo(() => [...items, ...items], [items]);
  const duration = items.length * 2.6;
  const animateOff = reduce || paused;

  const renderCards = (rows: MdmTickerItem[], keyPrefix: string) =>
    rows.map((item, i) => (
      <MdmSlideStoreCard
        key={`${keyPrefix}-${item.id}-${i}`}
        storeName={item.storeName}
        image={item.image}
        seed={item.id}
        rating={item.rating}
        etaMin={item.etaMin}
        deliveryFeeKind={item.deliveryFeeKind}
        deliveryFee={item.deliveryFee}
        reviews={item.reviews}
        badge={item.badge}
        badgeSection={section}
        menuName={item.menuName}
        menuDescription={item.menuName ? menuDescription(item.menuName, 0) : undefined}
        onClick={() => onItemClick(item)}
      />
    ));

  return (
    <div className="flex h-full min-h-0 w-full max-w-full flex-col">
      <div className="mb-1 flex shrink-0 items-center gap-1.5">
        <span className="inline-block h-3 w-0.5 rounded-full" style={{ backgroundColor: ACCENT }} aria-hidden />
        <p className="text-[12.5px] font-bold tracking-tight text-white">{label}</p>
      </div>
      <div
        className="relative min-h-0 w-full max-w-full flex-1 overflow-hidden"
        style={{
          maskImage: 'linear-gradient(to bottom, transparent 0, #000 8%, #000 92%, transparent 100%)',
          WebkitMaskImage: 'linear-gradient(to bottom, transparent 0, #000 8%, #000 92%, transparent 100%)',
        }}
      >
        {animateOff ? (
          <div className="flex w-full min-w-0 max-w-full flex-col gap-2">
            {renderCards(items, 'static')}
          </div>
        ) : (
          <motion.div
            className="flex w-full min-w-0 max-w-full flex-col gap-2"
            animate={{ y: ['0%', '-50%'] }}
            transition={{ duration, ease: 'linear', repeat: Infinity }}
          >
            {renderCards(loop, 'loop')}
          </motion.div>
        )}
      </div>
    </div>
  );
}

/* ── AI 입력창 (홈: 프리미엄 · 결과: 컴팩트) ── */

function QuickFilterRow({ onSelect }: { onSelect: (kw: string) => void }) {
  return (
    <div className="grid w-full max-w-full grid-cols-5 gap-1">
      {QUICK_FILTERS.map((kw) => (
        <button
          key={kw}
          type="button"
          onClick={() => onSelect(kw)}
          className={`box-border min-w-0 truncate rounded-full ${MDM_BORDER} bg-white/[0.05] px-0.5 py-1 text-center text-[10px] font-bold leading-tight text-neutral-200 active:bg-white/12 sm:text-[10.5px]`}
        >
          {kw}
        </button>
      ))}
    </div>
  );
}

function AiInputBar({
  compact,
  value,
  listening,
  micActivating,
  menuOpen,
  pageVisible: pageVisibleProp,
  onChange,
  onSubmit,
  onMic,
  onMenuClick,
}: {
  compact: boolean;
  value: string;
  listening: boolean;
  micActivating?: boolean;
  menuOpen?: boolean;
  /** 부모가 제공 시 visibilitychange 중복 구독 방지 */
  pageVisible?: boolean;
  onChange: (v: string) => void;
  onSubmit: () => void;
  onMic: () => void;
  onMenuClick?: () => void;
}) {
  const micVisualActive = listening || micActivating;
  const [pageVisibleLocal, setPageVisibleLocal] = useState(
    () => typeof document === 'undefined' || document.visibilityState === 'visible',
  );
  useEffect(() => {
    if (pageVisibleProp !== undefined) return;
    const onVis = () => setPageVisibleLocal(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [pageVisibleProp]);
  const pageVisible = pageVisibleProp ?? pageVisibleLocal;
  const pulseBorder =
    !pageVisible ||
    (typeof document !== 'undefined' && document.documentElement.hasAttribute('data-app-idle'));
  if (compact) {
    return (
      <motion.form
        layout={false}
        layoutId="mdm-ai-input"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
        className="relative box-border flex w-full max-w-full min-w-0 items-center gap-2 rounded-xl border bg-[#1c1c1c] px-2.5 py-1.5"
        style={{ borderColor: 'rgba(255,107,0,0.45)' }}
        transition={{ type: 'spring', stiffness: 380, damping: 34 }}
      >
        <motion.span layout={false} className="shrink-0" style={{ color: ACCENT }}>
          <Search size={20} strokeWidth={2.4} />
        </motion.span>
        <motion.input
          layout="position"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          inputMode="search"
          enterKeyHint="search"
          placeholder="다시 검색"
          className="min-w-0 flex-1 bg-transparent text-[14px] font-medium text-white placeholder:text-neutral-500 focus:outline-none"
          aria-label="AI 음식 검색"
        />
        <motion.button
          layout={false}
          type="button"
          onClick={onMic}
          aria-label="음성 입력"
          aria-pressed={micVisualActive}
          className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/[0.06] text-neutral-200 active:bg-white/10"
          whileTap={{ scale: 0.92 }}
        >
          {micVisualActive && (
            <motion.span
              className="absolute inset-0 rounded-xl border-2"
              style={{ borderColor: ACCENT }}
              animate={{ scale: [1, 1.18, 1], opacity: [0.85, 0, 0.85] }}
              transition={{ duration: 1.1, repeat: Infinity, ease: 'easeOut' }}
            />
          )}
          <Mic size={20} strokeWidth={2.2} style={micVisualActive ? { color: ACCENT } : undefined} />
        </motion.button>
        <motion.button
          layout={false}
          type="submit"
          aria-label="검색"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white shadow-[0_4px_16px_-4px_rgba(255,107,0,0.65)]"
          style={{ background: 'linear-gradient(135deg, #ff6b00 0%, #ff8500 100%)' }}
          whileTap={{ scale: 0.92 }}
        >
          <Send size={19} strokeWidth={2.5} />
        </motion.button>
      </motion.form>
    );
  }

  return (
    <motion.div layoutId="mdm-ai-input" className="relative w-full min-w-0 max-w-full overflow-hidden">
      <motion.div
        className="pointer-events-none absolute -inset-[1px] rounded-[1.35rem] opacity-80"
        style={{
          background: listening
            ? 'linear-gradient(135deg, #ff6b00, #ff9500, #ff6b00, #ffb347)'
            : 'linear-gradient(135deg, rgba(255,107,0,0.85), rgba(255,149,0,0.45), rgba(255,107,0,0.65))',
        }}
        animate={
          pulseBorder
            ? undefined
            : listening
              ? { opacity: [0.65, 1, 0.65] }
              : { opacity: [0.55, 0.85, 0.55] }
        }
        transition={
          pulseBorder
            ? undefined
            : { duration: listening ? 1.2 : 2.8, repeat: Infinity, ease: 'easeInOut' }
        }
      />
      <motion.form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
        className="relative box-border overflow-hidden rounded-[1.3rem] border border-white/10 bg-[#161616]/95 shadow-[0_12px_40px_-12px_rgba(255,107,0,0.45)] backdrop-blur-md"
        transition={{ type: 'spring', stiffness: 380, damping: 34 }}
      >
        <div
          className="flex items-center justify-between gap-2 border-b border-white/10 px-3.5 py-2"
          style={{ background: 'linear-gradient(90deg, rgba(255,107,0,0.14) 0%, transparent 55%)' }}
        >
          <div className="flex min-w-0 items-center gap-2">
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
              style={{ background: 'linear-gradient(135deg, #ff6b00, #ff9500)' }}
            >
              <Sparkles size={15} strokeWidth={2.4} className="text-white" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[13px] font-black tracking-tight text-white">AI 음식 주문</p>
              <p className="truncate text-[10.5px] font-medium text-neutral-400">말하거나 입력하면 바로 찾아드려요</p>
            </div>
          </div>
          {onMenuClick ? (
            <button
              type="button"
              onClick={onMenuClick}
              className="shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-black uppercase tracking-wider transition-colors"
              style={
                menuOpen
                  ? {
                      borderColor: 'rgba(255,107,0,0.55)',
                      backgroundColor: 'rgba(255,107,0,0.22)',
                      color: '#ffb347',
                    }
                  : {
                      borderColor: 'rgba(255,255,255,0.12)',
                      backgroundColor: 'rgba(255,255,255,0.06)',
                      color: '#e5e5e5',
                    }
              }
              aria-label="메뉴판 열기"
              aria-pressed={menuOpen}
            >
              Menu
            </button>
          ) : null}
        </div>
        <div className="flex items-center gap-2 px-3 py-3">
          <input
            value={value}
            onChange={(e) => onChange(e.target.value)}
            inputMode="search"
            enterKeyHint="search"
            placeholder="무엇을 드시고 싶나요? 예) 피자, 치킨"
            className="min-w-0 flex-1 bg-transparent text-[16px] font-semibold text-white placeholder:text-neutral-500 focus:outline-none"
            aria-label="AI 음식 검색"
          />
          <button
            type="button"
            onClick={onMic}
            aria-label="음성 입력"
            aria-pressed={micVisualActive}
            className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/[0.06] text-neutral-200 active:scale-[0.92] active:bg-white/10 transition-transform"
          >
            {micVisualActive && (
              <motion.span
                className="absolute inset-0 rounded-xl border-2"
                style={{ borderColor: ACCENT }}
                animate={{ scale: [1, 1.18, 1], opacity: [0.85, 0, 0.85] }}
                transition={{ duration: 1.1, repeat: Infinity, ease: 'easeOut' }}
              />
            )}
            <Mic size={20} strokeWidth={2.2} style={micVisualActive ? { color: ACCENT } : undefined} />
          </button>
          <motion.button
            type="submit"
            aria-label="검색"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white shadow-[0_4px_16px_-4px_rgba(255,107,0,0.65)]"
            style={{ background: 'linear-gradient(135deg, #ff6b00 0%, #ff8500 100%)' }}
            whileTap={{ scale: 0.92 }}
          >
            <Send size={19} strokeWidth={2.5} />
          </motion.button>
        </div>
      </motion.form>
    </motion.div>
  );
}

/* ── 검색 결과 카드 (도깨비할인 슬라이드와 동일) ── */

function StoreResultCard({
  store,
  index,
  onOpenOrder,
}: {
  store: MdmStore;
  index: number;
  onOpenOrder: (store: MdmStore) => void;
}) {
  return (
    <motion.li
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.06, type: 'spring', stiffness: 320, damping: 30 }}
      className="box-border w-full max-w-full min-w-0 list-none"
    >
      <MdmSlideStoreCard
        storeName={store.name}
        image={store.image}
        seed={store.id}
        rating={store.rating}
        etaMin={store.etaMin}
        deliveryFeeKind={store.deliveryFeeKind}
        deliveryFee={store.deliveryFee}
        reviews={store.reviews}
        badge={index === 0 ? '평점 1위' : store.category}
        badgeSection="store"
        menuName={store.signatureMenu}
        menuDescription={menuDescription(store.signatureMenu, 0)}
        onClick={() => onOpenOrder(store)}
      />
    </motion.li>
  );
}

function TickerResultCard({
  item,
  index,
  section,
  onOpenOrder,
}: {
  item: MdmTickerItem;
  index: number;
  section: 'dokkaebi' | 'open';
  onOpenOrder: (item: MdmTickerItem) => void;
}) {
  return (
    <motion.li
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05 }}
      className="box-border w-full max-w-full min-w-0 list-none"
    >
      <MdmSlideStoreCard
        storeName={item.storeName}
        image={item.image}
        seed={item.id}
        rating={item.rating}
        etaMin={item.etaMin}
        deliveryFeeKind={item.deliveryFeeKind}
        deliveryFee={item.deliveryFee}
        reviews={item.reviews}
        badge={item.badge}
        badgeSection={section}
        menuName={item.menuName}
        menuDescription={item.menuName ? menuDescription(item.menuName, 0) : undefined}
        onClick={() => onOpenOrder(item)}
      />
    </motion.li>
  );
}

/* ── 구현중 안내 (시스템 메뉴 대체) ── */

function MdmMenuNotFoundModal({ open, query, onClose }: { open: boolean; query: string; onClose: () => void }) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-md"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            className="fixed inset-x-4 top-[25%] z-[71] mx-auto max-w-sm overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-b from-[#1c1c24] to-[#121216] shadow-[0_30px_80px_-20px_rgba(0,0,0,1)]"
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            role="alertdialog"
            aria-labelledby="mdm-menu-not-found-title"
            aria-describedby="mdm-menu-not-found-desc"
          >
            <div className="relative px-6 pb-6 pt-10 text-center">
              <span
                className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-[1.25rem] border border-[#ff6b00]/30 shadow-[0_0_20px_rgba(255,107,0,0.2)]"
                style={{ background: 'linear-gradient(135deg, rgba(255,107,0,0.15), rgba(255,149,0,0.05))' }}
              >
                <Search size={32} strokeWidth={2.5} style={{ color: ACCENT }} />
              </span>
              <p id="mdm-menu-not-found-title" className="text-[21px] font-black leading-snug text-white drop-shadow-md">
                등록된 상점이 없습니다
              </p>
              {query ? (
                <p className="mt-3 text-[16px] font-black tracking-tight text-[#ffb347] bg-[#ffb347]/10 inline-block px-3 py-1 rounded-xl">
                  ‘{query}’
                </p>
              ) : null}
              <p id="mdm-menu-not-found-desc" className="mt-4 text-[14px] font-medium leading-relaxed text-neutral-400">
                입력하신 이름으로 등록된 맛대맛 상점을<br />찾을 수 없습니다. 다시 한 번 확인해 주세요.
              </p>
            </div>
            <div className="border-t border-white/5 bg-black/20 px-5 py-4">
              <button
                type="button"
                onClick={onClose}
                className="w-full rounded-2xl py-3.5 text-[16px] font-black text-white shadow-[0_4px_15px_rgba(255,107,0,0.3)] transition-transform active:scale-[0.98]"
                style={{ background: 'linear-gradient(to right, #ff914d, #ff6b00)' }}
              >
                확인
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

/* ── 메인 ── */

const MatdaematHomeView: React.FC<Props> = ({
  setCurrentView,
  promoAdOpen = false,
  onPromoAdOpen,
  onPromoAdClose,
}) => {
  const reduce = useReducedMotion();
  const [pageVisible, setPageVisible] = useState(
    () => typeof document === 'undefined' || document.visibilityState === 'visible',
  );
  useEffect(() => {
    const onVis = () => setPageVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);
  const [mode, setMode] = useState<'home' | 'results'>('home');
  const [query, setQuery] = useState('');
  const [submitted, setSubmitted] = useState('');
  const [listening, setListening] = useState(false);
  const [micActivating, setMicActivating] = useState(false);
  const [showMenuNotFound, setShowMenuNotFound] = useState(false);
  const [menuNotFoundQuery, setMenuNotFoundQuery] = useState('');
  const [menuBoardOpen, setMenuBoardOpen] = useState(false);
  const [selectedMenuCategory, setSelectedMenuCategory] = useState<MdmMenuCategory | null>(null);
  const [orderOpen, setOrderOpen] = useState(false);
  const [orderTarget, setOrderTarget] = useState<MdmOrderTarget | null>(null);
  /** 맛대맛 홈 세로 티커 — 화면을 보는 동안 위로 슬라이드 (전역 data-app-idle과 무관) */
  const tickerSlideActive =
    pageVisible && mode === 'home' && !orderOpen && !menuBoardOpen;
  const tickerPaused = !tickerSlideActive;
  const [micNotice, setMicNotice] = useState<string | null>(null);
  const speechRef = useRef<MdmSpeechSession | null>(null);
  const startingRef = useRef(false);
  const menuCloseTimerRef = useRef<number | null>(null);
  const preloadIdleRef = useRef<number | null>(null);
  const preloadTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number })
      .requestIdleCallback;
    const cancelIdle = (window as Window & { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback;
    if (typeof ric === 'function') {
      preloadIdleRef.current = ric(() => preloadMdmSpeech(), { timeout: 2500 });
    } else {
      preloadTimeoutRef.current = window.setTimeout(() => preloadMdmSpeech(), 400);
    }
    return () => {
      if (preloadIdleRef.current != null && typeof cancelIdle === 'function') {
        cancelIdle(preloadIdleRef.current);
        preloadIdleRef.current = null;
      }
      if (preloadTimeoutRef.current != null) {
        window.clearTimeout(preloadTimeoutRef.current);
        preloadTimeoutRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      if (menuCloseTimerRef.current != null) {
        window.clearTimeout(menuCloseTimerRef.current);
        menuCloseTimerRef.current = null;
      }
    };
  }, []);

  const searchResult: MdmSearchResult | null = useMemo(
    () => (mode === 'results' ? searchMdmByFilter(submitted) : null),
    [mode, submitted],
  );

  const resultCount =
    searchResult?.kind === 'stores'
      ? searchResult.stores.length
      : searchResult?.kind === 'ticker'
        ? searchResult.items.length
        : 0;

  const goHome = useCallback(() => {
    setMode('home');
    setQuery('');
    setSubmitted('');
    setMenuBoardOpen(false);
    setSelectedMenuCategory(null);
  }, []);

  const toggleMenuBoard = useCallback(() => {
    setMenuBoardOpen((open) => {
      if (open) {
        setSelectedMenuCategory(null);
        return false;
      }
      setSelectedMenuCategory(null);
      return true;
    });
  }, []);

  const closeMenuBoard = useCallback(() => {
    setMenuBoardOpen(false);
    setSelectedMenuCategory(null);
  }, []);

  const openMenuBoardOnly = useCallback(() => {
    setSelectedMenuCategory(null);
    setMenuBoardOpen(true);
  }, []);

  const openOrderFromStore = useCallback((store: MdmStore) => {
    setOrderTarget(storeToOrderTarget(store));
    setOrderOpen(true);
  }, []);

  const openOrderFromTicker = useCallback((item: MdmTickerItem, section: 'dokkaebi' | 'open') => {
    setOrderTarget(tickerToOrderTarget(item, section));
    setOrderOpen(true);
  }, []);

  const openOrderFromQuery = useCallback((q: string) => {
    const hit = findExactMdmStoreHit(q) ?? findBestMdmStoreHit(q);
    if (!hit) return false;
    setOrderTarget(mdmStoreSearchHitToOrderTarget(hit));
    setOrderOpen(true);
    setShowMenuNotFound(false);
    return true;
  }, []);

  const showSearchResults = useCallback((q: string) => {
    const t = q.trim();
    if (!t) return;
    const byStoreName = searchMdmByStoreName(t);
    const result = byStoreName ?? searchMdmByFilter(t);
    const count =
      result.kind === 'stores' ? result.stores.length : result.kind === 'ticker' ? result.items.length : 0;
    if (count === 0) {
      setMenuNotFoundQuery(t);
      setShowMenuNotFound(true);
      return;
    }
    setShowMenuNotFound(false);
    setSubmitted(t);
    setMode('results');
  }, []);

  const openCategoryStoreList = useCallback(
    (cat: MdmMenuCategory) => {
      setQuery(cat);
      setMenuBoardOpen(false);
      setSelectedMenuCategory(null);
      if (openOrderFromQuery(cat)) return;
      showSearchResults(cat);
    },
    [openOrderFromQuery, showSearchResults],
  );

  const runSearch = useCallback(
    (q: string) => {
      const t = q.trim();
      if (!t) return;
      if (isMdmMenuBoardIntent(t)) {
        setQuery(t);
        openMenuBoardOnly();
        return;
      }
      const cat = matchMdmMenuCategory(t);
      if (cat) {
        openCategoryStoreList(cat);
        return;
      }
      setQuery(t);
      setMenuBoardOpen(false);
      if (openOrderFromQuery(t)) return;
      showSearchResults(t);
    },
    [openMenuBoardOnly, openCategoryStoreList, openOrderFromQuery, showSearchResults],
  );

  const handleMenuCategorySelect = useCallback(
    (cat: MdmMenuCategory) => {
      setSelectedMenuCategory(cat);
      setQuery(cat);
      if (menuCloseTimerRef.current != null) {
        window.clearTimeout(menuCloseTimerRef.current);
      }
      menuCloseTimerRef.current = window.setTimeout(() => {
        menuCloseTimerRef.current = null;
        setMenuBoardOpen(false);
        if (openOrderFromQuery(cat)) return;
        showSearchResults(cat);
      }, 140);
    },
    [openOrderFromQuery, showSearchResults],
  );

  const handleSubmit = useCallback(() => runSearch(query), [query, runSearch]);

  /** 음성/AI — 상호명 우선 → 배달주문 직행, 없으면 음식·카테고리 검색 */
  const runVoiceQuery = useCallback(
    async (transcript: string) => {
      const t = transcript.trim();
      if (!t) return;
      if (isMdmMenuBoardIntent(t)) {
        setQuery(t);
        openMenuBoardOnly();
        return;
      }
      const cat = matchMdmMenuCategory(t);
      if (cat) {
        openCategoryStoreList(cat);
        return;
      }
      setQuery(t);
      setMenuBoardOpen(false);
      try {
        const intent = await resolveMdmSearchIntent(t);
        if (intent.mode === 'store') {
          setOrderTarget(mdmStoreSearchHitToOrderTarget(intent.hit));
          setOrderOpen(true);
          setShowMenuNotFound(false);
          return;
        }
        const keyword = intent.keyword || t;
        const keywordCat = matchMdmMenuCategory(keyword);
        if (keywordCat) {
          openCategoryStoreList(keywordCat);
          return;
        }
        if (openOrderFromQuery(keyword || t)) return;
        showSearchResults(keyword || t);
      } catch {
        if (openOrderFromQuery(t)) return;
        showSearchResults(t);
      }
    },
    [openMenuBoardOnly, openCategoryStoreList, openOrderFromQuery, showSearchResults],
  );

  const handleMic = useCallback(async () => {
    if (listening) {
      try {
        speechRef.current?.stop();
      } catch {
        /* ignore */
      }
      setListening(false);
      setMicActivating(false);
      return;
    }
    if (micActivating && startingRef.current) {
      startingRef.current = false;
      setMicActivating(false);
      try {
        speechRef.current?.stop();
      } catch {
        /* ignore */
      }
      return;
    }
    if (startingRef.current) return;
    startingRef.current = true;
    setMicActivating(true);
    setMicNotice(null);

    const showError = (code: string) => {
      setListening(false);
      setMicActivating(false);
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        setMicNotice(NATIVE_MIC_PERMISSION_DENIED_KO);
      } else if (code === 'no-speech') {
        setMicNotice('음성이 인식되지 않았습니다. 다시 한 번 말씀해 주세요.');
      } else if (code === 'not-supported') {
        setMicNotice('이 기기에서는 음성 인식을 사용할 수 없습니다. 직접 입력해 주세요.');
      } else if (code === 'aborted') {
        /* 사용자가 중단 — 안내 불필요 */
      } else {
        setMicNotice('음성 인식에 실패했습니다. 직접 입력해 주세요.');
      }
    };

    try {
      const micPerm = await ensureNativeMicrophonePermission({ prompt: true });
      if (micPerm === 'denied') {
        showError('not-allowed');
        return;
      }
      const session = await startMdmSpeech(
        {
          onStart: () => {
            setMicActivating(false);
            setListening(true);
            setMicNotice(null);
          },
          onPartial: (text) => setQuery(text),
          onResult: (text) => {
            setListening(false);
            setMicActivating(false);
            void runVoiceQuery(text);
          },
          onError: showError,
          onEnd: () => {
            setListening(false);
            setMicActivating(false);
          },
        },
        { skipMicPermissionCheck: true },
      );
      speechRef.current = session;
      if (!session) {
        showError(micPerm === 'unsupported' ? 'not-supported' : 'failed');
      }
    } catch {
      showError('failed');
    } finally {
      startingRef.current = false;
      if (!speechRef.current) setMicActivating(false);
    }
  }, [listening, micActivating, runVoiceQuery]);

  useEffect(() => {
    return () => {
      try {
        speechRef.current?.stop();
      } catch {
        /* ignore */
      }
    };
  }, []);

  useEffect(() => {
    if (!micNotice) return;
    const t = window.setTimeout(() => setMicNotice(null), 3200);
    return () => window.clearTimeout(t);
  }, [micNotice]);

  useEffect(() => {
    const onBack = (e: Event) => {
      if (orderOpen) {
        setOrderOpen(false);
        e.preventDefault();
        return;
      }
      if (promoAdOpen) {
        onPromoAdClose?.();
        e.preventDefault();
        return;
      }
      if (showMenuNotFound) {
        setShowMenuNotFound(false);
        e.preventDefault();
        return;
      }
      if (menuBoardOpen) {
        closeMenuBoard();
        e.preventDefault();
        return;
      }
      if (mode === 'results') {
        goHome();
        e.preventDefault();
        return;
      }
      setCurrentView(AppView.MOBILE_DASHBOARD);
      e.preventDefault();
    };
    window.addEventListener('ilkkun-android-back', onBack);
    return () => window.removeEventListener('ilkkun-android-back', onBack);
  }, [mode, goHome, setCurrentView, orderOpen, promoAdOpen, onPromoAdClose, showMenuNotFound, menuBoardOpen, closeMenuBoard]);

  return (
    <div
      id="matdaemat-ai-root"
      data-matdaemat="1"
      className="relative box-border flex h-full min-h-0 w-full min-w-0 max-w-full flex-col overflow-x-hidden overflow-y-hidden text-white"
      style={{
        backgroundColor: BG,
        fontFamily: "'Pretendard Variable', Pretendard, system-ui, sans-serif",
      }}
    >
      {/* 헤더: 좌 맛대맛(Gugi) · 우 로켓 + 4줄 메뉴 — 스타일은 index.css·mobile.theme.css data-* 규칙 */}
      <div
        data-mdm-topbar
        className="box-border flex w-full min-w-0 max-w-full shrink-0 items-center justify-between gap-2 px-2 pb-1 pt-0.5"
      >
        <button
          type="button"
          onClick={goHome}
          className="flex min-w-0 items-center gap-0.5"
          aria-label="맛대맛 홈"
        >
          <Sparkles size={18} style={{ color: ACCENT }} strokeWidth={2.4} />
          <span data-mdm-topbar-brand className="ilkkun-brand-gugi">
            맛대맛
          </span>
        </button>
        <div data-mdm-topbar-actions className="flex shrink-0 items-center">
          <div data-mdm-topbar-rocket>
            <IlkkunRocketTopBarLogo onClick={() => setCurrentView(AppView.MOBILE_DASHBOARD)} />
          </div>
          <button
            type="button"
            data-mdm-topbar-menu-btn
            onClick={() => onPromoAdOpen?.()}
            className="rounded-full transition-colors hover:bg-white/10 active:bg-white/15"
            aria-label="메뉴"
          >
            <svg
              data-mdm-topbar-menu-icon
              width={19}
              height={19}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.45}
              strokeLinecap="round"
              aria-hidden="true"
            >
              <line x1="3" y1="4.5" x2="21" y2="4.5" />
              <line x1="3" y1="9.5" x2="21" y2="9.5" />
              <line x1="3" y1="14.5" x2="21" y2="14.5" />
              <line x1="3" y1="19.5" x2="21" y2="19.5" />
            </svg>
          </button>
        </div>
      </div>

      <LayoutGroup>
        {mode === 'home' ? (
          menuBoardOpen ? (
            <div className="relative box-border flex min-h-0 w-full min-w-0 max-w-full flex-1 flex-col overflow-hidden px-2 pb-1">
              <div
                data-mdm-menu-backdrop
                className="pointer-events-none absolute inset-0 grid grid-rows-[minmax(0,1fr)_minmax(0,1fr)] gap-2 pb-[11.5rem] pt-0 opacity-[0.72]"
                aria-hidden
              >
                <div className="min-h-0 overflow-hidden">
                  <VerticalTicker
                    label="도깨비 할인"
                    section="dokkaebi"
                    items={DOKKAEBI_DEALS}
                    reduce={reduce}
                    paused={true}
                    onItemClick={(item) => openOrderFromTicker(item, 'dokkaebi')}
                  />
                </div>
                <div className="min-h-0 overflow-hidden">
                  <VerticalTicker
                    label="오픈 상점"
                    section="open"
                    items={OPEN_STORES}
                    reduce={reduce}
                    paused={true}
                    onItemClick={(item) => openOrderFromTicker(item, 'open')}
                  />
                </div>
              </div>

              <div
                data-mdm-menu-board-wrap
                className="relative z-10 flex min-h-0 flex-1 items-center justify-center overflow-hidden px-0.5 py-1"
              >
                <AnimatePresence mode="wait">
                  <MdmMenuBoard
                    selectedCategory={selectedMenuCategory}
                    onSelectCategory={handleMenuCategorySelect}
                    onClose={closeMenuBoard}
                  />
                </AnimatePresence>
              </div>

              <motion.div layout={!tickerPaused} className="relative z-10 box-border w-full max-w-full shrink-0 py-1">
                <AiInputBar
                  compact={false}
                  value={query}
                  listening={listening}
                  micActivating={micActivating}
                  menuOpen={menuBoardOpen}
                  pageVisible={pageVisible}
                  onChange={setQuery}
                  onSubmit={handleSubmit}
                  onMic={handleMic}
                  onMenuClick={toggleMenuBoard}
                />
                <div className="mt-2">
                  <QuickFilterRow onSelect={runSearch} />
                </div>
              </motion.div>
            </div>
          ) : (
            <div className="box-border grid min-h-0 w-full min-w-0 max-w-full flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-2 overflow-x-hidden px-2">
              <div className="min-h-0 w-full max-w-full overflow-hidden">
                <VerticalTicker
                  label="도깨비 할인"
                  section="dokkaebi"
                  items={DOKKAEBI_DEALS}
                  reduce={reduce}
                  paused={tickerPaused}
                  onItemClick={(item) => openOrderFromTicker(item, 'dokkaebi')}
                />
              </div>

              <motion.div layout={!tickerPaused} className="box-border w-full max-w-full shrink-0 py-1">
                <AiInputBar
                  compact={false}
                  value={query}
                  listening={listening}
                  micActivating={micActivating}
                  menuOpen={menuBoardOpen}
                  pageVisible={pageVisible}
                  onChange={setQuery}
                  onSubmit={handleSubmit}
                  onMic={handleMic}
                  onMenuClick={toggleMenuBoard}
                />
                <div className="mt-2">
                  <QuickFilterRow onSelect={runSearch} />
                </div>
              </motion.div>

              <div className="min-h-0 w-full max-w-full overflow-hidden">
                <VerticalTicker
                  label="오픈 상점"
                  section="open"
                  items={OPEN_STORES}
                  reduce={reduce}
                  paused={tickerPaused}
                  onItemClick={(item) => openOrderFromTicker(item, 'open')}
                />
              </div>
            </div>
          )
        ) : (
          <div className="box-border flex min-h-0 w-full min-w-0 max-w-full flex-1 flex-col px-2 pb-1">
            <div className="flex shrink-0 items-center gap-2 pb-2">
              <div className="min-w-0 flex-1">
                <AiInputBar
                  compact
                  value={query}
                  listening={listening}
                  micActivating={micActivating}
                  pageVisible={pageVisible}
                  onChange={setQuery}
                  onSubmit={handleSubmit}
                  onMic={handleMic}
                />
              </div>
              <motion.button
                type="button"
                onClick={goHome}
                aria-label="홈으로"
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1 }}
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${MDM_BORDER} bg-[#1c1c1c] active:bg-white/10`}
              >
                <Home size={20} strokeWidth={2.3} style={{ color: ACCENT }} />
              </motion.button>
            </div>

            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="shrink-0 px-1 pb-2 text-[13px] font-medium text-neutral-400"
            >
              <span className="font-bold text-white">‘{searchResult?.label ?? submitted}’</span> ·{' '}
              {resultCount}곳
            </motion.p>

            <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto overflow-x-hidden overscroll-contain pb-2 [-webkit-overflow-scrolling:touch]">
              {resultCount === 0 ? (
                <li className={`rounded-2xl ${MDM_BORDER} bg-[#1c1c1c] px-4 py-10 text-center text-[13px] text-neutral-400`}>
                  맛대맛 메뉴에 없는 검색어입니다.
                </li>
              ) : searchResult?.kind === 'stores' ? (
                searchResult.stores.map((store, i) => (
                  <StoreResultCard key={store.id} store={store} index={i} onOpenOrder={openOrderFromStore} />
                ))
              ) : searchResult?.kind === 'ticker' ? (
                searchResult.items.map((item, i) => (
                  <TickerResultCard
                    key={item.id}
                    item={item}
                    index={i}
                    section={searchResult.label === '오픈상점' ? 'open' : 'dokkaebi'}
                    onOpenOrder={(item) =>
                      openOrderFromTicker(item, searchResult.label === '오픈상점' ? 'open' : 'dokkaebi')
                    }
                  />
                ))
              ) : null}
            </ul>
          </div>
        )}
      </LayoutGroup>

      <AnimatePresence>
        {micNotice ? (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="pointer-events-none absolute inset-x-0 bottom-4 z-[60] flex justify-center px-4"
          >
            <span className="pointer-events-auto rounded-full border border-white/15 bg-black/85 px-4 py-2 text-center text-[12.5px] font-medium text-white shadow-[0_8px_24px_-8px_rgba(0,0,0,0.7)] backdrop-blur">
              {micNotice}
            </span>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <MdmMenuNotFoundModal
        open={showMenuNotFound}
        query={menuNotFoundQuery}
        onClose={() => setShowMenuNotFound(false)}
      />
      <MatdaematDeliveryOrderSheet
        open={orderOpen}
        target={orderTarget}
        onClose={() => setOrderOpen(false)}
      />
    </div>
  );
};

export default MatdaematHomeView;
