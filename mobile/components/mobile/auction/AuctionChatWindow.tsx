/**
 * 상품경매 매칭 1:1 채팅 UI — 운영관리자 상담과 분리.
 */
import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import ChatWindow from './chat/AuctionChatWindowCore';
import './chat/auctionMatchChatMessages.css';
import MatchChatRoomHeader from '../common/MatchChatRoomHeader';
import {
  matchChatDualProfileBarClassForVariant,
  matchChatHeaderClassForVariant,
  matchChatTitleRowClassForVariant,
} from '../common/matchChatHeaderClasses';
import { getIlkkunPortalRoot } from '../common/ilkkunPortalRoot';
import {
  AUCTION_MATCH_CHAT_HEADER_CLASS,
  AUCTION_MATCH_CHAT_PAGE_BG,
  AUCTION_MATCH_CHAT_SHELL_CLASS,
  AUCTION_MATCH_CHAT_WINDOW_SHELL_CLASS,
} from './chat/auctionMatchChatTheme';
import {
  ensureAuctionMatchTradeRoomFromPayload,
  resolveAuctionMatchChatBarProfiles,
} from '../../../services/auction/auctionChatPayload';
import {
  abandonEmptyJobMatchTradeRoom,
  loadTradeRoomMeta,
  resolveJobMatchOutboundFromMeta,
} from '../../../services/auction/auctionChatStore';
import type { AuctionChatOpenPayload } from '../../../services/auction/auctionChatTypes';

type Props = {
  payload: AuctionChatOpenPayload;
  onBack: () => void;
  backLabel?: string;
  pageHeading?: string;
  variant?: 'overlay' | 'embedded';
  usePortal?: boolean;
  onMessageSent?: () => void;
};

const AuctionChatWindow: React.FC<Props> = ({
  payload,
  onBack,
  backLabel = '목록',
  pageHeading,
  variant = 'overlay',
  usePortal = true,
  onMessageSent,
}) => {
  const {
    matchChatTitle,
    sendDisplayPrefix,
    jobMatchTradeRoomKey,
    roomId,
    currentUser,
    skipEnsureOnMount,
  } = payload;

  const roomEnsuredRef = useRef(false);

  const ensureRoomOnce = useCallback(() => {
    if (skipEnsureOnMount || roomEnsuredRef.current) return;
    roomEnsuredRef.current = true;
    try {
      ensureAuctionMatchTradeRoomFromPayload(payload);
    } catch (e) {
      roomEnsuredRef.current = false;
      console.error(e);
    }
  }, [payload, skipEnsureOnMount]);

  useEffect(() => {
    ensureRoomOnce();
  }, [ensureRoomOnce]);

  const tradeOutbound = useMemo(() => {
    const meta = jobMatchTradeRoomKey ? loadTradeRoomMeta(jobMatchTradeRoomKey) : null;
    return resolveJobMatchOutboundFromMeta(meta, currentUser.id, [], currentUser.name);
  }, [jobMatchTradeRoomKey, currentUser.id, currentUser.name]);

  const handleBack = useCallback(() => {
    if (jobMatchTradeRoomKey && variant === 'overlay') {
      abandonEmptyJobMatchTradeRoom(jobMatchTradeRoomKey);
    }
    onBack();
  }, [jobMatchTradeRoomKey, variant, onBack]);

  const { registrant, applicant } = resolveAuctionMatchChatBarProfiles(payload);
  const heading = pageHeading || payload.pageHeading || '상품판매 매칭 채팅';
  const headerClass = matchChatHeaderClassForVariant(AUCTION_MATCH_CHAT_HEADER_CLASS, variant);
  const titleRowClass = matchChatTitleRowClassForVariant(variant);
  const profileBarClass = matchChatDualProfileBarClassForVariant(variant);

  const shellClass =
    variant === 'embedded'
      ? `flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden ${AUCTION_MATCH_CHAT_PAGE_BG}`
      : `${AUCTION_MATCH_CHAT_SHELL_CLASS} ${AUCTION_MATCH_CHAT_PAGE_BG}`;

  const ui = (
    <div className={shellClass} data-ilkkun-auction-chat-ui="v1">
      <MatchChatRoomHeader
        heading={heading}
        backLabel={backLabel}
        onBack={handleBack}
        headerClass={headerClass}
        titleRowClass={titleRowClass}
        profileBarClass={profileBarClass}
        registrant={registrant}
        applicant={applicant}
        roomKey={jobMatchTradeRoomKey}
        userId={currentUser.id}
      />

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <ChatWindow
          roomId={roomId}
          currentUser={currentUser}
          onClose={handleBack}
          title={matchChatTitle}
          isSupportMode={false}
          className={AUCTION_MATCH_CHAT_WINDOW_SHELL_CLASS}
          matchMode
          sendDisplayPrefix={sendDisplayPrefix}
          jobMatchTradeRoomKey={jobMatchTradeRoomKey}
          hideHeader
          bareMatchLayout
          premiumMatchComposer
          extendedMatchEmojiPicker
          tradeOutboundSenderId={tradeOutbound.senderId}
          tradeOutboundSenderName={tradeOutbound.senderName}
          onEnsureTradeRoom={ensureRoomOnce}
          onMessageSent={onMessageSent}
        />
      </div>
    </div>
  );

  if (variant === 'embedded' || !usePortal) return ui;
  return createPortal(ui, getIlkkunPortalRoot());
};

export default AuctionChatWindow;
