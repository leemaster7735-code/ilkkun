import path from 'path';
import fs from 'fs/promises';
import { getRemoteConfigPool, assertDbOnlyMode } from './dbUtils.mjs';
import {
  normalizeMobileBanner,
  PAGE_BANNER_SLOT_KEYS,
  canonicalPageBannerKey,
  mobileAdManagerInsertParams,
  mergePageBannerInquiryFlagFromDocs,
  pageBannerDocKey,
  readMobileBannerDocFromPostgres,
  writeMobileBannerDocToPostgres,
  useMobileAdsRelationalStorage,
  pgDateToIsoDay,
} from './bannerUtils.mjs';
import { materializeBannerImageIfDataUrl, materializeBannerListForPublicApi, materializeBannerImageForPublicApi, repairBannerListForPublicApi, mobileAdUploadAbsPath, parseMobileAdUploadFileName, pickBannerImageDataUrlCandidate, isBannerDataUrl, decodeBannerDataUrlBuffer } from './bannerImageFiles.mjs';
const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
const MOBILE_BANNERS_TOP_FILE = path.join(DATA_DIR, 'mobile-banners-top.json');
const MOBILE_BANNERS_BOTTOM_FILE = path.join(DATA_DIR, 'mobile-banners-bottom.json');

const bannerDocDeps = { getRemoteConfigPool };

function docRowsFromParsed(parsed) {
  if (parsed == null) return [];
  if (Array.isArray(parsed)) return parsed;
  if (parsed && typeof parsed === 'object' && Array.isArray(parsed.banners)) return parsed.banners;
  return [];
}

function attachImageSourceBackup(row, incomingImage) {
  const img = String(incomingImage ?? '').trim();
  if (!isBannerDataUrl(img)) return row;
  return { ...row, imageSourceDataUrl: img };
}

/** mobile_ads.image(data URL 포함) 를 docs 백업에 병합 — uploads 유실 시 repair·inline 용 */
async function enrichDocBackupWithTableImages(pool, pos, docBackup) {
  if (!pool) return docBackup;
  const scope = pos === 'bottom' ? 'main_bottom' : 'main_top';
  try {
    const { rows } = await pool.query(`SELECT id, image FROM mobile_ads WHERE scope = $1 ORDER BY sort_order ASC, id ASC`, [
      scope,
    ]);
    const byId = new Map();
    for (const b of docBackup) {
      const id = Number(b?.id);
      if (Number.isFinite(id) && id > 0) byId.set(id, { ...b });
    }
    for (const r of rows) {
      const id = Number(r.id);
      if (!Number.isFinite(id) || id <= 0) continue;
      const prev = byId.get(id) || { id };
      const tableImg = String(r.image ?? '').trim();
      const dataUrl = pickBannerImageDataUrlCandidate({ image: tableImg }, prev);
      byId.set(id, {
        ...prev,
        ...(dataUrl ? { image: dataUrl, imageSourceDataUrl: dataUrl } : {}),
        ...(tableImg && !dataUrl ? { image: prev.image || tableImg } : {}),
      });
    }
    return [...byId.values()];
  } catch (e) {
    console.warn(`[bannerDbOps] enrichDocBackupWithTableImages(${pos}) failed:`, e?.message || e);
    return docBackup;
  }
}

/** mobile_banner_docs body — API 로는 내부 백업 필드 제거 */
export function stripInternalBannerDocFields(rows) {
  const list = Array.isArray(rows) ? rows : [];
  return list.map((raw) => {
    const b = raw && typeof raw === 'object' ? { ...raw } : raw;
    if (b && typeof b === 'object') {
      delete b.imageSourceDataUrl;
      delete b.image_source_data_url;
    }
    return b;
  });
}

