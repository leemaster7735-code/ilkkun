import React from 'react';
import rocketStatic from '../../../assets/ilkkun-rocket-static.png';

export type OperatorConsultChatRowProps = {
  onClick: () => void;
  subtitle?: string;
};

/** 채팅 탭 최상단 — 운영자 1:1 상담 진입 */
const OperatorConsultChatRow: React.FC<OperatorConsultChatRowProps> = ({
  onClick,
  subtitle = '운영자와 1:1 전용 상담',
}) => (
  <div className="px-3 pt-2">
    <button
      type="button"
      onClick={onClick}
      className="mb-3 flex w-full items-center gap-3.5 rounded-[12px] border-[3px] border-amber-400/70 bg-gradient-to-r from-[#1f1a14] to-[#1a1c1e] px-4 py-3.5 text-left shadow-md transition-colors active:bg-[#2a2c2e]"
    >
      <div className="relative flex h-[52px] w-[52px] shrink-0 items-center justify-center overflow-hidden rounded-[22px] bg-black shadow-sm">
        <img src={rocketStatic} alt="운영관리자" className="h-full w-full object-contain" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-base font-bold text-amber-100">운영관리자 상담</p>
        <p className="mt-0.5 truncate text-xs text-amber-200/70">{subtitle}</p>
      </div>
      <span className="shrink-0 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
        1:1
      </span>
    </button>
  </div>
);

export default OperatorConsultChatRow;
