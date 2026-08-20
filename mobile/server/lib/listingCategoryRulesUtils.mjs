import { ERRAND_CATEGORY_CANONICAL } from '../../services/errand/errandMatchHistoryRules.mjs';

export const LISTING_CATEGORY_RULE_KEYS = [
  '구인',
  '구직',
  '일당',
  '아르바이트',
  '부동산',
  '상품판매',
  ERRAND_CATEGORY_CANONICAL,
];

export function defaultListingCategoryRulesPayload() {
  return {
    rules: {
      구인: { maxDays: 7, feeWon: 0 },
      구직: { maxDays: 7, feeWon: 0 },
      일당: { maxDays: 7, feeWon: 0 },
      아르바이트: { maxDays: 7, feeWon: 0 },
      부동산: { maxDays: 7, feeWon: 0 },
      상품판매: { maxDays: 7, feeWon: 0 },
      [ERRAND_CATEGORY_CANONICAL]: { maxDays: 7, feeWon: 0 },
    },
    updatedAtMs: Date.now(),
  };
}

export function clampListingDays(n) {
  return Math.min(365, Math.max(1, Math.floor(Number(n) || 1)));
}

export function clampListingFeeWon(n) {
  return Math.min(1_000_000_000, Math.max(0, Math.floor(Number(n) || 0)));
}

export function normalizeListingCategoryRulesInput(rulesIn) {
  const base = defaultListingCategoryRulesPayload().rules;
  const out = { ...base };
  const src = rulesIn && typeof rulesIn === 'object' ? rulesIn : {};
  for (const k of LISTING_CATEGORY_RULE_KEYS) {
    const row = src[k];
    if (!row || typeof row !== 'object') continue;
    out[k] = {
      maxDays: clampListingDays(row.maxDays ?? out[k].maxDays),
      feeWon: clampListingFeeWon(row.feeWon ?? out[k].feeWon),
    };
  }
  const legacyAuction = src['상품경매'];
  if (legacyAuction && typeof legacyAuction === 'object') {
    out['상품판매'] = {
      maxDays: clampListingDays(legacyAuction.maxDays ?? out['상품판매'].maxDays),
      feeWon: clampListingFeeWon(legacyAuction.feeWon ?? out['상품판매'].feeWon),
    };
  }
  return { rules: out, updatedAtMs: Date.now() };
}

let listingCategoryRulesMem = null;

export function setListingCategoryRulesMem(v) {
  listingCategoryRulesMem = v;
}

export async function readListingCategoryRulesFromPostgres(deps) {
  const { isRemoteConfigPostgres, getRemoteConfigPool } = deps;
  if (!isRemoteConfigPostgres()) return null;
  const pool = getRemoteConfigPool();
  if (!pool) return null;
  const { rows } = await pool.query(
    `SELECT body, updated_at FROM mobile_config_docs
     WHERE title_key = $1 AND doc_key = $2 LIMIT 1`,
    ['listing_category_rules', 'main'],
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
  const rulesRaw =
    b && typeof b === 'object' && b.rules && typeof b.rules === 'object' ? b.rules : b;
  const normalized = normalizeListingCategoryRulesInput(rulesRaw);
  const ts = rows[0].updated_at ? new Date(rows[0].updated_at).getTime() : NaN;
  if (Number.isFinite(ts)) normalized.updatedAtMs = ts;
  return normalized;
}

export async function getListingCategoryRulesResolved(deps) {
  if (listingCategoryRulesMem) return listingCategoryRulesMem;
  try {
    const fromDb = await readListingCategoryRulesFromPostgres(deps);
    if (fromDb) {
      listingCategoryRulesMem = fromDb;
      return fromDb;
    }
  } catch (e) {
    console.error('[listing-category-rules] read failed', e);
  }
  listingCategoryRulesMem = defaultListingCategoryRulesPayload();
  return listingCategoryRulesMem;
}

export async function buildListingPaymentPreviewResponse(categoryKey, deps, opts = {}) {
  const payload = await getListingCategoryRulesResolved(deps);
  const rules = payload.rules || {};
  const row = rules[categoryKey] || { maxDays: 7, feeWon: 0 };
  const monthlyPassActive = opts.monthlyPassActive === true;
  const feeExVatWon = monthlyPassActive ? 0 : Math.max(0, Math.floor(Number(row.feeWon) || 0));
  const vatWon = monthlyPassActive ? 0 : Math.floor(feeExVatWon * 0.1);
  const feeTotalWon = feeExVatWon + vatWon;
  return {
    categoryKey,
    maxDays: Math.max(1, Math.min(365, Math.floor(Number(row.maxDays) || 7))),
    feeExVatWon,
    vatWon,
    feeTotalWon,
    monthlyPassActive,
    displayFeeWon: feeTotalWon,
    chargeFeeWon: feeTotalWon,
    displayVatWon: vatWon,
    chargeVatWon: vatWon,
  };
}

export async function saveListingCategoryRules(deps, req, res) {
  const { getRemoteConfigPool, assertDbOnlyMode } = deps;
  try {
    const raw = req.body?.rules ?? req.body;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return res.status(400).json({ message: 'body.rules 객체가 필요합니다.' });
    }
    assertDbOnlyMode('listing-category-rules write');
    const pool = getRemoteConfigPool();
    if (!pool) return res.status(503).json({ message: 'DB 연결이 필요합니다.' });
    const normalized = normalizeListingCategoryRulesInput(raw);
    await pool.query(
      `INSERT INTO mobile_config_docs (title_key, doc_key, body, updated_at)
       VALUES ($1, $2, $3::jsonb, now())
       ON CONFLICT (title_key, doc_key) DO UPDATE SET body = EXCLUDED.body, updated_at = now()`,
      ['listing_category_rules', 'main', JSON.stringify(normalized)],
    );
    setListingCategoryRulesMem(normalized);
    return res.json({ ok: true, ...normalized });
  } catch (e) {
    console.error('[save listing-category-rules]', e);
    const detail = e && e.message ? String(e.message) : '';
    return res.status(500).json({
      message:
        detail && !detail.includes('DB-only') ? detail : '등록비 규칙을 저장하지 못했습니다.',
    });
  }
}
