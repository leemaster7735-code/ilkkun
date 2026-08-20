/**
 * community_posts / mobile_community_posts_by_category 정규화 컬럼 투영.
 * 마이그레이션: server/migrations/033_community_posts_columns.sql
 */

import { getRemoteConfigPool, tableExists } from '../dbUtils.mjs';

let communityColumnsReadyCache = null;
let communityColumnsReadyAt = 0;
const READY_TTL_MS = 60_000;

function parseIsoDate(raw) {
  const s = String(raw || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}/.test(s)) return null;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return null;
  return d;
}

function toInt(v, fallback = 0) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.trunc(n);
}

/**
 * @param {Record<string, unknown>} post
 * @param {string} [categoryKey]
 */
export function projectCommunityPostColumns(post, categoryKey = '') {
  const p = post && typeof post === 'object' ? post : {};
  const comments = Array.isArray(p.comments) ? p.comments : [];
  return {
    createdAt: parseIsoDate(p.createdAt),
    deletedByAuthorAt: parseIsoDate(p.deletedByAuthorAt),
    authorLoginId: String(p.authorLoginId || '')
      .trim()
      .toLowerCase() || null,
    categoryKey: String(categoryKey || p.category || '').trim() || null,
    title: String(p.title || '').trim() || null,
    views: toInt(p.views, 0),
    likes: toInt(p.likes, 0),
    reportCount: toInt(p.reportCount, 0),
    commentCount: comments.length,
  };
}

/**
 * @param {import('pg').Pool | null | undefined} pool
 * @param {'by_category' | 'flat'} mode
 */
export async function communityPostsColumnsReady(
  pool = getRemoteConfigPool(),
  mode = 'by_category',
) {
  const now = Date.now();
  if (communityColumnsReadyCache != null && now - communityColumnsReadyAt < READY_TTL_MS) {
    return communityColumnsReadyCache;
  }
  if (!pool) {
    communityColumnsReadyCache = false;
    communityColumnsReadyAt = now;
    return false;
  }
  const table =
    mode === 'flat' ? 'community_posts' : 'mobile_community_posts_by_category';
  try {
    if (!(await tableExists(pool, table))) {
      communityColumnsReadyCache = false;
      communityColumnsReadyAt = now;
      return false;
    }
    const { rows } = await pool.query(
      `SELECT 1
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name = $1
         AND column_name = 'author_login_id'
       LIMIT 1`,
      [table],
    );
    communityColumnsReadyCache = rows.length > 0;
  } catch {
    communityColumnsReadyCache = false;
  }
  communityColumnsReadyAt = now;
  return communityColumnsReadyCache;
}

export function clearCommunityPostsColumnsReadyCache() {
  communityColumnsReadyCache = null;
  communityColumnsReadyAt = 0;
}
