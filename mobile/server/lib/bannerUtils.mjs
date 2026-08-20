/**
 * 배너·광고 관련 순수 함수 — 키 정규화, 날짜 파싱, banner 객체 정규화 등.
 */
import {
  ERRAND_CATEGORY_CANONICAL,
  ERRAND_SUBPAGE_OR_LIST_CONTEXT,
} from '../../services/errand/errandMatchHistoryRules.mjs';

/** @type {readonly string[]} */
export const PAGE_BANNER_SLOT_KEYS = [
  'recruit',
  'search',
  'daily',
  'alba',
  'match',
  'storeTransfer',
  'closeout',
  'community',
  'chat',
  'errand',
];

/** PC 관리자·이관 데이터의 page_key 표기 차이 → 표준 슬롯 키 */
export function canonicalPageBannerKey(raw) {
  const k = String(raw ?? '').trim();
  if (!k) return '';
  const lower = k.toLowerCase().replace(/-/g, '_');
  const compactNoSpace = k.replace(/\s+/g, '');
  const lowerNoSpace = compactNoSpace.toLowerCase().replace(/-/g, '_');
  const map = new Map([
    ['closeout', 'closeout'],
    ['close_out', 'closeout'],
    ['closeoutauction', 'closeout'],
    ['auction', 'closeout'],
    ['productauction', 'closeout'],
    ['상품경매', 'closeout'],
    ['폐업제품', 'closeout'],
    ['구인', 'recruit'],
    ['구직', 'search'],
    ['일당', 'daily'],
    ['아르바이트', 'alba'],
    ['알바', 'alba'],
    ['진행내역', 'match'],
    ['매칭내역', 'match'],
    ['부동산', 'storeTransfer'],
    ['storetransfer', 'storeTransfer'],
    ['store_transfer', 'storeTransfer'],
    ['storeregistry', 'storeTransfer'],
    ['매장양도양수', 'storeTransfer'],
    ['점포임대'],
    ['상점임대'],
    ['상가임대'],
    ['임대'],
    ['커뮤니티', 'community'],
    ['채팅', 'chat'],
    ['운영채팅', 'chat'],
    [ERRAND_CATEGORY_CANONICAL, 'errand'],
    [ERRAND_SUBPAGE_OR_LIST_CONTEXT, 'errand'],
  ]);
  for (const tk of [lower, k, compactNoSpace, lowerNoSpace]) {
    if (map.has(tk)) return map.get(tk);
  }
  if (PAGE_BANNER_SLOT_KEYS.includes(k)) return k;
  const lowerSimple = k.toLowerCase();
  const hit = PAGE_BANNER_SLOT_KEYS.find((x) => x.toLowerCase() === lowerSimple);
  if (hit) return hit;
  if (k === 'closeOut') return 'closeout';
  return k;
}

