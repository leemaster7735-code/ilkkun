import React, { useState, useEffect, useLayoutEffect, useRef, useMemo, memo } from 'react';
import { createPortal } from 'react-dom';
import CachedBannerImg from './CachedBannerImg';
import { AppView } from '../../../types';
import type { BannerDisplayKind } from '../../../constants/bannerDisplaySpec';
import {
  ensureMessagesV2Room,
  postOwnerMessage,
} from '../../../services/api/messagesV2Api';
import { readStoredAuthUser } from '../../../context/AuthContext';
import { ensureAdminSupportTradeRoom } from '../../../services/menuIsolation/aggregateMenuTradeChat';
import { syncMemberAdInquiryConsultFromV2 } from '../../../services/api/messagesV2MemberSync';
import { emitEvent, EVENT_TOPICS } from '@ilkkun/api';
import { resolveBannerImageSrc } from '../../../services/api/mediaUrl';
import { showAppAlert } from '../../../services/ui/appAlertStore';
import { logBannerDebug } from '../../../services/debug/bannerDebug';
import { MOBILE_AD_CAROUSEL_MS } from '../../../constants/mobileTiming';
import { getIlkkunPortalRoot } from './ilkkunPortalRoot';
import { useAppDocumentIdle } from '../../../hooks/useAppDocumentIdle';

const AD_INQUIRY_OWNER_CTX_KEY = 'ilkkun_ad_inquiry_owner_ctx';

export interface BannerData {
  id: number;
  image: string;
  title: string;
  subtitle: string;
  linkUrl?: string; // Optional link URL
  /** 캐러셀·키 안정용(서버 배너에 있으면 사용) */
  order?: number;
  /** object-cover 기준점: 우하단 문구는 bottom-right */
  imageObjectPosition?: 'center' | 'top' | 'bottom' | 'bottom-right';
  enableInquiryForm?: boolean;
}

function objectPositionClass(pos: BannerData['imageObjectPosition']): string {
  if (pos === 'bottom-right') return 'object-bottom-right';
  if (pos === 'bottom') return 'object-bottom';
  if (pos === 'top') return 'object-top';
  return 'object-center';
}

function bannersSig(banners: BannerData[]): string {
  if (banners.length === 0) return '';
  return banners
    .map((b) =>
      [
        b.id,
        b.image,
        b.linkUrl ?? '',
        b.title,
        b.subtitle,
        b.imageObjectPosition ?? '',
        b.enableInquiryForm ? '1' : '0',
      ].join('\u001f'),
    )
    .join('\u001e');
}

/** 상단·하단·페이지 스트립 슬라이드 전환 간격 — `mobileTiming` 단일 기준 */
export { MOBILE_AD_CAROUSEL_MS } from '../../../constants/mobileTiming';

interface AdBannerProps {
  banners: BannerData[];
  className?: string;
  /** 상·하단 구분 — utm_medium 등 유입 추적에 사용 */
  adSlot?: 'top' | 'bottom';
  /** 설정 시 대시보드 시계 대신 자체 interval(ms)로 슬라이드 (공지 하단 스트립 등) */
  standaloneAutoMs?: number;
  /**
   * false 이면 자동 슬라이드 타이머 정지(홈 셸 keep-alive 시 메뉴 화면에서 발열 방지).
   * true 로 돌아오면 현재 인덱스부터 재개 — 첫 장으로 리셋하지 않음.
   */
  autoPlay?: boolean;
  /** 홈 상·하단 동일 — 2:1 프레임을 꽉 채움(상단과 동일 체감). 페이지 스트립은 contain 유지 가능 */
  imageObjectFit?: 'cover' | 'contain';
  /** 광고문의 첫 메시지에 남길 현재 화면 문맥 */
  activeView?: AppView;
  /**
   * 외부 링크·광고문의에 싣는 유입 위치 식별자 (`ilkkun_from`, `utm_content`).
   * 예: `home_top`, `home_bottom`, `page_banner_chat`
   */
  inflowSource?: string;
  /** `[ilkkun-banner]` 마운트 추적용 라벨 (예: MobileDashboard.home_bottom) */
  debugMountLabel?: string;
  /** home=상·하단 1200×600, page=페이지 스트립 1200×250 */
  bannerDisplayKind?: BannerDisplayKind;
}

const AD_INFLOW_MAX_LEN = 120;

