/**
 * 맛대맛 — 배달주문 페이지 (상단바 · 슬라이드 배너 · 상호 스트립 · 메뉴 목록).
 */
import React from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft } from 'lucide-react';
import type { MdmOrderTarget } from '../../services/matdaemat/matdaematMockData';
import MdmDeliveryOrderBanner from './MdmDeliveryOrderBanner';
import MdmStoreIdentityStrip from './MdmStoreIdentityStrip';
import { MdmDeliveryMenuRow } from './mdmDisplay';
import { getIlkkunPortalRoot } from '../mobile/common/ilkkunPortalRoot';

type Props = {
  open: boolean;
  target: MdmOrderTarget | null;
  onClose: () => void;
};

const MatdaematDeliveryOrderSheet: React.FC<Props> = ({ open, target, onClose }) => {
  if (!target || !open) return null;

  const ui = (
    <div
      className="mdm-delivery-order-sheet absolute inset-0 z-[200] box-border flex h-full max-h-full min-h-0 w-full max-w-full flex-col overflow-hidden"
      style={{
        background: 'linear-gradient(180deg, #222228 0%, #1a1a1f 45%, #16161a 100%)',
      }}
      role="dialog"
      aria-modal="true"
      aria-label={`${target.storeName} 배달주문`}
    >
      <div
        className="relative box-border flex w-full shrink-0 items-center gap-3 border-b border-[#ffb347]/25 bg-gradient-to-r from-[#0d0d12] via-[#1a1a24] to-[#0d0d12] px-3 py-3 shadow-[0_4px_25px_rgba(255,179,71,0.12)]"
        style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top, 0px))' }}
      >
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/5 to-transparent" aria-hidden />
        <button
          type="button"
          onClick={onClose}
          className="relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/5 text-white/90 backdrop-blur-sm transition-colors active:bg-white/10"
          aria-label="뒤로가기"
        >
          <ChevronLeft size={24} strokeWidth={2.5} />
        </button>
        <p
          data-mdm-delivery-title
          className="ilkkun-brand-gugi mdm-brand-gugi relative z-10 min-w-0 flex-1 truncate text-center text-[16px] font-normal leading-none text-[#ffb347] drop-shadow-[0_2px_8px_rgba(255,179,71,0.35)]"
        >
          배달주문
        </p>
        <span className="h-10 w-10 shrink-0" aria-hidden />
      </div>

      {/* 상단 배너 광고 — 이 상점 주문 화면을 볼 때만 슬라이드 */}
      <div className="box-border w-full shrink-0">
        <MdmDeliveryOrderBanner slideActive={open} storeKey={target.storeId} />
      </div>

      {/* 배너 다음 줄부터 — 상호명·메인메뉴 위·아래 스크롤 */}
      <div
        className="min-h-0 w-full max-w-full flex-1 overflow-y-auto overflow-x-hidden overscroll-contain [-webkit-overflow-scrolling:touch]"
        style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))' }}
      >
        <MdmStoreIdentityStrip target={target} className="mb-0" />
        <div className="mx-2 mt-3 w-[calc(100%-1rem)] max-w-full pb-4">
          <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#1e1e24]/95 shadow-[0_16px_48px_-20px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.06)]">
            <div className="flex flex-col gap-1 border-b border-white/5 px-4 pb-2 pt-5">
              <div className="flex items-center gap-2">
                <h2 className="text-[19px] font-black tracking-tight text-white drop-shadow-sm">메인메뉴</h2>
                <div className="h-[2px] w-8 rounded-full bg-gradient-to-r from-[#ffb347] to-transparent" />
              </div>
              <p className="text-[12px] font-medium text-white/40">가장 사랑받는 대표 메뉴입니다</p>
            </div>
            <div className="box-border flex w-full max-w-full flex-col px-0 pb-4 pt-2">
              {target.menus.map((menu, index) => (
                <MdmDeliveryMenuRow
                  key={menu.id}
                  name={menu.name}
                  description={menu.description}
                  price={menu.price}
                  image={menu.image}
                  seed={menu.id}
                  isFirst={index === 0}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(ui, getIlkkunPortalRoot());
};

export default MatdaematDeliveryOrderSheet;
