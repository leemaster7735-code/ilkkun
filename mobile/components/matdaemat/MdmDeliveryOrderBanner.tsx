/**
 * 맛대맛 배달주문 — 풀폭 배너(24:8), 6초 좌측 무한 슬라이드.
 * `slideActive` 가 true 이고 해당 상점 주문 화면을 보는 동안만 자동 슬라이드.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAppDocumentIdle } from '../../hooks/useAppDocumentIdle';

const SLIDE_MS = 6000;

/** 1200×400 (3:1 ≈ 24:8) — 배달주문 전용 샘플 2장 */
const SAMPLE_BANNERS = [
  {
    id: 'mdm-b1',
    image:
      'https://images.unsplash.com/photo-1556740758-90de374c12ad?w=1200&h=400&fit=crop&q=90',
    alt: '삼성카드 기업 배너',
  },
  {
    id: 'mdm-b2',
    image:
      'https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?w=1200&h=400&fit=crop&q=90',
    alt: 'BC카드 기업 배너',
  },
] as const;

type MdmDeliveryOrderBannerProps = {
  /** 해당 상점 배달주문 시트가 열려 있을 때만 true */
  slideActive?: boolean;
  /** 상점 식별(향후 상점별 배너 자산 분리용) */
  storeKey?: string;
};

const MdmDeliveryOrderBanner: React.FC<MdmDeliveryOrderBannerProps> = ({
  slideActive = false,
  storeKey: _storeKey,
}) => {
  const banners = SAMPLE_BANNERS;
  const extended = useMemo(() => [...banners, banners[0]!], [banners]);
  const [current, setCurrent] = useState(0);
  const [isTransitioning, setIsTransitioning] = useState(true);
  const currentRef = useRef(0);
  currentRef.current = current;

  const documentIdle = useAppDocumentIdle();
  const carouselLive = slideActive && !documentIdle;

  const advance = useCallback(() => {
    setIsTransitioning(true);
    setCurrent((c) => c + 1);
  }, []);

  useEffect(() => {
    let id: number | null = null;
    const arm = () => {
      if (!carouselLive) return;
      if (id != null) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      id = window.setInterval(advance, SLIDE_MS);
    };
    const disarm = () => {
      if (id != null) {
        window.clearInterval(id);
        id = null;
      }
    };
    const onVis = () => {
      if (!carouselLive) {
        disarm();
        return;
      }
      if (document.visibilityState === 'visible') arm();
      else disarm();
    };
    if (carouselLive) arm();
    else disarm();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      disarm();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [advance, carouselLive]);

  const onTransitionEnd = () => {
    if (currentRef.current >= banners.length) {
      setIsTransitioning(false);
      setCurrent(0);
    }
  };

  const indicator = current >= banners.length ? 0 : current;

  return (
    <div
      className="box-border w-full shrink-0 px-2 pt-2"
      role="region"
      aria-label="배달주문 프로모션 배너"
    >
      <div className="relative w-full min-w-0 overflow-hidden rounded-xl border border-white/10 bg-[#1e1e24] shadow-[0_8px_28px_-12px_rgba(0,0,0,0.55)]">
      <div className="relative w-full min-w-0 overflow-hidden aspect-[24/8] max-h-[198px]">
        <div
          className={`flex h-full w-full ${isTransitioning ? 'transition-transform duration-[520ms] ease-[cubic-bezier(0.33,0.88,0.32,1)]' : ''}`}
          style={{
            transform: `translate3d(-${current * 100}%,0,0)`,
            willChange: isTransitioning ? 'transform' : 'auto',
          }}
          onTransitionEnd={onTransitionEnd}
        >
          {extended.map((b, idx) => (
            <div key={`${b.id}-${idx}`} className="relative h-full w-full min-w-0 shrink-0 overflow-hidden">
              <img
                src={b.image}
                alt={b.alt}
                className="h-full w-full object-cover brightness-[0.6] contrast-[1.1] saturate-[1.1]"
                draggable={false}
              />
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none bg-black/10">
                {b.id === 'mdm-b1' && (
                  <div className="flex flex-col items-center gap-2">
                    <div className="text-white font-black text-3xl md:text-4xl tracking-tighter drop-shadow-[0_4px_8px_rgba(0,0,0,0.8)]">
                      SAMSUNG <span className="text-[#4da6ff]">CARD</span>
                    </div>
                    <p className="text-white/90 font-bold tracking-wide text-sm md:text-base drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]">당신의 일상에 힘이 되는</p>
                  </div>
                )}
                {b.id === 'mdm-b2' && (
                  <div className="flex flex-col items-center gap-2">
                    <div className="text-white font-black text-3xl md:text-4xl italic tracking-tight drop-shadow-[0_4px_8px_rgba(0,0,0,0.8)]">
                      <span className="text-red-500">B</span><span className="text-[#4da6ff]">C</span> CARD
                    </div>
                    <p className="text-white/90 font-bold tracking-wide text-sm md:text-base drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]">가장 신뢰받는 페이먼트</p>
                  </div>
                )}
              </div>
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/20 via-transparent to-transparent" />
            </div>
          ))}
        </div>
        <div className="pointer-events-none absolute bottom-2 right-3 z-10 flex gap-1.5">
          {banners.map((_, i) => (
            <span
              key={i}
              className={`block h-1.5 rounded-full transition-all duration-300 ${
                i === indicator ? 'w-4 bg-[#ff6b00]' : 'w-1.5 bg-white/40'
              }`}
            />
          ))}
        </div>
      </div>
      </div>
    </div>
  );
};

export default MdmDeliveryOrderBanner;
