/**
 * 맛대맛 공통 표시 — 썸네일·메타·뱃지 (홈·검색·배달주문 동일).
 */
import React, { useState } from 'react';
import { Bike, Clock, Star } from 'lucide-react';
import type { MdmDeliveryFeeKind } from '../../services/matdaemat/matdaematMockData';

export const MDM_ACCENT = '#ff6b00';
export const MDM_BORDER = 'border-2 border-white/28';
/** 홈 도깨비할인 티커와 동일 — 전역 음식 썸네일 (1치수 확대) */
export const MDM_FOOD_THUMB_CLASS = 'h-[8.5rem] w-[8.5rem]';

const SVG_FALLBACK =
  'data:image/svg+xml,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#2a2a2a"/><stop offset="100%" stop-color="#1a1a1a"/></linearGradient></defs><rect fill="url(#g)" width="240" height="240" rx="24"/><circle cx="120" cy="98" r="36" fill="#333" stroke="#555" stroke-width="3"/><path d="M72 168 Q120 132 168 168" fill="none" stroke="#555" stroke-width="3" stroke-linecap="round"/><text x="120" y="210" text-anchor="middle" fill="#888" font-size="16" font-family="system-ui,sans-serif">음식</text></svg>`,
  );

/** @deprecated mdmFoodSvgFallback 사용 */
export function mdmPicsumFallback(seed: string) {
  return mdmFoodSvgFallback(seed);
}

export function won(n: number) {
  return n.toLocaleString('ko-KR');
}

export function formatMdmDeliveryFee(kind: MdmDeliveryFeeKind, fee: number) {
  if (kind === 'free') return '무료';
  if (kind === 'auto') return '자동';
  return `${won(fee)}원`;
}

/** 카테고리별 음식 SVG — 네트워크 실패 시에도 음식 느낌 유지 */
export function mdmFoodSvgFallback(seed: string): string {
  const s = seed.toLowerCase();
  let emoji = '🍽️';
  let label = '음식';
  let c1 = '#ff6b00';
  let c2 = '#ffb347';
  if (s.includes('pizza') || s.includes('pz') || s.startsWith('pz')) {
    emoji = '🍕';
    label = '피자';
    c1 = '#ef4444';
    c2 = '#fbbf24';
  } else if (s.includes('chicken') || s.includes('ck') || s.startsWith('ck') || s.includes('dk6')) {
    emoji = '🍗';
    label = '치킨';
    c1 = '#d97706';
    c2 = '#fcd34d';
  } else if (
    s.includes('tteok') ||
    s.includes('jajang') ||
    s.includes('ramen') ||
    s.includes('kimbap') ||
    s.startsWith('ln') ||
    s.includes('late') ||
    s.startsWith('dk1') ||
    s.startsWith('dk4') ||
    s.startsWith('op1') ||
    s.startsWith('op4')
  ) {
    emoji = '🍜';
    label = '한식';
    c1 = '#dc2626';
    c2 = '#fca5a5';
  } else if (s.includes('burger') || s.startsWith('dk2')) {
    emoji = '🍔';
    label = '버거';
  } else if (s.includes('sushi') || s.startsWith('dk3')) {
    emoji = '🍣';
    label = '스시';
    c1 = '#e11d48';
    c2 = '#fda4af';
  } else if (s.includes('salad') || s.startsWith('op2')) {
    emoji = '🥗';
    label = '샐러드';
    c1 = '#16a34a';
    c2 = '#86efac';
  } else if (s.includes('bbq') || s.includes('pocha') || s.includes('jokbal') || s.includes('gopchang')) {
    emoji = '🥩';
    label = '야식';
    c1 = '#b45309';
    c2 = '#fdba74';
  } else if (s.includes('brunch') || s.includes('hotdog')) {
    emoji = '🌭';
    label = '브런치';
  }
  return (
    'data:image/svg+xml,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs><rect fill="url(#g)" width="240" height="240"/><circle cx="60" cy="56" r="120" fill="#ffffff" opacity="0.12"/><text x="120" y="132" text-anchor="middle" font-size="92">${emoji}</text><text x="120" y="196" text-anchor="middle" fill="#ffffff" font-size="22" font-weight="800" font-family="system-ui,sans-serif">${label}</text></svg>`,
    )
  );
}

type BadgeSection = 'dokkaebi' | 'open' | 'store';

