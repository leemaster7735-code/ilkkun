/**
 * 회원 프로필 내 민감 필드(휴대폰·주민번호·사업장 연락처) 저장소 암호화.
 * - 알고리즘: AES-256-GCM
 * - 키: 환경변수 ILKKUN_PII_ENCRYPTION_KEY (64자 hex 또는 32바이트 base64 또는 임의 문자열→SHA-256)
 * - 키 미설정 시: 저장/로드 모두 평문(기존 동작), 암호문(`pii1:` 접두)만 있을 때는 복호화 시도
 */
import crypto from 'crypto';

const PII_PREFIX = 'pii1:';

let _cachedMasterKeyBuf = undefined;

function masterKeyBuf() {
  if (_cachedMasterKeyBuf !== undefined) return _cachedMasterKeyBuf;
  const raw = String(process.env.ILKKUN_PII_ENCRYPTION_KEY || '').trim();
  if (!raw) {
    _cachedMasterKeyBuf = null;
    return null;
  }
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    const b = Buffer.from(raw, 'hex');
    if (b.length === 32) {
      _cachedMasterKeyBuf = b;
      return b;
    }
  }
  try {
    const b64 = Buffer.from(raw, 'base64');
    if (b64.length === 32) {
      _cachedMasterKeyBuf = b64;
      return b64;
    }
  } catch {
    /* ignore */
  }
  _cachedMasterKeyBuf = crypto.createHash('sha256').update(raw, 'utf8').digest();
  return _cachedMasterKeyBuf;
}

export function isPiiEncryptionActive() {
  return masterKeyBuf() != null;
}

/** @param {string|undefined|null} plain */
export function encryptPiiField(plain) {
  const key = masterKeyBuf();
  if (!key) return plain == null ? plain : String(plain);
  const pt = Buffer.from(plain == null ? '' : String(plain), 'utf8');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(pt), cipher.final()]);
  const tag = cipher.getAuthTag();
  return PII_PREFIX + Buffer.concat([iv, tag, enc]).toString('base64url');
}

/** @param {string|undefined|null} stored */
export function decryptPiiField(stored) {
  const s = stored == null ? '' : String(stored);
  if (!s.startsWith(PII_PREFIX)) return s;
  const key = masterKeyBuf();
  if (!key) {
    console.error('[pii] encrypted value on disk but ILKKUN_PII_ENCRYPTION_KEY is not set');
    return '';
  }
  try {
    const raw = Buffer.from(s.slice(PII_PREFIX.length), 'base64url');
    if (raw.length < 12 + 16) return '';
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const data = raw.subarray(28);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch (e) {
    console.error('[pii] decrypt failed', e);
    return '';
  }
}

function encIfNeeded(val) {
  if (val == null) return val;
  const s = String(val);
  if (!s) return val;
  if (s.startsWith(PII_PREFIX)) return val;
  return encryptPiiField(s);
}

function decIfNeeded(val) {
  if (val == null) return val;
  const s = String(val);
  if (!s.startsWith(PII_PREFIX)) return val;
  return decryptPiiField(s);
}

/** 저장 직전 — 프로필 객체를 변형 */
export function encryptProfilePiiFieldsInPlace(p) {
  if (!p || typeof p !== 'object') return;
  if (typeof p.phone === 'string') p.phone = encIfNeeded(p.phone);
  if (typeof p.registrationNumberFront === 'string') p.registrationNumberFront = encIfNeeded(p.registrationNumberFront);
  if (typeof p.registrationNumberBack === 'string') p.registrationNumberBack = encIfNeeded(p.registrationNumberBack);
  if (p.business && typeof p.business === 'object' && typeof p.business.phone === 'string') {
    p.business = { ...p.business, phone: encIfNeeded(p.business.phone) };
  }
}

/** 로드 직후 — 프로필 객체를 변형 */
export function decryptProfilePiiFieldsInPlace(p) {
  if (!p || typeof p !== 'object') return;
  if (typeof p.phone === 'string') p.phone = decIfNeeded(p.phone);
  if (typeof p.registrationNumberFront === 'string') p.registrationNumberFront = decIfNeeded(p.registrationNumberFront);
  if (typeof p.registrationNumberBack === 'string') p.registrationNumberBack = decIfNeeded(p.registrationNumberBack);
  if (p.business && typeof p.business === 'object' && typeof p.business.phone === 'string') {
    p.business = { ...p.business, phone: decIfNeeded(p.business.phone) };
  }
}