/** URL 쿼리에 안전하게 실을 유입 토큰 — 영숫자·`_`·`.`·`:`·`-` 만 허용 */
export function sanitizeAdInflowSource(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const t = String(raw).trim().slice(0, AD_INFLOW_MAX_LEN);
  const safe = t.replace(/[^a-zA-Z0-9._:-]/g, '_').replace(/_+/g, '_');
  return safe.length > 0 ? safe : undefined;
}

/** 광고주·웹로그에서 일꾼 앱 유입을 식별할 수 있도록 쿼리 파라미터 부착 */
function applyIlkkunOutboundParams(
  url: URL,
  adSlot: 'top' | 'bottom' | undefined,
  bannerId: number,
  inflowSource?: string,
) {
  url.searchParams.set('utm_source', 'ilkkun_app');
  url.searchParams.set(
    'utm_medium',
    adSlot === 'bottom' ? 'mobile_bottom_banner' : adSlot === 'top' ? 'mobile_top_banner' : 'mobile_banner',
  );
  url.searchParams.set('utm_campaign', 'urban_connection_ads');
  url.searchParams.set('utm_term', `ilkkun_banner_${bannerId}`);
  url.searchParams.set('ref', 'ilkkun_app');
  url.searchParams.set('from_app', 'ilkkun');
  // 상대 페이지에서 "일꾼 유입" 배지를 표시할 때 쓰는 고정 마커
  url.searchParams.set('ilkkun_inflow', '1');
  url.searchParams.set('ilkkun_channel', 'ad');
  const from = sanitizeAdInflowSource(inflowSource);
  if (from) {
    url.searchParams.set('ilkkun_from', from);
    url.searchParams.set('utm_content', from);
  }
}

const IMG_FIT = {
  cover: 'object-cover',
  contain: 'object-contain',
} as const;
const PHONE_PREFIX_OPTIONS = ['010', '011', '016', '017', '018', '019'] as const;

function AdInquiryModal({
  banner,
  onClose,
  inquiryName,
  setInquiryName,
  inquiryPhonePrefix,
  setInquiryPhonePrefix,
  inquiryPhoneRest,
  setInquiryPhoneRest,
  inquiryTitle,
  setInquiryTitle,
  inquiryContent,
  setInquiryContent,
  inquirySending,
  onSubmit,
}: {
  banner: BannerData;
  onClose: () => void;
  inquiryName: string;
  setInquiryName: (v: string) => void;
  inquiryPhonePrefix: (typeof PHONE_PREFIX_OPTIONS)[number];
  setInquiryPhonePrefix: (v: (typeof PHONE_PREFIX_OPTIONS)[number]) => void;
  inquiryPhoneRest: string;
  setInquiryPhoneRest: (v: string) => void;
  inquiryTitle: string;
  setInquiryTitle: (v: string) => void;
  inquiryContent: string;
  setInquiryContent: (v: string) => void;
  inquirySending: boolean;
  onSubmit: () => void;
}) {
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  const portalRoot = typeof document !== 'undefined' ? getIlkkunPortalRoot() : null;
  if (!portalRoot) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[28000] overflow-y-auto overscroll-behavior-y-contain touch-manipulation"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ad-inquiry-title"
    >
      <div
        className="flex min-h-[100dvh] w-full flex-col justify-end bg-black/70 px-4 pt-8 pb-[max(1rem,calc(env(safe-area-inset-bottom,0px)+0.75rem))] sm:justify-center sm:py-10"
        onClick={onClose}
      >
        <div
          className="relative z-[1] mx-auto w-full max-w-md rounded-2xl border border-cyan-400/30 bg-slate-950/98 p-4 shadow-2xl sm:my-auto"
          onClick={(e) => e.stopPropagation()}
        >
          <h3 id="ad-inquiry-title" className="mb-1 text-lg font-bold text-cyan-200">
            광고 문의
          </h3>
          <p className="mb-3 text-xs text-white/60">{banner.title || '선택한 배너'} 문의를 접수합니다.</p>
          <div className="space-y-2">
            <input
              className="w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none"
              placeholder="성명"
              value={inquiryName}
              onChange={(e) => setInquiryName(e.target.value)}
            />
            <div className="grid grid-cols-[110px_1fr] gap-2">
              <select
                className="rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none"
                value={inquiryPhonePrefix}
                onChange={(e) => setInquiryPhonePrefix(e.target.value as (typeof PHONE_PREFIX_OPTIONS)[number])}
              >
                {PHONE_PREFIX_OPTIONS.map((prefix) => (
                  <option key={prefix} value={prefix}>
                    {prefix}
                  </option>
                ))}
              </select>
              <input
                className="w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none"
                placeholder="나머지 번호(7~8자리)"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={8}
                value={inquiryPhoneRest}
                onChange={(e) => setInquiryPhoneRest(e.target.value.replace(/\D/g, '').slice(0, 8))}
              />
            </div>
            <input
              className="w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none"
              placeholder="제목"
              value={inquiryTitle}
              onChange={(e) => setInquiryTitle(e.target.value)}
            />
            <textarea
              className="min-h-[7rem] w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none"
              placeholder="내용"
              value={inquiryContent}
              onChange={(e) => setInquiryContent(e.target.value)}
            />
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              className="min-h-[40px] rounded-lg border border-white/20 px-4 py-2 text-xs font-bold text-white/80 touch-manipulation active:bg-white/10"
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
            >
              취소
            </button>
            <button
              type="button"
              className="min-h-[40px] rounded-lg bg-cyan-600 px-4 py-2 text-xs font-bold text-white touch-manipulation active:bg-cyan-500 disabled:opacity-50"
              onClick={(e) => {
                e.stopPropagation();
                onSubmit();
              }}
              disabled={inquirySending}
            >
              {inquirySending ? '전송 중…' : '전송'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    portalRoot,
  );
}

