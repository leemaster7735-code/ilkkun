/**
 * 심부름 AI 자동배차 설정 — `mobile_config_docs(title_key='errand_ai_dispatch_config', doc_key='main')`.
 *
 * 구조는 `lib/listingCategoryRulesUtils.mjs` 와 동일합니다.
 * 기본값·범위는 계약 `packages/ilkkun-api/src/contract/errandAiDispatch.ts` 의 값을 복제한 것으로,
 * (.mjs 는 TS 를 import 하지 못함) 한쪽을 바꾸면 반드시 같이 바꿔야 합니다.
 */

const TITLE_KEY = 'errand_ai_dispatch_config';
const DOC_KEY = 'main';

/** 계약 `ERRAND_AI_DISPATCH_CONFIG_DEFAULT` 와 동일 — Stage1 fallback 5km 와 정렬 */
export const ERRAND_AI_DISPATCH_CONFIG_DEFAULT = {
  enabled: true,
  radiusKm: 5,
  proposalTimeoutSec: 30,
};

export const ERRAND_AI_DISPATCH_RADIUS_KM_MIN = 1;
export const ERRAND_AI_DISPATCH_RADIUS_KM_MAX = 50;
export const ERRAND_AI_DISPATCH_PROPOSAL_TIMEOUT_SEC_MIN = 10;
export const ERRAND_AI_DISPATCH_PROPOSAL_TIMEOUT_SEC_MAX = 180;

export function clampErrandAiDispatchRadiusKm(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return ERRAND_AI_DISPATCH_CONFIG_DEFAULT.radiusKm;
  const rounded = Math.round(n * 10) / 10;
  return Math.min(
    ERRAND_AI_DISPATCH_RADIUS_KM_MAX,
    Math.max(ERRAND_AI_DISPATCH_RADIUS_KM_MIN, rounded),
  );
}

export function clampErrandAiDispatchProposalTimeoutSec(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return ERRAND_AI_DISPATCH_CONFIG_DEFAULT.proposalTimeoutSec;
  return Math.min(
    ERRAND_AI_DISPATCH_PROPOSAL_TIMEOUT_SEC_MAX,
    Math.max(ERRAND_AI_DISPATCH_PROPOSAL_TIMEOUT_SEC_MIN, Math.round(n)),
  );
}

export function normalizeErrandAiDispatchConfig(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const inner =
    src.config && typeof src.config === 'object' && !Array.isArray(src.config) ? src.config : src;
  return {
    enabled:
      typeof inner.enabled === 'boolean'
        ? inner.enabled
        : ERRAND_AI_DISPATCH_CONFIG_DEFAULT.enabled,
    radiusKm: clampErrandAiDispatchRadiusKm(inner.radiusKm),
    proposalTimeoutSec: clampErrandAiDispatchProposalTimeoutSec(inner.proposalTimeoutSec),
  };
}

export function defaultErrandAiDispatchConfigPayload() {
  return {
    config: { ...ERRAND_AI_DISPATCH_CONFIG_DEFAULT },
    updatedAtMs: Date.now(),
  };
}

export function normalizeErrandAiDispatchConfigPayload(raw) {
  return { config: normalizeErrandAiDispatchConfig(raw), updatedAtMs: Date.now() };
}

let errandAiDispatchConfigMem = null;

export function setErrandAiDispatchConfigMem(v) {
  errandAiDispatchConfigMem = v;
}

export async function readErrandAiDispatchConfigFromPostgres(deps) {
  const { isRemoteConfigPostgres, getRemoteConfigPool } = deps;
  if (!isRemoteConfigPostgres()) return null;
  const pool = getRemoteConfigPool();
  if (!pool) return null;
  const { rows } = await pool.query(
    `SELECT body, updated_at FROM mobile_config_docs
     WHERE title_key = $1 AND doc_key = $2 LIMIT 1`,
    [TITLE_KEY, DOC_KEY],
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
  const normalized = normalizeErrandAiDispatchConfigPayload(b);
  const ts = rows[0].updated_at ? new Date(rows[0].updated_at).getTime() : NaN;
  if (Number.isFinite(ts)) normalized.updatedAtMs = ts;
  return normalized;
}

export async function getErrandAiDispatchConfigResolved(deps) {
  if (errandAiDispatchConfigMem) return errandAiDispatchConfigMem;
  try {
    const fromDb = await readErrandAiDispatchConfigFromPostgres(deps);
    if (fromDb) {
      errandAiDispatchConfigMem = fromDb;
      return fromDb;
    }
  } catch (e) {
    console.error('[errand-ai-dispatch-config] read failed', e);
  }
  errandAiDispatchConfigMem = defaultErrandAiDispatchConfigPayload();
  return errandAiDispatchConfigMem;
}

export async function saveErrandAiDispatchConfig(deps, req, res) {
  const { getRemoteConfigPool, assertDbOnlyMode } = deps;
  try {
    const raw = req.body?.config ?? req.body;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return res.status(400).json({ message: 'body.config 객체가 필요합니다.' });
    }
    assertDbOnlyMode('errand-ai-dispatch-config write');
    const pool = getRemoteConfigPool();
    if (!pool) return res.status(503).json({ message: 'DB 연결이 필요합니다.' });
    const normalized = normalizeErrandAiDispatchConfigPayload(raw);
    await pool.query(
      `INSERT INTO mobile_config_docs (title_key, doc_key, body, updated_at)
       VALUES ($1, $2, $3::jsonb, now())
       ON CONFLICT (title_key, doc_key) DO UPDATE SET body = EXCLUDED.body, updated_at = now()`,
      [TITLE_KEY, DOC_KEY, JSON.stringify(normalized)],
    );
    setErrandAiDispatchConfigMem(normalized);
    return res.json({ ok: true, ...normalized });
  } catch (e) {
    console.error('[save errand-ai-dispatch-config]', e);
    const detail = e && e.message ? String(e.message) : '';
    return res.status(500).json({
      message:
        detail && !detail.includes('DB-only')
          ? detail
          : 'AI 자동배차 설정을 저장하지 못했습니다.',
    });
  }
}
