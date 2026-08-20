import React from 'react';
import { sharpPhotoUrl } from '../utils/sharpPhotoUrl';

type LiveMatchAvatarProps = {
  src?: string | null;
  alt?: string;
  className?: string;
  frameClassName?: string;
};

/** 실시간매칭 행·완료 목록 — 비율 유지(object-contain), 왜곡 없음 */
export default function LiveMatchAvatar({
  src,
  alt = '',
  className = '',
  frameClassName = '',
}: LiveMatchAvatarProps) {
  const url = sharpPhotoUrl(String(src || ''));
  return (
    <div
      className={`live-match-avatar shrink-0 overflow-hidden rounded-lg border border-white/10 bg-black/50 ${frameClassName} ${className}`.trim()}
    >
      {url ? (
        <img src={url} alt={alt} className="live-match-avatar__img" decoding="async" loading="lazy" />
      ) : (
        <div className="live-match-avatar__placeholder" aria-hidden />
      )}
    </div>
  );
}
