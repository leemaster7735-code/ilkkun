/** 커뮤니티 목록 — 재진입 시 API 전에 즉시 표시 */
const KEY = 'ilkkun_community_posts_cache_v1';
const MAX_AGE_MS = 5 * 60 * 1000;

type CachedComment = {
  id: string | number;
  author: string;
  authorLoginId?: string;
  authorAvatar?: string | null;
  content: string;
  image: string | null;
  parentId?: string | null;
  createdAt: string;
};

export type CachedCommunityPost = {
  id: string | number;
  author: string;
  authorLoginId?: string;
  authorAvatar?: string | null;
  category: string;
  title: string;
  content: string;
  image: string | null;
  createdAt: string;
  likes: number;
  liked: boolean;
  views: number;
  reportCount: number;
  comments: CachedComment[];
};

function revivePost(p: CachedCommunityPost) {
  return {
    ...p,
    createdAt: new Date(p.createdAt),
    comments: p.comments.map((c) => ({ ...c, createdAt: new Date(c.createdAt) })),
  };
}

export function readCommunityPostsCache(): ReturnType<typeof revivePost>[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt?: number; posts?: CachedCommunityPost[] };
    if (!parsed.savedAt || Date.now() - parsed.savedAt > MAX_AGE_MS) return null;
    if (!Array.isArray(parsed.posts) || parsed.posts.length === 0) return null;
    return parsed.posts.map(revivePost);
  } catch {
    return null;
  }
}

export function writeCommunityPostsCache(
  posts: Array<{
    id: string | number;
    author: string;
    authorLoginId?: string;
    authorAvatar?: string | null;
    category: string;
    title: string;
    content: string;
    image: string | null;
    createdAt: Date;
    likes: number;
    liked: boolean;
    views: number;
    reportCount: number;
    comments: Array<{
      id: string | number;
      author: string;
      authorLoginId?: string;
      authorAvatar?: string | null;
      content: string;
      image: string | null;
      parentId?: string | null;
      createdAt: Date;
    }>;
  }>,
): void {
  if (typeof window === 'undefined') return;
  try {
    const slim: CachedCommunityPost[] = posts.slice(0, 80).map((p) => ({
      id: p.id,
      author: p.author,
      authorLoginId: p.authorLoginId,
      authorAvatar: p.authorAvatar ?? null,
      category: p.category,
      title: p.title,
      content: String(p.content || '').slice(0, 2000),
      image: p.image,
      createdAt: p.createdAt.toISOString(),
      likes: p.likes,
      liked: p.liked,
      views: p.views,
      reportCount: p.reportCount,
      comments: p.comments.slice(0, 30).map((c) => ({
        id: c.id,
        author: c.author,
        authorLoginId: c.authorLoginId,
        authorAvatar: c.authorAvatar ?? null,
        content: String(c.content || '').slice(0, 800),
        image: c.image,
        parentId: c.parentId ?? null,
        createdAt: c.createdAt.toISOString(),
      })),
    }));
    sessionStorage.setItem(KEY, JSON.stringify({ savedAt: Date.now(), posts: slim }));
  } catch {
    /* quota */
  }
}
