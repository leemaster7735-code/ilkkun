/** 일당 채팅 탭 전용 페이로드 — SeekerMatchConfirmChatOpenPayload 와 분리 */

export type DailyChatCounterpartProfile = {
  displayName: string;
  memberLine?: string;
  category?: string;
  statusLabel?: string;
  imageUrl?: string;
  accountTypeLabel?: string;
};

export type DailyChatOpenPayload = {
  targetJob: Record<string, unknown>;
  originJob: Record<string, unknown> | null;
  matchListContextTitle: string;
  matchChatTitle: string;
  sendDisplayPrefix: string;
  jobMatchTradeRoomKey: string | null;
  requesterUserIdForTrade: string;
  roomId: string;
  currentUser: { id: string; name: string };
  counterpartProfile: DailyChatCounterpartProfile;
  selfProfile?: DailyChatCounterpartProfile;
  barProfiles?: {
    registrant: DailyChatCounterpartProfile;
    applicant: DailyChatCounterpartProfile;
  };
  pageHeading?: string;
  skipEnsureOnMount?: boolean;
};
