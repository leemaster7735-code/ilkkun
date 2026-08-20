/**
 * 개인/기업 회원가입 → PC 관리자 검수 후 승인 시에만 로그인 가능
 * 파일: registration-pending.json, registration-accounts.json, member-notifications.json
 * DATABASE_URL 있으면 registration_docs 테이블(doc_key: pending|accounts|notifications)
 */
import crypto from 'crypto';
import fs from 'fs/promises';
import jwt from 'jsonwebtoken';
import path from 'path';
import { buildSignupRegionStats } from './signupRegionStats.mjs';
import { buildSignupMonthlyStats } from './signupMonthlyStats.mjs';
import {
  decryptProfilePiiFieldsInPlace,
  encryptProfilePiiFieldsInPlace,
  isPiiEncryptionActive,
} from './piiFieldCrypto.mjs';
import {
  loadAllActiveMemberSessions,
  loadMemberSession,
  memberSessionsTableReady,
  purgeExpiredMemberSessions,
  removeMemberSession,
  removeMemberSessionsByLoginId,
  saveMemberSession,
} from './lib/memberSessionsDbOps.mjs';

function makeSalt() {
  return crypto.randomBytes(16).toString('hex');
}

function hashPassword(password, salt) {
  return crypto.pbkdf2Sync(String(password), salt, 120000, 64, 'sha512').toString('hex');
}

function verifyPassword(password, salt, hash) {
  const h = hashPassword(password, salt);
  try {
    return crypto.timingSafeEqual(Buffer.from(h, 'hex'), Buffer.from(hash, 'hex'));
  } catch {
    return false;
  }
}

function normalizeLoginId(id) {
  return String(id || '').trim().toLowerCase();
}

/**클라이언트 `loginService` `safeNormalizePassword`와 동일 — 가입 시 해시·로그인 시 검증이 일치하도록 */
function normalizeLoginPassword(raw) {
  return String(raw ?? '')
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, '')
    .normalize('NFC')
    .trim();
}

function mapRoleToUserRole(roleStr) {
  const r = String(roleStr || '').toLowerCase();
  if (r === 'employer') return 'EMPLOYER';
  return 'WORKER';
}

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30일

