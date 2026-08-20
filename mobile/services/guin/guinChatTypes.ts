/** 구인 채팅 탭 전용 페이로드 — SeekerMatchConfirmChatOpenPayload 와 분리 */

export type GuinChatCounterpartProfile = {
  displayName: string;
  memberLine?: string;
  category?: string;
  statusLabel?: string;
  imageUrl?: string;
  accountTypeLabel?: string;
};

export type GuinChatOpenPayload = {
  targetJob: Record<string, unknown>;
  originJob: Record<string, unknown> | null;
  matchListContextTitle: string;
  matchChatTitle: string;
  sendDisplayPrefix: string;
  jobMatchTradeRoomKey: string | null;
  requesterUserIdForTrade: string;
  roomId: string;
  currentUser: { id: string; name: string };
  counterpartProfile: GuinChatCounterpartProfile;
  selfProfile?: GuinChatCounterpartProfile;
  barProfiles?: {
    registrant: GuinChatCounterpartProfile;
    applicant: GuinChatCounterpartProfile;
  };
  pageHeading?: string;
  skipEnsureOnMount?: boolean;
};
