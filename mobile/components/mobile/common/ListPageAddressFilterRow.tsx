/**
 * 7개 거래·구인 메뉴 공통 — 시/도·시/군/구 주소 필터 (공지와 동일 풀폭)
 */
import React, { useMemo } from 'react';
import { ChevronDown } from 'lucide-react';
import { KOREA_ADDRESS_DATA } from '../../../services/mock/addressData';
import { MOBILE_LIST_PAGE_ADDRESS_SECTION_WRAP } from './mobileListingCardShell';

export type ListPageAddressFilterRowProps = {
  addrSido: string;
  addrGungu: string;
  onAddrSidoChange: (sido: string) => void;
  onAddrGunguChange: (gungu: string) => void;
  selectBorderClass: string;
  selectIconClass: string;
  /** 시/도 placeholder — 기본 전국 (시/도) */
  sidoPlaceholder?: string;
};

const ListPageAddressFilterRow: React.FC<ListPageAddressFilterRowProps> = ({
  addrSido,
  addrGungu,
  onAddrSidoChange,
  onAddrGunguChange,
  selectBorderClass,
  selectIconClass,
  sidoPlaceholder = '전국 (시/도)',
}) => {
  const gunguOptions = useMemo(() => {
    if (addrSido === '전국') return [];
    const sidoNode = KOREA_ADDRESS_DATA.find((n) => n.label === addrSido);
    return sidoNode?.children?.map((c) => c.label) || [];
  }, [addrSido]);

  return (
    <div className={MOBILE_LIST_PAGE_ADDRESS_SECTION_WRAP}>
      <div className="grid grid-cols-12 gap-2">
        <div className="relative col-span-6">
          <select
            value={addrSido}
            onChange={(e) => {
              onAddrSidoChange(e.target.value);
              onAddrGunguChange('전체');
            }}
            className={`h-9 w-full appearance-none rounded-lg border bg-slate-900 pl-3 pr-8 text-[11px] font-bold text-white outline-none transition-all ${selectBorderClass}`}
          >
            <option value="전국">{sidoPlaceholder}</option>
            {KOREA_ADDRESS_DATA.map((node) => (
              <option key={node.label} value={node.label} className="bg-slate-900">
                {node.label}
              </option>
            ))}
          </select>
          <ChevronDown
            size={12}
            className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 ${selectIconClass}`}
          />
        </div>
        <div className="relative col-span-6">
          <select
            value={addrGungu}
            onChange={(e) => onAddrGunguChange(e.target.value)}
            className={`h-9 w-full appearance-none rounded-lg border bg-slate-900 pl-3 pr-8 text-[11px] font-bold text-white outline-none transition-all ${selectBorderClass}`}
          >
            <option value="전체">전체 (시/군/구)</option>
            {gunguOptions.map((opt) => (
              <option key={opt} value={opt} className="bg-slate-900">
                {opt}
              </option>
            ))}
          </select>
          <ChevronDown
            size={12}
            className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 ${selectIconClass}`}
          />
        </div>
      </div>
    </div>
  );
};

export default ListPageAddressFilterRow;
