/**
 * 커뮤니티 전용 REST 경로 — `@ilkkun/api` ENDPOINTS.COMMUNITY 와 분리.
 * 다른 메뉴(맛대맛 등)와 공유하지 않습니다.
 */
export const COMMUNITY_API = {
  LIST: '/community/posts',
  CREATE: '/community/posts',
  COMMENT: (postId: string) => `/community/posts/${encodeURIComponent(postId)}/comments`,
  REPORT: (postId: string) => `/community/posts/${encodeURIComponent(postId)}/report`,
  VIEW: (postId: string) => `/community/posts/${encodeURIComponent(postId)}/view`,
  LIKE: (postId: string) => `/community/posts/${encodeURIComponent(postId)}/like`,
  DELETE: (postId: string) => `/community/posts/${encodeURIComponent(postId)}`,
  FETCH: (postId: string) => `/community/posts/${encodeURIComponent(postId)}`,
  UPDATE: (postId: string) => `/community/posts/${encodeURIComponent(postId)}`,
  DELETE_COMMENT: (postId: string, commentId: string) =>
    `/community/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}`,
  UPDATE_COMMENT: (postId: string, commentId: string) =>
    `/community/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}`,
} as const;
