/**
 * 민감한 remote-config 문서: DB(JSONB) 저장 시 payload 암호화.
 * 키: 환경변수 ILKKUN_SENSITIVE_CONFIG_SECRET (임의 길이 문자열 → scrypt 로 32바이트 도출)
 */

import crypto from 'crypto';

/** adminAccessPermissionStore 와 동일 docId */
export const ADMIN_ACCESS_PERMISSION_DOC_ID = 'admin.settings.access-permission-records';

export const SENSITIVE_REMOTE_CONFIG_DOC_IDS = new Set([ADMIN_ACCESS_PERMISSION_DOC_ID]);

export function deriveSensitiveCipherKey() {
  const secret = String(process.env.ILKKUN_SENSITIVE_CONFIG_SECRET || '').trim();
  if (!secret) return null;
  return crypto.scryptSync(secret, Buffer.from('ilkkun-sens-cfg-v1', 'utf8'), 32);
}

/**
 * @param {object} dataObj — 보통 `{ rows: [...] }`
 */
export function encryptConfigDataPayload(dataObj, key) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plain = Buffer.from(JSON.stringify(dataObj), 'utf8');
  const enc = Buffer.concat([cipher.update(plain), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    __ilkkunEnc: 1,
    a: 'aes-256-gcm',
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    ct: enc.toString('base64'),
  };
}

export function decryptConfigDataPayload(wrapped, key) {
  if (!wrapped || wrapped.__ilkkunEnc !== 1 || wrapped.a !== 'aes-256-gcm') return null;
  const iv = Buffer.from(String(wrapped.iv || ''), 'base64');
  const tag = Buffer.from(String(wrapped.tag || ''), 'base64');
  const ct = Buffer.from(String(wrapped.ct || ''), 'base64');
  if (iv.length !== 12 || tag.length !== 16 || ct.length === 0) return null;
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const dec = Buffer.concat([decipher.update(ct), decipher.final()]);
  return JSON.parse(dec.toString('utf8'));
}

/**
 * 로드 직후: 암호화된 data 를 복호화한 envelope 반환. 레거시 평문 data 는 그대로 통과.
 * @returns {object | null} 복호화 실패 시 null
 */
export function unwrapSensitiveEnvelopeIfNeeded(docId, env) {
  if (!env || typeof env !== 'object') return env;
  if (!SENSITIVE_REMOTE_CONFIG_DOC_IDS.has(docId)) return env;
  const d = env.data;
  if (!d || typeof d !== 'object' || d.__ilkkunEnc !== 1) return env;
  const key = deriveSensitiveCipherKey();
  if (!key) {
    console.error('[remote-config] ILKKUN_SENSITIVE_CONFIG_SECRET 없음 — 복호화 불가:', docId);
    return null;
  }
  try {
    const data = decryptConfigDataPayload(d, key);
    if (!data || typeof data !== 'object') return null;
    return { ...env, data };
  } catch (e) {
    console.error('[remote-config] 민감 문서 복호화 실패:', docId, e);
    return null;
  }
}

/**
 * 저장 직전: data 필드를 암호화 blob 으로 교체한 envelope 반환.
 */
export function prepareSensitiveEnvelopeForStorage(docId, env) {
  if (!env || typeof env !== 'object') return env;
  if (!SENSITIVE_REMOTE_CONFIG_DOC_IDS.has(docId)) return env;
  const key = deriveSensitiveCipherKey();
  if (!key) {
    throw new Error(
      'ILKKUN_SENSITIVE_CONFIG_SECRET 환경변수를 설정해야 관리자 접속 권한 등 민감 설정을 저장할 수 있습니다.',
    );
  }
  const encData = encryptConfigDataPayload(env.data, key);
  return { ...env, data: encData };
}
