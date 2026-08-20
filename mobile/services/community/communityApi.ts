/**
 * 커뮤니티 REST — `mobile/server/index.mjs`
 * 목록은 비로그인 조회 가능, 글·댓글 작성·본인 삭제는 Bearer(ilkkun-*) 필요
 */
import { getApiBaseUrl } from '../api/apiConfig';
import { getStoredAccessToken } from '../api/authToken';
import { httpClient } from '../api/httpClient';
import { COMMUNITY_API } from './communityEndpoints';

export type ServerCommunityComment = {
  id: string;
  authorLoginId: string;
  authorDisplayName: string;
  /** 회원 증명사진 등 프로필 이미지 URL 또는 data URL */
  authorAvatar?: string | null;
  content: string;
  image: string | null;
  /** 대댓글 — 부모 댓글 id */
  parentId?: string | null;
  createdAt: string;
};

export type ServerCommunityPost = {
  id: string;
  category: string;
  title: string;
  content: string;
  image: string | null;
  authorAvatar?: string | null;
  authorLoginId: string;
  authorDisplayName: string;
  /** 글 등록 시 스냅샷 또는 관리자 API에서 가입부 보강 */
  authorMemberNo?: string;
  authorPhone?: string;
  reportCount: number;
  views: number;
  likes: number;
  /** 목록/상세 공개 응답 — 로그인(Bearer)일 때만 채워짐 */
  viewerHasLiked?: boolean;
  createdAt: string;
  comments: ServerCommunityComment[];
};

/** 목록 조회 — 비로그인 가능. 저장된 Bearer 가 있으면 전달해 `viewerHasLiked` 등 개인화 필드 수신 */
export async function fetchCommunityPostsPublic(): Promise<ServerCommunityPost[]> {
  const base = getApiBaseUrl();
  if (!base) throw new Error('API 주소가 없습니다.');
  const url = `${base}${COMMUNITY_API.LIST}`;
  const token = getStoredAccessToken();
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error('커뮤니티 목록을 불러오지 못했습니다.');
  const j = (await res.json()) as { posts?: unknown };
  const arr = Array.isArray(j.posts) ? j.posts : [];
  return arr as ServerCommunityPost[];
}

export async function createCommunityPostRemote(payload: {
  category: string;
  title: string;
  content: string;
  image?: string | null;
  authorAvatar?: string | null;
  authorDisplayName: string;
  /** 승인 회원 프로필의 회원번호 — 서버에 스냅샷 저장 */
  authorMemberNo?: string;
  authorPhone?: string;
}): Promise<ServerCommunityPost> {
  return httpClient(COMMUNITY_API.CREATE, {
    method: 'POST',
    body: JSON.stringify(payload),
  }) as Promise<ServerCommunityPost>;
}

export async function addCommunityCommentRemote(
  postId: string,
  payload: {
    content: string;
    image?: string | null;
    authorAvatar?: string | null;
    authorDisplayName: string;
    parentId?: string | null;
  },
): Promise<ServerCommunityPost> {
  const data = (await httpClient(COMMUNITY_API.COMMENT(postId), {
    method: 'POST',
    body: JSON.stringify(payload),
  })) as { post?: ServerCommunityPost };
  if (!data?.post) throw new Error('댓글 응답이 올바르지 않습니다.');
  return data.post;
}

export async function deleteCommunityPostRemote(postId: string): Promise<void> {
  await httpClient(COMMUNITY_API.DELETE(postId), { method: 'DELETE' });
}

/** 신고 접수 — Bearer 필요. 동일 글 재신고 시 `alreadyReported` */
export async function reportCommunityPostRemote(
  postId: string,
): Promise<{ post: ServerCommunityPost; alreadyReported?: boolean }> {
  const data = (await httpClient(COMMUNITY_API.REPORT(postId), {
    method: 'POST',
    body: JSON.stringify({}),
  })) as { post?: ServerCommunityPost; alreadyReported?: boolean };
  if (!data?.post) throw new Error('신고 응답이 올바르지 않습니다.');
  return { post: data.post, alreadyReported: !!data.alreadyReported };
}

/** 조회수 +1 — Bearer 있으면 함께 전송(선택) */
export async function recordCommunityPostViewRemote(postId: string): Promise<ServerCommunityPost> {
  const data = (await httpClient(COMMUNITY_API.VIEW(postId), {
    method: 'POST',
    body: JSON.stringify({}),
  })) as { post?: ServerCommunityPost };
  if (!data?.post) throw new Error('조회 응답이 올바르지 않습니다.');
  return data.post;
}

/** 좋아요 설정 — Bearer 필요. body `{ like: true|false }` */
export async function setCommunityPostLikeRemote(postId: string, like: boolean): Promise<ServerCommunityPost> {
  const data = (await httpClient(COMMUNITY_API.LIKE(postId), {
    method: 'POST',
    body: JSON.stringify({ like }),
  })) as { post?: ServerCommunityPost };
  if (!data?.post) throw new Error('좋아요 응답이 올바르지 않습니다.');
  return data.post;
}

/** 개별 글 조회 */
export async function fetchCommunityPostRemote(postId: string): Promise<ServerCommunityPost> {
  const data = (await httpClient(COMMUNITY_API.FETCH(postId), { method: 'GET' })) as { post?: ServerCommunityPost };
  if (!data?.post) throw new Error('글 상세를 불러오지 못했습니다.');
  return data.post;
}

/** 글 수정 */
export async function updateCommunityPostRemote(
  postId: string,
  payload: { category?: string; title?: string; content?: string; image?: string | null },
): Promise<ServerCommunityPost> {
  const data = (await httpClient(COMMUNITY_API.UPDATE(postId), {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })) as { post?: ServerCommunityPost };
  if (!data?.post) throw new Error('글 수정 응답이 올바르지 않습니다.');
  return data.post;
}

/** 댓글 삭제 */
export async function deleteCommunityCommentRemote(postId: string, commentId: string): Promise<void> {
  await httpClient(COMMUNITY_API.DELETE_COMMENT(postId, commentId), { method: 'DELETE' });
}

/** 댓글 수정 */
export async function updateCommunityCommentRemote(
  postId: string,
  commentId: string,
  payload: { content: string; image?: string | null },
): Promise<ServerCommunityPost> {
  const data = (await httpClient(COMMUNITY_API.UPDATE_COMMENT(postId, commentId), {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })) as { post?: ServerCommunityPost };
  if (!data?.post) throw new Error('댓글 수정 응답이 올바르지 않습니다.');
  return data.post;
}