export async function readMainAdsFromTable(pool, position) {
  const pos = position === 'bottom' ? 'bottom' : 'top';
  const scope = pos === 'bottom' ? 'main_bottom' : 'main_top';
  const { rows } = await pool.query(
    `SELECT id, image, link_url, title, subtitle, start_date, end_date, cost, image_object_position, ad_period_days, sort_order,
            ad_manager_name, ad_landline_area_code, ad_landline_number, ad_manager_mobile, ad_manager_address, ad_manager_email
     FROM mobile_ads WHERE scope = $1 ORDER BY sort_order ASC, id ASC`,
    [scope],
  );
  return materializeBannerListForPublicApi(
    rows.map((r, i) =>
      normalizeMobileBanner(
        {
          id: Number(r.id),
          image: r.image,
          title: r.title,
          subtitle: r.subtitle,
          linkUrl: r.link_url,
          startDate: pgDateToIsoDay(r.start_date),
          endDate: pgDateToIsoDay(r.end_date),
          cost: r.cost,
          position: pos,
          order: r.sort_order,
          imageObjectPosition: r.image_object_position || undefined,
          adPeriodDays: r.ad_period_days != null ? Number(r.ad_period_days) : undefined,
          ad_manager_name: r.ad_manager_name,
          ad_landline_area_code: r.ad_landline_area_code,
          ad_landline_number: r.ad_landline_number,
          ad_manager_mobile: r.ad_manager_mobile,
          ad_manager_address: r.ad_manager_address,
          ad_manager_email: r.ad_manager_email,
        },
        i,
      ),
    ),
    `main_${pos}`,
  );
}

export async function readPageBannersMapFromTable(pool) {
  const empty = {};
  for (const k of PAGE_BANNER_SLOT_KEYS) empty[k] = [];
  const { rows } = await pool.query(
    `SELECT page_key, id, image, link_url, title, subtitle, start_date, end_date, cost, image_object_position, ad_period_days, sort_order,
            ad_manager_name, ad_landline_area_code, ad_landline_number, ad_manager_mobile, ad_manager_address, ad_manager_email
     FROM mobile_ads WHERE scope = 'page' ORDER BY page_key, sort_order ASC, id ASC`,
  );
  const grouped = {};
  for (const row of rows) {
    const pk = canonicalPageBannerKey(row.page_key);
    if (!pk || !PAGE_BANNER_SLOT_KEYS.includes(pk)) continue;
    if (!grouped[pk]) grouped[pk] = [];
    grouped[pk].push(row);
  }
  const out = { ...empty };
  for (const k of PAGE_BANNER_SLOT_KEYS) {
    const list = grouped[k] || [];
    out[k] = list.map((r, i) =>
      normalizeMobileBanner(
        {
          id: Number(r.id),
          image: r.image,
          title: r.title,
          subtitle: r.subtitle,
          linkUrl: r.link_url,
          startDate: pgDateToIsoDay(r.start_date),
          endDate: pgDateToIsoDay(r.end_date),
          cost: r.cost,
          position: 'top',
          order: r.sort_order,
          imageObjectPosition: r.image_object_position || undefined,
          adPeriodDays: r.ad_period_days != null ? Number(r.ad_period_days) : undefined,
          ad_manager_name: r.ad_manager_name,
          ad_landline_area_code: r.ad_landline_area_code,
          ad_landline_number: r.ad_landline_number,
          ad_manager_mobile: r.ad_manager_mobile,
          ad_manager_address: r.ad_manager_address,
          ad_manager_email: r.ad_manager_email,
        },
        i,
      ),
    );
  }
  return out;
}

