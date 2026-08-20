/**
 * 구인 목록 카드와 동일한 외곽·사진 열 레이아웃 — 부동산·점포임대·상품판매 등에서 재사용.
 */
import React from 'react';
import { Zap } from 'lucide-react';
import { resolveMobileListingCardBorderClass } from './mobileListingCardShell';
import {
  RECRUIT_MEMBER_PHOTO_BOX,
  RECRUIT_MEMBER_PHOTO_COL,
} from '../constants/recruitMemberPhotoLayout';

export type GuinStyleListingCardShellProps = {
  imageUrl?: string;
  imageAlt?: string;
  title: React.ReactNode;
  /** 사진 우측 상단 급구 */
  showUrgent?: boolean;
  isMatching?: boolean;
  isWaiting?: boolean;
  onClick?: () => void;
  className?: string;
  /** 회원번호·접수번호 등 — 제목 아래 */
  idBlock?: React.ReactNode;
  /** 주소·칩·메타 — 하단 */
  footer?: React.ReactNode;
  /** 제목 행 우측 (상태 뱃지 등) */
  topRight?: React.ReactNode;
  /** 평점 등 — idBlock 아래 */
  belowIdBlock?: React.ReactNode;
};

export default function GuinStyleListingCardShell({
  imageUrl,
  imageAlt = '',
  title,
  showUrgent = false,
  isMatching = false,
  isWaiting = false,
  onClick,
  className = '',
  idBlock,
  footer,
  topRight,
  belowIdBlock,
}: GuinStyleListingCardShellProps) {
  const shellClass = `relative w-full overflow-hidden rounded-[1.5rem] bg-slate-900 ${resolveMobileListingCardBorderClass({ isMatching, isWaiting })}`;

  return (
    <div
      className={`${shellClass} ${onClick ? 'cursor-pointer active:scale-[0.995] transition-transform' : ''} ${className}`.trim()}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
    >
      <div className="relative z-10 p-3 pt-3">
        <div className="mb-2 flex items-end gap-3">
          <div className={`flex ${RECRUIT_MEMBER_PHOTO_COL} flex-col`}>
            <div
              className={`relative ${RECRUIT_MEMBER_PHOTO_BOX} overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-slate-900 to-slate-950 shadow-lg isolate [contain:layout]`}
            >
              {imageUrl ? (
                <>
                  <img
                    src={imageUrl}
                    className="ilk-sharp-media block h-full w-full min-h-0 min-w-0 select-none object-cover object-center"
                    alt={imageAlt}
                    loading="lazy"
                    decoding="async"
                    draggable={false}
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
                  {showUrgent ? (
                    <span
                      className="absolute right-0 top-0 z-10 inline-flex items-center gap-0.5 rounded-bl-lg rounded-tr-[0.65rem] border border-rose-400/60 border-t-0 border-r-0 bg-gradient-to-br from-rose-600/95 via-rose-700/92 to-rose-950/95 px-1.5 py-[3px] text-[8px] font-black leading-none text-rose-50 shadow-[0_4px_12px_rgba(244,63,94,0.35)]"
                      aria-label="급구"
                    >
                      <Zap size={9} className="shrink-0 fill-rose-100 text-rose-100" aria-hidden />
                      급구
                    </span>
                  ) : null}
                </>
              ) : (
                <div className="relative flex h-full w-full items-center justify-center text-[10px] font-bold text-white/20">
                  이미지 없음
                  {showUrgent ? (
                    <span
                      className="absolute right-0 top-0 z-10 inline-flex items-center gap-0.5 rounded-bl-lg rounded-tr-[0.65rem] border border-rose-400/60 border-t-0 border-r-0 bg-gradient-to-br from-rose-600/95 via-rose-700/92 to-rose-950/95 px-1.5 py-[3px] text-[8px] font-black leading-none text-rose-50"
                      aria-label="급구"
                    >
                      <Zap size={9} className="shrink-0 fill-rose-100" aria-hidden />
                      급구
                    </span>
                  ) : null}
                </div>
              )}
            </div>
          </div>

          <div className="flex min-w-0 flex-1 flex-col justify-end gap-1">
            <div className="flex items-start justify-between gap-2">
              <h3 className="min-w-0 flex-1 break-words text-[15px] font-black leading-snug text-white">
                {title}
              </h3>
              {topRight ? <div className="flex shrink-0 flex-col items-end gap-1">{topRight}</div> : null}
            </div>
            {idBlock}
            {belowIdBlock}
          </div>
        </div>
        {footer}
      </div>
    </div>
  );
}
