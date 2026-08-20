/**
 * 「모바일매칭비용」 설정 — 카테고리별 **건당매칭비용 공급가(원)**.
 *
 * PC 관리자 등록비관리 페이지의 새 컨테이너에서 저장하고, 모바일 매칭 신청 결제창이 읽는다.
 * 저장 위치는 등록비 규칙과 같은 `mobile_config_docs` (title_key='match_fee_rules', doc_key='main').
 *
 * 부가세는 등록비와 동일 규칙(10%, 원 미만 절사) — `matchFeeVatWon` 참조.
 * 키 목록은 `packages/ilkkun-api/src/contract/matchFeeAndCharges.ts` 의
 * `MATCH_FEE_CATEGORY_KEYS` 와 같아야 하며 루트 `npm run verify:contracts` 로 검증한다.
 */
import { ERRAND_CATEGORY_CANONICAL } from '../../../services/errand/errandMatchHistoryRules.mjs';

/** 매칭 신청이 있는 5개 메뉴만 (부동산·상품판매는 매칭 없음) */
export const MATCH_FEE_RULE_KEYS = [
  '구인',
  '구직',
  '일당',
  '아르바이트',
  ERRAND_CATEGORY_CANONICAL,
];

const CONFIG_TITLE_KEY = 'match_fee_rules';
const CONFIG_DOC_KEY = 'main';

export function clampMatchFeeWon(n) {
  return Math.min(1_000_000_000, Math.max(0, Math.floor(Number(n) || 0)));
}

/** 부가세 10% (원 미만 절사) — 등록비와 동일 */
export function matchFeeVatWon(supplyWon) {
  return Math.floor(clampMatchFeeWon(supplyWon) * 0.1);
}

export function matchFeeTotalWon(supplyWon) {
  const s = clampMatchFeeWon(supplyWon);
  return s + matchFeeVatWon(s);
}

export function defaultMatchFeeRulesPayload() {
  const rules = {};
  for (const k of MATCH_FEE_RULE_KEYS) rules[k] = { feeWon: 0 };
  return { rules, updatedAtMs: Date.now() };
}

export function normalizeMatchFeeRulesInput(rulesIn) {
  const out = defaultMatchFeeRulesPayload().rules;
  const src = rulesIn && typeof rulesIn === 'object' ? rulesIn : {};
  for (const k of MATCH_FEE_RULE_KEYS) {
    const row = src[k];
    if (!row || typeof row !== 'object') continue;
    out[k] = { feeWon: clampMatchFeeWon(row.feeWon ?? out[k].feeWon) };
  }
  return { rules: out, updatedAtMs: Date.now() };
}

let matchFeeRulesMem = null;

export function setMatchFeeRulesMem(v) {
  matchFeeRulesMem = v;
}

async function readMatchFeeRulesFromPostgres(deps) {
  const { isRemoteConfigPostgres, getRemoteConfigPool } = deps || {};
  if (typeof isRemoteConfigPostgres === 'function' && !isRemoteConfigPostgres()) return null;
  const pool = typeof getRemoteConfigPool === 'function' ? getRemoteConfigPool() : null;
  if (!pool) return null;
  const { rows } = await pool.query(
    `SELECT body, updated_at FROM mobile_config_docs
      WHERE title_key = $1 AND doc_key = $2 LIMIT 1`,
    [CONFIG_TITLE_KEY, CONFIG_DOC_KEY],
  );
  if (!rows[0]) return null;
  let b = rows[0].body;
  if (typeof b === 'string') {
    try {
      b = JSON.parse(b);
    } catch {
      return null;
    }
  }
  const rulesRaw = b && typeof b === 'object' && b.rules && typeof b.rules === 'object' ? b.rules : b;
  const normalized = normalizeMatchFeeRulesInput(rulesRaw);
  const ts = rows[0].updated_at ? new Date(rows[0].updated_at).getTime() : NaN;
  if (Number.isFinite(ts)) normalized.updatedAtMs = ts;
  return normalized;
}

export async function getMatchFeeRulesResolved(deps) {
  if (matchFeeRulesMem) return matchFeeRulesMem;
  try {
    const fromDb = await readMatchFeeRulesFromPostgres(deps);
    if (fromDb) {
      matchFeeRulesMem = fromDb;
      return fromDb;
    }
  } catch (e) {
    console.error('[match-fee-rules] read failed', e);
  }
  matchFeeRulesMem = defaultMatchFeeRulesPayload();
  return matchFeeRulesMem;
}

/** 결제창·게이트 공통 — 카테고리 1건의 공급가·부가세·합계 */
export async function resolveMatchFeeForCategory(categoryKey, deps) {
  const payload = await getMatchFeeRulesResolved(deps);
  const row = payload?.rules?.[categoryKey];
  const supplyWon = clampMatchFeeWon(row?.feeWon);
  const vatWon = matchFeeVatWon(supplyWon);
  return { categoryKey, supplyWon, vatWon, totalWon: supplyWon + vatWon };
}

export async function saveMatchFeeRules(deps, req, res) {
  const { getRemoteConfigPool, assertDbOnlyMode } = deps;
  try {
    const raw = req.body?.rules ?? req.body;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return res.status(400).json({ message: 'body.rules 객체가 필요합니다.' });
    }
    if (typeof assertDbOnlyMode === 'function') assertDbOnlyMode('match-fee-rules write');
    const pool = typeof getRemoteConfigPool === 'function' ? getRemoteConfigPool() : null;
    if (!pool) return res.status(503).json({ message: 'DB 연결이 필요합니다.' });
    const normalized = normalizeMatchFeeRulesInput(raw);
    await pool.query(
      `INSERT INTO mobile_config_docs (title_key, doc_key, body, updated_at)
       VALUES ($1, $2, $3::jsonb, now())
       ON CONFLICT (title_key, doc_key) DO UPDATE SET body = EXCLUDED.body, updated_at = now()`,
      [CONFIG_TITLE_KEY, CONFIG_DOC_KEY, JSON.stringify(normalized)],
    );
    setMatchFeeRulesMem(normalized);
    return res.json({ ok: true, ...normalized });
  } catch (e) {
    console.error('[save match-fee-rules]', e);
    const detail = e && e.message ? String(e.message) : '';
    return res.status(500).json({
      message:
        detail && !detail.includes('DB-only') ? detail : '매칭비용 설정을 저장하지 못했습니다.',
    });
  }
}
