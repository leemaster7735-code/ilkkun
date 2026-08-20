/** 부동산 채팅 탭 전용 페이로드 */

export type StoreTransferChatCounterpartProfile = {
  displayName: string;
  memberLine?: string;
  category?: string;
  statusLabel?: string;
  imageUrl?: string;
  accountTypeLabel?: string;
};

export type StoreTransferChatOpenPayload = {
  targetJob: Record<string, unknown>;
  originJob: Record<string, unknown> | null;
  matchListContextTitle: string;
  matchChatTitle: string;
  sendDisplayPrefix: string;
  jobMatchTradeRoomKey: string | null;
  requesterUserIdForTrade: string;
  roomId: string;
  currentUser: { id: string; name: string };
  counterpartProfile: StoreTransferChatCounterpartProfile;
  selfProfile?: StoreTransferChatCounterpartProfile;
  barProfiles?: {
    registrant: StoreTransferChatCounterpartProfile;
    applicant: StoreTransferChatCounterpartProfile;
  };
  pageHeading?: string;
  skipEnsureOnMount?: boolean;
};