const AdBannerInner: React.FC<AdBannerProps> = ({
  banners,
  className = '',
  adSlot,
  standaloneAutoMs,
  autoPlay = true,
  imageObjectFit = 'contain',
  activeView = AppView.MOBILE_DASHBOARD,
  inflowSource,
  debugMountLabel,
  bannerDisplayKind = 'home',
}) => {
  const contentSig = bannersSig(banners);

  useEffect(() => {
    const label = debugMountLabel ?? adSlot ?? 'AdBanner';
    logBannerDebug('AdBanner', `마운트 — ${label}`, {
      adSlot: adSlot ?? null,
      bannerCount: banners.length,
      bannerIds: banners.map((b) => b.id),
      inflowSource: inflowSource ?? null,
    });
    return () => {
      logBannerDebug('AdBanner', `언마운트 — ${label}`, { adSlot: adSlot ?? null });
    };
  }, [debugMountLabel, adSlot, inflowSource, contentSig, banners.length]);
  const extendedBanners = useMemo(() => {
    if (banners.length <= 1) return banners;
    return [...banners, banners[0]!];
  }, [banners, contentSig]);
  const [current, setCurrent] = useState(0);
  const [isTransitioning, setIsTransitioning] = useState(true);
  const [inquiryBanner, setInquiryBanner] = useState<BannerData | null>(null);
  const [inquiryName, setInquiryName] = useState('');
  const [inquiryPhonePrefix, setInquiryPhonePrefix] = useState<(typeof PHONE_PREFIX_OPTIONS)[number]>('010');
  const [inquiryPhoneRest, setInquiryPhoneRest] = useState('');
  const [inquiryTitle, setInquiryTitle] = useState('');
  const [inquiryContent, setInquiryContent] = useState('');
  const [inquirySending, setInquirySending] = useState(false);
  const currentRef = useRef(0);
  currentRef.current = current;
  const trackRef = useRef<HTMLDivElement | null>(null);
  const loopSnapRef = useRef(false);
  const phaseTimerRef = useRef<number | null>(null);
  const intervalTimerRef = useRef<number | null>(null);
  const documentIdle = useAppDocumentIdle();
  /** 부모 autoPlay 만 따름 — 문의 팝업·유휴·백그라운드에서는 캐러셀 정지 */
  const carouselLive = autoPlay && !inquiryBanner && !documentIdle;

  /** 다음 1장만 prefetch — 전체 Image() 생성은 발열·메인스레드 부하 */
  useEffect(() => {
    if (typeof window === 'undefined' || banners.length <= 1) return;
    const nextIdx = (currentRef.current + 1) % banners.length;
    const raw = String(banners[nextIdx]?.image || '').trim();
    if (!raw) return;
    let src = '';
    try {
      src = resolveBannerImageSrc(raw).trim();
    } catch {
      return;
    }
    if (!src) return;
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
    return () => {
      img.src = '';
    };
  }, [contentSig, banners.length, current]);

  const createGuestInquiryOwnerId = () => {
    const key = 'ilkkun_ad_inquiry_owner_guest_id';
    try {
      const cached = localStorage.getItem(key);
      if (cached && cached.trim()) return cached.trim();
      const created = `adinq_guest_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
      localStorage.setItem(key, created);
      return created;
    } catch {
      return `adinq_guest_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    }
  };

  const buildInquiryOwnerId = (phone: string): string => {
    const digits = String(phone || '').replace(/\D/g, '');
    if (digits.length >= 8) return `adinq_${digits}`;
    return createGuestInquiryOwnerId();
  };


  const bannerKey = banners.map((b) => b.id).join(',');

  useEffect(() => {
    setCurrent(0);
    setIsTransitioning(true);
    loopSnapRef.current = false;
  }, [bannerKey]);

  /** 루프 끝 → 0 점프 후 transition 재개 (인라인 style 조작 없이) */
  useLayoutEffect(() => {
    if (!loopSnapRef.current) return;
    if (current !== 0 || isTransitioning) return;
    loopSnapRef.current = false;
    void trackRef.current?.offsetWidth;
    setIsTransitioning(true);
  }, [current, isTransitioning]);

  /** transitionend 누락 시 클론 인덱스에 고착 → 첫 배너만 보이는 것처럼 멈춤 */
  useEffect(() => {
    if (banners.length <= 1) return;
    if (current < banners.length) return;
    const tid = window.setTimeout(() => {
      if (currentRef.current < banners.length) return;
      loopSnapRef.current = true;
      setIsTransitioning(false);
      setCurrent(0);
    }, 520);
    return () => window.clearTimeout(tid);
  }, [current, banners.length]);

  useEffect(() => {
    if (!carouselLive) return;
    if (banners.length <= 1) return;

    const intervalMs =
      standaloneAutoMs != null && standaloneAutoMs > 0
        ? standaloneAutoMs
        : MOBILE_AD_CAROUSEL_MS;
    /** 홈 상·하단 동일 — 동시 슬라이드만 어긋나게(하단 반 주기 지연). 표시 크기·채움은 동일 */
    const phaseMs = adSlot === 'bottom' ? Math.max(1_000, Math.floor(intervalMs / 2)) : 0;

    const clearTimers = () => {
      if (phaseTimerRef.current != null) {
        window.clearTimeout(phaseTimerRef.current);
        phaseTimerRef.current = null;
      }
      if (intervalTimerRef.current != null) {
        window.clearInterval(intervalTimerRef.current);
        intervalTimerRef.current = null;
      }
    };

    const advance = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      setIsTransitioning(true);
      setCurrent((prev) => {
        const n = banners.length;
        if (n <= 1) return 0;
        /** 루프 스냅 대기 중이면 더 이상 밀지 않음 */
        if (prev >= n) return prev;
        return prev + 1;
      });
    };

    const armInterval = () => {
      if (intervalTimerRef.current != null) {
        window.clearInterval(intervalTimerRef.current);
        intervalTimerRef.current = null;
      }
      intervalTimerRef.current = window.setInterval(advance, intervalMs);
    };

    /** 항상 clear 후 재무장 — 죽은 interval 참조로 영구 정지 방지 */
    const arm = () => {
      clearTimers();
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      if (phaseMs > 0) {
        phaseTimerRef.current = window.setTimeout(() => {
          phaseTimerRef.current = null;
          advance();
          armInterval();
        }, phaseMs);
      } else {
        armInterval();
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') arm();
      else clearTimers();
    };

    /** 타이머가 죽었을 때만 재무장 — 탭 포커스마다 phase 재시작 방지 */
    const onFocus = () => {
      if (document.visibilityState !== 'visible') return;
      if (intervalTimerRef.current != null || phaseTimerRef.current != null) return;
      arm();
    };

    arm();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
      clearTimers();
    };
  }, [carouselLive, banners.length, bannerKey, standaloneAutoMs, adSlot]);

  const handleTransitionEnd = (e: React.TransitionEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    if (e.propertyName !== 'transform') return;
    if (currentRef.current < banners.length) return;
    loopSnapRef.current = true;
    setIsTransitioning(false);
    setCurrent(0);
  };

  const handleBannerClick = (banner: BannerData) => {
    if (banner.enableInquiryForm) {
      setInquiryBanner(banner);
      setInquiryTitle(banner.title ? `[${banner.title}] 광고 문의` : '광고 문의');
      return;
    }
    const link = banner.linkUrl;
    const bannerId = banner.id;
    if (!link) return;
    try {
      const url = new URL(link, typeof window !== 'undefined' ? window.location.origin : undefined);
      applyIlkkunOutboundParams(url, adSlot, bannerId ?? 0, inflowSource);
      window.open(url.toString(), '_blank', 'noopener,noreferrer');
    } catch {
      window.open(link, '_blank', 'noopener,noreferrer');
    }
  };

  const closeInquiry = () => {
    setInquiryBanner(null);
    setInquirySending(false);
  };

  const submitInquiry = async () => {
    if (!inquiryBanner) return;
    const name = inquiryName.trim();
    const phoneRest = inquiryPhoneRest.replace(/\D/g, '').slice(0, 8);
    const phone = `${inquiryPhonePrefix}${phoneRest}`;
    const title = inquiryTitle.trim();
    const content = inquiryContent.trim();
    if (!name || !title || !content || phoneRest.length < 7) {
      showAppAlert('성명, 연락처, 제목, 내용을 모두 입력해 주세요.');
      return;
    }
    setInquirySending(true);
    try {
      const ownerId = buildInquiryOwnerId(phone);
      const ownerName = name;

      const created = await ensureMessagesV2Room({
        ownerKind: 'member',
        ownerId,
        ownerName,
        ownerTradeName: '광고문의',
      });

      const taggedTitle = title || `[${inquiryBanner.title || '배너'}] 광고 문의`;
      const fromTag = sanitizeAdInflowSource(inflowSource);
      const lines = [
        `[${activeView}]${fromTag ? ` [유입:${fromTag}]` : ''} ${taggedTitle}`,
        `성명: ${name}`,
        `연락처: ${phone}`,
        `배너: ${inquiryBanner.title || '-'} (id=${inquiryBanner.id})`,
      ];
      if (inquiryBanner.linkUrl) lines.push(`링크: ${inquiryBanner.linkUrl}`);
      lines.push('', content);

      await postOwnerMessage({
        roomId: created.roomId,
        ownerId,
        ownerToken: created.ownerToken,
        text: lines.join('\n'),
        senderName: ownerName,
      });

      setInquiryBanner(null);
      setInquiryName('');
      setInquiryPhoneRest('');
      setInquiryTitle('');
      setInquiryContent('');
      try {
        localStorage.setItem(
          AD_INQUIRY_OWNER_CTX_KEY,
          JSON.stringify({ ownerId, ownerName, at: Date.now() }),
        );
      } catch {
        /* ignore */
      }

      const authUser = readStoredAuthUser();
      if (authUser?.id) {
        ensureAdminSupportTradeRoom({
          buyerUserId: authUser.id,
          buyerDisplayName: ownerName,
          kind: 'adInquiry',
        });
        await syncMemberAdInquiryConsultFromV2(authUser.id, {
          buyerDisplayName: ownerName,
          ensureMeta: true,
        });
        emitEvent(EVENT_TOPICS.TRADE_CHAT_UPDATE);
        emitEvent(EVENT_TOPICS.TRADE_UNREAD_REFRESH);
      }

      showAppAlert('광고 문의가 전송되었습니다. 채팅 메뉴에서 확인할 수 있습니다.');
      window.dispatchEvent(
        new CustomEvent('ilkkun-open-trade-chat', {
          detail: { openAdminSupport: true, adminSupportKind: 'adInquiry' },
        }),
      );
    } catch {
      showAppAlert('광고 문의 전송에 실패했습니다. 잠시 후 다시 시도해 주세요.');
    } finally {
      setInquirySending(false);
    }
  };

  const inquiryModal =
    inquiryBanner ? (
      <AdInquiryModal
        banner={inquiryBanner}
        onClose={closeInquiry}
        inquiryName={inquiryName}
        setInquiryName={setInquiryName}
        inquiryPhonePrefix={inquiryPhonePrefix}
        setInquiryPhonePrefix={setInquiryPhonePrefix}
        inquiryPhoneRest={inquiryPhoneRest}
        setInquiryPhoneRest={setInquiryPhoneRest}
        inquiryTitle={inquiryTitle}
        setInquiryTitle={setInquiryTitle}
        inquiryContent={inquiryContent}
        setInquiryContent={setInquiryContent}
        inquirySending={inquirySending}
        onSubmit={() => void submitInquiry()}
      />
    ) : null;

  const indicatorIndex = banners.length > 0 ? current % banners.length : 0;

  if (banners.length === 0) {
    return null;
  }

  const fitCls = IMG_FIT[imageObjectFit];
  const imgFitClass = `${fitCls}`;

  if (banners.length === 1) {
    const b = banners[0]!;
    const alt = `${b.title || '광고'} ${b.subtitle || ''}`.trim();
    return (
      <>
        <div className={`group relative isolate h-full min-h-0 w-full min-w-0 overflow-hidden ${className}`}>
          <div
            className="relative h-full min-h-0 w-full min-w-0 cursor-pointer overflow-hidden bg-neutral-950"
            onClick={() => handleBannerClick(b)}
          >
            <CachedBannerImg
              rawSrc={b.image}
              repairSlot={adSlot}
              repairBannerId={b.id}
              displayKind={bannerDisplayKind}
              alt={alt}
              loading="eager"
              decoding="async"
              fetchPriority="high"
              disableFadeIn
              className={`${imgFitClass} ${objectPositionClass(b.imageObjectPosition)}`}
              draggable={false}
            />
          </div>
        </div>
        {inquiryModal}
      </>
    );
  }

  return (
    <>
      <div className={`group relative isolate h-full min-h-0 w-full min-w-0 overflow-hidden ${className}`}>
      <div
        ref={trackRef}
        className={`flex h-full min-h-0 w-full transform-gpu ${
          isTransitioning
            ? 'transition-transform duration-[420ms] motion-reduce:duration-150 ease-[cubic-bezier(0.25,0.8,0.25,1)]'
            : ''
        }`}
        style={{
          transform: `translate3d(-${current * 100}%,0,0)`,
          willChange: carouselLive && isTransitioning ? 'transform' : 'auto',
          backfaceVisibility: 'hidden',
        }}
        onTransitionEnd={handleTransitionEnd}
      >
        {extendedBanners.map((banner, idx) => (
          <div
            key={`${banner.id}-o${Number(banner.order) || idx}-i${idx}`}
            className="relative h-full min-h-0 w-full min-w-full shrink-0 basis-full cursor-pointer overflow-hidden bg-neutral-950"
            onClick={() => handleBannerClick(banner)}
          >
            <CachedBannerImg
              rawSrc={banner.image}
              repairSlot={adSlot}
              repairBannerId={banner.id}
              displayKind={bannerDisplayKind}
              alt={`${banner.title || '광고'} ${banner.subtitle || ''}`.trim()}
              loading={idx <= 1 ? 'eager' : 'lazy'}
              decoding="async"
              fetchPriority={idx <= 1 ? 'high' : 'low'}
              disableFadeIn
              className={`${imgFitClass} ${objectPositionClass(banner.imageObjectPosition)}`}
              draggable={false}
            />
          </div>
        ))}
      </div>

      <div className="pointer-events-none absolute bottom-3 right-4 z-10 flex gap-1.5">
        {banners.map((_, i) => (
          <div
            key={i}
            className={`h-1.5 rounded-full ${
              i === indicatorIndex ? 'w-4 bg-cyan-400 shadow-[0_0_8px_#22d3ee]' : 'w-1.5 bg-white/40'
            }`}
          />
        ))}
      </div>
      </div>
      {inquiryModal}
    </>
  );
};

const AdBanner = memo(AdBannerInner, (a, b) => {
  return (
    a.className === b.className &&
    a.adSlot === b.adSlot &&
    a.standaloneAutoMs === b.standaloneAutoMs &&
    a.autoPlay === b.autoPlay &&
    a.imageObjectFit === b.imageObjectFit &&
    a.inflowSource === b.inflowSource &&
    a.activeView === b.activeView &&
    a.debugMountLabel === b.debugMountLabel &&
    a.bannerDisplayKind === b.bannerDisplayKind &&
    bannersSig(a.banners) === bannersSig(b.banners)
  );
});

AdBanner.displayName = 'AdBanner';

export default AdBanner;
