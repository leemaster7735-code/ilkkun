/**
 * 맛대맛 배달주문 — 배너와 메인메뉴 사이 상호·로고 프리미엄 스트립.
 * 높이: 상단 배너(24:8) 대비 세로 약 50% → 동일 폭 기준 24:4.
 */
import React from 'react';
import type { MdmOrderTarget } from '../../services/matdaemat/matdaematMockData';
import { MdmFramedFoodPhoto, MdmRatingBadge, formatMdmDeliveryFee } from './mdmDisplay';

type Props = {
  target: MdmOrderTarget;
  className?: string;
};

const MdmStoreIdentityStrip: React.FC<Props> = ({ target, className = '' }) => {
  return (
    <div
      className={`relative mx-2 mt-3 box-border w-[calc(100%-1rem)] max-w-full overflow-hidden rounded-xl border border-white/12 shadow-[0_12px_40px_-12px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] ${className}`.trim()}
      style={{ aspectRatio: '24 / 4', maxHeight: '99px', minHeight: '72px' }}
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-90"
        aria-hidden
        style={{
          background:
            'linear-gradient(135deg, rgba(255,107,0,0.18) 0%, rgba(30,30,36,0.95) 38%, rgba(15,15,20,0.98) 72%, rgba(99,102,241,0.12) 100%)',
        }}
      />
      <div
        className="pointer-events-none absolute -left-8 top-0 h-24 w-24 rounded-full bg-[#ff6b00]/20 blur-2xl"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -right-6 bottom-0 h-20 w-20 rounded-full bg-indigo-500/15 blur-2xl"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent"
        aria-hidden
      />

      <div className="relative z-[1] flex h-full min-h-0 items-center gap-3 px-3 py-2 sm:gap-3.5 sm:px-4">
        <div className="shrink-0 drop-shadow-[0_4px_14px_rgba(0,0,0,0.45)]">
          <MdmFramedFoodPhoto
            src={target.image}
            alt={target.storeName}
            seed={target.id}
            badge={target.badge}
            badgeSection={target.badgeSection ?? 'store'}
            sizeClass="h-[3.25rem] w-[3.25rem] sm:h-14 sm:w-14"
          />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#ffb347]/85">
            Premium Store
          </p>
          <h2
            className="mdm-brand-gugi truncate text-[1.35rem] font-black leading-tight text-transparent bg-clip-text sm:text-[1.45rem]"
            style={{
              backgroundImage: 'linear-gradient(105deg, #fff7ed 0%, #ffb347 42%, #ff8c42 78%, #fde68a 100%)',
              WebkitBackgroundClip: 'text',
              filter: 'drop-shadow(0 2px 8px rgba(255,140,66,0.35))',
            }}
          >
            {target.storeName}
          </h2>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-medium text-white/55">
            <MdmRatingBadge rating={target.rating} className="text-[11px]" />
            <span aria-hidden>·</span>
            <span>{target.etaMin}분</span>
            <span aria-hidden>·</span>
            <span>{formatMdmDeliveryFee(target.deliveryFeeKind, target.deliveryFee)}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MdmStoreIdentityStrip;