export async function writeMainAdsToTable(pool, position, list) {
  const pos = position === 'bottom' ? 'bottom' : 'top';
  const scope = pos === 'bottom' ? 'main_bottom' : 'main_top';
  const normalized = [];
  for (let i = 0; i < list.length; i++) {
    const raw = normalizeMobileBanner({ ...(list[i] && typeof list[i] === 'object' ? list[i] : {}), position: pos }, i);
    const incomingImage = String(raw.image ?? raw.imageUrl ?? '').trim();
    const materialized = await materializeBannerImageIfDataUrl(raw, `main_${pos}-${i + 1}`);
    const imageForDb = isBannerDataUrl(incomingImage) ? incomingImage : materialized.image;
    normalized.push({ ...materialized, image: imageForDb });
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`DELETE FROM mobile_ads WHERE scope = $1`, [scope]);
    for (let i = 0; i < normalized.length; i++) {
      const b = normalized[i];
      const mgr = mobileAdManagerInsertParams(b);
      await client.query(
        `INSERT INTO mobile_ads (scope, page_key, sort_order, image, link_url, title, subtitle, start_date, end_date, cost, image_object_position, ad_period_days,
            ad_manager_name, ad_landline_area_code, ad_landline_number, ad_manager_mobile, ad_manager_address, ad_manager_email, updated_at)
         VALUES ($1, NULL, $2, $3, $4, $5, $6, $7::date, $8::date, $9, $10, $11, $12, $13, $14, $15, $16, $17, now())`,
        [
          scope,
          b.order ?? i + 1,
          b.image,
          b.linkUrl,
          b.title,
          b.subtitle,
          b.startDate,
          b.endDate,
          b.cost,
          b.imageObjectPosition || null,
          b.adPeriodDays != null && Number.isFinite(Number(b.adPeriodDays)) ? Math.floor(Number(b.adPeriodDays)) : null,
          ...mgr,
        ],
      );
    }
    await client.query('COMMIT');
  } catch (e) {
    try {
      await client.query('ROLLBACK');
    } catch {}
    throw e;
  } finally {
    client.release();
  }
}

export async function writePageBannersMapToTable(pool, map) {
  const out = {};
  for (const k of PAGE_BANNER_SLOT_KEYS) {
    const arr = map && Array.isArray(map[k]) ? map[k] : [];
    const normalized = [];
    for (let i = 0; i < arr.length; i++) {
      const raw = normalizeMobileBanner({ ...(arr[i] && typeof arr[i] === 'object' ? arr[i] : {}), position: 'top' }, i);
      const incomingImage = String(raw.image ?? raw.imageUrl ?? '').trim();
      const materialized = await materializeBannerImageIfDataUrl(raw, `page_${k}-${i + 1}`);
      const imageForDb = isBannerDataUrl(incomingImage) ? incomingImage : materialized.image;
      normalized.push({ ...materialized, image: imageForDb });
    }
    out[k] = normalized;
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`DELETE FROM mobile_ads WHERE scope = 'page'`);
    for (const k of PAGE_BANNER_SLOT_KEYS) {
      const list = out[k] || [];
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        const mgr = mobileAdManagerInsertParams(b);
        await client.query(
          `INSERT INTO mobile_ads (scope, page_key, sort_order, image, link_url, title, subtitle, start_date, end_date, cost, image_object_position, ad_period_days,
              ad_manager_name, ad_landline_area_code, ad_landline_number, ad_manager_mobile, ad_manager_address, ad_manager_email, updated_at)
           VALUES ('page', $1, $2, $3, $4, $5, $6, $7::date, $8::date, $9, $10, $11, $12, $13, $14, $15, $16, $17, now())`,
          [
            k,
            b.order ?? i + 1,
            b.image,
            b.linkUrl,
            b.title,
            b.subtitle,
            b.startDate,
            b.endDate,
            b.cost,
            b.imageObjectPosition || null,
            b.adPeriodDays != null && Number.isFinite(Number(b.adPeriodDays)) ? Math.floor(Number(b.adPeriodDays)) : null,
            ...mgr,
          ],
        );
      }
    }
    await client.query('COMMIT');
  } catch (e) {
    try {
      await client.query('ROLLBACK');
    } catch {}
    throw e;
  } finally {
    client.release();
  }
}

export async function readPageBannersMapFromDocs() {
  /** @type {Record<string, unknown[]>} */
  const empty = {};
  for (const k of PAGE_BANNER_SLOT_KEYS) empty[k] = [];
  const out = { ...empty };
  let hasPerSlotDoc = false;
  for (const k of PAGE_BANNER_SLOT_KEYS) {
    const parsed = await readMobileBannerDocFromPostgres(bannerDocDeps, pageBannerDocKey(k));
    const arr = Array.isArray(parsed) ? parsed : parsed && Array.isArray(parsed.banners) ? parsed.banners : [];
    if (arr.length > 0) hasPerSlotDoc = true;
    out[k] = arr.map((b, i) => normalizeMobileBanner({ ...(b && typeof b === 'object' ? b : {}), position: 'top' }, i));
  }
  if (!hasPerSlotDoc) {
    const legacy = await readMobileBannerDocFromPostgres(bannerDocDeps, 'page');
    if (legacy && typeof legacy === 'object' && !Array.isArray(legacy)) {
      for (const rawKey of Object.keys(legacy)) {
        const k = canonicalPageBannerKey(rawKey);
        if (!PAGE_BANNER_SLOT_KEYS.includes(k)) continue;
        const arr = Array.isArray(legacy[rawKey]) ? legacy[rawKey] : [];
        out[k] = arr.map((b, i) =>
          normalizeMobileBanner({ ...(b && typeof b === 'object' ? b : {}), position: 'top' }, i),
        );
      }
    }
  }
  for (const k of PAGE_BANNER_SLOT_KEYS) {
    if (!Array.isArray(out[k])) out[k] = [];
  }
  return out;
}

