import React from 'react';
import { Zap } from 'lucide-react';
import { LISTING_CHIP_TEXT } from '../../mobile/common/listingMetaChipUi';

export type GujikListingUrgentChipProps = {
  className?: string;
  /** 목록·상세 사진 우측 상단 모서리 */
  imageCorner?: boolean;
};

/** 급구 칩 — 메타 영역 또는 사진 모서리 */
const GujikListingUrgentChip: React.FC<GujikListingUrgentChipProps> = ({
  className = '',
  imageCorner = false,
}) => {
  if (imageCorner) {
    return (
      <span
        className={`absolute right-0 top-0 z-10 inline-flex items-center gap-0.5 rounded-bl-lg rounded-tr-[0.65rem] border border-rose-400/60 border-t-0 border-r-0 bg-gradient-to-br from-rose-600/95 via-rose-700/92 to-rose-950/95 px-1.5 py-[3px] text-[8px] font-black leading-none text-rose-50 shadow-[0_4px_12px_rgba(244,63,94,0.35),inset_0_1px_0_rgba(255,255,255,0.18)] ${className}`}
        aria-label="급구"
      >
        <Zap size={9} className="shrink-0 fill-rose-100 text-rose-100" aria-hidden />
        급구
      </span>
    );
  }

  return (
    <span
      className={`inline-flex min-h-[1.625rem] items-center gap-1 rounded-md border border-rose-400/55 bg-gradient-to-r from-rose-950/90 via-rose-800/70 to-rose-950/90 px-2 py-0.5 text-rose-50 shadow-[0_0_12px_rgba(244,63,94,0.22)] ${LISTING_CHIP_TEXT} ${className}`}
      aria-label="급구"
    >
      <Zap size={10} className="shrink-0 fill-rose-100 text-rose-100" aria-hidden />
      급구
    </span>
  );
};

export default GujikListingUrgentChip;
