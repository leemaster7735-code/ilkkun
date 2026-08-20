#!/usr/bin/env node
/**
 * ilkkun_config 용 안전한 비밀번호(32자 hex) + ALTER ROLE 한 줄 + ILKKUN_DATABASE_URL
 *
 * API 루트가 /var/www/ilkkun-api 이고 server/ 가 그 아래에 있을 때:
 *   cd /var/www/ilkkun-api
 *   node server/print-ilkkun-config-url.mjs
 *
 * (server/scripts/ 는 일부 배포에 없을 수 있어, index.mjs 와 같은 깊이에 둡니다.)
 */
import crypto from 'crypto';

const pw = crypto.randomBytes(16).toString('hex');
const host = process.env.PGHOST || '127.0.0.1';
const port = process.env.PGPORT || '5432';
const db = process.env.PGDATABASE || 'ilkkun';
const user = process.env.PGUSER || 'ilkkun_config';

const url = `postgresql://${user}:${pw}@${host}:${port}/${db}`;
const sql = `ALTER ROLE ${user} WITH PASSWORD '${pw}';`;

console.log('--- 아래를 서버에서 순서대로 실행하세요 (비밀번호는 이 터미널에만 표시됩니다) ---\n');
console.log('# 1) DB 비밀번호 설정 (postgres 슈퍼유저):');
console.log(`sudo -u postgres psql -d ${db} -c "${sql}"\n`);
console.log('# 2) /var/www/ilkkun-api/.env 에 한 줄 추가 또는 기존 줄 교체:');
console.log(`ILKKUN_DATABASE_URL=${url}\n`);
console.log('# 3) Node 재시작:');
console.log('sudo systemctl restart ilkkun-node\n');
console.log('--- 연결 테스트 (선택): ---');
console.log(`PGPASSWORD='${pw}' psql -h ${host} -p ${port} -U ${user} -d ${db} -c "SELECT current_user;"\n`);