export async function readPageBannersMap() {
  assertDbOnlyMode('page banners read');
  const pool = getRemoteConfigPool();
  if (!pool) throw new Error('[mobile-page-banners] PostgreSQL pool 없음');
  if (await useMobileAdsRelationalStorage(bannerDocDeps)) {
    let fromTable = {};
    try {
      fromTable = await readPageBannersMapFromTable(pool);
    } catch (e) {
      if (e?.code === '42703') {
        console.warn('[bannerDbOps] readPageBannersMap mobile_ads schema outdated — docs fallback:', e.message);
      } else {
        throw e;
      }
    }
    const fromDocs = await readPageBannersMapFromDocs();
    const merged = {};
    for (const k of PAGE_BANNER_SLOT_KEYS) {
      const tableList = Array.isArray(fromTable?.[k]) ? fromTable[k] : [];
      const docsList = Array.isArray(fromDocs?.[k]) ? fromDocs[k] : [];
      /** mobile_ads 테이블에 page 데이터가 없으면 mobile_banner_docs 폴백 */
      merged[k] = tableList.length > 0
        ? mergePageBannerInquiryFlagFromDocs(tableList, docsList)
        : docsList;
    }
    return merged;
  }
  return await readPageBannersMapFromDocs();
}

export async function writePageBannersMap(map) {
  assertDbOnlyMode('page banners write');
  const pool = getRemoteConfigPool();
  if (!pool) throw new Error('[mobile-page-banners] PostgreSQL pool 없음');
  /** @type {Record<string, ReturnType<typeof normalizeMobileBanner>[]>} */
  const out = {};
  for (const k of PAGE_BANNER_SLOT_KEYS) {
    const arr = map && Array.isArray(map[k]) ? map[k] : [];
    out[k] = arr.map((b, i) => normalizeMobileBanner({ ...(b && typeof b === 'object' ? b : {}), position: 'top' }, i));
  }
  if (await useMobileAdsRelationalStorage(bannerDocDeps)) {
    try {
      await writePageBannersMapToTable(pool, map);
    } catch (e) {
      if (e?.code === '42703') {
        console.warn('[bannerDbOps] writePageBannersMap mobile_ads schema outdated — docs only:', e.message);
      } else {
        throw e;
      }
    }
  }
  /** mobile_banner_docs 에도 항상 기록 — mobile_ads 미존재·접근 실패·폴백 호환용 */
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const k of PAGE_BANNER_SLOT_KEYS) {
      await client.query(
        `INSERT INTO mobile_banner_docs (doc_key, body, updated_at)
         VALUES ($1, $2::jsonb, now())
         ON CONFLICT (doc_key) DO UPDATE SET body = EXCLUDED.body, updated_at = now()`,
        [pageBannerDocKey(k), JSON.stringify(out[k])],
      );
    }
    await client.query('COMMIT');
  } catch (e) {
    try {
      await client.query('ROLLBACK');
    } catch {}
    throw e;
  } finally {
    client.release();
  }
}

