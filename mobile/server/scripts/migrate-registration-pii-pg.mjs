/**
 * PostgreSQL `registration_docs` 의 `accounts` / `pending` JSON 안
 * 회원 프로필 민감 필드(휴대폰·주민번호·사업장 phone)를 AES-256-GCM 으로 일괄 암호화합니다.
 *
 * 사전 조건: `ILKKUN_PII_ENCRYPTION_KEY` 설정(운영 키와 동일해야 이후 서버가 복호화 가능).
 *
 * 사용 예 (mobile 루트, .env 에 DATABASE_URL·키가 있을 때):
 *   node server/scripts/migrate-registration-pii-pg.mjs --dry-run
 *   node server/scripts/migrate-registration-pii-pg.mjs --apply
 *
 * `--dry-run`(기본): 변경 건수만 출력, DB 쓰기 없음.
 * `--apply`: 실제 UPDATE.
 */
import 'dotenv/config';
import pg from 'pg';
import { encryptProfilePiiFieldsInPlace, isPiiEncryptionActive } from '../piiFieldCrypto.mjs';

const APPLY = process.argv.includes('--apply');

function cloneJson(x) {
  return JSON.parse(JSON.stringify(x));
}

function encryptProfilesInAccountsBody(body) {
  if (!body || typeof body !== 'object' || !body.users || typeof body.users !== 'object') {
    return { changed: 0, next: body };
  }
  const next = cloneJson(body);
  let changed = 0;
  for (const acc of Object.values(next.users)) {
    if (acc && typeof acc === 'object' && acc.profile && typeof acc.profile === 'object') {
      const before = JSON.stringify(acc.profile);
      encryptProfilePiiFieldsInPlace(acc.profile);
      if (JSON.stringify(acc.profile) !== before) changed += 1;
    }
  }
  return { changed, next };
}

function encryptProfilesInPendingBody(body) {
  if (!Array.isArray(body)) return { changed: 0, next: body };
  const next = cloneJson(body);
  let changed = 0;
  for (const row of next) {
    if (row && row.profile && typeof row.profile === 'object') {
      const before = JSON.stringify(row.profile);
      encryptProfilePiiFieldsInPlace(row.profile);
      if (JSON.stringify(row.profile) !== before) changed += 1;
    }
  }
  return { changed, next };
}

async function main() {
  if (!isPiiEncryptionActive()) {
    console.error('[migrate-pii] ILKKUN_PII_ENCRYPTION_KEY 가 설정되어 있어야 합니다.');
    process.exit(1);
  }
  const url = process.env.ILKKUN_DATABASE_URL || process.env.DATABASE_URL;
  if (!url || !String(url).trim()) {
    console.error('[migrate-pii] ILKKUN_DATABASE_URL 또는 DATABASE_URL 이 필요합니다.');
    process.exit(1);
  }

  const pool = new pg.Pool({ connectionString: url });
  try {
    let totalProfiles = 0;
    for (const docKey of ['accounts', 'pending']) {
      const { rows } = await pool.query(
        'SELECT body FROM registration_docs WHERE doc_key = $1',
        [docKey],
      );
      if (!rows[0]) {
        console.log(`[migrate-pii] ${docKey}: row 없음 — 스킵`);
        continue;
      }
      let body = rows[0].body;
      if (typeof body === 'string') {
        try {
          body = JSON.parse(body);
        } catch {
          console.error(`[migrate-pii] ${docKey}: body JSON 파싱 실패`);
          continue;
        }
      }
      const fn = docKey === 'accounts' ? encryptProfilesInAccountsBody : encryptProfilesInPendingBody;
      const { changed, next } = fn(body);
      totalProfiles += changed;
      console.log(
        `[migrate-pii] ${docKey}: 암호화 대상 프로필 ${changed}건 (${APPLY ? '적용' : '드라이런'})`,
      );
      if (APPLY && changed > 0) {
        await pool.query(
          `INSERT INTO registration_docs (doc_key, body, updated_at)
           VALUES ($1, $2::jsonb, now())
           ON CONFLICT (doc_key) DO UPDATE SET body = EXCLUDED.body, updated_at = now()`,
          [docKey, JSON.stringify(next)],
        );
        console.log(`[migrate-pii] ${docKey}: UPDATE 완료`);
      }
    }
    if (!APPLY) {
      console.log('[migrate-pii] 드라이런만 수행했습니다. 반영하려면 동일 명령에 --apply 를 붙이세요.');
    } else {
      console.log(`[migrate-pii] 완료(총 ${totalProfiles} 프로필에서 필드 변경).`);
    }
  } finally {
    await pool.end();
  }
}

await main();
