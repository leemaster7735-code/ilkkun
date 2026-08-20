/**
 * 모바일 API 서버(ilkkun-*) 동시 세션 수를 시간대별 피크로 기록(서버 로컬 일 단위).
 * 재시작 후에도 어제 곡선은 파일 또는 PostgreSQL `hourly_concurrent_store`(id=1)에서 복구.
 */
import fs from 'fs/promises';
import path from 'path';

const TZ = process.env.ILKKUN_STATS_TZ || 'Asia/Seoul';

function ymdInTz(d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

function hourInTz(d = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: 'numeric', hour12: false }).formatToParts(d);
  const h = parts.find((p) => p.type === 'hour')?.value ?? '0';
  return Math.min(23, Math.max(0, parseInt(h, 10) || 0));
}

export function createHourlyConcurrentStore({ dataDir, getActiveCount, getPostgresPool }) {
  const filePath = path.join(dataDir, 'hourly-concurrent-peaks.json');
  let todayKey = '';
  /** @type {number[]} */
  let bucketsToday = Array(24).fill(0);
  /** @type {number[]} */
  let bucketsYesterday = Array(24).fill(0);
  let loaded = false;

  function pgPool() {
    return typeof getPostgresPool === 'function' ? getPostgresPool() : null;
  }

  function applyBodyFromJson(j) {
    if (!j || typeof j !== 'object') return;
    if (typeof j.todayKey === 'string') todayKey = j.todayKey;
    if (Array.isArray(j.bucketsToday) && j.bucketsToday.length === 24) {
      bucketsToday = j.bucketsToday.map((n) => (Number.isFinite(Number(n)) ? Number(n) : 0));
    }
    if (Array.isArray(j.bucketsYesterday) && j.bucketsYesterday.length === 24) {
      bucketsYesterday = j.bucketsYesterday.map((n) => (Number.isFinite(Number(n)) ? Number(n) : 0));
    }
  }

  async function load() {
    const pool = pgPool();
    if (pool) {
      try {
        const { rows } = await pool.query('SELECT body FROM hourly_concurrent_store WHERE id = 1');
        if (rows[0]) {
          let b = rows[0].body;
          if (typeof b === 'string') {
            try {
              b = JSON.parse(b);
            } catch {
              b = null;
            }
          }
          if (b && typeof b === 'object') applyBodyFromJson(b);
          loaded = true;
          return;
        }
      } catch (e) {
        console.warn('[hourly-concurrent] postgres load', e);
      }
    }
    try {
      const raw = await fs.readFile(filePath, 'utf8');
      const j = JSON.parse(raw);
      applyBodyFromJson(j);
    } catch (e) {
      if (e && e.code !== 'ENOENT') console.warn('[hourly-concurrent] load', e);
    }
    loaded = true;
  }

  async function save() {
    const payload = {
      version: 1,
      tz: TZ,
      todayKey,
      bucketsToday,
      bucketsYesterday,
      savedAt: new Date().toISOString(),
    };
    const pool = pgPool();
    if (pool) {
      try {
        await pool.query(
          `INSERT INTO hourly_concurrent_store (id, body, updated_at)
           VALUES (1, $1::jsonb, now())
           ON CONFLICT (id) DO UPDATE SET body = EXCLUDED.body, updated_at = now()`,
          [JSON.stringify(payload)],
        );
        return;
      } catch (e) {
        console.warn('[hourly-concurrent] postgres save', e);
      }
    }
    try {
      await fs.mkdir(dataDir, { recursive: true });
      const tmp = `${filePath}.tmp`;
      const body = JSON.stringify(payload, null, 2);
      await fs.writeFile(tmp, body, 'utf8');
      await fs.rename(tmp, filePath);
    } catch (e) {
      console.warn('[hourly-concurrent] save', e);
    }
  }

  function rollIfNewDay() {
    const key = ymdInTz();
    if (!todayKey) {
      todayKey = key;
      return;
    }
    if (key !== todayKey) {
      bucketsYesterday = [...bucketsToday];
      bucketsToday = Array(24).fill(0);
      todayKey = key;
    }
  }

  function tick() {
    rollIfNewDay();
    const h = hourInTz();
    const n = Math.max(0, Math.floor(Number(getActiveCount()) || 0));
    bucketsToday[h] = Math.max(bucketsToday[h], n);
    void save();
  }

  function getChartPoints() {
    rollIfNewDay();
    const out = [];
    for (let i = 0; i < 24; i++) {
      const pad = i < 10 ? `0${i}` : String(i);
      out.push({
        name: pad,
        concurrent: bucketsToday[i] ?? 0,
        shadow: bucketsYesterday[i] ?? 0,
      });
    }
    return out;
  }

  return {
    async start() {
      if (!loaded) await load();
      rollIfNewDay();
      tick();
      setInterval(tick, 60_000);
    },
    getChartPoints,
    /** 즉시 한 번 반영(관리자 대시보드 새로고침 등) */
    bumpNow: tick,
  };
}
