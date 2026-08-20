import React, { useCallback } from 'react';
import MatchChatBackButton from './MatchChatBackButton';
import MatchChatDualProfileBar from './MatchChatDualProfileBar';
import type { MatchChatCounterpartProfile } from '../constants/matchChatTypes';
import { showAppConfirm } from '../../../services/ui/appAlertStore';
import { leaveJobMatchTradeRoomForUser } from '../../../services/chat/tradeChatStore';

type Props = {
  heading: string;
  backLabel?: string;
  onBack: () => void;
  headerClass: string;
  titleRowClass: string;
  profileBarClass: string;
  registrant: MatchChatCounterpartProfile;
  applicant: MatchChatCounterpartProfile;
  roomKey?: string;
  userId?: string;
};

const MatchChatRoomHeader: React.FC<Props> = ({
  heading,
  backLabel = '목록',
  onBack,
  headerClass,
  titleRowClass,
  profileBarClass,
  registrant,
  applicant,
  roomKey,
  userId,
}) => {
  const canLeave = Boolean(String(roomKey || '').trim() && String(userId || '').trim());

  const handleLeaveRoom = useCallback(() => {
    const rk = String(roomKey || '').trim();
    const uid = String(userId || '').trim();
    if (!rk || !uid) return;
    showAppConfirm(
      '이 채팅방을 나가시겠습니까?\n채팅 내용은 PC 관리자 페이지에 저장되며, 목록에서는 삭제됩니다.',
      {
        onYes: () => {
          leaveJobMatchTradeRoomForUser(rk, uid);
          onBack();
        },
      },
    );
  }, [roomKey, userId, onBack]);

  return (
    <header className={`z-[201] shrink-0 ${headerClass}`}>
      <div className={titleRowClass}>
        <MatchChatBackButton onClick={onBack} ariaLabel="뒤로" label={backLabel} />
        <span className="min-w-0 flex-1 truncate text-center text-[15px] font-bold tracking-wide text-white/95">
          {heading}
        </span>
        {canLeave ? (
          <button
            type="button"
            onClick={handleLeaveRoom}
            className="min-w-[4.75rem] shrink-0 rounded-lg border border-rose-400/40 bg-rose-500/15 px-2 py-1.5 text-[10px] font-bold leading-tight text-rose-100 active:bg-rose-500/25"
          >
            방나가기
          </button>
        ) : (
          <span className="min-w-[4.75rem] shrink-0" aria-hidden />
        )}
      </div>
      <MatchChatDualProfileBar
        registrant={registrant}
        applicant={applicant}
        className={profileBarClass}
      />
    </header>
  );
};

export default MatchChatRoomHeader;
