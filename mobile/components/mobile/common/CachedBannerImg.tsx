import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { resolveBannerImageSrc } from '@/services/api/mediaUrl';
import { fetchRepairedBannerImage } from '@/services/repositories/bannerRepo';
import {
  getBannerCacheDisplaySrc,
  invalidateBannerCacheForResolvedUrl,
} from '@/services/assets/bannerImageCache';
import { safeCapacitorIsNativePlatform } from '@/services/utils/capacitorSafe';
import {
  BANNER_IMG_SIZES,
  getBannerDisplaySpec,
  type BannerDisplayKind,
} from '@/constants/bannerDisplaySpec';
import { mergeSharpMediaClass } from '@/services/media/sharpMobileMedia';

export type CachedBannerImgProps = Omit<
  React.ImgHTMLAttributes<HTMLImageElement>,
  'src' | 'width' | 'height' | 'sizes'
> & {
  /** 배너 JSON의 `image` 필드(상대·절대·data URL) */
  rawSrc?: string | null;
  /** 표시 슬롯 — intrinsic 크기·sizes 힌트 (선명도) */
  displayKind?: BannerDisplayKind;
  /** uploads PNG 404 시 서버 image-data API 로 data URL 복구 */
  repairSlot?: 'top' | 'bottom';
  repairBannerId?: number;
  /** 캐러셀 등 — opacity 페이드/레이아웃 게이트 생략(슬라이드 중 깜빡·멈춤 방지) */
  disableFadeIn?: boolean;
};

const SHARP_IMG_CLASS =
  mergeSharpMediaClass(
    'absolute inset-0 h-full w-full min-h-0 min-w-0 origin-center motion-reduce:scale-100',
    'banner',
  );

/**
 * 웹: resolveBannerImageSrc 직접 로드.
 * APK: 디스크 캐시 후 실패 시 원본 폴백.
 * 맛대맛 슬라이드와 동일 GPU·렌더링 힌트 적용.
 */
export default function CachedBannerImg({
  rawSrc,
  alt = '',
  displayKind = 'home',
  className = '',
  repairSlot,
  repairBannerId,
  disableFadeIn = false,
  onError: parentOnError,
  loading = 'eager',
  decoding = 'async',
  fetchPriority = 'high',
  ...rest
}: CachedBannerImgProps) {
  const spec = getBannerDisplaySpec(displayKind);
  const [nativeCacheSrc, setNativeCacheSrc] = useState<string | null>(null);
  const [repairSrc, setRepairSrc] = useState<string | null>(null);

  useEffect(() => {
    setRepairSrc(null);
  }, [rawSrc, repairBannerId, repairSlot]);

  const effectiveRaw = repairSrc ?? rawSrc;

  const resolved = useMemo(() => {
    try {
      return resolveBannerImageSrc(String(effectiveRaw ?? ''));
    } catch {
      return '';
    }
  }, [effectiveRaw]);

  useEffect(() => {
    if (!safeCapacitorIsNativePlatform()) {
      setNativeCacheSrc(null);
      return;
    }
    const r = resolved.trim();
    if (!r) {
      setNativeCacheSrc(null);
      return;
    }

    let cancelled = false;
    void getBannerCacheDisplaySrc(r)
      .then((cached) => {
        if (cancelled) return;
        if (cached) setNativeCacheSrc(cached);
        else setNativeCacheSrc(null);
      })
      .catch(() => {
        if (!cancelled) setNativeCacheSrc(null);
      });
    return () => {
      cancelled = true;
    };
  }, [resolved]);

  const imgSrc = useMemo(() => {
    try {
      const r = resolved.trim();
      if (!safeCapacitorIsNativePlatform()) return r;
      const n = (nativeCacheSrc || '').trim();
      return n || r;
    } catch {
      return resolved.trim();
    }
  }, [resolved, nativeCacheSrc]);

  const handleError = useCallback(
    (e: React.SyntheticEvent<HTMLImageElement, Event>) => {
      if (
        !repairSrc &&
        repairSlot &&
        repairBannerId != null &&
        Number.isFinite(repairBannerId) &&
        repairBannerId > 0
      ) {
        void fetchRepairedBannerImage(repairSlot, repairBannerId).then((fixed) => {
          if (fixed) setRepairSrc(fixed);
        });
      }
      if (safeCapacitorIsNativePlatform() && nativeCacheSrc) {
        setNativeCacheSrc(null);
        void invalidateBannerCacheForResolvedUrl(resolved);
      }
      parentOnError?.(e);
    },
    [repairSrc, repairSlot, repairBannerId, nativeCacheSrc, resolved, parentOnError],
  );


  if (!imgSrc) {
    return null;
  }

  return (
    <BannerImgEl
      {...rest}
      src={imgSrc}
      alt={alt}
      width={spec.width}
      height={spec.height}
      sizes={BANNER_IMG_SIZES}
      className={`${SHARP_IMG_CLASS} ${className}`.trim()}
      style={rest.style as React.CSSProperties | undefined}
      onError={handleError}
      decoding={decoding}
      loading={loading}
      fetchPriority={fetchPriority}
      disableFadeIn={disableFadeIn}
    />
  );
}

type BannerImgElProps = React.ImgHTMLAttributes<HTMLImageElement> & {
  fetchPriority?: 'high' | 'low' | 'auto';
  disableFadeIn?: boolean;
};

/**
 * src 변경 시 ready 를 초기화하고, 브라우저 캐시에 이미 있는 이미지는 `onLoad` 가
 * 발생하지 않을 수 있으므로 마운트·src 변경 직후 `complete` 를 함께 확인한다.
 */
function BannerImgEl({
  style,
  onError,
  onLoad,
  src,
  disableFadeIn = false,
  ...imgProps
}: BannerImgElProps) {
  const elRef = useRef<HTMLImageElement | null>(null);
  const [ready, setReady] = useState(true);

  useLayoutEffect(() => {
    if (disableFadeIn) {
      setReady(true);
      return;
    }
    const el = elRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setReady(true);
      return;
    }
    setReady(false);
  }, [src, disableFadeIn]);

  return (
    <img
      {...imgProps}
      ref={elRef}
      src={src}
      style={{
        ...style,
        opacity: ready ? 1 : 0,
        transition: !disableFadeIn && ready ? 'opacity 120ms ease-out' : undefined,
      }}
      onLoad={(e) => {
        setReady(true);
        onLoad?.(e);
      }}
      onError={(e) => {
        setReady(true);
        onError?.(e);
      }}
    />
  );
}
