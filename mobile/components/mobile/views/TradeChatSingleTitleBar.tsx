import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { TRADE_CHAT_PAGE_BG, TRADE_CHAT_PAGE_CONTENT_SHELL, TRADE_CHAT_TITLE_BAR } from '../common/kakaoChatRoomListUi';

/** 전역 채팅(TradeChatView) 전용 단일 제목바 — 프리미엄 글래스 */
export default function TradeChatSingleTitleBar({
  title,
  icon: Icon,
  className = '',
}: {
  title: string;
  className?: string;
  icon?: LucideIcon;
}) {
  const label = String(title || '').trim();
  if (!label) return null;

  return (
    <div className={`relative box-border w-full shrink-0 pb-2.5 pt-1 ${TRADE_CHAT_PAGE_BG} ${className}`}>
      <div className={TRADE_CHAT_PAGE_CONTENT_SHELL}>
        <div className={TRADE_CHAT_TITLE_BAR}>
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/35 to-transparent"
            aria-hidden
          />
          {Icon ? (
            <Icon size={17} strokeWidth={2.5} className="shrink-0 text-cyan-300/90" aria-hidden />
          ) : null}
          <h2 className="ilkkun-brand-gugi truncate text-[15px] font-bold leading-none text-transparent bg-clip-text bg-gradient-to-r from-cyan-100 via-sky-200 to-indigo-200 sm:text-[16px]">
            {label}
          </h2>
        </div>
      </div>
    </div>
  );
}