export function mdmBadgeStyle(badge: string, section: BadgeSection): React.CSSProperties {
  const pct = /^(\d+)%$/.exec(badge.trim());
  if (section === 'open' || badge === 'NEW') {
    return { backgroundColor: '#059669', color: '#ecfdf5' };
  }
  // % 할인 — 한 가지 디자인으로 통일(단색 주황 + 흰 글씨)
  if (pct) {
    return { backgroundColor: MDM_ACCENT, color: '#fff' };
  }
  if (badge.includes('오픈')) {
    return { backgroundColor: '#2563eb', color: '#eff6ff' };
  }
  return { backgroundColor: 'rgba(255,107,0,0.18)', color: MDM_ACCENT };
}

export function MdmFoodThumb({
  src,
  alt,
  seed,
  className = '',
  rounded = 'rounded-xl',
}: {
  src: string;
  alt: string;
  seed: string;
  className?: string;
  rounded?: string;
}) {
  const [stage, setStage] = useState(0);
  const resolved = stage === 0 ? src : stage === 1 ? mdmFoodSvgFallback(seed) : SVG_FALLBACK;

  return (
    <img
      data-mdm-food-thumb
      src={resolved}
      alt={alt}
      className={`${rounded} object-cover ${className}`.trim()}
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => setStage((s) => (s < 2 ? s + 1 : 2))}
    />
  );
}

