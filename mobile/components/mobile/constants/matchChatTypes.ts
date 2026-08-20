/** 구인·4메뉴 매칭 채팅 — TradeChatView·헤더 공통 타입 */

export type MatchChatCounterpartProfile = {
  displayName: string;
  memberLine?: string;
  category?: string;
  statusLabel?: string;
  imageUrl?: string;
  accountTypeLabel?: string;
};

export type SeekerMatchConfirmChatOpenPayload = {
  targetJob: Record<string, unknown>;
  originJob: Record<string, unknown> | null;
  matchListContextTitle: string;
  matchChatTitle: string;
  sendDisplayPrefix: string;
  jobMatchTradeRoomKey: string | null;
  requesterUserIdForTrade: string;
  roomId: string;
  currentUser: { id: string; name: string };
  counterpartProfile: MatchChatCounterpartProfile;
  selfProfile?: MatchChatCounterpartProfile;
  barProfiles?: {
    registrant: MatchChatCounterpartProfile;
    applicant: MatchChatCounterpartProfile;
  };
  pageHeading?: string;
  skipEnsureOnMount?: boolean;
};
