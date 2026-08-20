import React, { useMemo } from 'react';
import { resolveSharpBackendMediaUrl } from '@/services/api/mediaUrl';
import { mergeSharpMediaClass } from '@/services/media/sharpMobileMedia';

type SharpMediaImgProps = Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src'> & {
  src?: string | null;
  /** contain(기본, 전체 표시) | cover(배너 등 프레임 채움) */
  fit?: 'cover' | 'contain';
  /** CSS px 표시 폭 — placeholder URL 보정용 */
  displayPx?: number;
  variant?: 'media' | 'banner';
};

/** 증명·매장·목록 대표 사진 등 — 컨테이너에 전체 선명 표시 */
export default function SharpMediaImg({
  src,
  fit,
  displayPx,
  variant = 'media',
  className = '',
  alt = '',
  loading = 'lazy',
  decoding = 'async',
  draggable = false,
  ...rest
}: SharpMediaImgProps) {
  const resolved = useMemo(
    () => resolveSharpBackendMediaUrl(src, { displayPx }),
    [src, displayPx],
  );

  if (!resolved) return null;

  const resolvedFit = fit ?? (variant === 'banner' ? 'cover' : 'contain');
  const fitCls = resolvedFit === 'contain' ? 'object-contain' : 'object-cover';

  return (
    <img
      {...rest}
      src={resolved}
      alt={alt}
      loading={loading}
      decoding={decoding}
      draggable={draggable}
      className={mergeSharpMediaClass(`${fitCls} object-center select-none ${className}`.trim(), variant)}
    />
  );
}
