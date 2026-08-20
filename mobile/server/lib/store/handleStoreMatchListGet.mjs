/**
 * GET /api/store-transfer/matches — 로그인 사용자 부동산 MH (store_match 만).
 */
import { getRemoteConfigPool, jobFromPgRow } from '../dbUtils.mjs';
import { normalizeLoginId } from '../auth.mjs';
import { readUserMatchHistoryFromPostgres } from '../match/readUserMatchHistoryFromPostgres.mjs';
import { enrichRecruitMatchHistoriesFromOrigins } from '../match/enrichRecruitMhFromOrigin.mjs';
import { getStoreJobById } from './storeDbOps.mjs';

export async function handleStoreMatchListGet(req, res, registrationApi) {
  try {
    const loginId = registrationApi?.getBearerLoginId ? registrationApi.getBearerLoginId(req) : null;
    if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });
    const pool = getRemoteConfigPool();
    if (!pool) return res.status(503).json({ message: 'DB Unavailable' });
    const uid = normalizeLoginId(String(loginId));
    let items = await readUserMatchHistoryFromPostgres(pool, uid, jobFromPgRow, {
      sourcePage: '부동산',
      matchMenuKey: 'store_match',
      originMenuKey: 'store',
    });
    items = await enrichRecruitMatchHistoriesFromOrigins((id) => getStoreJobById(id), items);
    res.json(items);
  } catch (e) {
    console.error('[store get-matches]', e);
    res.status(500).json({ message: '매칭내역 조회 실패' });
  }
}
