/** Node in-memory ring buffer — 모바일 클라이언트 perf 샘플 */

const MAX_SAMPLES = 2000;
const samples = [];

function normalizeSample(raw) {
  const source = String(raw?.source || 'unknown').trim() || 'unknown';
  const module =
    String(raw?.module || '').trim() ||
    (source === 'repo' ? 'repoAccess' : source === 'realtime' ? 'sseEvent' : 'render');
  const menuKey = String(raw?.menuKey || 'unknown').trim() || 'unknown';
  const label = String(raw?.label || '').trim().slice(0, 120) || 'op';
  const ms = Number(raw?.ms);
  const at = Number(raw?.at) || Date.now();
  if (!Number.isFinite(ms) || ms < 0) return null;
  return { source, module, menuKey, label, ms, at };
}

export function pushMenuPerfSample(raw) {
  const row = normalizeSample(raw);
  if (!row) return false;
  samples.push(row);
  if (samples.length > MAX_SAMPLES) {
    samples.splice(0, samples.length - MAX_SAMPLES);
  }
  return true;
}

export function listMenuPerfSamples({ sinceMs = 0, limit = 500 } = {}) {
  const since = Number(sinceMs) || 0;
  const cap = Math.min(Math.max(Number(limit) || 500, 1), MAX_SAMPLES);
  const filtered = since > 0 ? samples.filter((s) => s.at >= since) : samples;
  return filtered.slice(-cap);
}

export function listSlowMenuPerfSamples({ sinceMs = 0, thresholdMs = 50, limit = 80 } = {}) {
  const since = Number(sinceMs) || 0;
  const threshold = Number(thresholdMs) || 50;
  const cap = Math.min(Math.max(Number(limit) || 80, 1), 200);
  const rows = (since > 0 ? samples.filter((s) => s.at >= since) : samples).filter(
    (s) => s.ms >= threshold,
  );
  return rows
    .slice(-cap * 3)
    .sort((a, b) => b.ms - a.ms || b.at - a.at)
    .slice(0, cap);
}

export function summarizeMenuPerfSamples({ sinceMs = 0, thresholdMs = 50 } = {}) {
  const since = Number(sinceMs) || 0;
  const threshold = Number(thresholdMs) || 50;
  const rows = since > 0 ? samples.filter((s) => s.at >= since) : samples;
  const byMenu = new Map();
  const byModule = new Map();
  for (const row of rows) {
    const key = `${row.menuKey}|${row.module || row.source}`;
    let agg = byMenu.get(key);
    if (!agg) {
      agg = {
        menuKey: row.menuKey,
        source: row.source,
        module: row.module || row.source,
        count: 0,
        sumMs: 0,
        maxMs: 0,
        slowCount: 0,
        lastAt: 0,
        topLabel: '',
        topLabelMs: 0,
      };
      byMenu.set(key, agg);
    }
    agg.count += 1;
    agg.sumMs += row.ms;
    agg.maxMs = Math.max(agg.maxMs, row.ms);
    if (row.ms >= threshold) agg.slowCount += 1;
    agg.lastAt = Math.max(agg.lastAt, row.at);
    if (row.ms >= agg.topLabelMs) {
      agg.topLabelMs = row.ms;
      agg.topLabel = row.label;
    }

    const mk = row.module || row.source;
    let modAgg = byModule.get(mk);
    if (!modAgg) {
      modAgg = { module: mk, count: 0, sumMs: 0, maxMs: 0, slowCount: 0 };
      byModule.set(mk, modAgg);
    }
    modAgg.count += 1;
    modAgg.sumMs += row.ms;
    modAgg.maxMs = Math.max(modAgg.maxMs, row.ms);
    if (row.ms >= threshold) modAgg.slowCount += 1;
  }
  const menus = [...byMenu.values()].map((a) => ({
    ...a,
    avgMs: a.count > 0 ? Math.round((a.sumMs / a.count) * 10) / 10 : 0,
  }));
  menus.sort((a, b) => b.maxMs - a.maxMs || b.avgMs - a.avgMs);
  const alerts = menus.filter((m) => m.maxMs >= threshold || m.avgMs >= threshold);
  const modules = [...byModule.values()].map((a) => ({
    ...a,
    avgMs: a.count > 0 ? Math.round((a.sumMs / a.count) * 10) / 10 : 0,
  }));
  modules.sort((a, b) => b.maxMs - a.maxMs || b.avgMs - a.avgMs);
  return {
    thresholdMs: threshold,
    totalSamples: rows.length,
    sinceMs: since,
    menus,
    modules,
    alerts,
    updatedAt: Date.now(),
  };
}
