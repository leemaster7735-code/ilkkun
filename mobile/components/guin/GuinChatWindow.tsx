import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import ChatWindow from './chat/GuinChatWindow';
import './chat/guinMatchChatMessages.css';
import MatchChatRoomHeader from '../mobile/common/MatchChatRoomHeader';
import {
  matchChatDualProfileBarClassForVariant,
  matchChatHeaderClassForVariant,
  matchChatTitleRowClassForVariant,
} from '../mobile/common/matchChatHeaderClasses';
import { getIlkkunPortalRoot } from '../mobile/common/ilkkunPortalRoot';
import {
  MATCH_CHAT_HEADER_CLASS,
  MATCH_CHAT_PAGE_BG,
  MATCH_CHAT_SHELL_CLASS,
  MATCH_CHAT_WINDOW_SHELL_CLASS,
} from './chat/guinMatchChatTheme';
import {
  ensureRecruitMatchTradeRoomFromPayload,
  resolveMatchChatBarProfiles,
} from '../../services/guin/guinChatPayload';
import {
  abandonEmptyJobMatchTradeRoom,
  collectOwnedJobMatchListingIds,
  isTradeRoomChatClosed,
  loadTradeRoomMeta,
  pullTradeChatRoomFromServer,
  resolveJobMatchOutboundFromMeta,
  subscribeTradeRoom,
} from '../../services/guin/guinChatStore';
import { getItemId } from '../mobile/utils/itemHelpers';
import type { GuinChatOpenPayload } from '../../services/guin/guinChatTypes';

type Props = {
  payload: GuinChatOpenPayload;
  onBack: () => void;
  backLabel?: string;
  pageHeading?: string;
  variant?: 'overlay' | 'embedded';
  usePortal?: boolean;
  onMessageSent?: () => void;
};

const GuinChatWindow: React.FC<Props> = ({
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
      ensureRecruitMatchTradeRoomFromPayload(payload);
    } catch (e) {
      roomEnsuredRef.current = false;
      console.error(e);
    }
  }, [payload, skipEnsureOnMount]);

  useEffect(() => {
    ensureRoomOnce();
  }, [ensureRoomOnce]);

  useEffect(() => {
    if (!jobMatchTradeRoomKey || !currentUser.id) return;
    void pullTradeChatRoomFromServer({
      roomKey: jobMatchTradeRoomKey,
      viewerUserId: currentUser.id,
    });
  }, [jobMatchTradeRoomKey, currentUser.id]);

  const chatClosed = jobMatchTradeRoomKey
    ? isTradeRoomChatClosed(loadTradeRoomMeta(jobMatchTradeRoomKey))
    : false;
  const [composerLocked, setComposerLocked] = useState(chatClosed);
  useEffect(() => {
    if (!jobMatchTradeRoomKey) {
      setComposerLocked(false);
      return;
    }
    const sync = () => {
      setComposerLocked(isTradeRoomChatClosed(loadTradeRoomMeta(jobMatchTradeRoomKey)));
    };
    sync();
    return subscribeTradeRoom(jobMatchTradeRoomKey, sync);
  }, [jobMatchTradeRoomKey]);

  const ownedListingIds = useMemo(() => {
    const pool = [payload.originJob, payload.targetJob].filter(
      (row): row is Record<string, unknown> => !!row && typeof row === 'object',
    );
    const ids = new Set(collectOwnedJobMatchListingIds(currentUser.name, pool as never[]));
    const lid = getItemId(payload.originJob as Record<string, unknown>);
    if (lid != null && String(lid).trim()) ids.add(String(lid));
    const oid = String((payload.targetJob as { matchOriginId?: string })?.matchOriginId || '').trim();
    if (oid) ids.add(oid);
    return [...ids];
  }, [payload, currentUser.name]);

  const tradeOutbound = useMemo(() => {
    const meta = jobMatchTradeRoomKey ? loadTradeRoomMeta(jobMatchTradeRoomKey) : null;
    return resolveJobMatchOutboundFromMeta(
      meta,
      currentUser.id,
      ownedListingIds,
      currentUser.name,
    );
  }, [jobMatchTradeRoomKey, currentUser.id, currentUser.name, ownedListingIds]);

  const handleBack = useCallback(() => {
    if (jobMatchTradeRoomKey && variant === 'overlay') {
      abandonEmptyJobMatchTradeRoom(jobMatchTradeRoomKey);
    }
    onBack();
  }, [jobMatchTradeRoomKey, variant, onBack]);

  const { registrant, applicant } = resolveMatchChatBarProfiles(payload);
  const heading = pageHeading || payload.pageHeading || '구인 매칭 채팅';
  const headerClass = matchChatHeaderClassForVariant(MATCH_CHAT_HEADER_CLASS, variant);
  const titleRowClass = matchChatTitleRowClassForVariant(variant);
  const profileBarClass = matchChatDualProfileBarClassForVariant(variant);

  const shellClass =
    variant === 'embedded'
      ? `flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden ${MATCH_CHAT_PAGE_BG}`
      : `${MATCH_CHAT_SHELL_CLASS} ${MATCH_CHAT_PAGE_BG}`;

  const ui = (
    <div className={shellClass} data-ilkkun-guin-chat-ui="v1">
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
          className={MATCH_CHAT_WINDOW_SHELL_CLASS}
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
          composerDisabled={composerLocked}
        />
      </div>
    </div>
  );

  if (variant === 'embedded' || !usePortal) return ui;
  return createPortal(ui, getIlkkunPortalRoot());
};

export default GuinChatWindow;