export async function readSplitBannerFile(filePath, position) {
  const pos = position === 'bottom' ? 'bottom' : 'top';
  assertDbOnlyMode('mobile banners read');
  const pool = getRemoteConfigPool();
  const docParsed = await readMobileBannerDocFromPostgres(bannerDocDeps, pos);
  let docBackup = docRowsFromParsed(docParsed);
  docBackup = await enrichDocBackupWithTableImages(pool, pos, docBackup);
  let fromTable = [];
  let useRelational = false;
  try {
    useRelational = await useMobileAdsRelationalStorage(bannerDocDeps);
  } catch (e) {
    console.warn(`[bannerDbOps] readSplitBannerFile(${pos}) mobile_ads 감지 실패:`, e.message);
  }
  if (useRelational) {
    try {
      fromTable = await readMainAdsFromTable(pool, pos);
      console.log(`[bannerDbOps] readSplitBannerFile(${pos}) from mobile_ads: ${fromTable.length} rows`);
    } catch (e) {
      console.warn(`[bannerDbOps] readSplitBannerFile(${pos}) mobile_ads 읽기 실패:`, e.message);
    }
    if (fromTable.length > 0) {
      return stripInternalBannerDocFields(
        await repairBannerListForPublicApi(fromTable, `main_${pos}`, docBackup),
      );
    }
    console.log(`[bannerDbOps] readSplitBannerFile(${pos}) mobile_ads empty or error, fallback to mobile_banner_docs`);
  }
  const arr = docBackup;
  console.log(`[bannerDbOps] readSplitBannerFile(${pos}) from mobile_banner_docs: ${arr.length} rows`);
  const normalized = arr.map((b, i) => normalizeMobileBanner({ ...b, position: pos }, i));
  const materialized = await materializeBannerListForPublicApi(normalized, `main_${pos}`);
  return stripInternalBannerDocFields(await repairBannerListForPublicApi(materialized, `main_${pos}`, docBackup));
}

/** 상·하단 각각 저장 — mobile_ads 테이블(있으면) 또는 mobile_banner_docs */
export async function writeTopBannersFile(list) {
  assertDbOnlyMode('mobile banners write top');
  const pool = getRemoteConfigPool();
  if (!pool) throw new Error('[mobile-banners] PostgreSQL pool 없음');
  const normalized = [];
  const docRows = [];
  for (let i = 0; i < list.length; i++) {
    const raw = normalizeMobileBanner({ ...(list[i] && typeof list[i] === 'object' ? list[i] : {}), position: 'top' }, i);
    const incomingImage = String(raw.image ?? raw.imageUrl ?? '').trim();
    const materialized = await materializeBannerImageIfDataUrl(raw, `main_top-${i + 1}`);
    const imageForDb = isBannerDataUrl(incomingImage) ? incomingImage : materialized.image;
    normalized.push({ ...materialized, image: imageForDb });
    const docRow = attachImageSourceBackup(materialized, incomingImage);
    docRows.push(isBannerDataUrl(incomingImage) ? { ...docRow, image: incomingImage } : docRow);
  }
  if (await useMobileAdsRelationalStorage(bannerDocDeps)) {
    await writeMainAdsToTable(pool, 'top', normalized);
  }
  /** mobile_banner_docs 에도 항상 기록 — mobile_ads 미존재·접근 실패·폴백 호환용 */
  await writeMobileBannerDocToPostgres(bannerDocDeps, 'top', docRows);
}

export async function writeBottomBannersFile(list) {
  assertDbOnlyMode('mobile banners write bottom');
  const pool = getRemoteConfigPool();
  if (!pool) throw new Error('[mobile-banners] PostgreSQL pool 없음');
  const normalized = [];
  const docRows = [];
  for (let i = 0; i < list.length; i++) {
    const raw = normalizeMobileBanner({ ...(list[i] && typeof list[i] === 'object' ? list[i] : {}), position: 'bottom' }, i);
    const incomingImage = String(raw.image ?? raw.imageUrl ?? '').trim();
    const materialized = await materializeBannerImageIfDataUrl(raw, `main_bottom-${i + 1}`);
    const imageForDb = isBannerDataUrl(incomingImage) ? incomingImage : materialized.image;
    normalized.push({ ...materialized, image: imageForDb });
    const docRow = attachImageSourceBackup(materialized, incomingImage);
    docRows.push(isBannerDataUrl(incomingImage) ? { ...docRow, image: incomingImage } : docRow);
  }
  if (await useMobileAdsRelationalStorage(bannerDocDeps)) {
    await writeMainAdsToTable(pool, 'bottom', normalized);
  }
  /** mobile_banner_docs 에도 항상 기록 — mobile_ads 미존재·접근 실패·폴백 호환용 */
  await writeMobileBannerDocToPostgres(bannerDocDeps, 'bottom', docRows);
}