export function createRegistrationApi({ DATA_DIR, getPostgresPool, sendSmsWithConfiguredProvider }) {
  const PENDING_FILE = path.join(DATA_DIR, 'registration-pending.json');
  const ACCOUNTS_FILE = path.join(DATA_DIR, 'registration-accounts.json');
  const MEMBER_NOTIFICATIONS_FILE = path.join(DATA_DIR, 'member-notifications.json');
  const MEMBER_SESSIONS_FILE = path.join(DATA_DIR, 'member-sessions.json');
  let _decryptedAccountsCache = { data: null, exp: 0 };
  let _readAccountsInFlight = null;
  /** Node 로그인( ilkkun-* 토큰 ) 세션 — PG member_sessions (재시작·배포 후에도 유지) */
  const sessionByToken = new Map();
  let sessionsPersistTimer = null;
  let lastSessionPgReloadAt = 0;
  const SESSION_PG_RELOAD_THROTTLE_MS = 1500;
  let sessionsPgMergeInFlight = null;

  /** 회원 가입 정보(특히 listingImage) 캐싱 (10분 TTL) - 백엔드 이벤트 루프 블로킹 완화용 */
  const memberJoinInfoCache = new Map();
  function clearMemberJoinInfoCache(lid) {
    _decryptedAccountsCache = { data: null, exp: 0 };
    if (!lid) {
      memberJoinInfoCache.clear();
    } else {
      memberJoinInfoCache.delete(normalizeLoginId(lid));
    }
  }

  function absorbSessionRow(tok, loginId, exp) {
    const token = String(tok || '').trim();
    const lid = normalizeLoginId(loginId);
    const expMs = Number(exp);
    if (!token.startsWith('ilkkun-') || !lid || !Number.isFinite(expMs) || expMs < Date.now()) return;
    sessionByToken.set(token, { loginId: lid, exp: expMs });
  }

  /** 구 JSON 파일 → Map (1회 마이그레이션 / PG 미준비 폴백) */
  async function loadMemberSessionsFromDiskFile() {
    try {
      const raw = await fs.readFile(MEMBER_SESSIONS_FILE, 'utf8');
      const bag = JSON.parse(raw);
      if (!bag || typeof bag !== 'object') return 0;
      let n = 0;
      for (const [tok, row] of Object.entries(bag)) {
        if (!row || typeof row !== 'object') continue;
        const before = sessionByToken.size;
        absorbSessionRow(tok, row.loginId, row.exp);
        if (sessionByToken.size > before) n += 1;
      }
      return n;
    } catch (e) {
      if (e && typeof e === 'object' && /** @type {any} */ (e).code !== 'ENOENT') {
        console.warn('[reg] load member sessions file failed', e?.message || e);
      }
      return 0;
    }
  }

  async function mergeMemberSessionsFromPg() {
    const pool = typeof getPostgresPool === 'function' ? getPostgresPool() : null;
    if (!pool || !(await memberSessionsTableReady(pool))) return 0;
    const rows = await loadAllActiveMemberSessions(pool);
    let added = 0;
    for (const r of rows) {
      if (!sessionByToken.has(r.token)) {
        absorbSessionRow(r.token, r.loginId, r.exp);
        added += 1;
      } else {
        absorbSessionRow(r.token, r.loginId, r.exp);
      }
    }
    return added;
  }

  async function loadMemberSessionsBootstrap() {
    const pool = typeof getPostgresPool === 'function' ? getPostgresPool() : null;
    const pgReady = pool ? await memberSessionsTableReady(pool) : false;
    if (pgReady) {
      await mergeMemberSessionsFromPg();
      const fromFile = await loadMemberSessionsFromDiskFile();
      if (fromFile > 0) {
        let imported = 0;
        for (const [tok, row] of sessionByToken.entries()) {
          const ok = await saveMemberSession(tok, row.loginId, row.exp, pool);
          if (ok) imported += 1;
        }
        console.info('[reg] imported member sessions file → PG:', imported);
        try {
          await fs.rename(MEMBER_SESSIONS_FILE, `${MEMBER_SESSIONS_FILE}.migrated`);
        } catch {
          /* ignore */
        }
      }
      void purgeExpiredMemberSessions(pool);
      if (sessionByToken.size > 0) {
        console.info('[reg] restored member sessions from PG:', sessionByToken.size);
      }
      return;
    }
    const n = await loadMemberSessionsFromDiskFile();
    if (n > 0) console.info('[reg] restored member sessions from file (PG unavailable):', sessionByToken.size);
  }

  function schedulePersistMemberSessions() {
    if (sessionsPersistTimer) clearTimeout(sessionsPersistTimer);
    sessionsPersistTimer = setTimeout(() => {
      sessionsPersistTimer = null;
      void flushMemberSessionsPersist();
    }, 250);
  }

  async function flushMemberSessionsPersist() {
    const pool = typeof getPostgresPool === 'function' ? getPostgresPool() : null;
    const pgReady = pool ? await memberSessionsTableReady(pool) : false;
    const now = Date.now();
    if (pgReady) {
      for (const [tok, row] of sessionByToken.entries()) {
        if (!row || row.exp < now) {
          sessionByToken.delete(tok);
          void removeMemberSession(tok, pool);
          continue;
        }
        await saveMemberSession(tok, row.loginId, row.exp, pool);
      }
      return;
    }
    /** PG 미준비 시에만 파일 폴백 */
    try {
      await fs.mkdir(DATA_DIR, { recursive: true });
      const bag = {};
      for (const [tok, row] of sessionByToken.entries()) {
        if (!row || row.exp < now) continue;
        bag[tok] = { loginId: row.loginId, exp: row.exp };
      }
      await fs.writeFile(MEMBER_SESSIONS_FILE, JSON.stringify(bag), 'utf8');
    } catch (e) {
      console.warn('[reg] persist member sessions file failed', e?.message || e);
    }
  }

  /**
   * 클러스터/다른 워커가 PG에 쓴 세션을 Map 에 병합.
   * (구: member-sessions.json 동기 재읽기)
   */
  function scheduleMergeMemberSessionsFromPg() {
    const now = Date.now();
    if (now - lastSessionPgReloadAt < SESSION_PG_RELOAD_THROTTLE_MS) return;
    lastSessionPgReloadAt = now;
    if (sessionsPgMergeInFlight) return;
    sessionsPgMergeInFlight = mergeMemberSessionsFromPg()
      .catch((e) => console.warn('[reg] PG session merge failed', e?.message || e))
      .finally(() => {
        sessionsPgMergeInFlight = null;
      });
  }

  /** ilkkun-* Bearer — 인메모리 miss 시 PG 병합 스케줄 + 단건 비동기 hydrate */
  function resolveMemberSessionRow(bearer) {
    const tok = String(bearer || '').trim();
    if (!tok.startsWith('ilkkun-')) return null;
    let row = sessionByToken.get(tok);
    if (!row) {
      scheduleMergeMemberSessionsFromPg();
      const pool = typeof getPostgresPool === 'function' ? getPostgresPool() : null;
      if (pool) {
        void loadMemberSession(tok, pool).then((fromPg) => {
          if (fromPg) absorbSessionRow(tok, fromPg.loginId, fromPg.exp);
        });
      }
      row = sessionByToken.get(tok);
    }
    if (!row || row.exp < Date.now()) {
      if (row) deleteMemberSession(tok);
      return null;
    }
    return row;
  }

  function setMemberSession(token, loginId, expMs) {
    const lid = normalizeLoginId(loginId);
    sessionByToken.set(token, { loginId: lid, exp: expMs });
    const pool = typeof getPostgresPool === 'function' ? getPostgresPool() : null;
    if (pool) void saveMemberSession(token, lid, expMs, pool);
    schedulePersistMemberSessions();
  }

  function deleteMemberSession(token) {
    const existed = sessionByToken.delete(token);
    const pool = typeof getPostgresPool === 'function' ? getPostgresPool() : null;
    if (pool) void removeMemberSession(token, pool);
    if (existed) schedulePersistMemberSessions();
  }

  /** 특정 loginId 세션 전부 제거 (비번변경·탈퇴) */
  function clearMemberSessionsForLoginIds(...loginIds) {
    const set = new Set(loginIds.map((x) => normalizeLoginId(x)).filter(Boolean));
    if (!set.size) return;
    for (const [tok, sess] of sessionByToken.entries()) {
      if (set.has(normalizeLoginId(sess?.loginId))) sessionByToken.delete(tok);
    }
    const pool = typeof getPostgresPool === 'function' ? getPostgresPool() : null;
    if (pool) {
      for (const lid of set) void removeMemberSessionsByLoginId(lid, pool);
    }
    schedulePersistMemberSessions();
  }

  const memberSessionsReady = loadMemberSessionsBootstrap();

  let piiModeLogged = false;
  function logPiiModeOnce() {
    if (piiModeLogged) return;
    piiModeLogged = true;
    if (isPiiEncryptionActive()) {
      console.info('[pii] At-rest encryption on (AES-256-GCM: phone / RRN in registration stores).');
    } else {
      console.info('[pii] ILKKUN_PII_ENCRYPTION_KEY unset — phone/RRN at rest are plaintext; set key for production.');
    }
  }

  /** SMS 본인인증(find_id / find_pw) 직후 발급, 계정 조회·비밀번호 재설정에 사용 */
  const ACCOUNT_RECOVERY_TTL_MS = 15 * 60 * 1000;
  const accountRecoveryByToken = new Map();

  function pruneAccountRecoveryTokens() {
    const now = Date.now();
    for (const [t, v] of accountRecoveryByToken.entries()) {
      if (!v || v.exp < now) accountRecoveryByToken.delete(t);
    }
  }

  function issueAccountRecoverySmsToken(phoneRaw, purposeRaw) {
    pruneAccountRecoveryTokens();
    const purpose = String(purposeRaw || '')
      .trim()
      .toLowerCase()
      .replace(/-/g, '_');
    if (purpose !== 'find_id' && purpose !== 'find_pw') return null;
    const phone = normalizePhoneDigits(phoneRaw);
    if (phone.length < 10) return null;
    const token = crypto.randomBytes(24).toString('hex');
    accountRecoveryByToken.set(token, { phone, purpose, exp: Date.now() + ACCOUNT_RECOVERY_TTL_MS });
    return token;
  }

  function getAccountRecoveryRow(token) {
    pruneAccountRecoveryTokens();
    const t = String(token || '').trim();
    if (!t) return null;
    const row = accountRecoveryByToken.get(t);
    if (!row || row.exp < Date.now()) return null;
    return row;
  }

  function invalidateAccountRecoveryToken(token) {
    accountRecoveryByToken.delete(String(token || '').trim());
  }

  function normalizeDisplayName(s) {
    return String(s || '')
      .trim()
      .replace(/\s+/g, ' ');
  }

  /** SMS로 검증된 휴대폰 + 실명 + 주민번호 일치하는 승인 계정 1건 조회 */
  async function findApprovedAccountByVerifiedIdentity(phoneDigits, name, rrnFront, rrnBack) {
    const accounts = await readAccounts();
    const probe = {
      name: String(name || '').trim(),
      phone: phoneDigits,
      registrationNumberFront: rrnFront,
      registrationNumberBack: rrnBack,
    };
    const probeRrn = rrnKeyFull(probe);
    if (!probeRrn) return { error: '주민등록번호를 확인해 주세요.' };
    const probePhones = new Set(phonesFromProfile(probe));
    const probeName = normalizeDisplayName(name);
    if (!probeName) return { error: '이름을 확인해 주세요.' };

    const matches = [];
    for (const [loginId, acc] of Object.entries(accounts)) {
      const op = acc.profile && typeof acc.profile === 'object' ? acc.profile : {};
      const st = String(op.status || '').trim();
      if (st === 'Withdrawn') continue;

      const accName = normalizeDisplayName(op.name || acc.name || '');
      if (accName !== probeName) continue;
      if (rrnKeyFull(op) !== probeRrn) continue;

      const accPhones = new Set(phonesFromProfile(op));
      let phoneOk = false;
      for (const ph of probePhones) {
        if (ph && accPhones.has(ph)) {
          phoneOk = true;
          break;
        }
      }
      if (!phoneOk) continue;
      matches.push(normalizeLoginId(loginId));
    }
    if (matches.length === 0) return { loginId: null };
    if (matches.length > 1) {
      return { error: '동일 정보로 여러 계정이 확인되었습니다. 고객센터로 문의해 주세요.' };
    }
    return { loginId: matches[0] };
  }

  /** POST /api/registrations/recovery/lookup */
  async function postAccountRecoveryLookup(req, res) {
    try {
      const recoveryToken = String(req.body?.recoveryToken || '').trim();
      const mode = String(req.body?.mode || '').trim();
      const name = String(req.body?.name || '').trim();
      const registrationNumberFront = String(req.body?.registrationNumberFront || '')
        .replace(/\D/g, '')
        .slice(0, 6);
      const registrationNumberBack = String(req.body?.registrationNumberBack || '').replace(/\D/g, '');

      if (!recoveryToken) {
        return res.status(400).json({ message: '인증 정보가 없습니다. 휴대폰 인증을 다시 진행해 주세요.' });
      }
      if (mode !== 'find_id' && mode !== 'find_pw') {
        return res.status(400).json({ message: '요청 유형을 확인해 주세요.' });
      }

      const row = getAccountRecoveryRow(recoveryToken);
      if (!row) {
        return res.status(401).json({ message: '휴대폰 인증이 만료되었습니다. 다시 인증해 주세요.' });
      }
      if (row.purpose !== mode) {
        return res.status(400).json({ message: '인증한 탭과 요청이 일치하지 않습니다. 처음부터 다시 진행해 주세요.' });
      }

      const hit = await findApprovedAccountByVerifiedIdentity(
        row.phone,
        name,
        registrationNumberFront,
        registrationNumberBack,
      );
      if (hit.error) return res.status(400).json({ message: hit.error });
      if (!hit.loginId) {
        return res.status(404).json({ code: 'NO_ACCOUNT', message: '아이디가 존재하지 않습니다' });
      }
      return res.json({ ok: true, loginId: hit.loginId });
    } catch (e) {
      console.error('[reg] postAccountRecoveryLookup', e);
      return res.status(500).json({ message: '처리 중 오류가 발생했습니다.' });
    }
  }

  /** POST /api/registrations/recovery/password — 본인 확인된 계정 비밀번호 변경 */
  async function postAccountRecoveryPassword(req, res) {
    try {
      const recoveryToken = String(req.body?.recoveryToken || '').trim();
      const newPassword = String(req.body?.newPassword || '');
      const name = String(req.body?.name || '').trim();
      const registrationNumberFront = String(req.body?.registrationNumberFront || '')
        .replace(/\D/g, '')
        .slice(0, 6);
      const registrationNumberBack = String(req.body?.registrationNumberBack || '').replace(/\D/g, '');

      if (!recoveryToken) {
        return res.status(400).json({ message: '인증 정보가 없습니다. 휴대폰 인증을 다시 진행해 주세요.' });
      }

      const row = getAccountRecoveryRow(recoveryToken);
      if (!row) {
        return res.status(401).json({ message: '휴대폰 인증이 만료되었습니다. 다시 인증해 주세요.' });
      }
      if (row.purpose !== 'find_id' && row.purpose !== 'find_pw') {
        return res.status(400).json({ message: '유효하지 않은 인증입니다.' });
      }

      const hit = await findApprovedAccountByVerifiedIdentity(
        row.phone,
        name,
        registrationNumberFront,
        registrationNumberBack,
      );
      if (hit.error) return res.status(400).json({ message: hit.error });
      if (!hit.loginId) {
        return res.status(404).json({ message: '아이디가 존재하지 않습니다' });
      }

      const hasSpecial = /[!@#$%^&*(),.?":{}|<>]/.test(newPassword);
      if (newPassword.length < 8 || !hasSpecial) {
        return res.status(400).json({ message: '비밀번호는 특수문자를 포함해 8자 이상이어야 합니다.' });
      }

      const loginId = normalizeLoginId(hit.loginId);
      const accounts = await readAccounts();
      const acc = accounts[loginId];
      if (!acc) {
        return res.status(404).json({ message: '회원 정보를 찾을 수 없습니다.' });
      }

      const salt = makeSalt();
      const passwordHash = hashPassword(newPassword, salt);
      accounts[loginId] = {
        ...acc,
        salt,
        passwordHash,
      };
      await writeAccounts(accounts);
      invalidateAccountRecoveryToken(recoveryToken);

      clearMemberSessionsForLoginIds(loginId);

      return res.json({ ok: true, loginId });
    } catch (e) {
      console.error('[reg] postAccountRecoveryPassword', e);
      return res.status(500).json({ message: '비밀번호 변경 중 오류가 발생했습니다.' });
    }
  }

  function pgPool() {
    return typeof getPostgresPool === 'function' ? getPostgresPool() : null;
  }

  function requirePgPool(scope) {
    const pool = pgPool();
    if (!pool) {
      throw new Error(`[db-only] ${scope}: ILKKUN_DATABASE_URL 또는 DATABASE_URL 이 필요합니다.`);
    }
    return pool;
  }

  async function readRegistrationDocBody(docKey) {
    const pool = requirePgPool(`registration doc read (${docKey})`);
    try {
      const { rows } = await pool.query('SELECT body FROM registration_docs WHERE doc_key = $1', [docKey]);
      if (!rows[0]) return undefined;
      let b = rows[0].body;
      if (typeof b === 'string') {
        try {
          b = JSON.parse(b);
        } catch {
          return undefined;
        }
      }
      return b;
    } catch (e) {
      console.error('[reg] postgres read', docKey, e);
      return undefined;
    }
  }

  async function writeRegistrationDocBody(docKey, bodyJson) {
    const pool = requirePgPool(`registration doc write (${docKey})`);
    await pool.query(
      `INSERT INTO registration_docs (doc_key, body, updated_at)
       VALUES ($1, $2::jsonb, now())
       ON CONFLICT (doc_key) DO UPDATE SET body = EXCLUDED.body, updated_at = now()`,
      [docKey, JSON.stringify(bodyJson)],
    );
  }

  async function readNotificationsStore() {
    try {
      const b = await readRegistrationDocBody('notifications');
      if (b != null && typeof b === 'object' && b.byLoginId && typeof b.byLoginId === 'object') {
        return b.byLoginId;
      }
      return {};
    } catch (e) {
      console.error('[reg] read notifications pg', e);
      return {};
    }
  }

  async function writeNotificationsStore(byLoginId) {
    return writeRegistrationDocBody('notifications', { version: 1, byLoginId });
  }

  /** 승인/반려 시 신청자(loginId) 앱 알림 목록에 추가 */
  async function appendMemberNotification(loginId, item) {
    const key = normalizeLoginId(loginId);
    if (!key) return;
    const byUser = await readNotificationsStore();
    const list = Array.isArray(byUser[key]) ? byUser[key] : [];
    list.unshift(item);
    byUser[key] = list.slice(0, 200);
    await writeNotificationsStore(byUser);
  }

  function mapProfileToApprovedUser(loginId, acc) {
    const p = acc.profile && typeof acc.profile === 'object' ? { ...acc.profile } : {};
    p.id = loginId;
    p.status = String(p.status || acc.status || 'Active');
    p.name = p.name || acc.name || loginId;
    p.role = p.role || (acc.role === 'EMPLOYER' ? 'Employer' : 'Worker');
    p.phone = p.phone || '—';
    p.address = p.address || '—';
    p.date = acc.approvedAt || p.date || new Date().toISOString();
    p.color = p.role === 'Employer' ? 'purple' : 'blue';
    if (acc.role === 'EMPLOYER' && p.business?.name && !p.tradeName) p.tradeName = p.business.name;
    return p;
  }

  async function readPending() {
    logPiiModeOnce();
    try {
      const b = await readRegistrationDocBody('pending');
      const list = Array.isArray(b) ? b : [];
      for (const row of list) {
        if (row && row.profile && typeof row.profile === 'object') {
          decryptProfilePiiFieldsInPlace(row.profile);
        }
      }
      return list;
    } catch (e) {
      console.error('[reg] read pending pg', e);
      return [];
    }
  }

  async function writePending(list) {
    const arr = Array.isArray(list) ? JSON.parse(JSON.stringify(list)) : [];
    for (const row of arr) {
      if (row && row.profile && typeof row.profile === 'object') {
        encryptProfilePiiFieldsInPlace(row.profile);
      }
    }
    return writeRegistrationDocBody('pending', arr);
  }

  async function readAccounts() {
    if (_decryptedAccountsCache.exp > Date.now()) {
      return _decryptedAccountsCache.data;
    }
    if (_readAccountsInFlight) {
      return _readAccountsInFlight;
    }
    const promise = (async () => {
      logPiiModeOnce();
      try {
        const b = await readRegistrationDocBody('accounts');
        let users = {};
        if (b && typeof b === 'object' && b.users && typeof b.users === 'object') users = b.users;
        const userList = Object.values(users);
        const chunkSize = 100;
        for (let i = 0; i < userList.length; i += chunkSize) {
          const chunk = userList.slice(i, i + chunkSize);
          for (const acc of chunk) {
            if (acc && typeof acc === 'object' && acc.profile && typeof acc.profile === 'object') {
              decryptProfilePiiFieldsInPlace(acc.profile);
            }
          }
          if (i + chunkSize < userList.length) {
            await new Promise((resolve) => setImmediate(resolve));
          }
        }
        _decryptedAccountsCache = { data: users, exp: Date.now() + 10 * 60 * 1000 };
        return users;
      } catch (e) {
        console.error('[reg] read accounts pg', e);
        return {};
      } finally {
        _readAccountsInFlight = null;
      }
    })();
    _readAccountsInFlight = promise;
    return promise;
  }

  async function writeAccounts(users) {
    clearMemberJoinInfoCache();
    const bag = users && typeof users === 'object' ? JSON.parse(JSON.stringify(users)) : {};
    for (const acc of Object.values(bag)) {
      if (acc && typeof acc === 'object' && acc.profile && typeof acc.profile === 'object') {
        encryptProfilePiiFieldsInPlace(acc.profile);
      }
    }
    return writeRegistrationDocBody('accounts', { users: bag });
  }

  /** registration_docs.accounts 의 키 대소문자 불일치 대비 */
  function resolveAccountRow(accounts, loginIdRaw) {
    const lid = normalizeLoginId(String(loginIdRaw || '').trim());
    if (!lid) return { canonId: '', acc: null };
    const bag = accounts && typeof accounts === 'object' ? accounts : {};
    if (bag[lid]) return { canonId: lid, acc: bag[lid] };
    for (const [k, v] of Object.entries(bag)) {
      if (normalizeLoginId(k) === lid) return { canonId: normalizeLoginId(k), acc: v };
    }
    return { canonId: lid, acc: null };
  }

  /** 생년월일(YYYY-MM-DD) 기준 만 나이 — 전체회원관리·모바일 표시 공통 */
  function ageFromBirthYmd(ymd) {
    const m = String(ymd || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return undefined;
    const y = Number(m[1]);
    const mo = Number(m[2]) - 1;
    const d = Number(m[3]);
    if (!Number.isFinite(y) || !Number.isFinite(mo) || !Number.isFinite(d)) return undefined;
    const birth = new Date(y, mo, d);
    if (Number.isNaN(birth.getTime())) return undefined;
    const today = new Date();
    let age = today.getFullYear() - birth.getFullYear();
    const md = today.getMonth() - birth.getMonth();
    if (md < 0 || (md === 0 && today.getDate() < birth.getDate())) age--;
    if (age < 0 || age > 130) return undefined;
    return age;
  }

  /**
   * 모바일 등록 모달·내정보용 — PC 관리자 전체회원관리(`mapProfileToApprovedUser`)와 동일 accounts 소스.
   * 자격증명만 제거하고, 내정보에 필요한 PII·이메일·주민·직종 등을 포함합니다.
   */
  function buildMobileMeFromAccount(loginId, acc) {
    if (!acc) return null;
    const p = mapProfileToApprovedUser(loginId, acc);
    delete p.accountPassword;
    delete p.passwordHash;
    delete p.salt;

    const empTrade =
      acc.role === 'EMPLOYER'
        ? String(p.tradeName || p.business?.name || p.businessName || p.storeName || '').trim()
        : '';
    if (empTrade) p.tradeName = empTrade;
    if (!p.businessName && p.business?.name) p.businessName = p.business.name;

    const memberNo = String(p.memberNo || p.member_no || '').trim();
    if (memberNo) p.memberNo = memberNo;

    const storePhone = String(p.storePhone || p.business?.phone || '').trim();
    if (storePhone) p.storePhone = storePhone;

    const phone = String(p.phone || p.phoneNumber || p.mobile || '').trim();
    if (phone && phone !== '—') p.phone = phone;

    const avgRatingRaw = p.averageRating ?? p.avgRating ?? p.ratingAvg ?? p.rating ?? p.reviewAverage;
    const avgRating =
      avgRatingRaw != null && avgRatingRaw !== '' && Number.isFinite(Number.parseFloat(String(avgRatingRaw)))
        ? Number.parseFloat(String(avgRatingRaw))
        : undefined;
    if (avgRating != null) {
      p.averageRating = avgRating;
      p.rating = avgRating;
    }

    const baseImages =
      p.images && typeof p.images === 'object' && !Array.isArray(p.images) ? { ...p.images } : {};
    const proofCandidates = [
      baseImages.profile,
      baseImages.idPhoto,
      baseImages.certificate,
      baseImages.proofPhoto,
      p.profileImageUrl,
      p.profilePhotoUrl,
      p.profilePhoto,
      p.photoUrl,
      p.idPhoto,
      p.proofPhoto,
      p.certificatePhoto,
      p.certificate,
      p.image,
    ].filter((x) => x != null && String(x).trim());
    const proofUrl = proofCandidates.find(Boolean);
    if (proofUrl && !baseImages.profile) baseImages.profile = String(proofUrl).trim();
    if (Object.keys(baseImages).length) p.images = baseImages;
    if (proofUrl || baseImages.profile) {
      p.image = String(baseImages.profile || proofUrl).trim();
    }

    let resolvedAge;
    if (p.age != null && String(p.age).trim() !== '') {
      const raw = p.age;
      resolvedAge = typeof raw === 'number' ? raw : Number.parseInt(String(raw).trim(), 10);
      if (!Number.isFinite(resolvedAge)) resolvedAge = undefined;
    }
    const birthLine =
      String(p.birthDate || p.birthday || p.dateOfBirth || '').trim() || birthYmdFromProfile(p);
    const fromBirth = ageFromBirthYmd(birthLine);
    if (resolvedAge != null) p.age = String(resolvedAge);
    else if (fromBirth != null) p.age = String(fromBirth);

    const rrnFront = String(p.registrationNumberFront || '').replace(/\D/g, '').slice(0, 6);
    const rrnBack0 = String(p.registrationNumberBack || '').replace(/\D/g, '').charAt(0);
    if (rrnFront) p.registrationNumberFront = rrnFront;
    if (rrnBack0) p.registrationNumberBack = rrnBack0;

    if (
      (!p.emailLocal || !String(p.emailLocal).trim()) &&
      typeof p.email === 'string' &&
      p.email.includes('@')
    ) {
      const at = p.email.indexOf('@');
      p.emailLocal = p.email.slice(0, at);
      p.emailDomain = p.email.slice(at + 1);
    }

    if (p.address && (!p.addressMain || !String(p.addressMain).trim())) {
      p.addressMain = p.address;
    }
    if (
      p.business?.address &&
      (!p.businessAddressMain || !String(p.businessAddressMain).trim())
    ) {
      p.businessAddressMain = p.business.address;
    }

    /** 세션·레거시 호출부 호환(WORKER/EMPLOYER) + 내정보 MemberProfile(Worker/Employer) */
    p.role = acc.role === 'EMPLOYER' ? 'Employer' : 'Worker';
    p.accountType = acc.role === 'EMPLOYER' ? 'EMPLOYER' : 'WORKER';

    return p;
  }

  /** JWT/Spring 최소 응답 위에 승인 회원 문서(관리자 전체회원 소스) 덮어쓰기 */
  function mergeRegistrationIntoMe(base, reg) {
    if (!base || typeof base !== 'object') return base;
    if (!reg || typeof reg !== 'object') return base;
    const out = { ...base };
    const prefer = (k) => {
      const v = reg[k];
      if (v === undefined || v === null) return;
      if (typeof v === 'string' && !String(v).trim()) return;
      if (typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 0) return;
      out[k] = v;
    };
    for (const k of [
      'phone',
      'address',
      'addressMain',
      'detailAddress',
      'businessAddressMain',
      'businessDetailAddress',
      'introduction',
      'memberNo',
      'tradeName',
      'storeName',
      'businessName',
      'business',
      'images',
      'storePhone',
      'age',
      'averageRating',
      'rating',
      'image',
      'registrationNumberFront',
      'registrationNumberBack',
      'emailLocal',
      'emailDomain',
      'email',
      'jobCategory',
      'isForeigner',
      'phoneCarrier',
      'geo',
      'accountType',
    ]) {
      prefer(k);
    }
    if (reg.name && String(reg.name).trim()) out.name = reg.name;
    if (reg.role) out.role = reg.role;
    if (reg.id && String(reg.id).trim()) out.id = reg.id;
    return out;
  }

  async function enrichUsersMePayload(meLike) {
    try {
      if (!meLike || typeof meLike !== 'object') return meLike;
      const loginIdRaw = meLike.id ?? meLike.loginId ?? meLike.username ?? meLike.userId;
      const accounts = await readAccounts();
      const { canonId, acc } = resolveAccountRow(accounts, loginIdRaw);
      if (!acc || !canonId) return meLike;
      const reg = buildMobileMeFromAccount(canonId, acc);
      if (!reg) return meLike;
      return mergeRegistrationIntoMe(meLike, reg);
    } catch (e) {
      console.error('[reg] enrichUsersMePayload', e);
      return meLike;
    }
  }

  function stripPasswordFromProfile(profile) {
    if (!profile || typeof profile !== 'object') return profile;
    const { accountPassword: _a, ...rest } = profile;
    return rest;
  }

  function normalizePhoneDigits(s) {
    const d = String(s || '').replace(/\D/g, '');
    if (!d) return '';
    if (d.length >= 10 && d.startsWith('82')) return `0${d.slice(2)}`;
    if (d.length === 10 && d.startsWith('10')) return `0${d}`;
    return d;
  }

  function pickApprovalNotifyPhone(profile) {
    const p = profile && typeof profile === 'object' ? profile : {};
    const direct = normalizePhoneDigits(p?.phone);
    if (direct.length >= 10) return direct;
    const biz = normalizePhoneDigits(p?.business?.phone);
    if (biz.length >= 10) return biz;
    return '';
  }

  /**
   * 테스트 전용: 성명+주민번호+휴대폰이 모두 일치할 때만 중복 가입 허용.
   * 그 외 신원은 휴대폰·주민번호·생년월일 중복 가입 불가.
   */
  const DUP_REG_TEST_NAME = '이삼범';
  const DUP_REG_TEST_PHONE = '01077356899';
  const DUP_REG_TEST_RRN = '701017|1';

  /** 주민등록번호 앞·뒤(외국인은 뒷자리 길이 허용) 기준 중복 키 */
  function rrnKeyFull(p) {
    const f = String(p?.registrationNumberFront || '').replace(/\D/g, '').slice(0, 6);
    const b = String(p?.registrationNumberBack || '').replace(/\D/g, '');
    if (f.length !== 6 || !b) return '';
    return `${f}|${b}`;
  }

  /** 가입 화면과 동일 — 앞 6자리 + 뒷자리 첫 숫자 */
  function rrnKeyFrontAndFirstBack(p) {
    const f = String(p?.registrationNumberFront || '').replace(/\D/g, '').slice(0, 6);
    const b0 = String(p?.registrationNumberBack || '').replace(/\D/g, '').charAt(0);
    if (f.length !== 6 || !b0) return '';
    return `${f}|${b0}`;
  }

  function isDuplicateRegTestIdentity(profile) {
    const p = profile && typeof profile === 'object' ? profile : {};
    const name = String(p.name || '').trim();
    const phone = normalizePhoneDigits(p.phone);
    const rrn = rrnKeyFrontAndFirstBack(p);
    return name === DUP_REG_TEST_NAME && phone === DUP_REG_TEST_PHONE && rrn === DUP_REG_TEST_RRN;
  }

  function birthYmdFromProfile(p) {
    const f = String(p?.registrationNumberFront || '').replace(/\D/g, '').slice(0, 6);
    const b0 = String(p?.registrationNumberBack || '').replace(/\D/g, '').charAt(0);
    if (f.length !== 6 || !b0) return '';
    const yy = parseInt(f.slice(0, 2), 10);
    const mm = f.slice(2, 4);
    const dd = f.slice(4, 6);
    let century = 1900;
    if (['3', '4', '7', '8'].includes(b0)) century = 2000;
    else if (['0', '9'].includes(b0)) century = 1800;
    const yyyy = century + yy;
    return `${yyyy}-${mm}-${dd}`;
  }

  function phonesFromProfile(p) {
    const out = new Set();
    const n1 = normalizePhoneDigits(p?.phone);
    if (n1.length >= 10) out.add(n1);
    const n2 = normalizePhoneDigits(p?.business?.phone);
    if (n2.length >= 9) out.add(n2);
    return [...out];
  }

  /**
   * 다른 승인 계정·검수 대기 신청과 아이디/휴대폰/주민번호/생년월일 중복 여부
   * @param ignorePendingIndex 재제출 시 기존 rejected 행은 비교에서 제외
   */
  function findRegistrationDuplicates(newProfile, loginId, accounts, pending, ignorePendingIndex) {
    const lid = normalizeLoginId(loginId);
    /** 테스트 신원(이삼범·701017-1·010-7735-6899)만 중복 가입 허용 — 그 외는 전부 차단 */
    if (isDuplicateRegTestIdentity(newProfile)) {
      return null;
    }
    const newPhones = phonesFromProfile(newProfile);
    const newRrn = rrnKeyFull(newProfile);
    const newBirth = birthYmdFromProfile(newProfile);

    function conflictWith(otherProfile) {
      const op = otherProfile && typeof otherProfile === 'object' ? otherProfile : {};
      const oldPhones = phonesFromProfile(op);
      for (const np of newPhones) {
        for (const opn of oldPhones) {
          if (np && opn && np === opn) {
            return { code: 'DUPLICATE_PHONE', message: '이미 가입된 휴대폰 번호입니다.' };
          }
        }
      }
      const oldRrn = rrnKeyFull(op);
      if (newRrn && oldRrn && newRrn === oldRrn) {
        return { code: 'DUPLICATE_RRN', message: '이미 가입된 주민등록번호 정보입니다.' };
      }
      const ob = birthYmdFromProfile(op);
      if (newBirth && ob && newBirth === ob) {
        return { code: 'DUPLICATE_BIRTH', message: '이미 가입된 생년월일입니다.' };
      }
      return null;
    }

    for (const [accLogin, acc] of Object.entries(accounts)) {
      if (normalizeLoginId(accLogin) === lid) continue;
      const op = acc.profile && typeof acc.profile === 'object' ? acc.profile : {};
      const hit = conflictWith(op);
      if (hit) return hit;
    }

    for (let i = 0; i < pending.length; i++) {
      if (ignorePendingIndex === i) continue;
      const row = pending[i];
      if (!row || !row.profile) continue;
      if (normalizeLoginId(row.loginId) === lid) continue;
      const hit = conflictWith(row.profile);
      if (hit) return hit;
    }
    return null;
  }

  /**
   * POST /api/registrations
   * body: { profile: MemberProfile }
   */
  async function postRegistration(req, res) {
    try {
      const profile = req.body?.profile;
      if (!profile || typeof profile !== 'object') {
        return res.status(400).json({ message: 'profile 객체가 필요합니다.' });
      }
      const loginId = normalizeLoginId(profile.id);
      const password = normalizeLoginPassword(profile.accountPassword);
      if (!loginId || !password) {
        return res.status(400).json({ message: '아이디와 비밀번호를 확인해 주세요.' });
      }

      const accounts = await readAccounts();
      if (accounts[loginId]) {
        return res.status(409).json({ message: '이미 가입이 완료된 아이디입니다. 로그인해 주세요.', code: 'DUPLICATE_ID' });
      }

      const pending = await readPending();
      const existingIdx = pending.findIndex((p) => normalizeLoginId(p.loginId) === loginId);

      const salt = makeSalt();
      const passwordHash = hashPassword(password, salt);
      const requestId = crypto.randomUUID();
      const profileSafe = stripPasswordFromProfile({ ...profile, id: loginId, status: 'Pending' });

      if (existingIdx >= 0) {
        const ex = pending[existingIdx];
        if (ex.status === 'pending_review') {
          return res.status(409).json({ message: '이미 검수 중인 아이디입니다. 승인 결과를 기다려 주세요.' });
        }
      }

      const ignorePending = existingIdx >= 0 && pending[existingIdx]?.status === 'rejected' ? existingIdx : -1;
      const dup = findRegistrationDuplicates(profileSafe, loginId, accounts, pending, ignorePending);
      if (dup) {
        return res.status(409).json({ message: dup.message, code: dup.code });
      }

      if (existingIdx >= 0) {
        const ex = pending[existingIdx];
        if (ex.status === 'rejected') {
          pending[existingIdx] = {
            ...ex,
            requestId: ex.requestId || requestId,
            loginId,
            salt,
            passwordHash,
            submittedAt: new Date().toISOString(),
            status: 'pending_review',
            rejectReason: null,
            profile: profileSafe,
          };
          await writePending(pending);
          return res.json({
            ok: true,
            message: '서류가 재제출되었습니다. 검수 후 승인 시 로그인할 수 있습니다.',
            resubmitted: true,
          });
        }
      }

      pending.push({
        requestId,
        loginId,
        salt,
        passwordHash,
        submittedAt: new Date().toISOString(),
        status: 'pending_review',
        rejectReason: null,
        profile: profileSafe,
      });
      await writePending(pending);
      return res.json({
        ok: true,
        message: '가입 신청이 접수되었습니다. 관리자 검수 후 승인 시 로그인할 수 있습니다.',
      });
    } catch (e) {
      console.error(e);
      return res.status(500).json({ message: '가입 신청 처리 중 오류가 발생했습니다.' });
    }
  }

  /** GET /api/admin/registrations — 검수 대기·거절 목록 (운영 시 인증 필수) */
  async function getAdminRegistrations(_req, res) {
    try {
      const pending = await readPending();
      const list = pending.map((p) => ({
        requestId: p.requestId,
        loginId: p.loginId,
        submittedAt: p.submittedAt,
        status: p.status,
        rejectReason: p.rejectReason || null,
        profile: p.profile,
      }));
      res.json({ items: list });
    } catch (e) {
      console.error(e);
      res.status(500).json({ message: '목록을 불러오지 못했습니다.' });
    }
  }

  /**
   * 승인 시 자동 발번. 형식 — 개인 `IL-XXXXXXXX`(8자리), 기업 `UN-XXXXXXXXXX`(10자리).
   * 같은 prefix 의 기존 시퀀스를 스캔해 `max + 1` 로 부여 → 클라이언트 `memberNoFromIndex` 와 충돌하지 않게 1부터 단조 증가.
   */
  function nextMemberNoForRole(accounts, role) {
    const isEmployer = String(role || '').toUpperCase() === 'EMPLOYER';
    const prefix = isEmployer ? 'UN-' : 'IL-';
    const padLen = isEmployer ? 10 : 8;
    let maxSeq = 0;
    for (const acc of Object.values(accounts || {})) {
      const raw = String(acc?.profile?.memberNo || acc?.profile?.member_no || '').trim();
      if (!raw.startsWith(prefix)) continue;
      const digits = raw.slice(prefix.length).replace(/[^0-9]/g, '');
      if (!digits) continue;
      const n = Number.parseInt(digits, 10);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
    const next = maxSeq + 1;
    return `${prefix}${String(next).padStart(padLen, '0')}`;
  }

  /** POST /api/admin/registrations/:requestId/approve */
  async function postApprove(req, res) {
    try {
      const requestId = String(req.params.requestId || '').trim();
      const pending = await readPending();
      const idx = pending.findIndex((p) => p.requestId === requestId && p.status === 'pending_review');
      if (idx < 0) {
        return res.status(404).json({ message: '대기 중인 신청을 찾을 수 없습니다.' });
      }
      const item = pending[idx];
      const loginId = normalizeLoginId(item.loginId);
      const accounts = await readAccounts();
      if (accounts[loginId]) {
        return res.status(409).json({ message: '이미 승인된 계정이 있습니다.' });
      }

      const initialPoints = Math.max(0, Math.floor(Number(item.profile?.pointBalanceWon) || 0));
      const role = mapRoleToUserRole(item.profile?.role);
      const incomingMemberNo = String(item.profile?.memberNo || item.profile?.member_no || '').trim();
      const memberNoAssigned = incomingMemberNo || nextMemberNoForRole(accounts, role);
      accounts[loginId] = {
        salt: item.salt,
        passwordHash: item.passwordHash,
        name: String(item.profile?.name || loginId),
        role,
        profile: {
          ...item.profile,
          status: 'Active',
          id: loginId,
          memberNo: memberNoAssigned,
        },
        approvedAt: new Date().toISOString(),
        pointBalanceWon: initialPoints,
      };
      await writeAccounts(accounts);
      pending.splice(idx, 1);
      await writePending(pending);
      const approvedAtIso = new Date().toISOString();
      await appendMemberNotification(loginId, {
        id: crypto.randomUUID(),
        type: 'SYSTEM',
        title: '🚀 일꾼',
        message: '가입 승인이 완료되었습니다. 앱 알림음은 1회 재생됩니다.',
        createdAt: approvedAtIso,
        isRead: false,
        kind: 'REG_APPROVED',
        tts: 'ilkkun2.mp3',
        push: true,
        voice: true,
      });
      const notifyPhone = pickApprovalNotifyPhone(item.profile);
      if (notifyPhone && typeof sendSmsWithConfiguredProvider === 'function') {
        try {
          const content = `[일꾼] 회원가입 승인이 완료되었습니다. 앱에 로그인해 주세요.`;
          const sms = await sendSmsWithConfiguredProvider({ toPhone: notifyPhone, content });
          if (!sms?.ok) {
            console.warn('[reg] approve sms not sent', {
              loginId,
              phone: notifyPhone,
              reason: sms?.reason || 'unknown',
              detail: sms?.detail || '',
            });
          }
        } catch (smsErr) {
          console.warn('[reg] approve sms send error', loginId, smsErr);
        }
      }
      res.json({ ok: true, message: '승인되었습니다.', loginId });
    } catch (e) {
      console.error(e);
      res.status(500).json({ message: '승인 처리에 실패했습니다.' });
    }
  }

  /** POST /api/admin/registrations/:requestId/reject { reason } */
  async function postReject(req, res) {
    try {
      const requestId = String(req.params.requestId || '').trim();
      const reason = String(req.body?.reason || '').trim() || '서류 검수 미달';
      const pending = await readPending();
      const idx = pending.findIndex((p) => p.requestId === requestId && p.status === 'pending_review');
      if (idx < 0) {
        return res.status(404).json({ message: '대기 중인 신청을 찾을 수 없습니다.' });
      }
      const notifyLoginId = normalizeLoginId(pending[idx].loginId);
      pending[idx] = {
        ...pending[idx],
        status: 'rejected',
        rejectReason: reason,
        rejectedAt: new Date().toISOString(),
      };
      await writePending(pending);
      await appendMemberNotification(notifyLoginId, {
        id: crypto.randomUUID(),
        type: 'SYSTEM',
        title: '🚀 일꾼',
        message: `가입 신청이 보류(반려)되었습니다. 사유: ${reason}`,
        createdAt: new Date().toISOString(),
        isRead: false,
        kind: 'REG_REJECTED',
        push: false,
        voice: false,
      });
      res.json({ ok: true, message: '거절 처리되었습니다. 회원은 사유 확인 후 재제출할 수 있습니다.' });
    } catch (e) {
      console.error(e);
      res.status(500).json({ message: '거절 처리에 실패했습니다.' });
    }
  }

  /**
   * 로그인 (승인된 계정만)
   * POST /api/auth/login | POST /api/registrations/login
   * body: { username, password } — username 대신 loginId / userId / id 도 허용
   */
  async function postLoginLocal(req, res) {
    try {
      const rawId =
        req.body?.username ?? req.body?.loginId ?? req.body?.userId ?? req.body?.id ?? req.body?.login_id ?? '';
      const username = normalizeLoginId(rawId);
      const password = normalizeLoginPassword(req.body?.password);
      if (!username || !password) {
        return res.status(400).json({ message: '아이디와 비밀번호를 입력해 주세요.' });
      }

      const accounts = await readAccounts();
      const acc = accounts[username];
      if (acc && acc.salt && acc.passwordHash && verifyPassword(password, acc.salt, acc.passwordHash)) {
        const profileStatus = String(acc?.profile?.status || acc?.status || 'Active').trim();
        if (profileStatus === 'Withdrawn') {
          console.log('[403-debug] login denied — account withdrawn', {
            loginIdAttempt: username,
            profileStatus,
          });
          return res.status(403).json({
            code: 'WITHDRAWN',
            message: '탈퇴 처리된 계정입니다. 다시 가입해 주세요.',
          });
        }
        const token = `ilkkun-${crypto.randomBytes(24).toString('hex')}`;
        setMemberSession(token, username, Date.now() + SESSION_TTL_MS);
        const p = acc.profile && typeof acc.profile === 'object' ? acc.profile : {};
        const memberNo = String(p.memberNo || p.member_no || '').trim();
        /** 기업: 대표 실명(acc.name)·상호 분리 — 앱 헤더·로그인 표시는 상호 우선(tradeName) */
        let tradeName;
        if (acc.role === 'EMPLOYER') {
          tradeName =
            String(p.tradeName || '').trim() ||
            String(p.business?.name || '').trim() ||
            String(p.businessName || '').trim() ||
            String(p.storeName || '').trim() ||
            undefined;
        }
        return res.json({
          token,
          accessToken: token,
          user: {
            id: username,
            name: String(acc.name || p.name || username).trim() || username,
            role: acc.role,
            ...(memberNo ? { memberNo } : {}),
            ...(tradeName ? { tradeName } : {}),
          },
        });
      }

      const pending = await readPending();
      const pend = pending.find((p) => normalizeLoginId(p.loginId) === username);
      if (pend && pend.status === 'pending_review') {
        console.log('[403-debug] login denied — pending admin review', {
          loginIdAttempt: username,
          pendingStatus: pend.status,
        });
        return res.status(403).json({
          code: 'PENDING_APPROVAL',
          message: '관리자 검수 중입니다. 승인 후 로그인할 수 있습니다.',
        });
      }
      if (pend && pend.status === 'rejected') {
        console.log('[403-debug] login denied — registration rejected', {
          loginIdAttempt: username,
          rejectReason: pend.rejectReason || '',
        });
        return res.status(403).json({
          code: 'REJECTED',
          message: '서류 검수가 반려되었습니다. 안내에 따라 재제출해 주세요.',
          reason: pend.rejectReason || '',
        });
      }

      return res.status(401).json({ message: '아이디 또는 비밀번호가 올바르지 않습니다.' });
    } catch (e) {
      console.error(e);
      res.status(500).json({ message: '로그인 처리 중 오류가 발생했습니다.' });
    }
  }

  /**
   * GET /api/users/me — Bearer 가 ilkkun-* 일 때만 (파일 가입 계정)
   */
  async function getMeFileAuth(req, res) {
    try {
      const auth = String(req.headers.authorization || '');
      const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
      if (!bearer || !bearer.startsWith('ilkkun-')) {
        return res.status(401).json({ message: '인증이 필요합니다.' });
      }
      const row = resolveMemberSessionRow(bearer);
      if (!row) {
        return res.status(401).json({ message: '세션이 만료되었습니다. 다시 로그인해 주세요.' });
      }
      const accounts = await readAccounts();
      const { canonId, acc } = resolveAccountRow(accounts, row.loginId);
      if (!acc || !canonId) {
        return res.status(401).json({ message: '계정을 찾을 수 없습니다.' });
      }
      const payload = buildMobileMeFromAccount(canonId, acc);
      return res.json(payload || {});
    } catch (e) {
      console.error('[reg] getMeFileAuth', e);
      return res.status(500).json({ message: '내 정보 조회에 실패했습니다.' });
    }
  }

  /** GET /api/notifications — Bearer ilkkun-* 세션 기준 */
  async function getMemberNotifications(req, res) {
    try {
      const auth = String(req.headers.authorization || '');
      const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
      if (!bearer || !bearer.startsWith('ilkkun-')) {
        return res.status(401).json({ message: '인증이 필요합니다.' });
      }
      const row = resolveMemberSessionRow(bearer);
      if (!row) {
        return res.status(401).json({ message: '세션이 만료되었습니다. 다시 로그인해 주세요.' });
      }
      const byUser = await readNotificationsStore();
      const list = Array.isArray(byUser[row.loginId]) ? byUser[row.loginId] : [];
      const mapped = list.map((n) => ({
        id: n.id,
        type: n.type || 'SYSTEM',
        title: n.title || '🚀 일꾼',
        message: n.message || '',
        createdAt: n.createdAt || new Date().toISOString(),
        isRead: Boolean(n.isRead),
        link: n.link,
        /** 모바일 푸시·음성 트리거 분기용 메타 */
        kind: String(n.kind || ''),
        tts: typeof n.tts === 'string' ? n.tts : null,
        push: Boolean(n.push),
        voice: Boolean(n.voice),
      }));
      res.json(mapped);
    } catch (e) {
      console.error('[reg] getMemberNotifications', e);
      res.status(500).json({ message: '알림을 불러오지 못했습니다.' });
    }
  }

  /** GET /api/notifications/approvals — 승인 알림(푸시/음성 대상)만 */
  async function getMemberApprovalNotifications(req, res) {
    try {
      const auth = String(req.headers.authorization || '');
      const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
      if (!bearer || !bearer.startsWith('ilkkun-')) {
        return res.status(401).json({ message: '인증이 필요합니다.' });
      }
      const row = resolveMemberSessionRow(bearer);
      if (!row) {
        return res.status(401).json({ message: '세션이 만료되었습니다. 다시 로그인해 주세요.' });
      }
      const byUser = await readNotificationsStore();
      const list = Array.isArray(byUser[row.loginId]) ? byUser[row.loginId] : [];
      const approvals = list
        .filter((n) => String(n.kind || '') === 'REG_APPROVED')
        .map((n) => ({
          id: n.id,
          type: n.type || 'SYSTEM',
          title: n.title || '🚀 일꾼',
          message: n.message || '',
          createdAt: n.createdAt || new Date().toISOString(),
          isRead: Boolean(n.isRead),
          link: n.link,
          kind: 'REG_APPROVED',
          tts: typeof n.tts === 'string' ? n.tts : 'ilkkun2.mp3',
          push: n.push !== false,
          voice: n.voice !== false,
        }));
      res.json(approvals);
    } catch (e) {
      console.error('[reg] getMemberApprovalNotifications', e);
      res.status(500).json({ message: '승인 알림을 불러오지 못했습니다.' });
    }
  }

  /** POST /api/notifications/:id/read */
  async function postMarkNotificationRead(req, res) {
    try {
      const auth = String(req.headers.authorization || '');
      const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
      if (!bearer || !bearer.startsWith('ilkkun-')) {
        return res.status(401).json({ message: '인증이 필요합니다.' });
      }
      const row = resolveMemberSessionRow(bearer);
      if (!row) {
        return res.status(401).json({ message: '세션이 만료되었습니다. 다시 로그인해 주세요.' });
      }
      const noteId = String(req.params.id || '').trim();
      const byUser = await readNotificationsStore();
      const list = Array.isArray(byUser[row.loginId]) ? byUser[row.loginId] : [];
      const next = list.map((n) => (n.id === noteId ? { ...n, isRead: true } : n));
      byUser[row.loginId] = next;
      await writeNotificationsStore(byUser);
      res.json({ ok: true });
    } catch (e) {
      console.error('[reg] postMarkNotificationRead', e);
      res.status(500).json({ message: '처리에 실패했습니다.' });
    }
  }

  /** 유효한 ilkkun-* 모바일 세션 수(대시보드 동시 접속 통계용) */
  function getMobileSessionMetrics() {
    const now = Date.now();
    let active = 0;
    const dead = [];
    for (const [tok, row] of sessionByToken) {
      if (!row || row.exp < now) dead.push(tok);
      else active++;
    }
    for (const tok of dead) sessionByToken.delete(tok);
    if (dead.length) schedulePersistMemberSessions();
    return { activeMobileSessions: active };
  }

  /**
   * Bearer → 로그인 아이디 (커뮤니티 글·댓글 등)
   * - ilkkun-* : Node 세션
   * - JWT : JWT_SECRET / SPRING_JWT_SECRET (GET /api/users/me 와 동일)
   * - mock-token-* : 로컬 데모 로그인(비프로덕션만)
   */
  function getBearerLoginId(req) {
    const auth = String(req.headers.authorization || '');
    const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    if (!bearer) return null;
    if (bearer.startsWith('ilkkun-')) {
      const row = resolveMemberSessionRow(bearer);
      if (!row) return null;
      return normalizeLoginId(row.loginId);
    }
    if (process.env.NODE_ENV !== 'production' && bearer.startsWith('mock-token-')) {
      return normalizeLoginId(bearer.slice('mock-token-'.length));
    }
    const secret = String(process.env.JWT_SECRET || process.env.SPRING_JWT_SECRET || '').trim();
    if (secret) {
      try {
        const payload = jwt.verify(bearer, secret, {
          algorithms: ['HS256', 'HS384', 'HS512'],
        });
        const id = String(
          payload.sub ?? payload.userId ?? payload.user_id ?? payload.id ?? payload.username ?? '',
        ).trim();
        if (id) return normalizeLoginId(id);
      } catch {
        /* ignore */
      }
    }
    return null;
  }

  /** 모바일 회원 본인 완전 탈퇴 */
  async function postMemberWithdraw(req, res) {
    try {
      const auth = String(req.headers.authorization || '');
      const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
      if (!bearer || !bearer.startsWith('ilkkun-')) {
        return res.status(401).json({ message: '인증이 필요합니다.' });
      }
      const row = resolveMemberSessionRow(bearer);
      if (!row) {
        return res.status(401).json({ message: '세션이 만료되었습니다. 다시 로그인해 주세요.' });
      }
      const loginId = normalizeLoginId(row.loginId);
      const reason = String(req.body?.reason || '').trim();
      if (!reason) return res.status(400).json({ message: '탈퇴 사유를 입력해 주세요.' });

      const accounts = await readAccounts();
      const acc = accounts[loginId];
      if (!acc) return res.status(404).json({ message: '회원 계정을 찾을 수 없습니다.' });

      const withdrawnAt = new Date().toISOString();
      const prevProfile = acc.profile && typeof acc.profile === 'object' ? { ...acc.profile } : {};
      accounts[loginId] = {
        ...acc,
        status: 'Withdrawn',
        profile: {
          ...prevProfile,
          id: loginId,
          status: 'Withdrawn',
          withdrawReason: reason,
          withdrawnAt,
        },
        withdrawnAt,
      };
      await writeAccounts(accounts);

      // 동일 계정의 기존 모바일 세션 모두 만료 처리
      clearMemberSessionsForLoginIds(loginId);

      await appendMemberNotification(loginId, {
        id: crypto.randomUUID(),
        type: 'SYSTEM',
        title: '🚀 일꾼',
        message: `회원 탈퇴가 완료되었습니다.\n사유: ${reason}`,
        createdAt: withdrawnAt,
        isRead: false,
      });

      return res.json({ ok: true, withdrawnAt });
    } catch (e) {
      console.error('[reg] postMemberWithdraw', e);
      return res.status(500).json({ message: '회원 탈퇴 처리에 실패했습니다.' });
    }
  }

  /** 관리자 등에서 특정 회원 앱 알림 목록에 메시지 추가 */
  async function notifyMemberInApp(loginId, { title = '🚀 일꾼', message = '' } = {}) {
    const key = normalizeLoginId(loginId);
    const msg = String(message || '').trim();
    if (!key || !msg) return;
    await appendMemberNotification(key, {
      id: crypto.randomUUID(),
      type: 'SYSTEM',
      title: String(title || '🚀 일꾼'),
      message: msg,
      createdAt: new Date().toISOString(),
      isRead: false,
    });
  }

  /** 관리자: 승인 계정 강제 탈퇴 — 서버 저장 + 세션 무효화 */
  async function postAdminForceWithdraw(req, res) {
    try {
      const loginId = normalizeLoginId(req.params.loginId);
      if (!loginId) return res.status(400).json({ message: '회원 ID가 필요합니다.' });
      const reason = String(req.body?.reason || '').trim();
      if (!reason) return res.status(400).json({ message: '탈퇴 사유가 필요합니다.' });
      let withdrawnAt = String(req.body?.withdrawnAt || '').trim();
      if (!withdrawnAt) {
        withdrawnAt = new Date().toISOString();
      } else {
        const d = new Date(withdrawnAt);
        if (Number.isNaN(d.getTime())) {
          return res.status(400).json({ message: '탈퇴 일자가 올바르지 않습니다.' });
        }
        withdrawnAt = d.toISOString();
      }

      const accounts = await readAccounts();
      const acc = accounts[loginId];
      if (!acc) return res.status(404).json({ message: '회원 계정을 찾을 수 없습니다.' });

      const prevProfile = acc.profile && typeof acc.profile === 'object' ? { ...acc.profile } : {};
      accounts[loginId] = {
        ...acc,
        status: 'Withdrawn',
        profile: {
          ...prevProfile,
          id: loginId,
          status: 'Withdrawn',
          withdrawReason: reason,
          withdrawnAt,
        },
        withdrawnAt,
      };
      await writeAccounts(accounts);

      clearMemberSessionsForLoginIds(loginId);

      await appendMemberNotification(loginId, {
        id: crypto.randomUUID(),
        type: 'SYSTEM',
        title: '🚀 일꾼',
        message: `관리자에 의해 계정이 강제 탈퇴 처리되었습니다.\n사유: ${reason}`,
        createdAt: withdrawnAt,
        isRead: false,
      });

      return res.json({ ok: true, withdrawnAt });
    } catch (e) {
      console.error('[reg] postAdminForceWithdraw', e);
      return res.status(500).json({ message: '강제 탈퇴 처리에 실패했습니다.' });
    }
  }

  /** 관리자: 탈퇴(Withdrawn) 계정만 영구 삭제 */
  /** 전체회원관리 — 승인 계정 영구 삭제(탈퇴·활동중 모두) */
  async function deleteAdminWithdrawnMember(req, res) {
    try {
      const loginId = normalizeLoginId(req.params.loginId);
      if (!loginId) return res.status(400).json({ message: '회원 ID가 필요합니다.' });

      const accounts = await readAccounts();
      const { canonId, acc } = resolveAccountRow(accounts, loginId);
      if (!acc || !canonId) return res.status(404).json({ message: '회원 계정을 찾을 수 없습니다.' });

      delete accounts[canonId];
      if (accounts[loginId] && loginId !== canonId) delete accounts[loginId];
      await writeAccounts(accounts);

      clearMemberSessionsForLoginIds(canonId, loginId);

      return res.json({ ok: true });
    } catch (e) {
      console.error('[reg] deleteAdminWithdrawnMember', e);
      return res.status(500).json({ message: '회원 삭제에 실패했습니다.' });
    }
  }

  const POINT_LEDGER_DOC_KEY = 'member_point_ledger';
  const POINT_LEDGER_CAP = 25000;
  const POINT_LEDGER_TABLE = 'mobile_point_ledger';
  /** 표 존재 확인 재시도 간격 — 마이그레이션 전 배포에서도 죽지 않게 폴백 유지 */
  const POINT_LEDGER_TABLE_RECHECK_MS = 60_000;
  let pointLedgerTableState = { ready: false, checkedAt: 0 };

  /**
   * 038 마이그레이션의 원장 표가 있으면 행 단위 INSERT 를 쓴다.
   * (구 JSON 문서 방식은 결제 1건마다 최대 25,000행을 다시 써서 동시 접속 시 병목)
   */
  async function pointLedgerTableAvailable() {
    if (pointLedgerTableState.ready) return true;
    if (Date.now() - pointLedgerTableState.checkedAt < POINT_LEDGER_TABLE_RECHECK_MS) return false;
    pointLedgerTableState = { ready: false, checkedAt: Date.now() };
    const pool = pgPool();
    if (!pool) return false;
    try {
      await pool.query(`SELECT 1 FROM ${POINT_LEDGER_TABLE} LIMIT 1`);
      pointLedgerTableState = { ready: true, checkedAt: Date.now() };
      return true;
    } catch (e) {
      if (e?.code !== '42P01') {
        console.warn('[reg] point ledger table probe failed', e?.message || e);
      }
      return false;
    }
  }

  async function readPointLedgerDoc() {
    try {
      const b = await readRegistrationDocBody(POINT_LEDGER_DOC_KEY);
      if (b && typeof b === 'object' && Array.isArray(b.entries)) {
        return { entries: b.entries.filter((x) => x && typeof x === 'object') };
      }
    } catch (e) {
      console.error('[reg] readPointLedgerDoc', e);
    }
    return { entries: [] };
  }

  async function appendPointLedgerRow(row, opts = {}) {
    const kind = String(opts.kind || 'etc').slice(0, 32);
    const refId = String(opts.refId || '').trim().slice(0, 128) || null;
    const idemKey = String(opts.idempotencyKey || '').trim().slice(0, 200) || null;
    if (await pointLedgerTableAvailable()) {
      const pool = pgPool();
      try {
        await pool.query(
          `INSERT INTO ${POINT_LEDGER_TABLE}
             (id, login_id, direction, amount_won, balance_after, kind, ref_id, idempotency_key, memo, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, now())
           ON CONFLICT DO NOTHING`,
          [
            row.id,
            normalizeLoginId(row.loginId),
            row.direction,
            Math.max(1, Math.floor(Number(row.amountWon) || 0)),
            Math.max(0, Math.floor(Number(row.balanceAfter) || 0)),
            kind,
            refId,
            idemKey,
            row.memo || null,
          ],
        );
        return;
      } catch (e) {
        console.error('[reg] point ledger insert failed — JSON 문서로 폴백', e?.message || e);
        pointLedgerTableState = { ready: false, checkedAt: Date.now() };
      }
    }
    const cur = await readPointLedgerDoc();
    const entries = [row, ...cur.entries].slice(0, POINT_LEDGER_CAP);
    await writeRegistrationDocBody(POINT_LEDGER_DOC_KEY, { entries });
  }

  async function findLedgerEntryByIdempotency(loginId, idempotencyKey) {
    const key = String(idempotencyKey || '').trim();
    const lid = normalizeLoginId(loginId);
    if (!key || !lid) return null;
    if (await pointLedgerTableAvailable()) {
      const pool = pgPool();
      try {
        const { rows } = await pool.query(
          `SELECT id, login_id, direction, amount_won, balance_after, memo, created_at
             FROM ${POINT_LEDGER_TABLE}
            WHERE login_id = $1 AND idempotency_key = $2
            LIMIT 1`,
          [lid, key],
        );
        if (rows[0]) {
          return {
            id: String(rows[0].id || ''),
            loginId: lid,
            direction: String(rows[0].direction || ''),
            amountWon: Math.floor(Number(rows[0].amount_won) || 0),
            balanceAfter: Math.floor(Number(rows[0].balance_after) || 0),
            memo: rows[0].memo || null,
            createdAt: rows[0].created_at ? new Date(rows[0].created_at).toISOString() : '',
          };
        }
      } catch (e) {
        console.warn('[reg] point ledger idempotency query failed', e?.message || e);
      }
    }
    const tag = `[idempotency:${key}]`;
    const doc = await readPointLedgerDoc();
    return (
      doc.entries.find(
        (e) =>
          normalizeLoginId(e?.loginId) === lid &&
          String(e?.memo || '').includes(tag),
      ) || null
    );
  }

  /**
   * 회원 포인트 증감 — 같은 회원의 요청을 프로세스 내에서 **직렬화**한다.
   *
   * `readAccounts()`→`writeAccounts()` 사이에 다른 요청이 끼어들면 잔액이 덮어써져
   * 결제가 공짜가 되거나 환급이 사라진다(동시 접속 시 실제 발생). 그래서 loginId 별
   * 프라미스 큐로 한 번에 하나만 실행한다.
   */
  const pointMutationQueues = new Map();

  function runExclusiveForLogin(loginId, task) {
    const key = normalizeLoginId(loginId) || '_';
    const prev = pointMutationQueues.get(key) || Promise.resolve();
    const run = prev.then(
      () => task(),
      () => task(),
    );
    const gate = run.then(
      () => {},
      () => {},
    );
    pointMutationQueues.set(key, gate);
    void gate.then(() => {
      if (pointMutationQueues.get(key) === gate) pointMutationQueues.delete(key);
    });
    return run;
  }

  /**
   * 포인트 차감·증가 공용 진입점 (결제·환급·관리자 조정 모두 이 함수로).
   *
   * @param {{ loginId: string, direction: 'credit'|'debit', amountWon: number,
   *           memo?: string, idempotencyKey?: string, kind?: string, refId?: string,
   *           clampToZero?: boolean, depositDate?: string, bankName?: string, accountNo?: string }} input
   * @returns {Promise<{ ok: true, pointBalanceWon: number, ledgerId: string, idempotent?: boolean }
   *                  | { ok: false, code: 'BAD_AMOUNT'|'NO_ACCOUNT'|'WITHDRAWN'|'INSUFFICIENT', message: string, pointBalanceWon?: number }>}
   */
  async function applyMemberPointDelta(input) {
    const loginId = normalizeLoginId(input?.loginId);
    const direction = input?.direction === 'credit' ? 'credit' : 'debit';
    const amountWon = Math.floor(Number(input?.amountWon) || 0);
    if (!loginId) return { ok: false, code: 'NO_ACCOUNT', message: '회원 ID가 필요합니다.' };
    if (!Number.isFinite(amountWon) || amountWon <= 0) {
      return { ok: false, code: 'BAD_AMOUNT', message: '금액이 올바르지 않습니다.' };
    }
    const idempotencyKey = String(input?.idempotencyKey || '').trim();
    const memoRaw = String(input?.memo || (direction === 'debit' ? '수수료' : '환급'))
      .trim()
      .slice(0, 400);
    const memo = idempotencyKey ? `[idempotency:${idempotencyKey}] ${memoRaw}`.slice(0, 500) : memoRaw;

    return runExclusiveForLogin(loginId, async () => {
      if (idempotencyKey) {
        const prior = await findLedgerEntryByIdempotency(loginId, idempotencyKey);
        if (prior) {
          return {
            ok: true,
            pointBalanceWon: Math.max(0, Math.floor(Number(prior.balanceAfter) || 0)),
            ledgerId: String(prior.id || idempotencyKey),
            idempotent: true,
          };
        }
      }
      const accounts = await readAccounts();
      const { canonId, acc } = resolveAccountRow(accounts, loginId);
      if (!acc || !canonId) {
        return { ok: false, code: 'NO_ACCOUNT', message: '계정을 찾을 수 없습니다.' };
      }
      const st = String(acc?.profile?.status || acc?.status || '').trim();
      if (st === 'Withdrawn') {
        return { ok: false, code: 'WITHDRAWN', message: '탈퇴 회원입니다.' };
      }
      const cur = Math.max(0, Math.floor(Number(acc.pointBalanceWon) || 0));
      let next;
      if (direction === 'credit') {
        next = cur + amountWon;
      } else if (cur < amountWon) {
        if (input?.clampToZero !== true) {
          return {
            ok: false,
            code: 'INSUFFICIENT',
            message: `포인트가 부족합니다. (필요 ${amountWon.toLocaleString('ko-KR')}원, 보유 ${cur.toLocaleString('ko-KR')}원)`,
            pointBalanceWon: cur,
          };
        }
        next = 0;
      } else {
        next = cur - amountWon;
      }

      accounts[canonId] = { ...acc, pointBalanceWon: next };
      await writeAccounts(accounts);

      const ledgerRow = {
        id: crypto.randomUUID(),
        loginId: canonId,
        direction,
        amountWon,
        balanceAfter: next,
        createdAt: new Date().toISOString(),
        depositDate: String(input?.depositDate || '').trim() || null,
        bankName: String(input?.bankName || '').trim() || null,
        accountNo: String(input?.accountNo || '').trim() || null,
        memo: memo || null,
      };
      await appendPointLedgerRow(ledgerRow, {
        kind: input?.kind,
        refId: input?.refId,
        idempotencyKey,
      });
      return { ok: true, pointBalanceWon: next, ledgerId: ledgerRow.id };
    });
  }

  /** 038 원장 표에서 회원 1명의 증감 내역 (없으면 빈 배열) */
  async function readPointLedgerTableEntries(loginIdRaw, limit = 3000) {
    const loginId = normalizeLoginId(loginIdRaw);
    if (!loginId) return [];
    if (!(await pointLedgerTableAvailable())) return [];
    const pool = pgPool();
    try {
      const { rows } = await pool.query(
        `SELECT id, login_id, direction, amount_won, balance_after, kind, ref_id, memo, created_at
           FROM ${POINT_LEDGER_TABLE}
          WHERE login_id = $1
          ORDER BY created_at DESC, id DESC
          LIMIT ${Math.max(1, Math.min(20000, Math.floor(Number(limit) || 3000)))}`,
        [loginId],
      );
      return rows.map((r) => ({
        id: String(r.id || ''),
        loginId,
        direction: String(r.direction || ''),
        amountWon: Math.floor(Number(r.amount_won) || 0),
        balanceAfter: Math.floor(Number(r.balance_after) || 0),
        createdAt: r.created_at ? new Date(r.created_at).toISOString() : '',
        depositDate: null,
        bankName: null,
        accountNo: null,
        kind: String(r.kind || 'etc'),
        refId: r.ref_id ? String(r.ref_id) : null,
        memo: r.memo || null,
      }));
    } catch (e) {
      console.warn('[reg] point ledger table read failed', e?.message || e);
      return [];
    }
  }

  /** 서버 저장 포인트 잔액 (결제창 견적·게이트에서 사용) */
  async function getMemberPointBalanceWon(loginIdRaw) {
    const loginId = normalizeLoginId(loginIdRaw);
    if (!loginId) return 0;
    const accounts = await readAccounts();
    const { acc } = resolveAccountRow(accounts, loginId);
    return Math.max(0, Math.floor(Number(acc?.pointBalanceWon) || 0));
  }

  function pointDeltaHttpStatus(code) {
    if (code === 'NO_ACCOUNT') return 404;
    if (code === 'INSUFFICIENT' || code === 'BAD_AMOUNT' || code === 'WITHDRAWN') return 400;
    return 500;
  }

  function pickSettlementBankFromProfile(p) {
    if (!p || typeof p !== 'object') return { bankName: '', accountNo: '' };
    const bankName = String(
      p.settlementBank || p.bankName || p.bank || p.depositBank || p.refundBank || '',
    ).trim();
    const accountNo = String(
      p.settlementAccount || p.accountNumber || p.accountNo || p.bankAccount || p.refundAccount || '',
    ).trim();
    return { bankName, accountNo };
  }

  function maskRrnForAdmin(front, back) {
    const f = String(front || '').replace(/\D/g, '').slice(0, 6);
    const b = String(back || '').replace(/\D/g, '');
    if (!f && !b) return '—';
    const hide = b ? `${b.slice(0, 1)}******` : '*******';
    return `${f}-${hide}`;
  }

  /** GET 관리자: 일꾼입출금 화면용 회원 + 포인트 */
  async function getAdminMemberPointProfile(req, res) {
    try {
      const loginId = normalizeLoginId(req.params.loginId);
      if (!loginId) return res.status(400).json({ message: '회원 ID가 필요합니다.' });
      const accounts = await readAccounts();
      const acc = accounts[loginId];
      if (!acc) return res.status(404).json({ message: '회원을 찾을 수 없습니다.' });
      const u = mapProfileToApprovedUser(loginId, acc);
      const p = acc.profile && typeof acc.profile === 'object' ? acc.profile : {};
      const { bankName, accountNo } = pickSettlementBankFromProfile(p);
      const imgs = u.images && typeof u.images === 'object' ? u.images : {};
      const profilePhoto = String(imgs.profile || '').trim() || null;
      const pointBalanceWon = Math.max(0, Math.floor(Number(acc.pointBalanceWon) || 0));
      return res.json({
        loginId,
        profile: {
          profilePhoto,
          name: String(u.name || '').trim(),
          tradeName: String(u.tradeName || '').trim(),
          role: String(u.role || ''),
          memberNo: String(u.memberNo || p.memberNo || p.member_no || '').trim() || null,
          phone: String(u.phone || '').trim(),
          registrationNumberFront: String(p.registrationNumberFront || '').trim(),
          registrationNumberBack: String(p.registrationNumberBack || '').trim(),
          rrnDisplay: maskRrnForAdmin(p.registrationNumberFront, p.registrationNumberBack),
          bankName: bankName || '—',
          accountNo: accountNo || '—',
        },
        pointBalanceWon,
      });
    } catch (e) {
      console.error('[reg] getAdminMemberPointProfile', e);
      return res.status(500).json({ message: '회원 정보를 불러오지 못했습니다.' });
    }
  }

  /** POST 관리자: 포인트 충전·차감 → 모바일 `/api/users/me/wallet-balance` 반영 */
  async function postAdminMemberPointAdjust(req, res) {
    try {
      const loginId = normalizeLoginId(req.params.loginId);
      if (!loginId) return res.status(400).json({ message: '회원 ID가 필요합니다.' });
      const direction = String(req.body?.direction || '').toLowerCase().trim();
      const amountWon = Math.floor(Number(req.body?.amountWon ?? req.body?.amount ?? 0));
      if (!Number.isFinite(amountWon) || amountWon <= 0) {
        return res.status(400).json({ message: '금액은 1원 이상 숫자로 입력해 주세요.' });
      }
      if (direction !== 'credit' && direction !== 'debit') {
        return res.status(400).json({ message: 'direction 은 credit(충전) 또는 debit(차감) 이어야 합니다.' });
      }
      const accounts = await readAccounts();
      const acc = accounts[loginId];
      if (!acc) return res.status(404).json({ message: '회원을 찾을 수 없습니다.' });
      const st = String(acc?.profile?.status || acc?.status || '').trim();
      if (st === 'Withdrawn') {
        return res.status(400).json({ message: '탈퇴 회원입니다.' });
      }
      const result = await applyMemberPointDelta({
        loginId,
        direction,
        amountWon,
        /** 관리자 차감은 잔액보다 많아도 0으로 맞춘다(기존 동작 유지) */
        clampToZero: true,
        kind: 'admin_adjust',
        memo: String(req.body?.memo || '').trim().slice(0, 400),
        depositDate: String(req.body?.depositDate || '').trim().slice(0, 32),
        bankName: String(req.body?.bankName || '').trim().slice(0, 64),
        accountNo: String(req.body?.accountNo || '').trim().slice(0, 64),
      });
      if (!result.ok) {
        return res.status(pointDeltaHttpStatus(result.code)).json({ message: result.message });
      }
      const next = result.pointBalanceWon;

      const label = direction === 'credit' ? '충전' : '차감';
      await notifyMemberInApp(loginId, {
        title: '포인트 알림',
        message: `관리자에 의해 포인트가 ${label}되었습니다. (${amountWon.toLocaleString('ko-KR')}원 → 잔액 ${next.toLocaleString('ko-KR')}원)`,
      });

      return res.json({ ok: true, pointBalanceWon: next, ledgerId: result.ledgerId });
    } catch (e) {
      console.error('[reg] postAdminMemberPointAdjust', e);
      return res.status(500).json({ message: '포인트 처리에 실패했습니다.' });
    }
  }

  /** GET 관리자: 회원별 포인트 원장 */
  async function getAdminMemberPointLedger(req, res) {
    try {
      const loginId = normalizeLoginId(req.params.loginId);
      if (!loginId) return res.status(400).json({ message: '회원 ID가 필요합니다.' });
      const from = String(req.query.from || '').trim();
      const to = String(req.query.to || '').trim();
      const doc = await readPointLedgerDoc();
      /** 038 이후 증감은 표에, 그 이전 데이터는 JSON 문서에 있어 둘을 합쳐 보여준다 */
      const tableEntries = await readPointLedgerTableEntries(loginId);
      const seen = new Set(tableEntries.map((e) => String(e.id)));
      let entries = [
        ...tableEntries,
        ...doc.entries.filter(
          (e) => normalizeLoginId(e.loginId) === loginId && !seen.has(String(e?.id || '')),
        ),
      ];
      const tsFrom = from ? Date.parse(`${from}T00:00:00`) : NaN;
      const tsTo = to ? Date.parse(`${to}T23:59:59.999`) : NaN;
      if (Number.isFinite(tsFrom)) {
        entries = entries.filter((e) => Date.parse(String(e.createdAt || '')) >= tsFrom);
      }
      if (Number.isFinite(tsTo)) {
        entries = entries.filter((e) => Date.parse(String(e.createdAt || '')) <= tsTo);
      }
      entries.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      return res.json({ entries });
    } catch (e) {
      console.error('[reg] getAdminMemberPointLedger', e);
      return res.status(500).json({ message: '내역을 불러오지 못했습니다.' });
    }
  }

  const MEMBER_REVIEWS_DOC_KEY = 'member_reviews';
  const MEMBER_REVIEWS_CAP = 50000;

  async function readMemberReviewsDoc() {
    try {
      const b = await readRegistrationDocBody(MEMBER_REVIEWS_DOC_KEY);
      if (b && typeof b === 'object' && Array.isArray(b.reviews)) {
        return { reviews: b.reviews.filter((x) => x && typeof x === 'object') };
      }
    } catch (e) {
      console.error('[reg] readMemberReviewsDoc', e);
    }
    return { reviews: [] };
  }

  async function writeMemberReviewsDoc(doc) {
    const reviews = Array.isArray(doc?.reviews) ? doc.reviews.slice(0, MEMBER_REVIEWS_CAP) : [];
    await writeRegistrationDocBody(MEMBER_REVIEWS_DOC_KEY, { reviews });
  }

  function clampReviewRating(v) {
    const n = Math.round(Number(v));
    if (!Number.isFinite(n)) return 5;
    return Math.min(5, Math.max(1, n));
  }

  const REVIEW_SOURCE_MENU_LABELS = [
    '구인',
    '구직',
    '일당',
    '아르바이트',
    '부동산',
    '상점경매',
    '점포임대',
    '심부름',
  ];
  const REVIEW_SOURCE_MENU_SET = new Set(REVIEW_SOURCE_MENU_LABELS);

  function localYmdFromIso(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function todayLocalYmd() {
    return localYmdFromIso(new Date().toISOString());
  }

  function averageReviewRatings(reviews) {
    if (!Array.isArray(reviews) || !reviews.length) return null;
    const avg = reviews.reduce((s, r) => s + clampReviewRating(r.rating), 0) / reviews.length;
    return Math.round(avg * 10) / 10;
  }

  function normalizeReviewSourceMenu(row) {
    const aliasMap = {
      guin: '구인',
      GUIN: '구인',
      gujik: '구직',
      GUJIK: '구직',
      daily: '일당',
      DAILY: '일당',
      alba: '아르바이트',
      ALBA: '아르바이트',
      store: '부동산',
      auction: '상점경매',
      lease: '점포임대',
      errand: '심부름',
      ERRAND: '심부름',
    };
    const candidates = [
      row?.sourceMenu,
      row?.matchSourcePage,
      row?.page,
      row?.listingMenu,
      row?.menu,
      row?.completedMenu,
      row?.category,
      row?.type,
    ]
      .map((v) => String(v || '').trim())
      .filter(Boolean);
    for (const c of candidates) {
      if (REVIEW_SOURCE_MENU_SET.has(c)) return c;
      if (aliasMap[c]) return aliasMap[c];
    }
    return candidates[0] || '—';
  }

  function computeMemberRatingTriple(subjectReviews, dateYmd, acc) {
    const priorReviews = subjectReviews.filter((r) => localYmdFromIso(r?.createdAt) < dateYmd);
    const todayReviews = subjectReviews.filter((r) => localYmdFromIso(r?.createdAt) === dateYmd);
    const priorCount = priorReviews.length;
    const todayCount = todayReviews.length;

    let currentRating = averageReviewRatings(priorReviews);
    if (currentRating == null && priorCount === 0) {
      const profileAvg = profileAverageRating(acc);
      if (profileAvg != null && todayCount === 0) currentRating = profileAvg;
    }

    const todayRating = todayCount > 0 ? averageReviewRatings(todayReviews) : null;

    let finalRating = null;
    if (priorCount > 0 && todayCount > 0 && currentRating != null && todayRating != null) {
      finalRating =
        Math.round(((currentRating * priorCount) + (todayRating * todayCount)) / (priorCount + todayCount) * 10) /
        10;
    } else if (todayCount > 0 && todayRating != null) {
      finalRating = todayRating;
    } else if (currentRating != null) {
      finalRating = currentRating;
    } else {
      finalRating = profileAverageRating(acc);
    }

    const menusToday = [
      ...new Set(todayReviews.map((r) => normalizeReviewSourceMenu(r)).filter((m) => m && m !== '—')),
    ];
    const menusAll = [
      ...new Set(subjectReviews.map((r) => normalizeReviewSourceMenu(r)).filter((m) => m && m !== '—')),
    ];
    const sourceMenus = menusToday.length ? menusToday : menusAll;
    const sourceMenuLabel = sourceMenus.length ? sourceMenus.join(', ') : '—';

    return {
      currentRating,
      todayRating,
      finalRating,
      appliedRating: finalRating,
      todayReviewCount: todayCount,
      priorReviewCount: priorCount,
      totalReviewCount: subjectReviews.length,
      sourceMenuLabel,
      sourceMenus,
    };
  }

  function memberDisplayNameForRating(loginId, acc) {
    if (!acc) return String(loginId || '').trim();
    const role = memberRoleLabel(acc);
    const p = acc.profile && typeof acc.profile === 'object' ? acc.profile : {};
    if (role === 'Employer') {
      return (
        String(p.tradeName || p.business?.name || p.businessName || p.storeName || acc.name || loginId).trim() ||
        loginId
      );
    }
    return String(p.name || acc.name || loginId).trim() || loginId;
  }

  function memberProfileForAdminRatingDetail(loginId, acc) {
    const base = mapProfileToApprovedUser(loginId, acc);
    const p = acc?.profile && typeof acc.profile === 'object' ? { ...acc.profile } : {};
    return stripPasswordFromProfile({ ...p, ...base, id: loginId });
  }

  function buildMemberRatingSummaryRow(loginId, accounts, allReviews, dateYmd) {
    const { canonId, acc } = resolveAccountRow(accounts, loginId);
    if (!acc) return null;
    const subjectReviews = allReviews.filter((r) => normalizeLoginId(r?.subjectLoginId) === canonId);
    const role = memberRoleLabel(acc);
    const displayName = memberDisplayNameForRating(canonId, acc);
    const ratings = computeMemberRatingTriple(subjectReviews, dateYmd, acc);
    return {
      loginId: canonId,
      memberNo: profileMemberNo(acc),
      role,
      displayName,
      name: role === 'Worker' ? displayName : String(acc.profile?.name || acc.name || '').trim() || displayName,
      tradeName:
        role === 'Employer'
          ? displayName
          : String(acc.profile?.tradeName || acc.profile?.business?.name || '').trim() || null,
      ...ratings,
    };
  }

  function memberRoleLabel(acc) {
    if (!acc) return 'Worker';
    const r = String(acc.role || acc.profile?.role || '').toUpperCase();
    return r === 'EMPLOYER' ? 'Employer' : 'Worker';
  }

  function profileDisplayName(loginId, acc) {
    if (!acc) return String(loginId || '').trim();
    const u = mapProfileToApprovedUser(loginId, acc);
    if (u.role === 'Employer') {
      return String(u.tradeName || u.name || loginId).trim() || loginId;
    }
    return String(u.name || loginId).trim() || loginId;
  }

  function profileMemberNo(acc) {
    const p = acc?.profile && typeof acc.profile === 'object' ? acc.profile : {};
    return String(p.memberNo || p.member_no || '').trim() || null;
  }

  function profileAverageRating(acc) {
    const p = acc?.profile && typeof acc.profile === 'object' ? acc.profile : {};
    const raw = p.averageRating ?? p.avgRating ?? p.ratingAvg ?? p.rating ?? p.reviewAverage;
    if (raw == null || raw === '') return null;
    const n = Number.parseFloat(String(raw));
    return Number.isFinite(n) ? Math.round(n * 10) / 10 : null;
  }

  async function recomputeSubjectAverageRating(subjectLoginId) {
    const lid = normalizeLoginId(subjectLoginId);
    if (!lid) return null;
    const doc = await readMemberReviewsDoc();
    const subjectReviews = doc.reviews.filter(
      (r) => normalizeLoginId(r?.subjectLoginId) === lid,
    );
    const accounts = await readAccounts();
    const acc = accounts[lid];
    if (!acc) return null;
    const count = subjectReviews.length;
    const avg =
      count > 0
        ? subjectReviews.reduce((s, r) => s + clampReviewRating(r.rating), 0) / count
        : null;
    const rounded = avg != null ? Math.round(avg * 10) / 10 : null;
    const p = acc.profile && typeof acc.profile === 'object' ? { ...acc.profile } : {};
    if (rounded != null) {
      p.averageRating = rounded;
      p.reviewCount = count;
    } else {
      delete p.averageRating;
      delete p.reviewCount;
    }
    accounts[lid] = { ...acc, profile: p };
    await writeAccounts(accounts);
    return { averageRating: rounded, reviewCount: count };
  }

  function enrichMemberReviewRow(row, accounts) {
    const subjectId = normalizeLoginId(row?.subjectLoginId);
    const authorId = normalizeLoginId(row?.authorLoginId);
    const subjectAcc = subjectId ? accounts[subjectId] : null;
    const authorAcc = authorId ? accounts[authorId] : null;
    const subjectRole =
      String(row?.subjectRole || '').trim() ||
      (subjectAcc ? memberRoleLabel(subjectAcc) : 'Worker');
    return {
      id: String(row?.id || ''),
      subjectLoginId: subjectId,
      subjectRole,
      subjectName: String(row?.subjectName || '').trim() || profileDisplayName(subjectId, subjectAcc),
      subjectMemberNo: profileMemberNo(subjectAcc),
      authorLoginId: authorId,
      authorName: String(row?.authorName || '').trim() || profileDisplayName(authorId, authorAcc),
      rating: clampReviewRating(row?.rating),
      comment: String(row?.comment || '').trim(),
      createdAt: String(row?.createdAt || ''),
      updatedAt: String(row?.updatedAt || row?.createdAt || ''),
      subjectCurrentRating: profileAverageRating(subjectAcc),
      sourceMenu: normalizeReviewSourceMenu(row),
    };
  }

  function computeLiveAverageForSubject(reviews, subjectLoginId) {
    const lid = normalizeLoginId(subjectLoginId);
    const rows = reviews.filter((r) => normalizeLoginId(r?.subjectLoginId) === lid);
    if (!rows.length) return null;
    const avg = rows.reduce((s, r) => s + clampReviewRating(r.rating), 0) / rows.length;
    return Math.round(avg * 10) / 10;
  }

  /** GET 관리자: 회원 리뷰 목록 (날짜·회원 검색) */
  async function getAdminMemberReviews(req, res) {
    try {
      const from = String(req.query.from || '').trim();
      const to = String(req.query.to || '').trim();
      const q = String(req.query.q || req.query.search || '').trim().toLowerCase();
      const memberType = String(req.query.memberType || req.query.role || 'all').trim();
      const subjectLoginId = normalizeLoginId(req.query.subjectLoginId || req.query.loginId || '');
      const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 500);
      const offset = Math.max(Number(req.query.offset) || 0, 0);

      const doc = await readMemberReviewsDoc();
      const accounts = await readAccounts();
      const tsFrom = from ? Date.parse(`${from}T00:00:00`) : NaN;
      const tsTo = to ? Date.parse(`${to}T23:59:59.999`) : NaN;

      let rows = doc.reviews.filter((r) => r && r.id);
      if (subjectLoginId) {
        rows = rows.filter((r) => normalizeLoginId(r.subjectLoginId) === subjectLoginId);
      }
      if (memberType === 'Worker' || memberType === 'worker' || memberType === '개인') {
        rows = rows.filter((r) => {
          const acc = accounts[normalizeLoginId(r.subjectLoginId)];
          return memberRoleLabel(acc) === 'Worker';
        });
      } else if (
        memberType === 'Employer' ||
        memberType === 'employer' ||
        memberType === '기업'
      ) {
        rows = rows.filter((r) => {
          const acc = accounts[normalizeLoginId(r.subjectLoginId)];
          return memberRoleLabel(acc) === 'Employer';
        });
      }
      if (Number.isFinite(tsFrom)) {
        rows = rows.filter((r) => Date.parse(String(r.createdAt || '')) >= tsFrom);
      }
      if (Number.isFinite(tsTo)) {
        rows = rows.filter((r) => Date.parse(String(r.createdAt || '')) <= tsTo);
      }
      if (q) {
        rows = rows.filter((r) => {
          const enriched = enrichMemberReviewRow(r, accounts);
          const blob = [
            enriched.subjectLoginId,
            enriched.authorLoginId,
            enriched.subjectName,
            enriched.authorName,
            enriched.subjectMemberNo,
            enriched.comment,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          return blob.includes(q);
        });
      }

      rows.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
      const total = rows.length;
      const slice = rows.slice(offset, offset + limit);
      const items = slice.map((r) => {
        const out = enrichMemberReviewRow(r, accounts);
        out.subjectCurrentRating =
          computeLiveAverageForSubject(doc.reviews, out.subjectLoginId) ??
          out.subjectCurrentRating;
        return out;
      });

      return res.json({ items, total, offset, limit });
    } catch (e) {
      console.error('[reg] getAdminMemberReviews', e);
      return res.status(500).json({ message: '리뷰 목록을 불러오지 못했습니다.' });
    }
  }

  /** PATCH 관리자: 리뷰 수정 */
  async function patchAdminMemberReview(req, res) {
    try {
      const reviewId = String(req.params.reviewId || '').trim();
      if (!reviewId) return res.status(400).json({ message: 'reviewId 가 필요합니다.' });
      const doc = await readMemberReviewsDoc();
      const idx = doc.reviews.findIndex((r) => String(r?.id) === reviewId);
      if (idx < 0) return res.status(404).json({ message: '리뷰를 찾을 수 없습니다.' });

      const prev = doc.reviews[idx];
      const comment =
        req.body?.comment != null ? String(req.body.comment || '').trim().slice(0, 2000) : String(prev.comment || '').trim();
      const rating =
        req.body?.rating != null ? clampReviewRating(req.body.rating) : clampReviewRating(prev.rating);
      const next = {
        ...prev,
        comment,
        rating,
        updatedAt: new Date().toISOString(),
      };
      doc.reviews[idx] = next;
      await writeMemberReviewsDoc(doc);
      const ratingOut = await recomputeSubjectAverageRating(prev.subjectLoginId);
      const accounts = await readAccounts();
      const item = enrichMemberReviewRow(next, accounts);
      item.subjectCurrentRating =
        ratingOut?.averageRating ?? computeLiveAverageForSubject(doc.reviews, item.subjectLoginId);
      delete item._docReviews;
      return res.json({ ok: true, item, subjectRating: ratingOut });
    } catch (e) {
      console.error('[reg] patchAdminMemberReview', e);
      return res.status(500).json({ message: '리뷰 수정에 실패했습니다.' });
    }
  }

  /** DELETE 관리자: 리뷰 삭제 */
  async function deleteAdminMemberReview(req, res) {
    try {
      const reviewId = String(req.params.reviewId || '').trim();
      if (!reviewId) return res.status(400).json({ message: 'reviewId 가 필요합니다.' });
      const doc = await readMemberReviewsDoc();
      const idx = doc.reviews.findIndex((r) => String(r?.id) === reviewId);
      if (idx < 0) return res.status(404).json({ message: '리뷰를 찾을 수 없습니다.' });
      const removed = doc.reviews[idx];
      doc.reviews.splice(idx, 1);
      await writeMemberReviewsDoc(doc);
      const ratingOut = await recomputeSubjectAverageRating(removed.subjectLoginId);
      return res.json({ ok: true, deletedId: reviewId, subjectRating: ratingOut });
    } catch (e) {
      console.error('[reg] deleteAdminMemberReview', e);
      return res.status(500).json({ message: '리뷰 삭제에 실패했습니다.' });
    }
  }

  /** GET 관리자: 평점관리 — 전체 승인 회원 평점 요약 */
  async function getAdminMemberRatingSummary(req, res) {
    try {
      const dateYmd = String(req.query.date || req.query.from || '').trim() || todayLocalYmd();
      const q = String(req.query.q || req.query.search || '').trim().toLowerCase();
      const memberType = String(req.query.memberType || req.query.role || 'all').trim();
      const todayOnlyRaw = String(req.query.todayOnly ?? req.query.dayOnly ?? '0').trim().toLowerCase();
      const todayOnly = ['1', 'true', 'yes'].includes(todayOnlyRaw);
      const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 500);
      const offset = Math.max(Number(req.query.offset) || 0, 0);

      const doc = await readMemberReviewsDoc();
      const accounts = await readAccounts();
      const allReviews = doc.reviews.filter((r) => r && r.id);

      const todaySubjectSet = new Set(
        allReviews
          .filter((r) => localYmdFromIso(r?.createdAt) === dateYmd)
          .map((r) => normalizeLoginId(r?.subjectLoginId))
          .filter(Boolean),
      );

      let subjectIds = Object.keys(accounts)
        .map((k) => resolveAccountRow(accounts, k).canonId)
        .filter(Boolean);

      if (todayOnly) {
        subjectIds = subjectIds.filter((id) => todaySubjectSet.has(id));
      }

      let rows = subjectIds
        .map((lid) => buildMemberRatingSummaryRow(lid, accounts, allReviews, dateYmd))
        .filter(Boolean);

      if (memberType === 'Worker' || memberType === 'worker' || memberType === '개인') {
        rows = rows.filter((r) => r.role === 'Worker');
      } else if (memberType === 'Employer' || memberType === 'employer' || memberType === '기업') {
        rows = rows.filter((r) => r.role === 'Employer');
      }

      if (q) {
        rows = rows.filter((r) => {
          const blob = [
            r.loginId,
            r.memberNo,
            r.displayName,
            r.name,
            r.tradeName,
            r.sourceMenuLabel,
            ...(Array.isArray(r.sourceMenus) ? r.sourceMenus : []),
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          return blob.includes(q);
        });
      }

      rows.sort((a, b) => {
        const na = String(a.memberNo || a.loginId);
        const nb = String(b.memberNo || b.loginId);
        return na.localeCompare(nb, 'ko');
      });

      const total = rows.length;
      const slice = rows.slice(offset, offset + limit).map((row, i) => ({
        ...row,
        rowNo: offset + i + 1,
      }));

      return res.json({ items: slice, total, offset, limit, date: dateYmd, todayOnly });
    } catch (e) {
      console.error('[reg] getAdminMemberRatingSummary', e);
      return res.status(500).json({ message: '평점 목록을 불러오지 못했습니다.' });
    }
  }

  /** GET 관리자: 평점관리 상세 — 가입 프로필 + 본인 작성 리뷰(날짜별) */
  async function getAdminMemberRatingDetail(req, res) {
    try {
      const loginId = normalizeLoginId(req.params.loginId);
      if (!loginId) return res.status(400).json({ message: '회원 ID가 필요합니다.' });
      const dateYmd = String(req.query.date || '').trim() || todayLocalYmd();

      const accounts = await readAccounts();
      const { canonId, acc } = resolveAccountRow(accounts, loginId);
      if (!acc) return res.status(404).json({ message: '회원을 찾을 수 없습니다.' });

      const doc = await readMemberReviewsDoc();
      const allReviews = doc.reviews.filter((r) => r && r.id);
      const summary = buildMemberRatingSummaryRow(canonId, accounts, allReviews, dateYmd);
      const member = memberProfileForAdminRatingDetail(canonId, acc);

      const authored = allReviews
        .filter((r) => normalizeLoginId(r?.authorLoginId) === canonId)
        .map((r) => enrichMemberReviewRow(r, accounts))
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

      const groupMap = new Map();
      for (const row of authored) {
        const d = localYmdFromIso(row.createdAt) || 'unknown';
        if (!groupMap.has(d)) groupMap.set(d, []);
        groupMap.get(d).push(row);
      }
      const reviewGroups = [...groupMap.entries()]
        .sort((a, b) => b[0].localeCompare(a[0]))
        .map(([date, items]) => ({ date, items }));

      const receivedReviews = allReviews
        .filter((r) => normalizeLoginId(r?.subjectLoginId) === canonId)
        .map((r) => enrichMemberReviewRow(r, accounts))
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

      return res.json({
        member,
        summary,
        reviewGroups,
        receivedReviews,
        date: dateYmd,
      });
    } catch (e) {
      console.error('[reg] getAdminMemberRatingDetail', e);
      return res.status(500).json({ message: '평점 상세를 불러오지 못했습니다.' });
    }
  }

  /** GET 회원: 서버 포인트 잔액 (모바일 결제 화면 동기화) */
  async function getMemberWalletBalance(req, res) {
    try {
      const auth = String(req.headers.authorization || '');
      const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
      if (!bearer || !bearer.startsWith('ilkkun-')) {
        return res.status(401).json({ message: '앱 로그인이 필요합니다.' });
      }
      const row = resolveMemberSessionRow(bearer);
      if (!row) {
        return res.status(401).json({ message: '세션이 만료되었습니다. 다시 로그인해 주세요.' });
      }
      const loginId = normalizeLoginId(row.loginId);
      const accounts = await readAccounts();
      const acc = accounts[loginId];
      if (!acc) return res.status(404).json({ message: '계정을 찾을 수 없습니다.' });
      const pointBalanceWon = Math.max(0, Math.floor(Number(acc.pointBalanceWon) || 0));
      return res.json({ pointBalanceWon });
    } catch (e) {
      console.error('[reg] getMemberWalletBalance', e);
      return res.status(500).json({ message: '잔액을 불러오지 못했습니다.' });
    }
  }

  /** POST 회원: 글 등록비 등 포인트 차감 (ilkkun-* 세션) */
  async function postMemberWalletSpend(req, res) {
    try {
      const auth = String(req.headers.authorization || '');
      const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
      if (!bearer || !bearer.startsWith('ilkkun-')) {
        return res.status(401).json({ message: '앱 로그인이 필요합니다.' });
      }
      const row = resolveMemberSessionRow(bearer);
      if (!row) {
        return res.status(401).json({ message: '세션이 만료되었습니다. 다시 로그인해 주세요.' });
      }
      const loginId = normalizeLoginId(row.loginId);
      const amountWon = Math.floor(Number(req.body?.amountWon ?? req.body?.amount ?? 0));
      if (!Number.isFinite(amountWon) || amountWon <= 0) {
        return res.status(400).json({ message: '차감 금액이 올바르지 않습니다.' });
      }
      const result = await applyMemberPointDelta({
        loginId,
        direction: 'debit',
        amountWon,
        idempotencyKey: String(req.body?.idempotencyKey || '').trim(),
        kind: 'listing_fee',
        memo: String(req.body?.memo || '등록비').trim().slice(0, 400),
      });
      if (!result.ok) {
        return res.status(pointDeltaHttpStatus(result.code)).json({
          message: result.message,
          ...(result.pointBalanceWon != null ? { pointBalanceWon: result.pointBalanceWon } : {}),
        });
      }
      return res.json({
        ok: true,
        pointBalanceWon: result.pointBalanceWon,
        ledgerId: result.ledgerId,
        ...(result.idempotent ? { idempotent: true } : {}),
      });
    } catch (e) {
      console.error('[reg] postMemberWalletSpend', e);
      return res.status(500).json({ message: '포인트 처리에 실패했습니다.' });
    }
  }

  /** POST 회원: 등록 취소 등 포인트 환불 (ilkkun-* 세션) */
  async function postMemberWalletCredit(req, res) {
    try {
      const auth = String(req.headers.authorization || '');
      const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
      if (!bearer || !bearer.startsWith('ilkkun-')) {
        return res.status(401).json({ message: '앱 로그인이 필요합니다.' });
      }
      const row = resolveMemberSessionRow(bearer);
      if (!row) {
        return res.status(401).json({ message: '세션이 만료되었습니다. 다시 로그인해 주세요.' });
      }
      const loginId = normalizeLoginId(row.loginId);
      const amountWon = Math.floor(Number(req.body?.amountWon ?? req.body?.amount ?? 0));
      if (!Number.isFinite(amountWon) || amountWon <= 0) {
        return res.status(400).json({ message: '환불 금액이 올바르지 않습니다.' });
      }
      const result = await applyMemberPointDelta({
        loginId,
        direction: 'credit',
        amountWon,
        idempotencyKey: String(req.body?.idempotencyKey || '').trim(),
        kind: 'etc',
        memo: String(req.body?.memo || '환불').trim().slice(0, 400),
      });
      if (!result.ok) {
        return res.status(pointDeltaHttpStatus(result.code)).json({ message: result.message });
      }
      return res.json({
        ok: true,
        pointBalanceWon: result.pointBalanceWon,
        ledgerId: result.ledgerId,
        ...(result.idempotent ? { idempotent: true } : {}),
      });
    } catch (e) {
      console.error('[reg] postMemberWalletCredit', e);
      return res.status(500).json({ message: '포인트 환불에 실패했습니다.' });
    }
  }

  /** GET /api/admin/member-directory — 승인 대기(검수중) + 승인된 계정(전체회원 소스) */
  async function getAdminMemberDirectory(_req, res) {
    try {
      const pending = await readPending();
      const pendingItems = pending
        .filter((p) => p.status === 'pending_review')
        .map((p) => ({
          requestId: p.requestId,
          loginId: p.loginId,
          submittedAt: p.submittedAt,
          status: p.status,
          profile: p.profile,
          pointBalanceWon: Math.max(0, Math.floor(Number(p.profile?.pointBalanceWon) || 0)),
        }));
      const accounts = await readAccounts();
      const approved = Object.entries(accounts).map(([loginId, acc]) => ({
        loginId,
        approvedAt: acc.approvedAt || null,
        pointBalanceWon: Math.max(0, Math.floor(Number(acc.pointBalanceWon) || 0)),
        user: mapProfileToApprovedUser(loginId, acc),
      }));
      res.json({ pending: pendingItems, approved });
    } catch (e) {
      console.error('[reg] getAdminMemberDirectory', e);
      res.status(500).json({ message: '회원 목록을 불러오지 못했습니다.' });
    }
  }

  /** v2 다중채팅 회원 검색용 — 승인 회원 + (이름, 상호, 전화번호) 평탄화 */
  async function listApprovedMembersFlat() {
    try {
      const accounts = await readAccounts();
      return Object.entries(accounts).map(([loginId, acc]) => {
        const u = mapProfileToApprovedUser(loginId, acc);
        return {
          memberId: loginId,
          name: String(u.name || '').trim(),
          tradeName: String(u.tradeName || '').trim(),
          phone: String(u.phone || '').trim(),
          role: String(u.role || ''),
        };
      });
    } catch (e) {
      console.error('[reg] listApprovedMembersFlat', e);
      return [];
    }
  }

  async function getRegistrationStoreCounts() {
    const pending = await readPending();
    const accounts = await readAccounts();
    const notifications = await readNotificationsStore();
    const accountUsers = accounts && typeof accounts === 'object' ? Object.keys(accounts).length : 0;
    const notificationUsers =
      notifications && typeof notifications === 'object' ? Object.keys(notifications).length : 0;
    const notificationItems = notificationUsers
      ? Object.values(notifications).reduce((sum, arr) => {
          const n = Array.isArray(arr) ? arr.length : 0;
          return sum + n;
        }, 0)
      : 0;
    return {
      pendingCount: Array.isArray(pending) ? pending.length : 0,
      accountUsers,
      notificationUsers,
      notificationItems,
    };
  }

  async function computeSignupRegionStats() {
    const accounts = await readAccounts();
    return buildSignupRegionStats(accounts);
  }

  async function computeSignupMonthlyStats(year) {
    const accounts = await readAccounts();
    const y = Number.isFinite(Number(year)) ? Number(year) : new Date().getFullYear();
    return buildSignupMonthlyStats(accounts, y);
  }

  async function purgeRegistrationStores({ dryRun = true } = {}) {
    const before = await getRegistrationStoreCounts();
    if (!dryRun) {
      await writePending([]);
      await writeAccounts({});
      await writeNotificationsStore({});
    }
    const after = dryRun
      ? before
      : {
          pendingCount: 0,
          accountUsers: 0,
          notificationUsers: 0,
          notificationItems: 0,
        };
    return { before, after, dryRun };
  }

  /** 로그인 id(소문자) → 회원번호. 커뮤니티 관리자 목록 등에서 작성자 회원번호 보강용 */
  async function getApprovedMemberNoByLoginIdMap() {
    try {
      const accounts = await readAccounts();
      const out = Object.create(null);
      for (const [loginId, acc] of Object.entries(accounts)) {
        const key = normalizeLoginId(loginId);
        if (!key) continue;
        const p = acc?.profile && typeof acc.profile === 'object' ? acc.profile : {};
        const memberNo = String(p.memberNo || p.member_no || '').trim();
        if (memberNo) out[key] = memberNo;
      }
      return out;
    } catch (e) {
      console.error('[reg] getApprovedMemberNoByLoginIdMap', e);
      return Object.create(null);
    }
  }

  /**
   * 로그인 id(소문자) → { memberNo, accountType } 맵.
   * 잡 목록(`GET /api/jobs`) 등에서 작성자 회원번호·기업/개인 구분을 join 으로 채우는 데 사용.
   */
  function listingImageFromAccountProfile(acc) {
    const p = acc?.profile && typeof acc.profile === 'object' ? acc.profile : {};
    const imgs = p.images && typeof p.images === 'object' ? p.images : {};
    const isEmployer = String(acc?.role || '').toUpperCase() === 'EMPLOYER';
    if (isEmployer) {
      // 기업: 목록 대표는 매장사진만 (사업자등록증·profile 로 대체하지 않음)
      return String(imgs.storePhoto || p.storePhoto || '').trim();
    }
    return String(
      imgs.profile || imgs.idPhoto || p.idPhoto || p.profilePhoto || p.profilePhotoUrl || p.image || '',
    ).trim();
  }

  /** 가입 서류 이미지 — 관리자 매칭상세·내정보와 동일 키 */
  function signupImagesFromAccountProfile(acc) {
    const p = acc?.profile && typeof acc.profile === 'object' ? acc.profile : {};
    const imgs = p.images && typeof p.images === 'object' && !Array.isArray(p.images) ? { ...p.images } : {};
    const out = {};
    for (const k of ['profile', 'license', 'alien', 'certificate', 'businessReg', 'storePhoto']) {
      const v = String(imgs[k] || '').trim();
      if (v) out[k] = v;
    }
    return out;
  }

  /** jobs join·관리자 관제 — 작성자 표시명·연락처·주소 등 */
  function memberJoinInfoFromAccount(acc) {
    const p = acc?.profile && typeof acc.profile === 'object' ? acc.profile : {};
    const memberNo = String(p.memberNo || p.member_no || '').trim();
    const accountType = String(acc?.role || '').toUpperCase() === 'EMPLOYER' ? 'EMPLOYER' : 'WORKER';
    const listingImage = listingImageFromAccountProfile(acc);
    const images = signupImagesFromAccountProfile(acc);
    const averageRating = profileAverageRating(acc);
    const name = String(p.name || acc.name || '').trim();
    const tradeName = String(
      p.tradeName || p.business?.name || p.businessName || p.storeName || '',
    ).trim();
    const phone = String(p.phone || p.mobile || '').trim();
    const address = memberSignupAddressFromProfile(p, acc?.role);
    const detailAddress = String(p.detailAddress || p.businessDetailAddress || '').trim();
    const emailLocal = String(p.emailLocal || '').trim();
    const emailDomain = String(p.emailDomain || '').trim();
    const email =
      emailLocal && emailDomain ? `${emailLocal}@${emailDomain}` : String(p.email || '').trim();
    const biz = p.business && typeof p.business === 'object' ? p.business : null;
    return {
      memberNo: memberNo || '',
      accountType,
      listingImage,
      images,
      name,
      tradeName,
      phone,
      address,
      detailAddress,
      email,
      businessNumber: String(biz?.number || p.businessRegistrationNumber || p.bizRegNo || '').trim(),
      businessPhone: String(p.storePhone || biz?.phone || phone || '').trim(),
      role: accountType === 'EMPLOYER' ? 'Employer' : 'Worker',
      ...(averageRating != null ? { averageRating } : {}),
    };
  }

  async function getMemberJoinInfoMap() {
    try {
      const accounts = await readAccounts();
      const out = Object.create(null);
      for (const [loginId, acc] of Object.entries(accounts)) {
        const key = normalizeLoginId(loginId);
        if (!key) continue;
        out[key] = memberJoinInfoFromAccount(acc);
      }
      return out;
    } catch (e) {
      console.error('[reg] getMemberJoinInfoMap', e);
      return Object.create(null);
    }
  }

  function personalSignupAddressFromProfile(p) {
    const joined = [String(p.addressMain || '').trim(), String(p.detailAddress || '').trim()]
      .filter(Boolean)
      .join(' ')
      .trim();
    if (joined) return joined;
    const legacy = String(p.address || '')
      .replace(/\s*\(내\s*위치\)\s*/gi, '')
      .trim();
    if (legacy) return legacy;
    const biz = p.business && typeof p.business === 'object' ? p.business : null;
    return String(biz?.address || '').trim();
  }

  function employerSignupAddressFromProfile(p) {
    const biz = p.business && typeof p.business === 'object' ? p.business : null;
    const bizAddr = String(biz?.address || '').trim();
    if (bizAddr) return bizAddr;
    const busMain = String(p.businessAddressMain || '').trim();
    const busDet = String(p.businessDetailAddress || '').trim();
    if (busMain || busDet) return [busMain, busDet].filter(Boolean).join(' ').trim();
    return personalSignupAddressFromProfile(p);
  }

  function isEmployerSignupProfile(p, roleHint) {
    if (roleHint) {
      const r = String(roleHint).trim().toUpperCase();
      if (r === 'EMPLOYER' || r === 'CORPORATE') return true;
      if (r === 'WORKER' || r === 'PERSONAL') return false;
    }
    const role = String(p.role || p.accountType || '').trim().toUpperCase();
    if (role === 'EMPLOYER' || role === 'CORPORATE' || role === '기업' || role === '기업회원') {
      return true;
    }
    if (role === 'WORKER' || role === 'PERSONAL' || role === '개인' || role === '개인회원') {
      return false;
    }
    const biz = p.business && typeof p.business === 'object' ? p.business : null;
    const hasBiz = Boolean(
      String(biz?.address || '').trim() || p.businessAddressMain || p.businessDetailAddress,
    );
    const hasPersonal = Boolean(p.addressMain || p.detailAddress);
    if (hasPersonal && !hasBiz) return false;
    if (hasBiz && !hasPersonal) return true;
    return hasBiz;
  }

  function memberSignupAddressFromProfile(p, roleHint) {
    if (!p || typeof p !== 'object') return '';
    return isEmployerSignupProfile(p, roleHint)
      ? employerSignupAddressFromProfile(p)
      : personalSignupAddressFromProfile(p);
  }

  function parseProfileGeo(profile) {
    if (!profile || typeof profile !== 'object') return undefined;
    const g = profile.geo;
    if (!g || typeof g !== 'object') return undefined;
    const lat = Number(g.lat);
    const lng = Number(g.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return undefined;
    const source = String(g.source || '').trim();
    const out = { lat, lng };
    if (source === 'kakao' || source === 'naver' || source === 'manual') out.source = source;
    return out;
  }

  /** 매칭 지도·MH 스냅샷 — 승인 회원 가입 주소(도로명+상세) + profile.geo */
  async function getMemberSignupAddressAndGeoByLoginId(loginIdRaw) {
    try {
      const lid = normalizeLoginId(String(loginIdRaw || '').trim());
      if (!lid) return { address: '', geo: undefined };
      const accounts = await readAccounts();
      const { acc } = resolveAccountRow(accounts, lid);
      if (!acc) return { address: '', geo: undefined };
      const p = acc?.profile && typeof acc.profile === 'object' ? acc.profile : {};
      return {
        address: memberSignupAddressFromProfile(p, acc.role) || '',
        geo: parseProfileGeo(p),
      };
    } catch (e) {
      console.error('[reg] getMemberSignupAddressAndGeoByLoginId', e);
      return { address: '', geo: undefined };
    }
  }

  /** 매칭 지도·MH 스냅샷 — 승인 회원 가입 주소(도로명+상세) */
  async function getMemberSignupAddressByLoginId(loginIdRaw) {
    const { address } = await getMemberSignupAddressAndGeoByLoginId(loginIdRaw);
    return address;
  }

  /** 로그인 id 한 건의 회원번호·역할(기업/개인). POST /api/jobs 강제 주입 등에 사용 */
  async function getMemberJoinInfoByLoginId(loginIdRaw) {
    try {
      const lid = normalizeLoginId(String(loginIdRaw || '').trim());
      if (!lid) return null;
      
      const now = Date.now();
      const cached = memberJoinInfoCache.get(lid);
      if (cached && cached.exp > now) {
        return cached.data;
      }

      const accounts = await readAccounts();
      const { acc } = resolveAccountRow(accounts, lid);
      if (!acc) return null;
      const data = memberJoinInfoFromAccount(acc);
      memberJoinInfoCache.set(lid, { exp: now + 10 * 60 * 1000, data });
      return data;
    } catch (e) {
      console.error('[reg] getMemberJoinInfoByLoginId', e);
      return null;
    }
  }

  /**
   * 관리자 화면(전체회원관리) 에서 승인된 회원 프로필을 부분 갱신.
   * `memberNo` 가 비어 있는 기존 회원에게도 호출 시점에 발번이 가능합니다.
   * - `patch.memberNo` 가 빈문자열/null 이면 무시 (실수로 지워버리는 것을 방지)
   * - `assignMemberNoIfMissing: true` 면 현재 빈값일 때만 자동 발번
   */
  async function patchApprovedMemberProfile(loginIdRaw, patch, { assignMemberNoIfMissing = false } = {}) {
    const lid = normalizeLoginId(String(loginIdRaw || '').trim());
    if (!lid) return { ok: false, code: 'BAD_LOGIN_ID', message: 'loginId 가 필요합니다.' };
    const accounts = await readAccounts();
    const { canonId, acc } = resolveAccountRow(accounts, lid);
    if (!acc) {
      return { ok: false, code: 'NOT_FOUND', message: '승인된 계정을 찾을 수 없습니다.' };
    }
    const oldProfile = acc.profile && typeof acc.profile === 'object' ? acc.profile : {};
    const patchObj = patch && typeof patch === 'object' && !Array.isArray(patch) ? patch : {};

    /** memberNo 정책: 비어있을 때만 자동 발번하거나, patch 가 비어있지 않은 문자열이면 덮어쓰기 */
    let memberNoOut = String(oldProfile.memberNo || oldProfile.member_no || '').trim();
    const patchMemberNo = patchObj.memberNo;
    if (typeof patchMemberNo === 'string' && patchMemberNo.trim()) {
      memberNoOut = patchMemberNo.trim();
    } else if (assignMemberNoIfMissing && !memberNoOut) {
      memberNoOut = nextMemberNoForRole(accounts, acc.role);
    }

    const allowedKeys = [
      'name',
      'phone',
      'address',
      'addressMain',
      'detailAddress',
      'businessAddressMain',
      'businessDetailAddress',
      'introduction',
      'tradeName',
      'storeName',
      'businessName',
      'storePhone',
      'age',
      'jobCategory',
      'isForeigner',
      'images',
      'business',
      'geo',
      'registrationNumberFront',
      'registrationNumberBack',
      'emailLocal',
      'emailDomain',
      'email',
      'phoneCarrier',
      'status',
      'rejectReason',
      'suspendFrom',
      'suspendUntil',
      'withdrawnAt',
      'withdrawReason',
    ];
    const nextProfile = { ...oldProfile };
    for (const k of allowedKeys) {
      if (k in patchObj && patchObj[k] !== undefined) {
        nextProfile[k] = patchObj[k];
      }
    }
    if (memberNoOut) nextProfile.memberNo = memberNoOut;
    nextProfile.id = canonId;

    let nextRole = acc.role;
    const rolePatch = String(patchObj.role || '').trim();
    if (rolePatch === 'Employer' || rolePatch === 'EMPLOYER') {
      nextRole = 'EMPLOYER';
      nextProfile.role = 'Employer';
    } else if (rolePatch === 'Worker' || rolePatch === 'WORKER') {
      nextRole = 'WORKER';
      nextProfile.role = 'Worker';
    }

    const nextAcc = {
      ...acc,
      role: nextRole,
      profile: nextProfile,
      name: String(patchObj.name || acc.name || nextProfile.name || canonId),
      status: String(nextProfile.status || acc.status || 'Active'),
    };
    accounts[canonId] = nextAcc;
    await writeAccounts(accounts);
    clearMemberJoinInfoCache(canonId);
    return {
      ok: true,
      loginId: canonId,
      memberNo: memberNoOut || null,
      profile: stripPasswordFromProfile(nextProfile),
    };
  }

  /** GET /api/jobs — 매칭내역 신청자 증명사진 보강(accounts.profile) */
  async function getRegistrationAccountsSnapshot() {
    try {
      return await readAccounts();
    } catch (e) {
      console.error('[reg] getRegistrationAccountsSnapshot', e);
      return {};
    }
  }

  return {
    issueAccountRecoverySmsToken,
    postAccountRecoveryLookup,
    postAccountRecoveryPassword,
    postRegistration,
    getAdminRegistrations,
    postApprove,
    postReject,
    postLoginLocal,
    getMeFileAuth,
    enrichUsersMePayload,
    getMemberNotifications,
    getMemberApprovalNotifications,
    postMarkNotificationRead,
    getAdminMemberDirectory,
    getBearerLoginId,
    getMobileSessionMetrics,
    notifyMemberInApp,
    listApprovedMembersFlat,
    postMemberWithdraw,
    postAdminForceWithdraw,
    deleteAdminWithdrawnMember,
    getRegistrationStoreCounts,
    computeSignupRegionStats,
    computeSignupMonthlyStats,
    purgeRegistrationStores,
    getApprovedMemberNoByLoginIdMap,
    getMemberJoinInfoMap,
    getMemberJoinInfoByLoginId,
    getMemberSignupAddressByLoginId,
    getMemberSignupAddressAndGeoByLoginId,
    getRegistrationAccountsSnapshot,
    patchApprovedMemberProfile,
    getAdminMemberPointProfile,
    postAdminMemberPointAdjust,
    getAdminMemberPointLedger,
    getAdminMemberReviews,
    patchAdminMemberReview,
    deleteAdminMemberReview,
    getAdminMemberRatingSummary,
    getAdminMemberRatingDetail,
    getMemberWalletBalance,
    postMemberWalletSpend,
    postMemberWalletCredit,
    /** 수수료(등록비·매칭비) 결제·환급에서 쓰는 원자 포인트 증감 */
    applyMemberPointDelta,
    getMemberPointBalanceWon,
    readyMemberSessions: () => memberSessionsReady,
  };
}