export function MdmRatingBadge({ rating, className = '' }: { rating: number; className?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-0.5 text-[12.5px] font-bold text-amber-300 ${className}`.trim()}
    >
      <Star size={13} className="fill-amber-400 text-amber-400" />
      {rating}
    </span>
  );
}

/** @deprecated MdmFramedFoodPhoto 사용 — 맛대맛 전역 동일 사이즈·프레임 */
export function MdmBareFoodPhoto({
  src,
  alt,
  seed,
  sizeClass = MDM_FOOD_THUMB_CLASS,
}: {
  src: string;
  alt: string;
  seed: string;
  sizeClass?: string;
}) {
  return <MdmFramedFoodPhoto src={src} alt={alt} seed={seed} sizeClass={sizeClass} />;
}

/** 도깨비할인 슬라이드 카드 — 맛대맛 전역 공통 레이아웃 */
export const MDM_SLIDE_CARD_CLASS =
  'box-border flex w-full min-w-0 max-w-full items-start gap-2.5 overflow-hidden rounded-xl border border-white/15 bg-[#1c1c1c] px-2.5 py-2.5 text-left';

/** 배달주문 — 음식 사진 프레임 (밝게·선명하게) */
export const MDM_PHOTO_FRAME_CLASS =
  'relative shrink-0 overflow-hidden rounded-xl bg-[#3d3d44] ring-2 ring-white/35 shadow-[0_6px_20px_-4px_rgba(0,0,0,0.55)]';

/** 이미지 우측 상단 모서리 뱃지 — NEW·% 등 (맛대맛 전역 통일) */
export function MdmCornerBadge({ badge, section }: { badge: string; section: BadgeSection }) {
  return (
    <span
      className="pointer-events-none absolute right-1 top-1 z-10 rounded-md px-1.5 py-0.5 text-[11px] font-black tabular-nums leading-none shadow-[0_2px_6px_rgba(0,0,0,0.45)]"
      style={mdmBadgeStyle(badge, section)}
    >
      {badge}
    </span>
  );
}

export function MdmFramedFoodPhoto({
  src,
  alt,
  seed,
  sizeClass = MDM_FOOD_THUMB_CLASS,
  badge,
  badgeSection = 'store',
}: {
  src: string;
  alt: string;
  seed: string;
  sizeClass?: string;
  /** 우측 상단 모서리 뱃지(NEW·%) */
  badge?: string;
  badgeSection?: BadgeSection;
}) {
  return (
    <div className={`${MDM_PHOTO_FRAME_CLASS} ${sizeClass}`} data-mdm-food-frame>
      <MdmFoodThumb
        src={src}
        alt={alt}
        seed={seed}
        rounded="rounded-[10px]"
        className="h-full w-full object-cover brightness-[1.06] contrast-[1.05] saturate-[1.08]"
      />
      {badge ? <MdmCornerBadge badge={badge} section={badgeSection} /> : null}
    </div>
  );
}

/** 메뉴명 + 설명(2줄 제한) — 맛대맛 전역 */
export function MdmMenuTextBlock({
  name,
  description,
  nameClassName = 'text-[16px] font-bold leading-snug text-white',
  descClassName = 'mt-0.5 line-clamp-2 text-[12px] font-medium leading-snug text-neutral-400',
}: {
  name: string;
  description?: string;
  nameClassName?: string;
  descClassName?: string;
}) {
  return (
    <div className="min-w-0 flex-1">
      <p className={`truncate ${nameClassName}`}>{name}</p>
      {description ? <p className={descClassName}>{description}</p> : null}
    </div>
  );
}

/** 배달주문 — 메뉴 행 (구분선 · 사진 · 이름 · 설명 · 가격) */
export function MdmDeliveryMenuRow({
  name,
  description,
  price,
  image,
  seed,
  isFirst = false,
}: {
  name: string;
  description?: string;
  price: number;
  image: string;
  seed: string;
  isFirst?: boolean;
}) {
  return (
    <div className={`relative flex w-full min-w-0 max-w-full items-stretch gap-4 p-4 ${isFirst ? '' : 'border-t border-white/5'} bg-gradient-to-br from-[#2a2a32] to-[#202026] shadow-sm`}>
      <div className="shrink-0 drop-shadow-md">
        <MdmFramedFoodPhoto src={image} alt={name} seed={seed} sizeClass="h-24 w-24 md:h-28 md:w-28" />
      </div>
      <div className="flex flex-1 flex-col justify-between min-w-0 py-0.5">
        <MdmMenuTextBlock
          name={name}
          description={description}
          nameClassName="text-[19px] md:text-[21px] font-black leading-tight text-white drop-shadow-sm line-clamp-2"
          descClassName="mt-1 line-clamp-2 text-[13px] font-medium leading-relaxed text-neutral-400"
        />
        <div className="mt-2 flex justify-end">
          <p className="text-[17px] md:text-[19px] font-black tabular-nums drop-shadow-sm tracking-tight" style={{ color: MDM_ACCENT }}>
            {won(price)}원
          </p>
        </div>
      </div>
    </div>
  );
}

/** @deprecated MdmDeliveryMenuRow 사용 */
export function MdmDeliveryMenuCard({
  name,
  description,
  price,
  image,
  seed,
}: {
  name: string;
  description?: string;
  price: number;
  image: string;
  seed: string;
}) {
  return (
    <MdmDeliveryMenuRow
      name={name}
      description={description}
      price={price}
      image={image}
      seed={seed}
      isFirst
    />
  );
}

/** @deprecated MdmDeliveryMenuRow 사용 */
export const MDM_MENU_THUMB_CLASS = MDM_FOOD_THUMB_CLASS;

/** @deprecated MdmDeliveryMenuRow 사용 */
export function MdmMenuRow({
  name,
  description,
  price,
  image,
  seed,
}: {
  name: string;
  description?: string;
  price: number;
  image: string;
  seed: string;
}) {
  return (
    <div className="box-border flex w-full min-w-0 max-w-full items-center gap-2.5 border-b border-white/10 py-2.5 last:border-b-0">
      <MdmFramedFoodPhoto src={image} alt={name} seed={seed} />
      <MdmMenuTextBlock
        name={name}
        description={description}
        nameClassName="text-[15px] font-bold leading-snug text-white"
        descClassName="mt-0.5 line-clamp-2 text-[11.5px] font-medium leading-snug text-neutral-400"
      />
      <p className="shrink-0 self-start text-[15px] font-black tabular-nums text-white">{won(price)}원</p>
    </div>
  );
}

export type MdmBadgeSection = BadgeSection;

export function MdmSlideStoreCard({
  storeName,
  image,
  seed,
  rating,
  etaMin,
  deliveryFeeKind,
  deliveryFee,
  reviews,
  badge,
  badgeSection = 'store',
  subtitle,
  menuName,
  menuDescription,
  footer,
  onClick,
  className = '',
}: {
  storeName: string;
  image: string;
  seed: string;
  rating: number;
  etaMin: number;
  deliveryFeeKind: MdmDeliveryFeeKind;
  deliveryFee: number;
  reviews: number;
  badge?: string;
  badgeSection?: BadgeSection;
  subtitle?: string;
  /** 대표 메뉴명 — 상점 카드 하단 */
  menuName?: string;
  menuDescription?: string;
  footer?: React.ReactNode;
  onClick?: () => void;
  className?: string;
}) {
  const body = (
    <>
      <MdmFramedFoodPhoto
        src={image}
        alt={storeName}
        seed={seed}
        badge={badge}
        badgeSection={badgeSection}
      />
      <div className="flex min-w-0 max-w-full flex-1 flex-col self-stretch overflow-hidden">
        <div className="flex min-w-0 items-start justify-between gap-1">
          <p className="min-w-0 flex-1 truncate text-[18px] font-black leading-tight text-white">{storeName}</p>
          <MdmRatingBadge rating={rating} />
        </div>
        {subtitle ? (
          <p className="mt-0.5 truncate text-[11.5px] font-medium text-neutral-400">{subtitle}</p>
        ) : null}
        <div className={`min-w-0 max-w-full overflow-hidden ${subtitle ? 'mt-1' : 'mt-1.5'}`}>
          <MdmStoreMetaRow
            etaMin={etaMin}
            deliveryFeeKind={deliveryFeeKind}
            deliveryFee={deliveryFee}
            reviews={reviews}
            ticker
          />
        </div>
        {menuName ? (
          <div className="mt-2 border-t border-white/10 pt-2">
            <MdmMenuTextBlock
              name={menuName}
              description={menuDescription}
              nameClassName="text-[14px] font-bold leading-snug text-white"
              descClassName="mt-0.5 line-clamp-2 text-[11.5px] font-medium leading-snug text-neutral-400"
            />
          </div>
        ) : null}
        {footer ? <div className="mt-2 w-full min-w-0">{footer}</div> : null}
      </div>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        data-mdm-ticker-row
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onClick();
        }}
        className={`${MDM_SLIDE_CARD_CLASS} active:bg-[#252525] ${className}`.trim()}
      >
        {body}
      </button>
    );
  }

  return (
    <div data-mdm-ticker-row className={`${MDM_SLIDE_CARD_CLASS} ${className}`.trim()}>
      {body}
    </div>
  );
}

