import { getRemoteConfigPool, jobFromPgRow, assertDbOnlyMode } from './dbUtils.mjs';
import { normalizeCommunityPost } from './communityUtils.mjs';
import { toCategoryKey } from './commonUtils.mjs';
import {
  communityPostsColumnsReady,
  projectCommunityPostColumns,
} from './community/communityPostsColumns.mjs';

// --- 커뮤니티 게시글 (PostgreSQL community_posts / by_category) ---
export async function readCommunityPostsStore() {
  assertDbOnlyMode('community read');
  return await readCommunityFromPostgres();
}

export async function writeCommunityPostsStore(posts) {
  assertDbOnlyMode('community write');
  return writeCommunityToPostgres(posts);
}

async function useByCategory(pool) {
  try {
    const { rows: modeRows } = await pool.query(
      `SELECT EXISTS (
         SELECT 1 FROM information_schema.tables
         WHERE table_schema = 'public' AND table_name = 'mobile_community_posts_by_category'
       ) AS ok`,
    );
    return !!modeRows[0]?.ok;
  } catch {
    return false;
  }
}

function columnParams(cols) {
  return [
    cols.createdAt,
    cols.deletedByAuthorAt,
    cols.authorLoginId,
    cols.title,
    cols.views,
    cols.likes,
    cols.reportCount,
    cols.commentCount,
  ];
}

export async function upsertCommunityPostToPostgres(post) {
  if (!post || typeof post !== 'object') return;
  const id = String(post.id || '').trim();
  if (!id) return;
  const pool = getRemoteConfigPool();
  if (!pool) throw new Error('[community] PostgreSQL pool 없음');
  const normalized = normalizeCommunityPost(post, post.authorLoginId, post.authorDisplayName);
  const categoryKey = toCategoryKey(normalized.category);
  const bodyJson = JSON.stringify(normalized);
  const byCategory = await useByCategory(pool);
  const colsReady = await communityPostsColumnsReady(pool, byCategory ? 'by_category' : 'flat');
  const cols = projectCommunityPostColumns(normalized, categoryKey);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (byCategory) {
      await client.query('DELETE FROM mobile_community_posts_by_category WHERE id = $1', [id]);
      if (colsReady) {
        await client.query(
          `INSERT INTO mobile_community_posts_by_category (
             category_key, id, body, updated_at,
             created_at, deleted_by_author_at, author_login_id, title,
             views, likes, report_count, comment_count
           ) VALUES (
             $1, $2, $3::jsonb, now(),
             $4, $5, $6, $7, $8, $9, $10, $11
           )
           ON CONFLICT (category_key, id) DO UPDATE SET
             body = EXCLUDED.body,
             updated_at = now(),
             created_at = EXCLUDED.created_at,
             deleted_by_author_at = EXCLUDED.deleted_by_author_at,
             author_login_id = EXCLUDED.author_login_id,
             title = EXCLUDED.title,
             views = EXCLUDED.views,
             likes = EXCLUDED.likes,
             report_count = EXCLUDED.report_count,
             comment_count = EXCLUDED.comment_count`,
          [categoryKey, id, bodyJson, ...columnParams(cols)],
        );
      } else {
        await client.query(
          `INSERT INTO mobile_community_posts_by_category (category_key, id, body, updated_at)
           VALUES ($1, $2, $3::jsonb, now())
           ON CONFLICT (category_key, id) DO UPDATE
             SET body = EXCLUDED.body, updated_at = now()`,
          [categoryKey, id, bodyJson],
        );
      }
    } else if (colsReady) {
      await client.query(
        `INSERT INTO community_posts (
           id, body, updated_at,
           created_at, deleted_by_author_at, author_login_id, category_key, title,
           views, likes, report_count, comment_count
         ) VALUES (
           $1, $2::jsonb, now(),
           $3, $4, $5, $6, $7, $8, $9, $10, $11
         )
         ON CONFLICT (id) DO UPDATE SET
           body = EXCLUDED.body,
           updated_at = now(),
           created_at = EXCLUDED.created_at,
           deleted_by_author_at = EXCLUDED.deleted_by_author_at,
           author_login_id = EXCLUDED.author_login_id,
           category_key = EXCLUDED.category_key,
           title = EXCLUDED.title,
           views = EXCLUDED.views,
           likes = EXCLUDED.likes,
           report_count = EXCLUDED.report_count,
           comment_count = EXCLUDED.comment_count`,
        [
          id,
          bodyJson,
          cols.createdAt,
          cols.deletedByAuthorAt,
          cols.authorLoginId,
          cols.categoryKey,
          cols.title,
          cols.views,
          cols.likes,
          cols.reportCount,
          cols.commentCount,
        ],
      );
    } else {
      await client.query(
        `INSERT INTO community_posts (id, body, updated_at)
         VALUES ($1, $2::jsonb, now())
         ON CONFLICT (id) DO UPDATE
           SET body = EXCLUDED.body, updated_at = now()`,
        [id, bodyJson],
      );
    }
    await client.query('COMMIT');
  } catch (e) {
    try {
      await client.query('ROLLBACK');
    } catch {
      /* ignore */
    }
    throw e;
  } finally {
    client.release();
  }
}