/**
 * GET /api/uploads/mobile-ads/:name — 디스크 파일 없을 때 docs data URL 백업으로 재생성 후 전송.
 * @returns {Promise<string|null>} 전송한 절대 경로, 없으면 null
 */
/** 배너 id 로 docs·mobile_ads 에서 data URL 탐색 */
export async function resolveMobileAdBannerDataUrlById(adId) {
  const id = Number(adId);
  if (!Number.isFinite(id) || id <= 0) return '';

  for (const docKey of ['top', 'bottom']) {
    const docParsed = await readMobileBannerDocFromPostgres(bannerDocDeps, docKey);
    const rows = docRowsFromParsed(docParsed);
    const hit = rows.find((row) => Number(row?.id) === id);
    const dataUrl = pickBannerImageDataUrlCandidate(hit, hit);
    if (dataUrl) return dataUrl;
  }

  try {
    const pool = getRemoteConfigPool();
    if (pool) {
      const { rows } = await pool.query(`SELECT id, image FROM mobile_ads WHERE id = $1 LIMIT 1`, [id]);
      const row = rows[0];
      if (row) {
        const dataUrl = pickBannerImageDataUrlCandidate({ id, image: row.image }, null);
        if (dataUrl) return dataUrl;
      }
    }
  } catch (e) {
    console.warn('[bannerDbOps] resolveMobileAdBannerDataUrlById mobile_ads lookup failed:', e?.message || e);
  }

  return '';
}

/** 디스크 PNG 없을 때 DB/docs data URL 을 그대로 HTTP 바디로 (기존 img URL 유지) */
export async function resolveMobileAdUploadInlineBuffer(fileName) {
  const parsed = parseMobileAdUploadFileName(fileName);
  if (!parsed) return null;
  const dataUrl = await resolveMobileAdBannerDataUrlById(parsed.id);
  if (!dataUrl) return null;
  const decoded = decodeBannerDataUrlBuffer(dataUrl);
  if (!decoded) return null;
  console.log(`[bannerDbOps] inline mobile-ad upload ${parsed.fileName} from data URL backup`);
  return decoded;
}

export async function serveOrRegenerateMobileAdUpload(fileName) {
  const parsed = parseMobileAdUploadFileName(fileName);
  if (!parsed) return null;
  const abs = mobileAdUploadAbsPath(parsed.fileName);
  try {
    await fs.access(abs);
    return abs;
  } catch {
    /* regenerate below */
  }

  async function tryMaterializeFromRow(hit, tagPrefix, idx) {
    if (!hit || typeof hit !== 'object') return null;
    const dataUrl = pickBannerImageDataUrlCandidate(hit, hit);
    if (!dataUrl) return null;
    const tag = tagPrefix === 'bottom' ? 'main_bottom' : 'main_top';
    const repaired = await materializeBannerImageIfDataUrl(
      { ...hit, id: parsed.id, image: dataUrl },
      `${tag}-${idx + 1}`,
    );
    const repairedAbs = mobileAdUploadAbsPath(repaired.image);
    try {
      await fs.access(repairedAbs);
      return repairedAbs;
    } catch {
      return null;
    }
  }

  const inlineDataUrl = await resolveMobileAdBannerDataUrlById(parsed.id);
  if (inlineDataUrl) {
    const repaired = await materializeBannerImageIfDataUrl(
      { id: parsed.id, image: inlineDataUrl },
      parsed.tag,
    );
    const repairedAbs = mobileAdUploadAbsPath(repaired.image);
    try {
      await fs.access(repairedAbs);
      console.log(`[bannerDbOps] regenerated mobile-ad upload ${parsed.fileName} from data URL backup`);
      return repairedAbs;
    } catch {
      /* fall through — inline handler will serve bytes */
    }
  }

  for (const docKey of ['top', 'bottom']) {
    const docParsed = await readMobileBannerDocFromPostgres(bannerDocDeps, docKey);
    const rows = docRowsFromParsed(docParsed);
    const idx = rows.findIndex((row) => Number(row?.id) === parsed.id);
    if (idx < 0) continue;
    const repairedAbs = await tryMaterializeFromRow(rows[idx], docKey, idx);
    if (repairedAbs) {
      console.log(`[bannerDbOps] regenerated mobile-ad upload ${parsed.fileName} from ${docKey} doc`);
      return repairedAbs;
    }
  }

  /** mobile_ads.image 에 data URL 이 남아 있으면 docs·파일 유실 후에도 복구 */
  try {
    const pool = getRemoteConfigPool();
    if (pool) {
      const { rows } = await pool.query(`SELECT id, image, scope, sort_order FROM mobile_ads WHERE id = $1 LIMIT 1`, [
        parsed.id,
      ]);
      const row = rows[0];
      if (row) {
        const scope = String(row.scope || '');
        const tagPrefix = scope === 'main_bottom' ? 'bottom' : 'top';
        const idx = Math.max(0, Number(row.sort_order) - 1);
        const repairedAbs = await tryMaterializeFromRow(
          { id: parsed.id, image: row.image },
          tagPrefix,
          idx,
        );
        if (repairedAbs) {
          console.log(`[bannerDbOps] regenerated mobile-ad upload ${parsed.fileName} from mobile_ads row`);
          return repairedAbs;
        }
      }
    }
  } catch (e) {
    console.warn('[bannerDbOps] serveOrRegenerateMobileAdUpload mobile_ads lookup failed:', e?.message || e);
  }

  return null;
}

