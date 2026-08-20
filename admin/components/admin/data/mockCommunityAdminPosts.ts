export type CommunityAdminPost = {
  id: string;
  board: string;
  title: string;
  authorId: string;
  authorName: string;
  createdAt: string;
  reportCount: number;
  visible: boolean;
};

/** 레거시·패널 기본값. 실제 글은 서버 커뮤니티 API 연동 시 교체합니다. */
export const MOCK_COMMUNITY_ADMIN_POSTS: CommunityAdminPost[] = [];
