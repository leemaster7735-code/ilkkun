import 'dotenv/config';
import { getRemoteConfigPool } from '../lib/dbUtils.mjs';
const t0 = Date.now();
const p = getRemoteConfigPool();
if (!p) {
  console.error('NO_POOL');
  process.exit(1);
}
try {
  const r = await p.query('SELECT 1 AS ok');
  console.log('DB ok', r.rows[0], `${Date.now() - t0}ms`);
} catch (e) {
  console.error('DB fail', e?.message || e);
  process.exit(1);
} finally {
  await p.end();
}
