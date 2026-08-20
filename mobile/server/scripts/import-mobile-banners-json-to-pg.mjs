#!/usr/bin/env node
/**
 * mobile-banners-top.json / bottom / page → PostgreSQL mobile_banner_docs
 * page는 메뉴별 개별 문서(doc_key=page:<slotKey>)로 저장
 * 실행: cd 프로젝트루트 && node server/scripts/import-mobile-banners-json-to-pg.mjs
 */
import 'dotenv/config';
import fs from 'fs/promises';
import path from 'path';
import pg from 'pg';

const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
const TOP = path.join(DATA_DIR, 'mobile-banners-top.json');
const BOTTOM = path.join(DATA_DIR, 'mobile-banners-bottom.json');
const PAGE = path.join(DATA_DIR, 'mobile-page-banners.json');
/** 구버전 단일 파일 — 상·하 분리 JSON이 없을 때만 DB로 반영 */
const LEGACY = path.join(DATA_DIR, 'mobile-banners.json');

function dsn() {
  return String(process.env.ILKKUN_DATABASE_URL || process.env.DATABASE_URL || '').trim();
}

function parseTopBottom(raw) {
  const j = JSON.parse(raw);
  if (Array.isArray(j)) return j;
  if (j && Array.isArray(j.banners)) return j.banners;
  return [];
}

function parseLegacyBanners(raw) {
  const j = JSON.parse(raw);
  if (Array.isArray(j)) return j;
  if (j && Array.isArray(j.banners)) return j.banners;
  return [];
}

async function readJsonFile(file) {
  try {
    return await fs.readFile(file, 'utf8');
  } catch (e) {
    if (e && e.code === 'ENOENT') return null;
    throw e;
  }
}

async function main() {
  const url = dsn();
  if (!url) {
    console.error('[import-mobile-banners] DATABASE URL 필요');
    process.exit(1);
  }
  const pool = new pg.Pool({ connectionString: url, max: 2 });
  let n = 0;
  const topRaw = await readJsonFile(TOP);
  if (topRaw) {
    const body = parseTopBottom(topRaw);
    await pool.query(
      `INSERT INTO mobile_banner_docs (doc_key, body, updated_at)
       VALUES ('top', $1::jsonb, now())
       ON CONFLICT (doc_key) DO UPDATE SET body = EXCLUDED.body, updated_at = now()`,
      [JSON.stringify(body)],
    );
    n += 1;
    console.log('[import-mobile-banners] top:', body.length, '건');
  }
  const bottomRaw = await readJsonFile(BOTTOM);
  if (bottomRaw) {
    const body = parseTopBottom(bottomRaw);
    await pool.query(
      `INSERT INTO mobile_banner_docs (doc_key, body, updated_at)
       VALUES ('bottom', $1::jsonb, now())
       ON CONFLICT (doc_key) DO UPDATE SET body = EXCLUDED.body, updated_at = now()`,
      [JSON.stringify(body)],
    );
    n += 1;
    console.log('[import-mobile-banners] bottom:', body.length, '건');
  }
  const pageRaw = await readJsonFile(PAGE);
  if (pageRaw) {
    const j = JSON.parse(pageRaw);
    if (j && typeof j === 'object' && !Array.isArray(j)) {
      let slotCount = 0;
      for (const [slotKey, arr] of Object.entries(j)) {
        const banners = Array.isArray(arr) ? arr : [];
        await pool.query(
          `INSERT INTO mobile_banner_docs (doc_key, body, updated_at)
           VALUES ($1, $2::jsonb, now())
           ON CONFLICT (doc_key) DO UPDATE SET body = EXCLUDED.body, updated_at = now()`,
          [`page:${slotKey}`, JSON.stringify(banners)],
        );
        slotCount += 1;
      }
      n += slotCount;
      console.log('[import-mobile-banners] page 슬롯 맵 -> 개별 doc:', slotCount, '건');
    }
  }

  const legacyRaw = await readJsonFile(LEGACY);
  if (legacyRaw && !topRaw && !bottomRaw) {
    const arr = parseLegacyBanners(legacyRaw);
    if (arr.length > 0) {
      const topBody = arr.filter((b) => b && (b.position || 'top') !== 'bottom');
      const bottomBody = arr.filter((b) => b && b.position === 'bottom');
      await pool.query(
        `INSERT INTO mobile_banner_docs (doc_key, body, updated_at)
         VALUES ('top', $1::jsonb, now())
         ON CONFLICT (doc_key) DO UPDATE SET body = EXCLUDED.body, updated_at = now()`,
        [JSON.stringify(topBody)],
      );
      await pool.query(
        `INSERT INTO mobile_banner_docs (doc_key, body, updated_at)
         VALUES ('bottom', $1::jsonb, now())
         ON CONFLICT (doc_key) DO UPDATE SET body = EXCLUDED.body, updated_at = now()`,
        [JSON.stringify(bottomBody)],
      );
      n += 2;
      console.log('[import-mobile-banners] legacy mobile-banners.json → top:', topBody.length, ' bottom:', bottomBody.length);
    }
  }

  await pool.end();
  if (n === 0) {
    console.log('[import-mobile-banners] 가져올 JSON 파일 없음 — 스킵');
  } else {
    console.log('[import-mobile-banners] 완료:', n, 'doc');
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
