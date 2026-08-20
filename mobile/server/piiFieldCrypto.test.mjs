/** AES-GCM PII 필드 — 키 설정 후 라운드트립·프로필 인플레이스 암호화 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';

process.env.ILKKUN_PII_ENCRYPTION_KEY = crypto.randomBytes(32).toString('hex');
const mod = await import('./piiFieldCrypto.mjs');

test('isPiiEncryptionActive when key set', () => {
  assert.equal(mod.isPiiEncryptionActive(), true);
});

test('encrypt / decrypt roundtrip — phone', () => {
  const plain = '01012345678';
  const enc = mod.encryptPiiField(plain);
  assert.match(enc, /^pii1:/);
  assert.equal(mod.decryptPiiField(enc), plain);
});

test('encrypt / decrypt — RRN parts', () => {
  const f = mod.encryptPiiField('900101');
  const b = mod.encryptPiiField('1');
  assert.equal(mod.decryptPiiField(f), '900101');
  assert.equal(mod.decryptPiiField(b), '1');
});

test('encryptProfilePiiFieldsInPlace encrypts then idempotent', () => {
  const p = {
    phone: '01011112222',
    registrationNumberFront: '800101',
    registrationNumberBack: '2',
    business: { number: '', name: '', address: '', phone: '0212345678' },
  };
  mod.encryptProfilePiiFieldsInPlace(p);
  assert.match(p.phone, /^pii1:/);
  assert.match(String(p.registrationNumberFront), /^pii1:/);
  assert.match(String(p.registrationNumberBack), /^pii1:/);
  assert.match(p.business.phone, /^pii1:/);

  const snap = JSON.stringify(p);
  mod.encryptProfilePiiFieldsInPlace(p);
  assert.equal(JSON.stringify(p), snap);
});

test('decryptProfilePiiFieldsInPlace reverses encryptProfile', () => {
  const p = {
    phone: '01099998888',
    registrationNumberFront: '001231',
    registrationNumberBack: '3',
    business: { number: '1', name: 'x', address: 'y', phone: '0311234567' },
  };
  mod.encryptProfilePiiFieldsInPlace(p);
  mod.decryptProfilePiiFieldsInPlace(p);
  assert.equal(p.phone, '01099998888');
  assert.equal(p.registrationNumberFront, '001231');
  assert.equal(p.registrationNumberBack, '3');
  assert.equal(p.business.phone, '0311234567');
});
