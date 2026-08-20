import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Activity, AlertTriangle, RefreshCw } from 'lucide-react';
import {
  PERF_ALERT_THRESHOLD_MS,
  fetchMenuPerfSlowSamples,
  fetchMenuPerfSummary,
  formatMenuPerfAlerts,
  formatSlowSampleLogLine,
  isMenuPerfAlert,
  logMenuPerfAlertsToConsole,
  menuPerfMenuLabel,
  menuPerfModuleLabel,
  type MenuPerfAggRow,
  type MenuPerfModuleAgg,
  type MenuPerfSampleRow,
  type MenuPerfSummary,
} from '../../../services/admin/perfMonitor';
import { isMemberSignupApiEnabled } from '../../../services/admin/memberSignupApi';
import { ADMIN_API_POLL_MS } from '../../../services/admin/adminApiPollInterval';

type Props = {
  onPerfAlert?: (message: string) => void;
};

function barWidth(ms: number, max: number): string {
  if (max <= 0) return '0%';
  return `${Math.min(100, Math.round((ms / max) * 100))}%`;
}

const MODULE_ORDER = ['repoAccess', 'sseEvent', 'render'];

const PerfDashboardView: React.FC<Props> = ({ onPerfAlert }) => {
  const [summary, setSummary] = useState<MenuPerfSummary | null>(null);
  const [slowSamples, setSlowSamples] = useState<MenuPerfSampleRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [windowMin, setWindowMin] = useState(5);
  const lastAlertSigRef = useRef('');

  const sinceMs = useMemo(() => Date.now() - windowMin * 60_000, [windowMin]);

  const reload = useCallback(async (silent = false) => {
    if (!isMemberSignupApiEnabled()) {
      setError('관리자 API(VITE_ADMIN_API_BASE_URL)가 설정되지 않았습니다.');
      setSummary(null);
      setSlowSamples([]);
      return;
    }
    if (!silent) setLoading(true);
    try {
      const [data, slow] = await Promise.all([
        fetchMenuPerfSummary({ sinceMs, thresholdMs: PERF_ALERT_THRESHOLD_MS }),
        fetchMenuPerfSlowSamples({ sinceMs, thresholdMs: PERF_ALERT_THRESHOLD_MS, limit: 40 }),
      ]);
      setSummary(data);
      setSlowSamples(slow);
      setError(null);

      if (data?.alerts?.length) {
        logMenuPerfAlertsToConsole(data.alerts, slow);
        if (onPerfAlert) {
          const sig = [
            ...data.alerts.map((a) => `${a.menuKey}|${a.module}|${a.maxMs}`),
            ...slow.slice(0, 3).map((s) => `${s.menuKey}|${s.label}|${s.ms}`),
          ].join(';');
          if (sig !== lastAlertSigRef.current) {
            lastAlertSigRef.current = sig;
            const msg = formatMenuPerfAlerts(data.alerts);
            if (msg) onPerfAlert(msg);
          }
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [sinceMs, onPerfAlert]);

  useEffect(() => {
    void reload();
    const id = window.setInterval(() => void reload(true), ADMIN_API_POLL_MS);
    return () => window.clearInterval(id);
  }, [reload]);

  const maxMs = useMemo(() => {
    const rows = summary?.menus ?? [];
    return rows.reduce((m, r) => Math.max(m, r.maxMs), PERF_ALERT_THRESHOLD_MS);
  }, [summary]);

  const moduleRows = useMemo(() => {
    const list = summary?.modules ?? [];
    return [...list].sort((a, b) => {
      const ai = MODULE_ORDER.indexOf(a.module);
      const bi = MODULE_ORDER.indexOf(b.module);
      if (ai !== bi) return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
      return b.maxMs - a.maxMs;
    });
  }, [summary]);

  const byMenu = useMemo(() => {
    const map = new Map<string, MenuPerfAggRow[]>();
    for (const row of summary?.menus ?? []) {
      const list = map.get(row.menuKey) ?? [];
      list.push(row);
      map.set(row.menuKey, list);
    }
    return [...map.entries()].sort((a, b) => {
      const am = Math.max(...a[1].map((r) => r.maxMs));
      const bm = Math.max(...b[1].map((r) => r.maxMs));
      return bm - am;
    });
  }, [summary]);

  return (
    <div className="admin-page admin-perf-dashboard flex min-h-[min(78vh,820px)] flex-1 animate-[fadeIn_0.5s_ease-out] flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Activity className="h-5 w-5 text-cyan-400" />
          <h2 className="text-lg font-bold text-white">메뉴별 성능 모니터링</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-xs text-white/60">
            구간
            <select
              value={windowMin}
              onChange={(e) => setWindowMin(Number(e.target.value))}
              className="rounded border border-white/10 bg-slate-900 px-2 py-1 text-white"
            >
              <option value={1}>1분</option>
              <option value={5}>5분</option>
              <option value={15}>15분</option>
              <option value={60}>1시간</option>
            </select>
          </label>
          <button
            type="button"
            onClick={() => void reload()}
            disabled={loading}
            className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-bold text-cyan-200 hover:bg-cyan-500/20 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            새로고침
          </button>
        </div>
      </div>

      <p className="text-xs text-white/50">
        모듈: <span className="text-cyan-300/90">repoAccess</span> ·{' '}
        <span className="text-cyan-300/90">sseEvent</span> ·{' '}
        <span className="text-cyan-300/90">render</span> — 임계치{' '}
        <span className="font-mono text-amber-300">{PERF_ALERT_THRESHOLD_MS}ms</span> 초과 시 상세 로그·아래 표에
        표시됩니다. (모바일 서버 샘플: <code className="text-white/60">VITE_MENU_PERF_REPORT=1</code>)
      </p>

      {summary && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <KpiCard label="총 샘플" value={String(summary.totalSamples)} />
          <KpiCard label="경고 메뉴·모듈" value={String(summary.alerts.length)} warn={summary.alerts.length > 0} />
          <KpiCard label="느린 샘플" value={String(slowSamples.length)} warn={slowSamples.length > 0} />
          <KpiCard
            label="갱신"
            value={new Date(summary.updatedAt).toLocaleTimeString('ko-KR')}
            small
          />
        </div>
      )}

      {moduleRows.length > 0 && (
        <div className="grid gap-2 sm:grid-cols-3">
          {moduleRows.map((m: MenuPerfModuleAgg) => (
            <div
              key={m.module}
              className="rounded-lg border border-white/10 bg-slate-900/60 px-3 py-2 text-xs"
            >
              <p className="font-bold text-white/85">{menuPerfModuleLabel(m.module)}</p>
              <p className="mt-1 font-mono text-white/65">
                avg {m.avgMs}ms · max {m.maxMs}ms · n={m.count}
                {m.slowCount > 0 ? (
                  <span className="ml-1 text-amber-300">slow {m.slowCount}</span>
                ) : null}
              </p>
            </div>
          ))}
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      )}

      {(summary?.alerts?.length ?? 0) > 0 && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="whitespace-pre-line">{formatMenuPerfAlerts(summary!.alerts)}</div>
        </div>
      )}

      {slowSamples.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-white/10 bg-slate-900/50">
          <div className="border-b border-white/10 px-4 py-2 text-xs font-bold text-white/80">
            임계치 초과 상세 (모듈·연산)
          </div>
          <div className="max-h-48 overflow-y-auto">
            <table className="w-full text-left text-[11px]">
              <thead className="sticky top-0 bg-slate-900/95 text-white/50">
                <tr>
                  <th className="px-3 py-2">시각</th>
                  <th className="px-3 py-2">메뉴</th>
                  <th className="px-3 py-2">모듈</th>
                  <th className="px-3 py-2">연산</th>
                  <th className="px-3 py-2 text-right">ms</th>
                </tr>
              </thead>
              <tbody>
                {slowSamples.map((row, i) => (
                  <tr key={`${row.at}-${row.label}-${i}`} className="border-t border-white/5 text-white/75">
                    <td className="px-3 py-1.5 font-mono text-white/45">
                      {new Date(row.at).toLocaleTimeString('ko-KR')}
                    </td>
                    <td className="px-3 py-1.5">{menuPerfMenuLabel(row.menuKey)}</td>
                    <td className="px-3 py-1.5 text-cyan-200/90">
                      {menuPerfModuleLabel(row.module || row.source)}
                    </td>
                    <td className="max-w-[200px] truncate px-3 py-1.5" title={row.label}>
                      {row.label}
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono text-amber-300">{row.ms.toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-white/5 px-4 py-2 font-mono text-[10px] text-white/35">
            예: {formatSlowSampleLogLine(slowSamples[0])}
          </p>
        </div>
      )}

      <div className="grid flex-1 gap-4 lg:grid-cols-2">
        {byMenu.length === 0 && !error && (
          <div className="col-span-full rounded-xl border border-white/10 bg-slate-900/40 p-8 text-center text-sm text-white/45">
            {loading
              ? '샘플을 불러오는 중…'
              : '아직 수집된 latency 샘플이 없습니다. 스테이징·운영 모니터링 시 모바일 빌드에 VITE_MENU_PERF_REPORT=1 을 설정하세요.'}
          </div>
        )}
        {byMenu.map(([menuKey, rows]) => (
          <div
            key={menuKey}
            className="rounded-xl border border-white/10 bg-slate-900/50 p-4 shadow-lg"
          >
            <h3 className="mb-3 text-sm font-bold text-white">
              {menuPerfMenuLabel(menuKey)}
              <span className="ml-2 font-mono text-[10px] font-normal text-white/40">{menuKey}</span>
            </h3>
            <div className="space-y-3">
              {rows.map((row) => {
                const alert = isMenuPerfAlert(row);
                return (
                  <div key={`${row.menuKey}-${row.module}`} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className={alert ? 'text-amber-300' : 'text-white/70'}>
                        {menuPerfModuleLabel(row.module || row.source)}
                      </span>
                      <span className="shrink-0 font-mono text-white/80">
                        avg {row.avgMs}ms · max {row.maxMs}ms · n={row.count}
                      </span>
                    </div>
                    {row.topLabel ? (
                      <p className="truncate text-[10px] text-white/40" title={row.topLabel}>
                        최대 지연: {row.topLabel} ({row.topLabelMs}ms)
                      </p>
                    ) : null}
                    <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full rounded-full transition-all ${alert ? 'bg-amber-400' : 'bg-cyan-500'}`}
                        style={{ width: barWidth(row.avgMs, maxMs) }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

function KpiCard({
  label,
  value,
  warn = false,
  small = false,
}: {
  label: string;
  value: string;
  warn?: boolean;
  small?: boolean;
}) {
  return (
    <div
      className={`rounded-lg border px-3 py-2 ${
        warn ? 'border-amber-500/35 bg-amber-500/10' : 'border-white/10 bg-slate-900/55'
      }`}
    >
      <p className="text-[10px] text-white/45">{label}</p>
      <p className={`font-bold text-white ${small ? 'text-xs' : 'text-lg'}`}>{value}</p>
    </div>
  );
}

export default PerfDashboardView;