export async function readMobileBannersFile() {
  const top = await readSplitBannerFile(MOBILE_BANNERS_TOP_FILE, 'top');
  const bottom = await readSplitBannerFile(MOBILE_BANNERS_BOTTOM_FILE, 'bottom');
  return [...top, ...bottom];
}

export async function writeMobileBannersFile(list) {
  const top = list.filter((b) => (b.position || 'top') !== 'bottom');
  const bottom = list.filter((b) => b.position === 'bottom');
  await writeTopBannersFile(top);
  await writeBottomBannersFile(bottom);
}

/** ========== 메뉴별 독립 배너 (100% 분리) ========== */

const VALID_MENU_KEYS = new Set([
  'guin','alba','daily-wage','store-transfer','auction','errand',
  'community','chat','match',
]);

function assertValidMenuKey(menuKey) {
  const k = String(menuKey || '');
  if (!VALID_MENU_KEYS.has(k)) throw new Error(`[bannerDbOps] 유효하지 않은 menuKey: ${k}`);
  return k;
}

function menuDocKey(menuKey, type) {
  const k = assertValidMenuKey(menuKey);
  return `${k}:${type}`;
}

function menuPageDocKey(menuKey, slotKey) {
  const k = assertValidMenuKey(menuKey);
  return `${k}:page:${slotKey}`;
}

const MENU_PAGE_SLOT_MAP = {
  guin: ['recruit', 'search'],
  alba: ['alba'],
  'daily-wage': ['daily'],
  'store-transfer': ['storeTransfer'],
  auction: ['closeout'],
  errand: ['errand'],
  community: ['community'],
  chat: ['chat'],
  match: ['match'],
};

function getMenuPageSlots(menuKey) {
  return MENU_PAGE_SLOT_MAP[assertValidMenuKey(menuKey)] || [];
}

/** 메뉴 메인(상·하단) 배너 읽기 — mobile_banner_docs 기반, 공용 폴백 포함 */
export async function readMenuMainBannerDoc(menuKey, position) {
  const pos = position === 'bottom' ? 'bottom' : 'top';
  const parsed = await readMobileBannerDocFromPostgres(bannerDocDeps, menuDocKey(menuKey, pos));
  const arr = parsed == null ? [] : Array.isArray(parsed) ? parsed : parsed && Array.isArray(parsed.banners) ? parsed.banners : [];
  if (arr.length > 0) {
    console.log(`[bannerDbOps] readMenuMainBannerDoc(${menuKey}, ${pos}) menu docs: ${arr.length} rows`);
    return arr.map((b, i) => normalizeMobileBanner({ ...b, position: pos }, i));
  }
  // 메뉴 전용 doc가 비어 있으면 공용 배너로 폴백 — PC 관리자와 연동 유지
  console.log(`[bannerDbOps] readMenuMainBannerDoc(${menuKey}, ${pos}) → fallback to common banners`);
  return await readSplitBannerFile('', pos);
}

