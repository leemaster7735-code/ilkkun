/**
 * member_sessions — PG 세션 스토어 (구 member-sessions.json 대체)
 * 마이그레이션: server/migrations/026_member_sessions_table.sql
 */

import { getRemoteConfigPool, tableExists } from './dbUtils.mjs';

let sessionsTableReadyCache = null;
let sessionsTableReadyAt = 0;
const READY_TTL_MS = 60_000;

/**
 * @param {import('pg').Pool | null | undefined} pool
 */
export async function memberSessionsTableReady(pool = getRemoteConfigPool()) {
  const now = Date.now();
  if (sessionsTableReadyCache != null && now - sessionsTableReadyAt < READY_TTL_MS) {
    return sessionsTableReadyCache;
  }
  if (!pool) {
    sessionsTableReadyCache = false;
    sessionsTableReadyAt = now;
    return false;
  }
  try {
    sessionsTableReadyCache = await tableExists(pool, 'member_sessions');
  } catch {
    sessionsTableReadyCache = false;
  }
  sessionsTableReadyAt = now;
  return sessionsTableReadyCache;
}

export function clearMemberSessionsTableReadyCache() {
  sessionsTableReadyCache = null;
  sessionsTableReadyAt = 0;
}

/**
 * @returns {Promise<Array<{ token: string, loginId: string, exp: number }>>}
 */
export async function loadAllActiveMemberSessions(pool = getRemoteConfigPool()) {
  if (!pool || !(await memberSessionsTableReady(pool))) return [];
  try {
    const { rows } = await pool.query(
      `SELECT session_token, login_id, expires_at
       FROM member_sessions
       WHERE expires_at > now()`,
    );
    const out = [];
    for (const r of rows) {
      const token = String(r.session_token || '').trim();
      const loginId = String(r.login_id || '').trim().toLowerCase();
      const exp = new Date(r.expires_at).getTime();
      if (!token.startsWith('ilkkun-') || !loginId || !Number.isFinite(exp)) continue;
      out.push({ token, loginId, exp });
    }
    return out;
  } catch (e) {
    console.warn('[member-sessions] loadAll failed', e?.message || e);
    return [];
  }
}

/**
 * @param {string} sessionToken
 * @returns {Promise<{ loginId: string, exp: number } | null>}
 */
export async function loadMemberSession(sessionToken, pool = getRemoteConfigPool()) {
  const tok = String(sessionToken || '').trim();
  if (!tok.startsWith('ilkkun-') || !pool || !(await memberSessionsTableReady(pool))) return null;
  try {
    const { rows } = await pool.query(
      `SELECT login_id, expires_at
       FROM member_sessions
       WHERE session_token = $1 AND expires_at > now()
       LIMIT 1`,
      [tok],
    );
    if (!rows.length) return null;
    const loginId = String(rows[0].login_id || '').trim().toLowerCase();
    const exp = new Date(rows[0].expires_at).getTime();
    if (!loginId || !Number.isFinite(exp)) return null;
    return { loginId, exp };
  } catch (e) {
    console.warn('[member-sessions] load failed', e?.message || e);
    return null;
  }
}

/**
 * @param {string} sessionToken
 * @param {string} loginId
 * @param {number} expMs
 */
export async function saveMemberSession(sessionToken, loginId, expMs, pool = getRemoteConfigPool()) {
  const tok = String(sessionToken || '').trim();
  const lid = String(loginId || '').trim().toLowerCase();
  const exp = Number(expMs);
  if (!tok.startsWith('ilkkun-') || !lid || !Number.isFinite(exp) || exp <= Date.now()) return false;
  if (!pool || !(await memberSessionsTableReady(pool))) return false;
  try {
    const expiresAt = new Date(exp);
    const sessionData = { loginId: lid, exp };
    await pool.query(
      `INSERT INTO member_sessions (session_token, login_id, expires_at, session_data, updated_at)
       VALUES ($1, $2, $3, $4::jsonb, now())
       ON CONFLICT (session_token) DO UPDATE SET
         login_id = EXCLUDED.login_id,
         expires_at = EXCLUDED.expires_at,
         session_data = EXCLUDED.session_data,
         updated_at = now()`,
      [tok, lid, expiresAt, JSON.stringify(sessionData)],
    );
    return true;
  } catch (e) {
    console.warn('[member-sessions] save failed', e?.message || e);
    return false;
  }
}

/**
 * @param {string} sessionToken
 */
export async function removeMemberSession(sessionToken, pool = getRemoteConfigPool()) {
  const tok = String(sessionToken || '').trim();
  if (!tok || !pool || !(await memberSessionsTableReady(pool))) return false;
  try {
    await pool.query(`DELETE FROM member_sessions WHERE session_token = $1`, [tok]);
    return true;
  } catch (e) {
    console.warn('[member-sessions] remove failed', e?.message || e);
    return false;
  }
}

/**
 * @param {string} loginId
 */
export async function removeMemberSessionsByLoginId(loginId, pool = getRemoteConfigPool()) {
  const lid = String(loginId || '').trim().toLowerCase();
  if (!lid || !pool || !(await memberSessionsTableReady(pool))) return 0;
  try {
    const { rowCount } = await pool.query(`DELETE FROM member_sessions WHERE login_id = $1`, [lid]);
    return Number(rowCount) || 0;
  } catch (e) {
    console.warn('[member-sessions] removeByLogin failed', e?.message || e);
    return 0;
  }
}

/** 만료 행 정리 */
export async function purgeExpiredMemberSessions(pool = getRemoteConfigPool()) {
  if (!pool || !(await memberSessionsTableReady(pool))) return 0;
  try {
    const { rowCount } = await pool.query(`DELETE FROM member_sessions WHERE expires_at <= now()`);
    return Number(rowCount) || 0;
  } catch (e) {
    console.warn('[member-sessions] purgeExpired failed', e?.message || e);
    return 0;
  }
}
