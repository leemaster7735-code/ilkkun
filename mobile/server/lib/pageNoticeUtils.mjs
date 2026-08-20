import { ERRAND_CATEGORY_CANONICAL } from '../../services/errand/errandMatchHistoryRules.mjs';

export const PAGE_NOTICE_PAGE_KEYS = [
  '구인',
  '구직',
  '일당',
  '아르바이트',
  '매칭내역',
  '부동산',
  '상품판매',
  ERRAND_CATEGORY_CANONICAL,
  '맛대맛',
  '커뮤니티',
  '운영채팅',
];

/** 구 DB·구 클라이언트가 쓰던 키 → 현재 canonical 키 (관리자 PUT 본문·GET 응답 모두 canonical 로 통일) */
export const PAGE_NOTICE_LEGACY_TO_CANON = {
  진행내역: '매칭내역',
  폐업제품: '상품판매',
  상품경매: '상품판매',
  상점승계: '부동산',
  상가임대: '부동산',
  상점임대: '부동산',
  점포임대: '부동산',
  /** 홈 메뉴 운영자 상담 — 예전 표기 `채팅`. 메뉴 페이지 탭 `채팅` 과는 별개 버킷 */
  채팅: '운영채팅',
};

export function uidPageNoticeRow() {
  return `n_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function normalizePageNoticeRow(it) {
  const o = it && typeof it === 'object' ? it : {};
  const title = String(o.title || '').trim();
  if (!title) return null;
  return {
    id: typeof o.id === 'string' && String(o.id).trim() ? String(o.id).trim() : uidPageNoticeRow(),
    title,
    body: typeof o.body === 'string' ? o.body : '',
  };
}

export function dedupePageNoticeRawRows(rows) {
  const seen = new Set();
  const out = [];
  for (const it of rows) {
    const o = it && typeof it === 'object' ? it : {};
    const id = typeof o.id === 'string' && String(o.id).trim() ? String(o.id).trim() : '';
    if (id) {
      if (seen.has(id)) continue;
      seen.add(id);
    }
    out.push(it);
  }
  return out;
}

export async function readMobilePageNoticesPagesFromPostgres(deps) {
  const { getRemoteConfigPool } = deps;
  const pool = getRemoteConfigPool();
  if (!pool) return null;
  const { rows } = await pool.query(
    `SELECT body FROM mobile_config_docs WHERE title_key = $1 AND doc_key = $2`,
    ['page_notices', 'main'],
  );
  if (!rows[0]) return normalizePageNoticesPagesInput({});
  let b = rows[0].body;
  if (typeof b === 'string') {
    try {
      b = JSON.parse(b);
    } catch {
      return normalizePageNoticesPagesInput({});
    }
  }
  const raw =
    b && typeof b === 'object' && b.pages && typeof b.pages === 'object' && !Array.isArray(b.pages) ? b.pages : {};
  return normalizePageNoticesPagesInput(raw);
}

export async function saveMobilePageNotices(deps, req, res) {
  const { getRemoteConfigPool, assertDbOnlyMode } = deps;
  try {
    const body = req.body?.pages;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).json({ message: 'body.pages 객체가 필요합니다.' });
    }
    assertDbOnlyMode('mobile-page-notices write');
    const pool = getRemoteConfigPool();
    if (!pool) return res.status(503).json({ message: 'DB 연결이 필요합니다.' });
    const pages = normalizePageNoticesPagesInput(body);
    await pool.query(
      `INSERT INTO mobile_config_docs (title_key, doc_key, body, updated_at)
       VALUES ($1, $2, $3::jsonb, now())
       ON CONFLICT (title_key, doc_key) DO UPDATE SET body = EXCLUDED.body, updated_at = now()`,
      ['page_notices', 'main', JSON.stringify({ pages })],
    );
    res.json({ ok: true, pages });
  } catch (e) {
    console.error(e);
    const detail = e && e.message ? String(e.message) : '';
    res.status(500).json({
      message:
        detail && !detail.includes('DB-only') ? detail : '공지를 저장하지 못했습니다.',
    });
  }
}

/** 입·출력 모두: legacy 한글 키를 canonical 버킷으로 모은 뒤 슬롯별 정규화 */
export function normalizePageNoticesPagesInput(pagesIn) {
  const src = pagesIn && typeof pagesIn === 'object' && !Array.isArray(pagesIn) ? pagesIn : {};
  const buckets = {};
  for (const k of PAGE_NOTICE_PAGE_KEYS) buckets[k] = [];
  for (const [k, v] of Object.entries(src)) {
    const target = PAGE_NOTICE_LEGACY_TO_CANON[k] || k;
    if (!Object.prototype.hasOwnProperty.call(buckets, target)) continue;
    if (!Array.isArray(v)) continue;
    for (const it of v) buckets[target].push(it);
  }
  const out = {};
  for (const k of PAGE_NOTICE_PAGE_KEYS) {
    const merged = dedupePageNoticeRawRows(buckets[k]);
    out[k] = merged.map(normalizePageNoticeRow).filter(Boolean);
  }
  return out;
}
