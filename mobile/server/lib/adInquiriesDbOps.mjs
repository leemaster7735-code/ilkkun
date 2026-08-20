/**
 * 광고 문의 — PostgreSQL mobile_ad_inquiries 우선, 없으면 server/data/ad-inquiries.json
 * 마이그레이션: server/migrations/035_ad_inquiries_table.sql
 */

import fs from 'fs/promises';
import path from 'path';
import { getRemoteConfigPool, tableExists } from './dbUtils.mjs';

const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
const AD_INQUIRIES_FILE = path.join(DATA_DIR, 'ad-inquiries.json');

let adInquiriesTableReadyCache = null;
let adInquiriesTableReadyAt = 0;
const READY_TTL_MS = 60_000;

/**
 * @param {import('pg').Pool | null | undefined} pool
 */
export async function adInquiriesTableReady(pool = getRemoteConfigPool()) {
  const now = Date.now();
  if (adInquiriesTableReadyCache != null && now - adInquiriesTableReadyAt < READY_TTL_MS) {
    return adInquiriesTableReadyCache;
  }
  if (!pool) {
    adInquiriesTableReadyCache = false;
    adInquiriesTableReadyAt = now;
    return false;
  }
  try {
    adInquiriesTableReadyCache = await tableExists(pool, 'mobile_ad_inquiries');
  } catch {
    adInquiriesTableReadyCache = false;
  }
  adInquiriesTableReadyAt = now;
  return adInquiriesTableReadyCache;
}

export function clearAdInquiriesTableReadyCache() {
  adInquiriesTableReadyCache = null;
  adInquiriesTableReadyAt = 0;
}

function normalizeItem(raw) {
  const it = raw && typeof raw === 'object' ? raw : {};
  const id = String(it.id || '').trim();
  if (!id) return null;
  const replies = Array.isArray(it.replies) ? it.replies : [];
  return {
    id,
    bannerId: String(it.bannerId || ''),
    bannerTitle: String(it.bannerTitle || '').trim(),
    name: String(it.name || '').trim(),
    contact: String(it.contact || '').trim(),
    title: String(it.title || '').trim(),
    content: String(it.content || '').trim(),
    status: String(it.status || 'new').trim() || 'new',
    readByAdmin: it.readByAdmin === true,
    replies,
    createdAt: String(it.createdAt || new Date().toISOString()),
    updatedAt: String(it.updatedAt || it.createdAt || new Date().toISOString()),
  };
}

function parseIso(raw) {
  const s = String(raw || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}/.test(s)) return new Date();
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

async function readFromFile() {
  try {
    const raw = await fs.readFile(AD_INQUIRIES_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    const items = Array.isArray(parsed?.items) ? parsed.items : [];
    return items.map(normalizeItem).filter(Boolean);
  } catch {
    return [];
  }
}

async function writeToFile(items) {
  await fs.mkdir(path.dirname(AD_INQUIRIES_FILE), { recursive: true });
  await fs.writeFile(
    AD_INQUIRIES_FILE,
    JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), items }, null, 2),
    'utf8',
  );
}

async function readFromPostgres(pool) {
  const { rows } = await pool.query(
    `SELECT body FROM mobile_ad_inquiries ORDER BY created_at DESC, id DESC`,
  );
  const out = [];
  for (const row of rows) {
    const item = normalizeItem(row.body);
    if (item) out.push(item);
  }
  return out;
}

async function writeToPostgres(pool, items) {
  const arr = (Array.isArray(items) ? items : []).map(normalizeItem).filter(Boolean);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM mobile_ad_inquiries');
    for (const it of arr) {
      await client.query(
        `INSERT INTO mobile_ad_inquiries (
           id, banner_id, banner_title, name, contact, title, content,
           status_enum, read_by_admin, reply_count, body, created_at, updated_at
         ) VALUES (
           $1, $2, $3, $4, $5, $6, $7,
           $8, $9, $10, $11::jsonb, $12, $13
         )`,
        [
          it.id,
          it.bannerId || null,
          it.bannerTitle || null,
          it.name,
          it.contact,
          it.title,
          it.content,
          it.status,
          it.readByAdmin === true,
          Array.isArray(it.replies) ? it.replies.length : 0,
          JSON.stringify(it),
          parseIso(it.createdAt),
          parseIso(it.updatedAt),
        ],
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

/** 파일 → PG 1회 이관 (테이블 비어 있을 때만) */
export async function maybeImportAdInquiriesFromFile(pool = getRemoteConfigPool()) {
  if (!pool || !(await adInquiriesTableReady(pool))) return { imported: 0, skipped: true };
  try {
    const { rows } = await pool.query('SELECT COUNT(*)::int AS n FROM mobile_ad_inquiries');
    if ((rows[0]?.n || 0) > 0) return { imported: 0, skipped: true };
    const items = await readFromFile();
    if (!items.length) return { imported: 0, skipped: false };
    await writeToPostgres(pool, items);
    try {
      await fs.rename(AD_INQUIRIES_FILE, `${AD_INQUIRIES_FILE}.migrated`);
    } catch {
      /* ignore */
    }
    return { imported: items.length, skipped: false };
  } catch (e) {
    console.warn('[ad-inquiries] import from file failed', e?.message || e);
    return { imported: 0, skipped: false, error: String(e?.message || e) };
  }
}

export async function readAdInquiriesStore() {
  const pool = getRemoteConfigPool();
  if (pool && (await adInquiriesTableReady(pool))) {
    await maybeImportAdInquiriesFromFile(pool);
    return readFromPostgres(pool);
  }
  return readFromFile();
}

export async function writeAdInquiriesStore(items) {
  const pool = getRemoteConfigPool();
  if (pool && (await adInquiriesTableReady(pool))) {
    await writeToPostgres(pool, items);
    return;
  }
  await writeToFile(items);
}
