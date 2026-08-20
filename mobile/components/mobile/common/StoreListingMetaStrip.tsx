import React from 'react';
import { listingMetaGroupShell } from './listingMetaChipUi';

const getContractTypeClass = (type: string): string => {
  const t = type.toLowerCase();
  if (t.includes('월세')) return 'text-violet-300';
  if (t.includes('전세')) return 'text-cyan-300';
  if (t.includes('매매')) return 'text-amber-300';
  return 'text-white/90';
};

export type StoreListingMetaStripProps = {
  fuelType: string;
  areaPyeong: string | number | null | undefined;
  contractType: string;
  size?: 'card' | 'detail';
  className?: string;
};

/** 부동산·점포임대 — 연료·면적·계약 (목록·상세 공통, 가운데 정렬) */
export function StoreListingMetaStrip({
  fuelType,
  areaPyeong,
  contractType,
  size = 'card',
  className = '',
}: StoreListingMetaStripProps) {
  const labelCls =
    size === 'detail'
      ? 'text-[9px] font-bold text-white/45 mb-0.5 text-center'
      : 'text-[8px] font-bold text-white/45 mb-0.5 text-center';
  const valueCls =
    size === 'detail'
      ? 'text-[11px] font-bold text-white/90 truncate leading-snug text-center tabular-nums'
      : 'text-[10px] font-bold text-white/90 truncate leading-snug text-center tabular-nums';
  const contractCls = `${size === 'detail' ? 'text-[11px]' : 'text-[10px]'} font-extrabold truncate leading-snug text-center ${getContractTypeClass(contractType)}`;
  const areaDisplay = areaPyeong != null && String(areaPyeong).trim() ? `${areaPyeong}평` : '-';

  const cell = (
    label: string,
    value: string,
    valueClass: string,
    accent?: boolean,
  ) => (
    <div
      className={`min-w-0 flex-1 basis-0 rounded-lg border px-1.5 py-1 text-center ${
        accent ? 'border-cyan-400/35 bg-cyan-500/10' : 'border-white/12 bg-white/[0.04]'
      }`}
    >
      <p className={labelCls}>{label}</p>
      <p className={valueClass}>{value || '-'}</p>
    </div>
  );

  return (
    <div className={`${listingMetaGroupShell} w-full min-w-0 max-w-full ${className}`.trim()}>
      <div className="flex w-full min-w-0 max-w-full items-stretch gap-1">
        {cell('연료', fuelType || '-', valueCls)}
        {cell('면적', areaDisplay, valueCls)}
        {cell('계약', contractType || '-', contractCls, true)}
      </div>
    </div>
  );
}

export default StoreListingMetaStrip;
