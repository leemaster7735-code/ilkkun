/**
 * 모바일 커뮤니티 글 — PC 관리자 API
 *
 * 베이스 URL·Bearer: `memberSignupApi` 와 동일 (`VITE_ADMIN_API_BASE_URL` 등)
 *
 * Express (`mobile/server/index.mjs`) 기준:
 * - GET  /api/admin/community/posts           → { items: Post[] } (작성자 사진 필드: `authorAvatar` 등)
 * - DELETE /api/admin/community/posts/:id
 * - POST /api/admin/community/posts/:postId/notify-author  body: { message }
 * 모바일 신고는 POST /api/community/posts/:id/report (회원 Bearer) — reportCount 증가
 */
import { mergeNodeAdminAuthHeaders } from '../api/adminBearerResolve';
import { mergeFetchHeaderRecords } from '../api/mergeFetchHeaderRecords';
import { getMemberAdminApiBase, isMemberSignupApiEnabled } from './memberSignupApi';

function buildHeaders(): HeadersInit {
  const h: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  mergeNodeAdminAuthHeaders(h);
  return h;
}

async function adminFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const base = getMemberAdminApiBase();
  const url = `${base}${path.startsWith('/') ? '' : '/'}${path}`;
  const res = await fetch(url, {
    ...init,
    headers: mergeFetchHeaderRecords(buildHeaders() as Record<string, string>, init?.headers),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status} ${res.statusText} ${text}`.trim());
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

function pick<T extends Record<string, unknown>>(row: T, ...keys: string[]): unknown {
  for (const k of keys) {
    if (k in row && row[k] !== undefined && row[k] !== null) return row[k];
  }
  return undefined;
}

function str(v: unknown, fallback = ''): string {
  if (v === undefined || v === null) return fallback;
  return String(v);
}

export type CommunityAdminComment = {
  id: string;
  authorLoginId: string;
  authorDisplayName: string;
  content: string;
  image: string | null;
  createdAt: string;
};

export type CommunityAdminPostRow = {
  id: string;
  category: string;
  title: string;
  authorLoginId: string;
  authorDisplayName: string;
  /** 등록자 프로필·썸네일 URL (커뮤니티정보 패널에서만 사용) */
  authorPhotoUrl?: string | null;
  /** 등록자 회원번호 */
  authorMemberNo?: string;
  authorPhone?: string;
  content: string;
  image: string | null;
  reportCount: number;
  views: number;
  likes: number;
  createdAt: string;
  /** 작성자 모바일 삭제 시각 — 글 본문은 관리자 화면에 유지 */
  deletedByAuthorAt?: string | null;
  /** 서버 중복 신고 방지용 신고자 로그인 id(관리자 전용) */
  reportReporterLoginIds?: string[];
  comments: CommunityAdminComment[];
};

function mapComment(row: unknown): CommunityAdminComment | null {
  if (!row || typeof row !== 'object') return null;
  const o = row as Record<string, unknown>;
  const id = str(pick(o, 'id', '_id'));
  if (!id) return null;
  return {
    id,
    authorLoginId: str(pick(o, 'authorLoginId', 'author_login_id')),
    authorDisplayName: str(pick(o, 'authorDisplayName', 'author_display_name', 'author')),
    content: str(pick(o, 'content', 'body', 'text')),
    image: (() => {
      const im = pick(o, 'image', 'imageUrl', 'image_url');
      return im != null && str(im) ? str(im) : null;
    })(),
    createdAt: str(pick(o, 'createdAt', 'created_at'), new Date().toISOString()),
  };
}

function mapPost(row: unknown): CommunityAdminPostRow | null {
  if (!row || typeof row !== 'object') return null;
  const o = row as Record<string, unknown>;
  const id = str(pick(o, 'id', '_id', 'postId', 'post_id'));
  if (!id) return null;
  const commentsRaw = pick(o, 'comments', 'replies');
  const comments = Array.isArray(commentsRaw)
    ? (commentsRaw.map(mapComment).filter(Boolean) as CommunityAdminComment[])
    : [];
  const rc = Number(pick(o, 'reportCount', 'report_count', 'reports'));
  const reportersRaw = pick(o, 'reportReporterLoginIds', 'report_reporter_login_ids');
  const reportReporterLoginIds = Array.isArray(reportersRaw)
    ? reportersRaw.map((x) => String(x || '').trim().toLowerCase()).filter(Boolean)
    : undefined;
  return {
    id,
    category: str(pick(o, 'category', 'board', '분야'), '자유게시판'),
    title: str(pick(o, 'title', 'subject')),
    authorLoginId: str(pick(o, 'authorLoginId', 'author_login_id', 'authorId', 'author_id', 'userId', 'user_id')),
    authorDisplayName: str(
      pick(o, 'authorDisplayName', 'author_display_name', 'authorName', 'author_name', 'author'),
    ),
    authorPhotoUrl: (() => {
      const v = pick(
        o,
        'authorPhotoUrl',
        'author_photo_url',
        /** Node 커뮤니티 저장 필드 (`mobile/server/index.mjs` normalizeCommunityPost) */
        'authorAvatar',
        'author_avatar',
        'authorProfileImage',
        'author_profile_image',
        'authorPhoto',
        'author_photo',
        'profileImage',
        'profile_image',
        'avatar',
        'avatarUrl',
        'avatar_url',
        'writerPhoto',
        'writer_photo',
      );
      const s = str(v);
      return s ? s : null;
    })(),
    authorMemberNo:
      str(pick(o, 'authorMemberNo', 'author_member_no', 'memberNo', 'member_no', 'authorMemberNumber'), '') ||
      undefined,
    authorPhone: str(pick(o, 'authorPhone', 'author_phone', 'phone')) || undefined,
    content: str(pick(o, 'content', 'body', 'text')),
    image: (() => {
      const im = pick(o, 'image', 'imageUrl', 'image_url');
      return im != null && str(im) ? str(im) : null;
    })(),
    reportCount: Number.isFinite(rc) ? Math.max(0, Math.floor(rc)) : 0,
    views: Math.max(0, Math.floor(Number(pick(o, 'views', 'viewCount', 'view_count')) || 0)),
    likes: Math.max(0, Math.floor(Number(pick(o, 'likes', 'likeCount', 'like_count')) || 0)),
    createdAt: str(pick(o, 'createdAt', 'created_at', 'date'), new Date().toISOString()),
    deletedByAuthorAt: (() => {
      const v = pick(o, 'deletedByAuthorAt', 'deleted_by_author_at');
      return v != null && String(v).trim() ? String(v).trim() : null;
    })(),
    reportReporterLoginIds,
    comments,
  };
}

export function isCommunityAdminApiEnabled(): boolean {
  return isMemberSignupApiEnabled();
}

export async function fetchCommunityAdminPosts(signal?: AbortSignal): Promise<CommunityAdminPostRow[]> {
  if (!isCommunityAdminApiEnabled()) return [];
  const json = await adminFetch<Record<string, unknown>>('/api/admin/community/posts', {
    method: 'GET',
    signal,
  });
  const items = Array.isArray(json.items)
    ? json.items
    : Array.isArray((json as { posts?: unknown }).posts)
      ? ((json as { posts: unknown[] }).posts as unknown[])
      : [];
  return items.map(mapPost).filter(Boolean) as CommunityAdminPostRow[];
}

export async function deleteCommunityAdminPost(postId: string, signal?: AbortSignal): Promise<void> {
  await adminFetch(`/api/admin/community/posts/${encodeURIComponent(postId)}`, {
    method: 'DELETE',
    signal,
  });
}

export async function notifyCommunityPostAuthorRemote(
  postId: string,
  message: string,
  signal?: AbortSignal,
): Promise<void> {
  const body = JSON.stringify({ message: message.trim() });
  await adminFetch(`/api/admin/community/posts/${encodeURIComponent(postId)}/notify-author`, {
    method: 'POST',
    body,
    signal,
  });
}
