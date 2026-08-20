/**
 * 회원 FCM 토큰 저장 — PostgreSQL(member_push_tokens) 우선, 없으면 JSON 파일.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';

const MAX_TOKENS_PER_USER = 8;

function normalizeLoginId(id) {
  return String(id || '')
    .trim()
    .toLowerCase();
}

function normalizeToken(t) {
  return String(t || '').trim();
}

function normalizePlatform(p) {
  const s = String(p || '')
    .trim()
    .toLowerCase();
  if (s === 'ios' || s === 'android' || s === 'web') return s;
  return 'android';
}

/**
 * @param {{ dataDir: string, getPostgresPool: () => unknown, isPostgres: () => boolean }} opts
 */
export function createMemberPushTokenStore(opts) {
  const { dataDir, getPostgresPool, isPostgres } = opts;
  const filePath = path.join(dataDir, 'member-push-tokens.json');
  /** @type {Map<string, Array<{ fcmToken: string, platform: string, deviceLabel?: string, updatedAt: string }>> | null} */
  let memCache = null;
  let ensureTablePromise = null;

  async function ensurePgTable() {
    if (ensureTablePromise) return ensureTablePromise;
    ensureTablePromise = (async () => {
      const pool = getPostgresPool?.();
      if (!pool) return;
      await pool.query(`
        CREATE TABLE IF NOT EXISTS member_push_tokens (
          id           BIGSERIAL PRIMARY KEY,
          login_id     TEXT NOT NULL,
          fcm_token    TEXT NOT NULL,
          platform     TEXT NOT NULL DEFAULT 'android',
          device_label TEXT,
          created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
          updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
          last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          UNIQUE (login_id, fcm_token)
        )
      `);
      await pool.query(`
        CREATE INDEX IF NOT EXISTS member_push_tokens_login_idx
          ON member_push_tokens (login_id)
      `);
    })().catch((e) => {
      console.warn('[push-tokens] ensure table', e?.message || e);
      ensureTablePromise = null;
    });
    return ensureTablePromise;
  }

  async function loadJson() {
    if (memCache) return memCache;
    memCache = new Map();
    try {
      const raw = await fs.readFile(filePath, 'utf8');
      const parsed = JSON.parse(raw);
      const byLogin = parsed?.byLoginId && typeof parsed.byLoginId === 'object' ? parsed.byLoginId : {};
      for (const [k, arr] of Object.entries(byLogin)) {
        const lid = normalizeLoginId(k);
        if (!lid || !Array.isArray(arr)) continue;
        memCache.set(
          lid,
          arr
            .map((row) => ({
              fcmToken: normalizeToken(row?.fcmToken || row?.token),
              platform: normalizePlatform(row?.platform),
              deviceLabel: row?.deviceLabel ? String(row.deviceLabel).slice(0, 120) : undefined,
              updatedAt: String(row?.updatedAt || new Date().toISOString()),
            }))
            .filter((r) => r.fcmToken),
        );
      }
    } catch {
      /* missing file */
    }
    return memCache;
  }

  async function saveJson() {
    if (!memCache) return;
    const byLoginId = {};
    for (const [k, arr] of memCache.entries()) {
      byLoginId[k] = arr;
    }
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(
      filePath,
      JSON.stringify({ version: 1, byLoginId }, null, 2),
      'utf8',
    );
  }

  async function upsertToken(loginIdRaw, fcmTokenRaw, platformRaw, deviceLabel) {
    const loginId = normalizeLoginId(loginIdRaw);
    const fcmToken = normalizeToken(fcmTokenRaw);
    if (!loginId || !fcmToken) return { ok: false, reason: 'missing' };
    const platform = normalizePlatform(platformRaw);
    const label = deviceLabel ? String(deviceLabel).trim().slice(0, 120) : null;
    const now = new Date().toISOString();

    if (isPostgres?.()) {
      try {
        await ensurePgTable();
        const pool = getPostgresPool();
        await pool.query(
          `INSERT INTO member_push_tokens (login_id, fcm_token, platform, device_label, updated_at, last_seen_at)
           VALUES ($1, $2, $3, $4, now(), now())
           ON CONFLICT (login_id, fcm_token) DO UPDATE SET
             platform = EXCLUDED.platform,
             device_label = COALESCE(EXCLUDED.device_label, member_push_tokens.device_label),
             updated_at = now(),
             last_seen_at = now()`,
          [loginId, fcmToken, platform, label],
        );
        // 기기당 토큰 상한 — 오래된 것부터 삭제
        await pool.query(
          `DELETE FROM member_push_tokens
           WHERE id IN (
             SELECT id FROM member_push_tokens
             WHERE login_id = $1
             ORDER BY last_seen_at DESC
             OFFSET $2
           )`,
          [loginId, MAX_TOKENS_PER_USER],
        );
        return { ok: true };
      } catch (e) {
        console.warn('[push-tokens] pg upsert failed, fallback json', e?.message || e);
      }
    }

    const map = await loadJson();
    const list = map.get(loginId) || [];
    const idx = list.findIndex((r) => r.fcmToken === fcmToken);
    const row = {
      fcmToken,
      platform,
      ...(label ? { deviceLabel: label } : {}),
      updatedAt: now,
    };
    if (idx >= 0) list[idx] = { ...list[idx], ...row };
    else list.push(row);
    list.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    map.set(loginId, list.slice(0, MAX_TOKENS_PER_USER));
    await saveJson();
    return { ok: true };
  }

  async function removeToken(loginIdRaw, fcmTokenRaw) {
    const loginId = normalizeLoginId(loginIdRaw);
    const fcmToken = normalizeToken(fcmTokenRaw);
    if (!fcmToken) return { ok: false };

    if (isPostgres?.()) {
      try {
        await ensurePgTable();
        const pool = getPostgresPool();
        if (loginId) {
          await pool.query(
            `DELETE FROM member_push_tokens WHERE login_id = $1 AND fcm_token = $2`,
            [loginId, fcmToken],
          );
        } else {
          await pool.query(`DELETE FROM member_push_tokens WHERE fcm_token = $1`, [fcmToken]);
        }
        return { ok: true };
      } catch (e) {
        console.warn('[push-tokens] pg delete failed, fallback json', e?.message || e);
      }
    }

    const map = await loadJson();
    if (loginId) {
      const list = (map.get(loginId) || []).filter((r) => r.fcmToken !== fcmToken);
      if (list.length) map.set(loginId, list);
      else map.delete(loginId);
    } else {
      for (const [k, arr] of [...map.entries()]) {
        const next = arr.filter((r) => r.fcmToken !== fcmToken);
        if (next.length) map.set(k, next);
        else map.delete(k);
      }
    }
    await saveJson();
    return { ok: true };
  }

  async function removeTokenEverywhere(fcmTokenRaw) {
    return removeToken('', fcmTokenRaw);
  }

  /**
   * @param {string[]} loginIds
   * @returns {Promise<string[]>}
   */
  async function listTokensForLoginIds(loginIds) {
    const ids = [...new Set((loginIds || []).map(normalizeLoginId).filter(Boolean))];
    if (!ids.length) return [];

    if (isPostgres?.()) {
      try {
        await ensurePgTable();
        const pool = getPostgresPool();
        const { rows } = await pool.query(
          `SELECT fcm_token FROM member_push_tokens WHERE login_id = ANY($1::text[])`,
          [ids],
        );
        return [...new Set(rows.map((r) => normalizeToken(r.fcm_token)).filter(Boolean))];
      } catch (e) {
        console.warn('[push-tokens] pg list failed, fallback json', e?.message || e);
      }
    }

    const map = await loadJson();
    const out = [];
    for (const id of ids) {
      for (const row of map.get(id) || []) {
        if (row.fcmToken) out.push(row.fcmToken);
      }
    }
    return [...new Set(out)];
  }

  return {
    upsertToken,
    removeToken,
    removeTokenEverywhere,
    listTokensForLoginIds,
  };
}
