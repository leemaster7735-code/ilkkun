import React from 'react';
import { MessagesSquare } from 'lucide-react';
import { IlkkunRocketTopBarLogo } from '@ilkkun/rocket-brand';
import {
  formatKakaoChatRelativeTime,
  MOBILE_CHAT_PAGE_AMBIENT,
  MOBILE_CHAT_PAGE_BG,
  PREMIUM_CHAT_AVATAR_SHELL,
  PREMIUM_CHAT_CATEGORY_CHIP,
  PREMIUM_CHAT_EMPTY_ICON,
  PREMIUM_CHAT_EMPTY_SUB,
  PREMIUM_CHAT_EMPTY_TITLE,
  PREMIUM_CHAT_ROOM_CARD,
  peerLabelForTradeRoom,
} from './kakaoChatRoomListUi';
import type { TradeRoomMeta } from '../../../services/menuIsolation/menuTradeChatShellApi';
import { isAdminSupportTradeRoomMeta } from '../../../services/menuIsolation/menuTradeChatShellApi';
import { resolveTradeRoomListImageUrl } from '../../../services/chat/tradeRoomRepImage';

export type KakaoChatRoomRow = {
  meta: TradeRoomMeta;
  imageUrl?: string;
  peerName?: string;
  categoryLabel?: string;
  unread?: number;
};

export type KakaoChatRoomListProps = {
  rooms: KakaoChatRoomRow[];
  viewerUserId?: string;
  viewerLoginId?: string;
  emptyLabel?: string;
  onRoomClick: (meta: TradeRoomMeta) => void;
  /** 목록 최상단 고정 행 (운영자 상담 등) */
  pinnedTop?: React.ReactNode;
  className?: string;
};

const KakaoChatRoomList: React.FC<KakaoChatRoomListProps> = ({
  rooms,
  viewerUserId = '',
  viewerLoginId = '',
  emptyLabel = '채팅방이 없습니다',
  onRoomClick,
  pinnedTop,
  className = '',
}) => {
  const isEmpty = rooms.length === 0 && !pinnedTop;

  return (
    <div
      className={`relative flex min-h-0 flex-1 flex-col overflow-y-auto pb-24 scrollbar-hide ${MOBILE_CHAT_PAGE_BG} ${className}`}
    >
      <div className={MOBILE_CHAT_PAGE_AMBIENT} aria-hidden />
      {pinnedTop}
      {isEmpty ? (
        <div className="relative z-[1] flex min-h-0 flex-1 flex-col items-center justify-center px-6 text-center">
          <MessagesSquare className={`mb-3 ${PREMIUM_CHAT_EMPTY_ICON}`} size={36} strokeWidth={1.75} />
          <p className={PREMIUM_CHAT_EMPTY_TITLE}>{emptyLabel}</p>
          <p className={PREMIUM_CHAT_EMPTY_SUB}>매칭 확정 후 1:1 채팅이 열립니다</p>
        </div>
      ) : (
        <div className="relative z-[1] w-full max-w-full px-3 pb-4 pt-2">
          {rooms.map(({ meta, imageUrl, peerName, categoryLabel, unread }) => {
            const peer =
              peerName ||
              peerLabelForTradeRoom(meta, viewerUserId);
            const chip = categoryLabel || meta.categoryLabel || '매칭';
            const img =
              imageUrl ||
              resolveTradeRoomListImageUrl(meta, viewerLoginId);
            const rowUnread = Math.max(0, Number(unread) || 0);
            const isAdmin = isAdminSupportTradeRoomMeta(meta);
            return (
              <button
                key={meta.roomKey}
                type="button"
                onClick={() => onRoomClick(meta)}
                className={PREMIUM_CHAT_ROOM_CARD}
              >
                <div className={PREMIUM_CHAT_AVATAR_SHELL}>
                  {isAdmin ? (
                    <div className="flex h-full w-full items-center justify-center bg-[#05080c] p-0.5">
                      <IlkkunRocketTopBarLogo className="scale-[0.92]" />
                    </div>
                  ) : img ? (
                    <img
                      src={img}
                      alt=""
                      className="h-full w-full object-cover"
                      loading="lazy"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).style.display = 'none';
                      }}
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-slate-900/60">
                      <MessagesSquare size={18} className="text-cyan-400/35" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span
                      className={`truncate text-base ${
                        rowUnread > 0 ? 'font-bold text-white' : 'font-semibold text-slate-200'
                      }`}
                    >
                      {isAdmin ? '운영관리자' : peer}
                    </span>
                    <span className="shrink-0 text-xs text-slate-500">
                      {formatKakaoChatRelativeTime(String(meta.lastMessageAt || meta.updatedAt || ''))}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <p
                      className={`min-w-0 truncate text-sm ${
                        rowUnread > 0 ? 'font-medium text-slate-300' : 'text-slate-400'
                      }`}
                    >
                      <span className={PREMIUM_CHAT_CATEGORY_CHIP}>{chip}</span>
                      {meta.lastMessagePreview || meta.topicTitle || '대화를 시작하세요'}
                    </p>
                    {rowUnread > 0 ? (
                      <span className="flex min-h-[22px] min-w-[22px] shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-rose-600 px-2 text-[11px] font-bold text-white shadow-[0_0_12px_rgba(244,63,94,0.45)]">
                        {rowUnread > 99 ? '99+' : rowUnread}
                      </span>
                    ) : null}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default KakaoChatRoomList;
