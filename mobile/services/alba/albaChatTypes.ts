/** 아르바이트 채팅 탭 전용 페이로드 — SeekerMatchConfirmChatOpenPayload 와 분리 */

export type AlbaChatCounterpartProfile = {
  displayName: string;
  memberLine?: string;
  category?: string;
  statusLabel?: string;
  imageUrl?: string;
  accountTypeLabel?: string;
};

export type AlbaChatOpenPayload = {
  targetJob: Record<string, unknown>;
  originJob: Record<string, unknown> | null;
  matchListContextTitle: string;
  matchChatTitle: string;
  sendDisplayPrefix: string;
  jobMatchTradeRoomKey: string | null;
  requesterUserIdForTrade: string;
  roomId: string;
  currentUser: { id: string; name: string };
  counterpartProfile: AlbaChatCounterpartProfile;
  selfProfile?: AlbaChatCounterpartProfile;
  barProfiles?: {
    registrant: AlbaChatCounterpartProfile;
    applicant: AlbaChatCounterpartProfile;
  };
  pageHeading?: string;
  skipEnsureOnMount?: boolean;
};
