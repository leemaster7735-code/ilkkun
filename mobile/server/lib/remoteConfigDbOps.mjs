import fs from 'fs/promises';
import path from 'path';
import bcrypt from 'bcryptjs';
import {
  getRemoteConfigPool,
  buildDocIdFromDbParts,
  parseDocIdForRemoteDb,
  assertDbOnlyMode,
} from './dbUtils.mjs';
import {
  unwrapSensitiveEnvelopeIfNeeded,
  prepareSensitiveEnvelopeForStorage,
  ADMIN_ACCESS_PERMISSION_DOC_ID,
} from '../sensitiveConfigCrypto.mjs';

const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
const REMOTE_CONFIG_DOCS_FILE_LEGACY = path.join(DATA_DIR, 'remote-config-docs.json');
const REMOTE_CONFIG_DOCS_DIR = path.join(DATA_DIR, 'config', 'docs');

export async function loadAllRemoteConfigFromPostgres(map) {
  const pool = getRemoteConfigPool();
  if (!pool) return;
  const { rows: adminRows } = await pool.query('SELECT title_key, doc_key, body FROM admin_config_docs');
  for (const row of adminRows) {
    const id = buildDocIdFromDbParts('admin', row.title_key, row.doc_key);
    let env = row.body;
    if (typeof env === 'string') {
      try {
        env = JSON.parse(env);
      } catch {
        env = null;
      }
    }
    if (env && typeof env === 'object' && typeof env.id === 'string') {
      const unwrapped = unwrapSensitiveEnvelopeIfNeeded(id, env);
      if (unwrapped) map.set(id, unwrapped);
    }
  }
  const { rows: mobileRows } = await pool.query('SELECT title_key, doc_key, body FROM mobile_config_docs');
  for (const row of mobileRows) {
    const id = buildDocIdFromDbParts('mobile', row.title_key, row.doc_key);
    let env = row.body;
    if (typeof env === 'string') {
      try {
        env = JSON.parse(env);
      } catch {
        env = null;
      }
    }
    if (env && typeof env === 'object' && typeof env.id === 'string') map.set(id, env);
  }
}

export function remoteConfigShardPath(docId) {
  return path.join(REMOTE_CONFIG_DOCS_DIR, `${encodeURIComponent(docId)}.json`);
}

export async function listRemoteConfigShardNames() {
  await fs.mkdir(REMOTE_CONFIG_DOCS_DIR, { recursive: true });
  try {
    return (await fs.readdir(REMOTE_CONFIG_DOCS_DIR)).filter((n) => n.endsWith('.json') && !n.endsWith('.tmp'));
  } catch {
    return [];
  }
}

export async function loadRemoteConfigShardsIntoMap(map) {
  const names = await listRemoteConfigShardNames();
  for (const name of names) {
    try {
      const docId = decodeURIComponent(name.slice(0, -5));
      const raw = await fs.readFile(path.join(REMOTE_CONFIG_DOCS_DIR, name), 'utf8');
      const v = JSON.parse(raw);
      if (v && typeof v === 'object' && typeof v.id === 'string') map.set(docId, v);
    } catch (e) {
      console.error('[remote-config] shard read', name, e);
    }
  }
}

export function hashAccessPermissionRowsPasswords(env) {
  if (!env || env.id !== ADMIN_ACCESS_PERMISSION_DOC_ID || !env.data || typeof env.data !== 'object') return env;
  const rows = env.data.rows;
  if (!Array.isArray(rows)) return env;
  const nextRows = rows.map((row) => {
    if (!row || typeof row !== 'object') return row;
    const pw = row.loginPassword;
    if (typeof pw !== 'string' || pw.length === 0) return row;
    if (pw.startsWith('$2a$') || pw.startsWith('$2b$') || pw.startsWith('$2y$')) return row;
    return { ...row, loginPassword: bcrypt.hashSync(pw, 10) };
  });
  return { ...env, data: { ...env.data, rows: nextRows } };
}

/** @returns {Promise<object>} 메모리·API용 평문 envelope (비밀번호는 bcrypt 해시) */
export async function persistRemoteConfigDoc(docId, env) {
  assertDbOnlyMode('remote-config write');
  const p = parseDocIdForRemoteDb(docId);
  if (!p) throw new Error('[remote-config] invalid docId for PostgreSQL');
  const pool = getRemoteConfigPool();
  const table = p.realm === 'admin' ? 'admin_config_docs' : 'mobile_config_docs';
  let forMemory = JSON.parse(JSON.stringify(env));
  if (docId === ADMIN_ACCESS_PERMISSION_DOC_ID) {
    forMemory = hashAccessPermissionRowsPasswords(forMemory);
  }
  const forDb = prepareSensitiveEnvelopeForStorage(docId, forMemory);
  await pool.query(
    `INSERT INTO ${table} (title_key, doc_key, body, updated_at)
     VALUES ($1, $2, $3::jsonb, now())
     ON CONFLICT (title_key, doc_key) DO UPDATE SET body = EXCLUDED.body, updated_at = now()`,
    [p.titleKey, p.docKey, JSON.stringify(forDb)],
  );
  return forMemory;
}

export async function deleteRemoteConfigDocFile(docId) {
  assertDbOnlyMode('remote-config delete');
  const p = parseDocIdForRemoteDb(docId);
  if (!p) return;
  const pool = getRemoteConfigPool();
  const table = p.realm === 'admin' ? 'admin_config_docs' : 'mobile_config_docs';
  await pool.query(`DELETE FROM ${table} WHERE title_key = $1 AND doc_key = $2`, [p.titleKey, p.docKey]);
}

/** 구 `remote-config-docs.json` → 샤드 디렉터리로 옮긴 뒤 원본 이름 변경 */
export async function migrateLegacyRemoteConfigMonolith(map) {
  let raw;
  try {
    raw = await fs.readFile(REMOTE_CONFIG_DOCS_FILE_LEGACY, 'utf8');
  } catch (e) {
    if (e && e.code !== 'ENOENT') console.error('[remote-config] legacy read', e);
    return;
  }
  let o;
  try {
    o = JSON.parse(raw);
  } catch (e) {
    console.error('[remote-config] legacy JSON invalid', e);
    return;
  }
  if (!o || typeof o !== 'object') return;
  let count = 0;
  for (const [k, v] of Object.entries(o)) {
    if (v && typeof v === 'object' && typeof v.id === 'string') {
      const normalized = await persistRemoteConfigDoc(k, v);
      map.set(k, normalized);
      count += 1;
    }
  }
  try {
    const bak = `${REMOTE_CONFIG_DOCS_FILE_LEGACY}.migrated-${Date.now()}.bak`;
    await fs.rename(REMOTE_CONFIG_DOCS_FILE_LEGACY, bak);
    console.log(`[remote-config] migrated ${count} doc(s) to ${REMOTE_CONFIG_DOCS_DIR}; legacy → ${path.basename(bak)}`);
  } catch (e) {
    console.error('[remote-config] legacy rename', e);
  }
}