export async function deleteCommunityPostFromPostgres(id) {
  const postId = String(id || '').trim();
  if (!postId) return;
  const pool = getRemoteConfigPool();
  if (!pool) throw new Error('[community] PostgreSQL pool 없음');

  const byCategory = await useByCategory(pool);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (byCategory) {
      await client.query('DELETE FROM mobile_community_posts_by_category WHERE id = $1', [postId]);
    } else {
      await client.query('DELETE FROM community_posts WHERE id = $1', [postId]);
    }
    await client.query('COMMIT');
  } catch (e) {
    try {
      await client.query('ROLLBACK');
    } catch {
      /* ignore */
    }
    throw e;
  } finally {
    client.release();
  }
}

export async function readCommunityFromPostgres() {
  const pool = getRemoteConfigPool();
  if (!pool) return [];
  const byCategory = await useByCategory(pool);
  if (byCategory) {
    const { rows } = await pool.query(
      'SELECT category_key, id, body, updated_at FROM mobile_community_posts_by_category ORDER BY updated_at DESC, category_key ASC, id DESC',
    );
    const out = [];
    for (const row of rows) {
      const raw = jobFromPgRow(row);
      if (!raw) continue;
      const normalized = normalizeCommunityPost(raw, raw.authorLoginId, raw.authorDisplayName);
      if (!normalized.category || !String(normalized.category).trim()) {
        normalized.category = String(row.category_key || '자유게시판');
      }
      out.push(normalized);
    }
    return out;
  }
  const { rows } = await pool.query(
    'SELECT id, body, updated_at FROM community_posts ORDER BY updated_at DESC, id DESC',
  );
  const out = [];
  for (const row of rows) {
    const raw = jobFromPgRow(row);
    if (!raw) continue;
    out.push(normalizeCommunityPost(raw, raw.authorLoginId, raw.authorDisplayName));
  }
  return out;
}

export async function writeCommunityToPostgres(posts) {
  const pool = getRemoteConfigPool();
  if (!pool) throw new Error('[community] PostgreSQL pool 없음');
  const byCategory = await useByCategory(pool);
  const colsReady = await communityPostsColumnsReady(pool, byCategory ? 'by_category' : 'flat');
  const client = await pool.connect();
  const arr = Array.isArray(posts) ? posts : [];
  try {
    await client.query('BEGIN');
    if (byCategory) {
      await client.query('DELETE FROM mobile_community_posts_by_category');
      const base = Date.now();
      for (let i = 0; i < arr.length; i++) {
        const post = arr[i];
        if (!post || typeof post !== 'object') continue;
        const id = String(post.id || '').trim();
        if (!id) continue;
        const normalized = normalizeCommunityPost(post, post.authorLoginId, post.authorDisplayName);
        const categoryKey = toCategoryKey(normalized.category);
        const cols = projectCommunityPostColumns(normalized, categoryKey);
        if (colsReady) {
          await client.query(
            `INSERT INTO mobile_community_posts_by_category (
               category_key, id, body, updated_at,
               created_at, deleted_by_author_at, author_login_id, title,
               views, likes, report_count, comment_count
             ) VALUES (
               $1, $2, $3::jsonb, to_timestamp($4 / 1000.0),
               $5, $6, $7, $8, $9, $10, $11, $12
             )`,
            [categoryKey, id, JSON.stringify(normalized), base - i, ...columnParams(cols)],
          );
        } else {
          await client.query(
            'INSERT INTO mobile_community_posts_by_category (category_key, id, body, updated_at) VALUES ($1, $2, $3::jsonb, to_timestamp($4 / 1000.0))',
            [categoryKey, id, JSON.stringify(normalized), base - i],
          );
        }
      }
      await client.query('COMMIT');
      return;
    }
    await client.query('DELETE FROM community_posts');
    const base = Date.now();
    for (let i = 0; i < arr.length; i++) {
      const post = arr[i];
      if (!post || typeof post !== 'object') continue;
      const id = String(post.id || '').trim();
      if (!id) continue;
      const normalized = normalizeCommunityPost(post, post.authorLoginId, post.authorDisplayName);
      const cols = projectCommunityPostColumns(normalized, toCategoryKey(normalized.category));
      if (colsReady) {
        await client.query(
          `INSERT INTO community_posts (
             id, body, updated_at,
             created_at, deleted_by_author_at, author_login_id, category_key, title,
             views, likes, report_count, comment_count
           ) VALUES (
             $1, $2::jsonb, to_timestamp($3 / 1000.0),
             $4, $5, $6, $7, $8, $9, $10, $11, $12
           )`,
          [
            id,
            JSON.stringify(normalized),
            base - i,
            cols.createdAt,
            cols.deletedByAuthorAt,
            cols.authorLoginId,
            cols.categoryKey,
            cols.title,
            cols.views,
            cols.likes,
            cols.reportCount,
            cols.commentCount,
          ],
        );
      } else {
        await client.query(
          'INSERT INTO community_posts (id, body, updated_at) VALUES ($1, $2::jsonb, to_timestamp($3 / 1000.0))',
          [id, JSON.stringify(normalized), base - i],
        );
      }
    }
    await client.query('COMMIT');
  } catch (e) {
    try {
      await client.query('ROLLBACK');
    } catch {
      /* ignore */
    }
    throw e;
  } finally {
    client.release();
  }
}
