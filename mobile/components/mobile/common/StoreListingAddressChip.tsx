import React from 'react';
import { MapPin } from 'lucide-react';

export type StoreListingAddressChipProps = {
  address: string;
  className?: string;
  size?: 'card' | 'detail';
};

/** 부동산·점포임대 — 시·군·구 주소 (평점 칩과 동일 너비·정렬) */
export function StoreListingAddressChip({
  address,
  className = '',
  size = 'card',
}: StoreListingAddressChipProps) {
  const text = String(address || '').trim();
  if (!text) return null;

  return (
    <div
      className={`w-full min-w-0 max-w-full ${className}`.trim()}
    >
      <div
        className={`flex w-full min-w-0 max-w-full items-center justify-center gap-1.5 rounded-md border border-emerald-400/80 bg-slate-950 px-2 py-1.5 font-medium leading-snug text-white ${
          size === 'detail' ? 'text-[11px] min-h-[1.375rem]' : 'text-[10px] min-h-[1.375rem]'
        }`}
      >
        <MapPin size={11} className="shrink-0 text-emerald-300/90" aria-hidden />
        <span className="min-w-0 truncate text-center">{text}</span>
      </div>
    </div>
  );
}

export default StoreListingAddressChip;
