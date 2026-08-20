/**
 * 부동산 매칭 1:1 채팅 UI — 운영관리자 상담과 분리.
 */
import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import ChatWindow from './chat/StoreChatWindowCore';
import './chat/storeMatchChatMessages.css';
import MatchChatRoomHeader from '../common/MatchChatRoomHeader';
import {
  matchChatDualProfileBarClassForVariant,
  matchChatHeaderClassForVariant,
  matchChatTitleRowClassForVariant,
} from '../common/matchChatHeaderClasses';
import { getIlkkunPortalRoot } from '../common/ilkkunPortalRoot';
import {
  STORE_MATCH_CHAT_HEADER_CLASS,
  STORE_MATCH_CHAT_PAGE_BG,
  STORE_MATCH_CHAT_SHELL_CLASS,
  STORE_MATCH_CHAT_WINDOW_SHELL_CLASS,
} from './chat/storeMatchChatTheme';
import {
  ensureStoreTransferMatchTradeRoomFromPayload,
  resolveStoreTransferMatchChatBarProfiles,
} from '../../../services/storeTransfer/storeTransferChatPayload';
import {
  abandonEmptyJobMatchTradeRoom,
  loadTradeRoomMeta,
  resolveJobMatchOutboundFromMeta,
} from '../../../services/storeTransfer/storeTransferChatStore';
import type { StoreTransferChatOpenPayload } from '../../../services/storeTransfer/storeTransferChatTypes';

type Props = {
  payload: StoreTransferChatOpenPayload;
  onBack: () => void;
  backLabel?: string;
  pageHeading?: string;
  variant?: 'overlay' | 'embedded';
  usePortal?: boolean;
  onMessageSent?: () => void;
};

const StoreChatWindow: React.FC<Props> = ({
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
      ensureStoreTransferMatchTradeRoomFromPayload(payload);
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

  const { registrant, applicant } = resolveStoreTransferMatchChatBarProfiles(payload);
  const heading = pageHeading || payload.pageHeading || '부동산 매칭 채팅';
  const headerClass = matchChatHeaderClassForVariant(STORE_MATCH_CHAT_HEADER_CLASS, variant);
  const titleRowClass = matchChatTitleRowClassForVariant(variant);
  const profileBarClass = matchChatDualProfileBarClassForVariant(variant);

  const shellClass =
    variant === 'embedded'
      ? `flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden ${STORE_MATCH_CHAT_PAGE_BG}`
      : `${STORE_MATCH_CHAT_SHELL_CLASS} ${STORE_MATCH_CHAT_PAGE_BG}`;

  const ui = (
    <div className={shellClass} data-ilkkun-store-chat-ui="v1">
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
          className={STORE_MATCH_CHAT_WINDOW_SHELL_CLASS}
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

export default StoreChatWindow;
