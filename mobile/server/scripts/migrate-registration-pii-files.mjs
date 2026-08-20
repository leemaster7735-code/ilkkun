#!/usr/bin/env node
/**
 * 파일 기반 레거시: `server/data/registration-accounts.json`, `registration-pending.json`
 * 안의 회원 프로필 민감 필드를 AES-256-GCM 으로 일괄 암호화합니다.
 *
 * DATA_DIR: 인자(1) > 환경변수 ILKKUN_DATA_DIR > `<cwd>/server/data`
 *
 *   ILKKUN_PII_ENCRYPTION_KEY=... node server/scripts/migrate-registration-pii-files.mjs --dry-run
 *   ILKKUN_PII_ENCRYPTION_KEY=... node server/scripts/migrate-registration-pii-files.mjs --apply
 *   ILKKUN_PII_ENCRYPTION_KEY=... node server/scripts/migrate-registration-pii-files.mjs /var/www/data --apply
 */
import 'dotenv/config';
import fs from 'fs/promises';
import path from 'path';
import { encryptProfilePiiFieldsInPlace, isPiiEncryptionActive } from '../piiFieldCrypto.mjs';

const APPLY = process.argv.includes('--apply');
const posArgs = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const DATA_DIR = path.resolve(
  posArgs[0] || process.env.ILKKUN_DATA_DIR || path.join(process.cwd(), 'server', 'data'),
);

const ACCOUNTS = path.join(DATA_DIR, 'registration-accounts.json');
const PENDING = path.join(DATA_DIR, 'registration-pending.json');

function cloneJson(x) {
  return JSON.parse(JSON.stringify(x));
}

function encryptProfilesInAccountsBody(body) {
  if (!body || typeof body !== 'object') return { changed: 0, next: body };
  const users = body.users && typeof body.users === 'object' ? body.users : null;
  if (!users) return { changed: 0, next: body };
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

async function readJsonFile(file) {
  try {
    const raw = await fs.readFile(file, 'utf8');
    return JSON.parse(raw);
  } catch (e) {
    if (e && e.code === 'ENOENT') return null;
    throw e;
  }
}

async function main() {
  if (!isPiiEncryptionActive()) {
    console.error('[migrate-pii-files] ILKKUN_PII_ENCRYPTION_KEY 가 필요합니다.');
    process.exit(1);
  }

  console.log('[migrate-pii-files] DATA_DIR =', DATA_DIR);
  let total = 0;

  const accBody = await readJsonFile(ACCOUNTS);
  if (accBody) {
    const { changed, next } = encryptProfilesInAccountsBody(accBody);
    total += changed;
    console.log(
      `[migrate-pii-files] registration-accounts.json: 변경 프로필 ${changed}건 (${APPLY ? '적용' : '드라이런'})`,
    );
    if (APPLY && changed > 0) {
      await fs.writeFile(ACCOUNTS, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
      console.log('[migrate-pii-files] registration-accounts.json 저장됨');
    }
  } else {
    console.log('[migrate-pii-files] registration-accounts.json 없음 — 스킵');
  }

  const pendBody = await readJsonFile(PENDING);
  if (pendBody) {
    const { changed, next } = encryptProfilesInPendingBody(pendBody);
    total += changed;
    console.log(
      `[migrate-pii-files] registration-pending.json: 변경 프로필 ${changed}건 (${APPLY ? '적용' : '드라이런'})`,
    );
    if (APPLY && changed > 0) {
      await fs.writeFile(PENDING, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
      console.log('[migrate-pii-files] registration-pending.json 저장됨');
    }
  } else {
    console.log('[migrate-pii-files] registration-pending.json 없음 — 스킵');
  }

  if (!APPLY) {
    console.log('[migrate-pii-files] 드라이런만 수행. 반영: 동일 명령에 --apply');
  } else {
    console.log(`[migrate-pii-files] 완료(총 ${total} 프로필에서 필드 변경).`);
  }
}

await main();