export function normalizeBannerIsoDatePart(raw, fallback) {
  const s = String(raw ?? '')
    .trim()
    .replace(/\./g, '-')
    .replace(/\//g, '-');
  const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  const t = s.slice(0, 10);
  if (t && /^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  return fallback;
}

export function normalizeMobileBanner(raw, index) {
  const b = raw && typeof raw === 'object' ? raw : {};
  const parsedId = Number(b.id);
  const id =
    Number.isFinite(parsedId) && parsedId > 0
      ? Math.floor(parsedId)
      : Math.floor(Date.now() * 4096 + (index + 1) * 7919 + Math.random() * 9000);
  const position = b.position === 'bottom' ? 'bottom' : 'top';
  const order = Number.isFinite(Number(b.order)) ? Number(b.order) : index + 1;
  const posRaw = String(b.imageObjectPosition || b.image_object_position || '').toLowerCase();
  const allowedPos = ['top', 'bottom', 'center', 'bottom-right'];
  const imageObjectPosition = allowedPos.includes(posRaw) ? posRaw : undefined;
  const imgRaw = b.image ?? b.imageUrl ?? b.image_url ?? b.src ?? '';
  const out = {
    id,
    image: String(imgRaw || ''),
    title: String(b.title || ''),
    subtitle: String(b.subtitle || ''),
    linkUrl: String(b.linkUrl || b.link_url || ''),
    startDate: normalizeBannerIsoDatePart(b.startDate ?? b.start_date, '1970-01-01'),
    endDate: normalizeBannerIsoDatePart(b.endDate ?? b.end_date, '2099-12-31'),
    cost: String(b.cost ?? ''),
    position,
    order,
  };
  const rawInquiry = b.enableInquiryForm ?? b.enable_inquiry_form ?? b.enableInquiry ?? b.enable_inquiry;
  if (
    rawInquiry === true ||
    rawInquiry === 1 ||
    String(rawInquiry).toLowerCase() === '1' ||
    String(rawInquiry).toLowerCase() === 'true' ||
    String(rawInquiry).toLowerCase() === 'yes'
  ) {
    out.enableInquiryForm = true;
  } else {
    out.enableInquiryForm = false;
  }
  if (imageObjectPosition) out.imageObjectPosition = imageObjectPosition;
  const apd = Number(b.adPeriodDays);
  if (Number.isFinite(apd)) out.adPeriodDays = Math.min(365, Math.max(1, Math.floor(apd)));
  const admName = String(b.adManagerName ?? b.ad_manager_name ?? '').trim().slice(0, 200);
  if (admName) out.adManagerName = admName;
  const lac = String(b.adLandlineAreaCode ?? b.ad_landline_area_code ?? '').trim().slice(0, 8);
  if (lac) out.adLandlineAreaCode = lac;
  const lnum = String(b.adLandlineNumber ?? b.ad_landline_number ?? '')
    .replace(/\D/g, '')
    .slice(0, 12);
  if (lnum) out.adLandlineNumber = lnum;
  const mob = String(b.adManagerMobile ?? b.ad_manager_mobile ?? '')
    .replace(/\D/g, '')
    .slice(0, 11);
  if (mob) out.adManagerMobile = mob;
  const addr = String(b.adManagerAddress ?? b.ad_manager_address ?? '').trim().slice(0, 2000);
  if (addr) out.adManagerAddress = addr;
  const email = String(b.adManagerEmail ?? b.ad_manager_email ?? '').trim().slice(0, 120);
  if (email) out.adManagerEmail = email;
  return out;
}

/** INSERT용 — 빈 문자열은 NULL */
export function mobileAdManagerInsertParams(b) {
  const admName = String(b.adManagerName ?? b.ad_manager_name ?? '').trim().slice(0, 200);
  const lac = String(b.adLandlineAreaCode ?? b.ad_landline_area_code ?? '').trim().slice(0, 8);
  const lnum = String(b.adLandlineNumber ?? b.ad_landline_number ?? '')
    .replace(/\D/g, '')
    .slice(0, 12);
  const mob = String(b.adManagerMobile ?? b.ad_manager_mobile ?? '')
    .replace(/\D/g, '')
    .slice(0, 11);
  const addr = String(b.adManagerAddress ?? b.ad_manager_address ?? '').trim().slice(0, 2000);
  const email = String(b.adManagerEmail ?? b.ad_manager_email ?? '').trim().slice(0, 120);
  return [
    admName || null,
    lac || null,
    lnum || null,
    mob || null,
    addr || null,
    email || null,
  ];
}

export function pageBannerDocKey(slotKey) {
  return `page:${String(slotKey || '').trim()}`;
}

/** PG DATE / 문자열 → YYYY-MM-DD */
export function pgDateToIsoDay(v) {
  if (v == null) return '';
  if (v instanceof Date) {
    const y = v.getUTCFullYear();
    const m = String(v.getUTCMonth() + 1).padStart(2, '0');
    const d = String(v.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(v).slice(0, 10);
}

export function mergePageBannerInquiryFlagFromDocs(tableList, docsList) {
  const docsByOrder = new Map();
  for (const d of Array.isArray(docsList) ? docsList : []) {
    const ord = Number(d?.order);
    if (!Number.isFinite(ord)) continue;
    docsByOrder.set(ord, d);
  }
  return (Array.isArray(tableList) ? tableList : []).map((t) => {
    const ord = Number(t?.order);
    const hit = Number.isFinite(ord) ? docsByOrder.get(ord) : undefined;
    if (!hit) return t;
    const updated = { ...t };
    if (hit.enableInquiryForm != null) updated.enableInquiryForm = hit.enableInquiryForm;
    if (hit.imageObjectPosition != null) updated.imageObjectPosition = hit.imageObjectPosition;
    if (hit.adPeriodDays != null) updated.adPeriodDays = hit.adPeriodDays;
    if (hit.adManagerName != null) updated.adManagerName = hit.adManagerName;
    if (hit.adLandlineAreaCode != null) updated.adLandlineAreaCode = hit.adLandlineAreaCode;
    if (hit.adLandlineNumber != null) updated.adLandlineNumber = hit.adLandlineNumber;
    if (hit.adManagerMobile != null) updated.adManagerMobile = hit.adManagerMobile;
    if (hit.adManagerAddress != null) updated.adManagerAddress = hit.adManagerAddress;
    if (hit.adManagerEmail != null) updated.adManagerEmail = hit.adManagerEmail;
    return updated;
  });
}

let mobileAdsRelationalMode = null;

export async function useMobileAdsRelationalStorage(deps) {
  const { getRemoteConfigPool } = deps;
  if (mobileAdsRelationalMode != null) return mobileAdsRelationalMode;
  const pool = getRemoteConfigPool();
  if (!pool) {
    mobileAdsRelationalMode = false;
    return false;
  }
  try {
    const { rows } = await pool.query(
      `SELECT EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'mobile_ads'
      ) AS ok`,
    );
    mobileAdsRelationalMode = !!rows[0]?.ok;
  } catch {
    mobileAdsRelationalMode = false;
  }
  return mobileAdsRelationalMode;
}

export async function readMobileBannerDocFromPostgres(deps, docKey) {
  const { getRemoteConfigPool } = deps;
  const pool = getRemoteConfigPool();
  if (!pool) return undefined;
  try {
    const { rows } = await pool.query('SELECT body FROM mobile_banner_docs WHERE doc_key = $1', [docKey]);
    if (!rows[0]) return undefined;
    let b = rows[0].body;
    if (typeof b === 'string') {
      try {
        b = JSON.parse(b);
      } catch {
        return undefined;
      }
    }
    return b;
  } catch (e) {
    console.error('[mobile-banner-docs] read', docKey, e);
    return undefined;
  }
}

export async function writeMobileBannerDocToPostgres(deps, docKey, bodyJson) {
  const { getRemoteConfigPool } = deps;
  const pool = getRemoteConfigPool();
  if (!pool) throw new Error('[mobile-banner-docs] PostgreSQL pool 없음');
  await pool.query(
    `INSERT INTO mobile_banner_docs (doc_key, body, updated_at)
     VALUES ($1, $2::jsonb, now())
     ON CONFLICT (doc_key) DO UPDATE SET body = EXCLUDED.body, updated_at = now()`,
    [docKey, JSON.stringify(bodyJson)],
  );
  return true;
}
