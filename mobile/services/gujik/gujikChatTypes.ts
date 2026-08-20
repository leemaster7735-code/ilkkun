/** 구직 채팅 탭 전용 페이로드 — SeekerMatchConfirmChatOpenPayload 와 분리 */

export type GujikChatCounterpartProfile = {
  displayName: string;
  memberLine?: string;
  category?: string;
  statusLabel?: string;
  imageUrl?: string;
  accountTypeLabel?: string;
};

export type GujikChatOpenPayload = {
  targetJob: Record<string, unknown>;
  originJob: Record<string, unknown> | null;
  matchListContextTitle: string;
  matchChatTitle: string;
  sendDisplayPrefix: string;
  jobMatchTradeRoomKey: string | null;
  requesterUserIdForTrade: string;
  roomId: string;
  currentUser: { id: string; name: string };
  counterpartProfile: GujikChatCounterpartProfile;
  selfProfile?: GujikChatCounterpartProfile;
  barProfiles?: {
    registrant: GujikChatCounterpartProfile;
    applicant: GujikChatCounterpartProfile;
  };
  pageHeading?: string;
  skipEnsureOnMount?: boolean;
};
