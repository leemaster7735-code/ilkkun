/**
 * GET /api/auction/matches — 로그인 사용자 상품판매 MH (auction_match 만).
 */
import { getRemoteConfigPool, jobFromPgRow } from '../dbUtils.mjs';
import { normalizeLoginId } from '../auth.mjs';
import { readUserMatchHistoryFromPostgres } from '../match/readUserMatchHistoryFromPostgres.mjs';
import { enrichRecruitMatchHistoriesFromOrigins } from '../match/enrichRecruitMhFromOrigin.mjs';
import { getAuctionJobById } from './auctionDbOps.mjs';

export async function handleAuctionMatchListGet(req, res, registrationApi) {
  try {
    const loginId = registrationApi?.getBearerLoginId ? registrationApi.getBearerLoginId(req) : null;
    if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });
    const pool = getRemoteConfigPool();
    if (!pool) return res.status(503).json({ message: 'DB Unavailable' });
    const uid = normalizeLoginId(String(loginId));
    let items = await readUserMatchHistoryFromPostgres(pool, uid, jobFromPgRow, {
      sourcePage: '상품판매',
      matchMenuKey: 'auction_match',
      originMenuKey: 'auction',
    });
    items = await enrichRecruitMatchHistoriesFromOrigins((id) => getAuctionJobById(id), items);
    res.json(items);
  } catch (e) {
    console.error('[auction get-matches]', e);
    res.status(500).json({ message: '매칭내역 조회 실패' });
  }
}