export function MdmBadgeChip({
  badge,
  section,
  className = '',
}: {
  badge: string;
  section: BadgeSection;
  className?: string;
}) {
  return (
    <span
      className={`shrink-0 truncate rounded-md px-2 py-1 text-[11.5px] font-black tabular-nums ${className}`.trim()}
      style={mdmBadgeStyle(badge, section)}
    >
      {badge}
    </span>
  );
}

export function MdmStoreMetaRow({
  etaMin,
  deliveryFeeKind,
  deliveryFee,
  reviews,
  rating,
  compact,
  ticker,
}: {
  etaMin: number;
  deliveryFeeKind: MdmDeliveryFeeKind;
  deliveryFee: number;
  reviews: number;
  rating?: number;
  compact?: boolean;
  /** 티커 슬라이드 — 더 촘촘히 한 줄 유지 */
  ticker?: boolean;
}) {
  const sz = ticker ? 13 : compact ? 14 : 15;
  const text = ticker ? 'text-[13px]' : compact ? 'text-[14px]' : 'text-[15px]';
  const chip =
    'inline-flex max-w-full shrink items-center gap-0.5 whitespace-nowrap rounded-md bg-white/[0.06] px-1 py-0.5 font-semibold';

  return (
    <div className={`flex w-full min-w-0 max-w-full flex-wrap items-center gap-1 ${text}`}>
      {rating != null && (
        <span className={`${chip} text-amber-300`}>
          <Star size={sz} className="fill-amber-400 text-amber-400" />
          {rating}
        </span>
      )}
      <span className={`${chip} text-sky-300`}>
        <Clock size={sz} strokeWidth={2.4} className="text-sky-400" style={{ color: '#38bdf8' }} />
        <span className="font-bold text-sky-200">{etaMin}분</span>
      </span>
      <span className={`${chip} text-emerald-300`}>
        <Bike size={sz} strokeWidth={2.4} className="text-emerald-400" style={{ color: '#34d399' }} />
        <span
          className={`font-bold ${
            deliveryFeeKind === 'free' ? 'text-emerald-200' : deliveryFeeKind === 'auto' ? 'text-cyan-200' : 'text-white'
          }`}
        >
          {formatMdmDeliveryFee(deliveryFeeKind, deliveryFee)}
        </span>
      </span>
      <span className={`${chip} text-violet-300`}>
        <span className="text-violet-400/90">리뷰</span>
        <span className="font-bold tabular-nums text-violet-200">{won(reviews)}</span>
      </span>
    </div>
  );
}
