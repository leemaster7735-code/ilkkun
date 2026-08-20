import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import type { Banner } from '../../../types';
import AdBanner, { MOBILE_AD_CAROUSEL_MS } from './AdBanner';
import { useDocumentVisible } from '../../../hooks/useDocumentVisible';
import {
  getBannersForUnderNoticeStrip,
  syncMobileBannersFromServer,
} from '../../../services/repositories/bannerRepo';
import {
  getActivePageBanners,
  syncPageBannersFromServer,
} from '../../../services/repositories/pageBannerRepo';
import type { PageAdSlotKey } from '../../../services/pageAds/pageAdSlotMap';
import {
  MOBILE_PAGE_BANNER_CONTENT_SHELL,
  MOBILE_PAGE_BANNER_FRAME_RADIUS,
} from '../constants/mobileContentLayout';

export type PageUnderNoticeAdStripOptions = {
  /**
   * 페이지 슬롯(`mobile-page-banners`)이 비었을 때 메인 상·하단(PC 광고관리메인)으로 폴백.
   * 기본 false — 일반 메뉴 페이지는 배ner광고 슬롯만 사용.
   */
  fallbackToMainWhenEmpty?: boolean;
};

function getBannersForUnderNoticeStripWithPageSlot(
  pageAdSlotKey: PageAdSlotKey | null | undefined,
  opts?: PageUnderNoticeAdStripOptions,
): Banner[] {
  if (!pageAdSlotKey) return getBannersForUnderNoticeStrip();
  const page = getActivePageBanners(pageAdSlotKey);
  if (page.length > 0) return page;
  if (opts?.fallbackToMainWhenEmpty) return getBannersForUnderNoticeStrip();
  return page;
}

function bannerListSig(banners: Banner[]): string {
  if (banners.length === 0) return '';
  return banners
    .map((b) =>
      [
        b.id,
        b.position,
        b.order ?? 0,
        b.image,
        b.linkUrl,
        b.startDate,
        b.endDate,
        b.title,
        b.subtitle,
        b.imageObjectPosition ?? '',
        b.enableInquiryForm ? '1' : '0',
      ].join('\u001f'),
    )
    .join('\u001e');
}

const STORAGE_EVENTS_DEBOUNCE_MS = 220;

/**
 * 공지 위 배ner광고 스트립 (1200×250) — PC 「배ner광고」·`mobile-page-banners` 전용.
 * 상·하단 광고(광고관리메인)는 홈(MobileDashboard)만 해당.
 */
