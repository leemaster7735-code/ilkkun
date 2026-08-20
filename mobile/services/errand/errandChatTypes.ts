/** 심부름 채팅 탭 전용 페이로드 */

export type ErrandChatCounterpartProfile = {
  displayName: string;
  memberLine?: string;
  category?: string;
  statusLabel?: string;
  imageUrl?: string;
  accountTypeLabel?: string;
};

export type ErrandChatOpenPayload = {
  targetJob: Record<string, unknown>;
  originJob: Record<string, unknown> | null;
  matchListContextTitle: string;
  matchChatTitle: string;
  sendDisplayPrefix: string;
  jobMatchTradeRoomKey: string | null;
  requesterUserIdForTrade: string;
  roomId: string;
  currentUser: { id: string; name: string };
  counterpartProfile: ErrandChatCounterpartProfile;
  selfProfile?: ErrandChatCounterpartProfile;
  barProfiles?: {
    registrant: ErrandChatCounterpartProfile;
    applicant: ErrandChatCounterpartProfile;
  };
  pageHeading?: string;
  skipEnsureOnMount?: boolean;
};
