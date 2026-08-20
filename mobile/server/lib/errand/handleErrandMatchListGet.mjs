/**
 * GET /api/errand/matches — 로그인 사용자 심부름 MH (errand_match 만).
 */
import { getRemoteConfigPool, jobFromPgRow } from '../dbUtils.mjs';
import { normalizeLoginId } from '../auth.mjs';
import { readUserMatchHistoryFromPostgres } from '../match/readUserMatchHistoryFromPostgres.mjs';
import { enrichRecruitMatchHistoriesFromOrigins } from '../match/enrichRecruitMhFromOrigin.mjs';
import { getErrandJobById } from './errandOriginDbOps.mjs';

export async function handleErrandMatchListGet(req, res, registrationApi) {
  try {
    const loginId = registrationApi?.getBearerLoginId ? registrationApi.getBearerLoginId(req) : null;
    if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });
    const pool = getRemoteConfigPool();
    if (!pool) return res.status(503).json({ message: 'DB Unavailable' });
    const uid = normalizeLoginId(String(loginId));
    let items = await readUserMatchHistoryFromPostgres(pool, uid, jobFromPgRow, {
      matchMenuKey: 'errand_match',
      originMenuKey: 'errand',
    });
    items = await enrichRecruitMatchHistoriesFromOrigins((id) => getErrandJobById(id), items);
    res.json(items);
  } catch (e) {
    console.error('[errand get-matches]', e);
    res.status(500).json({ message: '매칭내역 조회 실패' });
  }
}
