#!/usr/bin/env node
/**
 * 레거시 mobile_banner_docs(top/bottom/page:*) → mobile_ads 행 복사 (idempotent-ish)
 * 선행: 007_mobile_ads_table.sql 또는 deploy/postgresql/06-mobile_ads.sql 적용
 *
 *   node server/scripts/migrate-mobile-banner-docs-to-mobile-ads.mjs
 *   FORCE=1 node server/scripts/migrate-mobile-banner-docs-to-mobile-ads.mjs   -- mobile_ads 비운 뒤 다시 채움
 */
import 'dotenv/config';
import pg from 'pg';

const PAGE_KEYS = [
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

function dsn() {
  return String(process.env.ILKKUN_DATABASE_URL || process.env.DATABASE_URL || '').trim();
}

function normalizeBannerIsoDatePart(raw, fallback) {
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

function normalizeBanner(raw, index, position) {
  const b = raw && typeof raw === 'object' ? raw : {};
  const id = Number.isFinite(Number(b.id)) ? Number(b.id) : index + 1;
  const pos = position === 'bottom' ? 'bottom' : 'top';
  const order = Number.isFinite(Number(b.order)) ? Number(b.order) : index + 1;
  const posRaw = String(b.imageObjectPosition || '').toLowerCase();
  const allowedPos = ['top', 'bottom', 'center', 'bottom-right'];
  const imageObjectPosition = allowedPos.includes(posRaw) ? posRaw : undefined;
  const imgRaw = b.image ?? b.imageUrl ?? b.src ?? '';
  const out = {
    id,
    image: String(imgRaw || ''),
    title: String(b.title || ''),
    subtitle: String(b.subtitle || ''),
    linkUrl: String(b.linkUrl || ''),
    startDate: normalizeBannerIsoDatePart(b.startDate, '1970-01-01'),
    endDate: normalizeBannerIsoDatePart(b.endDate, '2099-12-31'),
    cost: String(b.cost ?? ''),
    position: pos,
    order,
  };
  if (imageObjectPosition) out.imageObjectPosition = imageObjectPosition;
  const apd = Number(b.adPeriodDays);
  if (Number.isFinite(apd)) out.adPeriodDays = Math.min(365, Math.max(1, Math.floor(apd)));
  return out;
}

function managerInsertParamsFromRaw(raw) {
  const b = raw && typeof raw === 'object' ? raw : {};
  const admName = String(b.adManagerName ?? b.ad_manager_name ?? '').trim().slice(0, 200);
  const lac = String(b.adLandlineAreaCode ?? b.ad_landline_area_code ?? '').trim().slice(0, 8);
  const lnum = String(b.adLandlineNumber ?? b.ad_landline_number ?? '')
    .replace(/\D/g, '')
    .slice(0, 12);
  const mob = String(b.adManagerMobile ?? b.ad_manager_mobile ?? '')
    .replace(/\D/g, '')
    .slice(0, 11);
  const addr = String(b.adManagerAddress ?? b.ad_manager_address ?? '').trim().slice(0, 2000);
  return [
    admName || null,
    lac || null,
    lnum || null,
    mob || null,
    addr || null,
  ];
}

async function readDoc(pool, docKey) {
  const { rows } = await pool.query('SELECT body FROM mobile_banner_docs WHERE doc_key = $1', [docKey]);
  if (!rows[0]) return null;
  let b = rows[0].body;
  if (typeof b === 'string') {
    try {
      b = JSON.parse(b);
    } catch {
      return null;
    }
  }
  return b;
}

async function countAds(pool) {
  const { rows } = await pool.query('SELECT COUNT(*)::int AS n FROM mobile_ads');
  return rows[0]?.n ?? 0;
}

async function main() {
  const url = dsn();
  if (!url) {
    console.error('[migrate-mobile-ads] ILKKUN_DATABASE_URL 또는 DATABASE_URL 필요');
    process.exit(1);
  }
  const pool = new pg.Pool({ connectionString: url, max: 2 });
  try {
    const { rows } = await pool.query(
      `SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='mobile_ads') AS ok`,
    );
    if (!rows[0]?.ok) {
      console.error('[migrate-mobile-ads] mobile_ads 테이블이 없습니다. 마이그레이션 SQL을 먼저 실행하세요.');
      process.exit(1);
    }
    const existing = await countAds(pool);
    const force = String(process.env.FORCE || '').trim() === '1';
    if (existing > 0 && !force) {
      console.log(`[migrate-mobile-ads] mobile_ads에 이미 ${existing}행이 있습니다. 덮어쓰려면 FORCE=1 로 실행하세요.`);
      process.exit(0);
    }
    if (force && existing > 0) {
      await pool.query('DELETE FROM mobile_ads');
      console.log('[migrate-mobile-ads] 기존 mobile_ads 행 삭제함 (FORCE=1)');
    }

    let inserted = 0;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      for (const slot of ['top', 'bottom']) {
        const body = await readDoc(pool, slot);
        if (body == null) continue;
        const arr = Array.isArray(body) ? body : body && Array.isArray(body.banners) ? body.banners : [];
        const scope = slot === 'bottom' ? 'main_bottom' : 'main_top';
        const pos = slot === 'bottom' ? 'bottom' : 'top';
        for (let i = 0; i < arr.length; i++) {
          const b = normalizeBanner(arr[i], i, pos);
          const mgr = managerInsertParamsFromRaw(arr[i]);
          await client.query(
            `INSERT INTO mobile_ads (scope, page_key, sort_order, image, link_url, title, subtitle, start_date, end_date, cost, image_object_position, ad_period_days,
                ad_manager_name, ad_landline_area_code, ad_landline_number, ad_manager_mobile, ad_manager_address, updated_at)
             VALUES ($1, NULL, $2, $3, $4, $5, $6, $7::date, $8::date, $9, $10, $11, $12, $13, $14, $15, $16, now())`,
            [
              scope,
              b.order,
              b.image,
              b.linkUrl,
              b.title,
              b.subtitle,
              b.startDate,
              b.endDate,
              b.cost,
              b.imageObjectPosition || null,
              b.adPeriodDays != null ? b.adPeriodDays : null,
              ...mgr,
            ],
          );
          inserted += 1;
        }
      }

      const perSlot = {};
      for (const k of PAGE_KEYS) {
        const body = await readDoc(pool, `page:${k}`);
        perSlot[k] = body;
      }
      let legacyPage = null;
      const anyPerSlot = Object.values(perSlot).some((b) => b != null);
      if (!anyPerSlot) {
        legacyPage = await readDoc(pool, 'page');
      }

      for (const k of PAGE_KEYS) {
        let arr = [];
        if (perSlot[k]) {
          const body = perSlot[k];
          arr = Array.isArray(body) ? body : body && Array.isArray(body.banners) ? body.banners : [];
        } else if (legacyPage && typeof legacyPage === 'object' && !Array.isArray(legacyPage) && Array.isArray(legacyPage[k])) {
          arr = legacyPage[k];
        }
        for (let i = 0; i < arr.length; i++) {
          const b = normalizeBanner(arr[i], i, 'top');
          const mgr = managerInsertParamsFromRaw(arr[i]);
          await client.query(
            `INSERT INTO mobile_ads (scope, page_key, sort_order, image, link_url, title, subtitle, start_date, end_date, cost, image_object_position, ad_period_days,
                ad_manager_name, ad_landline_area_code, ad_landline_number, ad_manager_mobile, ad_manager_address, updated_at)
             VALUES ('page', $1, $2, $3, $4, $5, $6, $7::date, $8::date, $9, $10, $11, $12, $13, $14, $15, $16, now())`,
            [
              k,
              b.order,
              b.image,
              b.linkUrl,
              b.title,
              b.subtitle,
              b.startDate,
              b.endDate,
              b.cost,
              b.imageObjectPosition || null,
              b.adPeriodDays != null ? b.adPeriodDays : null,
              ...mgr,
            ],
          );
          inserted += 1;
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

    console.log(`[migrate-mobile-ads] 완료: ${inserted}행 삽입. 서버 재시작 후 relational 모드가 켜집니다.`);
  } finally {
    await pool.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