/** 메뉴 메인(상·하단) 배너 쓰기 — mobile_banner_docs 기반 */
export async function writeMenuMainBannerDoc(menuKey, position, list) {
  const pos = position === 'bottom' ? 'bottom' : 'top';
  const pool = getRemoteConfigPool();
  if (!pool) throw new Error('[mobile-banners] PostgreSQL pool 없음');
  const normalized = list.map((b, i) => normalizeMobileBanner({ ...b, position: pos }, i));
  await writeMobileBannerDocToPostgres(bannerDocDeps, menuDocKey(menuKey, pos), normalized);
  console.log(`[bannerDbOps] writeMenuMainBannerDoc(${menuKey}, ${pos}) → ${normalized.length} banners`);
}

/** 메뉴 페이지 배너 맵 읽기 — mobile_banner_docs 기반 */
export async function readMenuPageBannersMap(menuKey) {
  const slots = getMenuPageSlots(menuKey);
  const out = {};
  let hasAny = false;
  for (const slot of slots) {
    const docKey = menuPageDocKey(menuKey, slot);
    const parsed = await readMobileBannerDocFromPostgres(bannerDocDeps, docKey);
    const arr = Array.isArray(parsed) ? parsed : parsed && Array.isArray(parsed.banners) ? parsed.banners : [];
    console.log(`[bannerDbOps] readMenuPageBannersMap(${menuKey}) docKey=${docKey} arr.length=${arr.length}`);
    if (arr.length > 0) hasAny = true;
    out[slot] = arr.map((b, i) => normalizeMobileBanner({ ...(b && typeof b === 'object' ? b : {}), position: 'top' }, i));
  }
  /** 메뉴 전용 docs가 비어 있으면 공용(legacy) 슬롯에서 폴백 — mobile_ads + mobile_banner_docs 병합 */
  if (!hasAny) {
    console.log(`[bannerDbOps] readMenuPageBannersMap(${menuKey}) → fallback to readPageBannersMap()`);
    const legacyMap = await readPageBannersMap();
    for (const slot of slots) {
      const fallbackArr = Array.isArray(legacyMap?.[slot]) ? legacyMap[slot] : [];
      console.log(`[bannerDbOps] readMenuPageBannersMap(${menuKey}) fallback slot=${slot} count=${fallbackArr.length}`);
      if (!Array.isArray(out[slot]) || out[slot].length === 0) {
        out[slot] = fallbackArr;
      }
    }
  }
  for (const slot of slots) {
    if (!Array.isArray(out[slot])) out[slot] = [];
  }
  return out;
}

/** 메뉴 페이지 배너 맵 쓰기 — mobile_banner_docs 기반 */
export async function writeMenuPageBannersMap(menuKey, map) {
  const slots = getMenuPageSlots(menuKey);
  const pool = getRemoteConfigPool();
  if (!pool) throw new Error('[mobile-page-banners] PostgreSQL pool 없음');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const slot of slots) {
      const arr = map && Array.isArray(map[slot]) ? map[slot] : [];
      const normalized = arr.map((b, i) => normalizeMobileBanner({ ...(b && typeof b === 'object' ? b : {}), position: 'top' }, i));
      await client.query(
        `INSERT INTO mobile_banner_docs (doc_key, body, updated_at)
         VALUES ($1, $2::jsonb, now())
         ON CONFLICT (doc_key) DO UPDATE SET body = EXCLUDED.body, updated_at = now()`,
        [menuPageDocKey(menuKey, slot), JSON.stringify(normalized)],
      );
    }
    await client.query('COMMIT');
    console.log(`[bannerDbOps] writeMenuPageBannersMap(${menuKey}) → ${slots.length} slots`);
  } catch (e) {
    try { await client.query('ROLLBACK'); } catch {}
    throw e;
  } finally {
    client.release();
  }
}