const PageUnderNoticeAdStrip: React.FC<{
  pageAdSlotKey?: PageAdSlotKey | null;
  fallbackToMainWhenEmpty?: boolean;
  bannerFrameKind?: 'home' | 'page';
  /** false — 유휴 목록 등에서 3s 캐러셀 타이머 정지(발열) */
  adCarouselAutoPlay?: boolean;
}> = ({
  pageAdSlotKey,
  fallbackToMainWhenEmpty = false,
  bannerFrameKind,
  adCarouselAutoPlay = true,
}) => {
  const pageVisible = useDocumentVisible();
  const carouselAutoPlay = adCarouselAutoPlay && pageVisible;
  const stripOpts = useMemo(
    () => ({ fallbackToMainWhenEmpty }),
    [fallbackToMainWhenEmpty],
  );
  const [banners, setBanners] = useState<Banner[]>(() =>
    getBannersForUnderNoticeStripWithPageSlot(pageAdSlotKey, stripOpts),
  );
  const [allowEmptyMessage, setAllowEmptyMessage] = useState(false);
  const [syncing, setSyncing] = useState(
    () => !!pageAdSlotKey && getActivePageBanners(pageAdSlotKey).length === 0,
  );
  const debounceRef = useRef<number | null>(null);

  useEffect(() => {
    if (banners.length > 0) {
      setAllowEmptyMessage(false);
      return;
    }
    const t = window.setTimeout(() => setAllowEmptyMessage(true), 520);
    return () => window.clearTimeout(t);
  }, [banners.length, pageAdSlotKey]);

  useEffect(() => {
    const load = () => {
      const next = getBannersForUnderNoticeStripWithPageSlot(pageAdSlotKey, stripOpts);
      setBanners((prev) => {
        if (next.length === 0 && prev.length > 0) return prev;
        return bannerListSig(prev) === bannerListSig(next) ? prev : next;
      });
    };
    load();

    const scheduleLoad = () => {
      if (debounceRef.current != null) window.clearTimeout(debounceRef.current);
      debounceRef.current = window.setTimeout(() => {
        debounceRef.current = null;
        load();
      }, STORAGE_EVENTS_DEBOUNCE_MS);
    };
    const onUpdate = () => scheduleLoad();
    window.addEventListener('banner-update', onUpdate);
    window.addEventListener('page-banner-update', onUpdate);
    window.addEventListener('storage', onUpdate);

    const runSync = () => {
      if (pageAdSlotKey) {
        const force = getActivePageBanners(pageAdSlotKey).length === 0;
        if (force) setSyncing(true);
        void syncPageBannersFromServer(force ? { force: true } : undefined)
          .then(() => load())
          .catch(() => load())
          .finally(() => setSyncing(false));
        return;
      }
      if (getBannersForUnderNoticeStripWithPageSlot(pageAdSlotKey, stripOpts).length === 0) {
        setSyncing(true);
      }
      void syncMobileBannersFromServer()
        .then(() => load())
        .catch(() => load())
        .finally(() => setSyncing(false));
    };
    runSync();

    return () => {
      if (debounceRef.current != null) clearTimeout(debounceRef.current);
      debounceRef.current = null;
      window.removeEventListener('banner-update', onUpdate);
      window.removeEventListener('page-banner-update', onUpdate);
      window.removeEventListener('storage', onUpdate);
    };
  }, [pageAdSlotKey, stripOpts, fallbackToMainWhenEmpty]);

  const adSlot = banners[0]?.position === 'bottom' ? 'bottom' : 'top';
  const usePageFrame = !!pageAdSlotKey || bannerFrameKind === 'page';
  const pageBannerInflow = pageAdSlotKey
    ? `page_banner_${pageAdSlotKey}`
    : 'page_banner_main_fallback';

  return (
    <div
      className="relative w-full min-w-0 shrink-0 border-b border-amber-500/15 bg-neutral-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
      role="region"
      aria-label="배ner광고"
    >
      <div className={`${MOBILE_PAGE_BANNER_CONTENT_SHELL} py-1.5`}>
        <div
          className={`w-full min-w-0 overflow-hidden ${MOBILE_PAGE_BANNER_FRAME_RADIUS} border border-amber-500/20 bg-black/30 shadow-[0_1px_0_rgba(255,255,255,0.04)] ${
            usePageFrame ? 'aspect-[24/5] max-h-[150px]' : 'aspect-[2/1] max-h-[180px]'
          }`}
        >
          {banners.length > 0 ? (
            <AdBanner
              banners={banners}
              adSlot={adSlot}
              inflowSource={pageBannerInflow}
              standaloneAutoMs={MOBILE_AD_CAROUSEL_MS}
              autoPlay={carouselAutoPlay}
              bannerDisplayKind={usePageFrame ? 'page' : 'home'}
              className="h-full min-h-0 w-full"
            />
          ) : syncing ? (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-slate-900/50">
              <div className="h-1 w-2/5 max-w-[8rem] overflow-hidden rounded-full bg-white/10">
                <div
                  className={`h-full w-1/3 rounded-full bg-gradient-to-r from-amber-500/40 via-amber-300/70 to-amber-500/40 ${
                    pageVisible ? 'animate-pulse' : ''
                  }`}
                />
              </div>
              <span className="text-[10px] text-white/30">배너 불러오는 중…</span>
            </div>
          ) : allowEmptyMessage ? (
            <div className="flex h-full w-full items-center justify-center bg-slate-900/60 text-[10px] text-white/25">
              등록된 배너가 없습니다.
            </div>
          ) : (
            <div className="h-full w-full bg-slate-900/40" aria-hidden />
          )}
        </div>
      </div>
    </div>
  );
};

export default memo(PageUnderNoticeAdStrip);
