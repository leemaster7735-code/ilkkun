import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { Activity, Cpu, Database, HardDrive, MonitorPlay, Server, Wifi } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import SafeResponsiveContainer from '../charts/SafeResponsiveContainer';
import { DASHBOARD_HOURLY_CONCURRENT, DASHBOARD_STORAGE_SLICES } from '../data/mockAdminData';
import { fetchSystemOverview, type SystemOverviewResponse } from '../../../services/admin/systemOverviewApi';
import { ADMIN_API_POLL_MS } from '../../../services/admin/adminApiPollInterval';

const panelClass =
  'relative min-h-0 overflow-hidden rounded-2xl border-2 border-cyan-400/40 bg-black/35 p-5 shadow-[0_0_36px_rgba(34,211,238,0.22),0_0_80px_rgba(168,85,247,0.08)] backdrop-blur-md';

function formatBytes(n: number): string {
  if (!Number.isFinite(n) || n < 0) return '—';
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < u.length - 1) {
    v /= 1024;
    i++;
  }
  const d = i === 0 ? 0 : i >= 3 ? 2 : 1;
  return `${v.toFixed(d)} ${u[i]}`;
}

function formatUptime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '—';
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (d > 0) return `${d}일 ${h}시간`;
  if (h > 0) return `${h}시간 ${m}분`;
  return `${m}분`;
}

const STORAGE_COLUMN_GRADIENTS = [
  'linear-gradient(to top, rgb(8 51 68 / 0.95), rgb(13 148 136 / 0.92), rgb(251 191 36 / 0.88))',
  'linear-gradient(to top, rgb(76 29 149 / 0.95), rgb(192 38 211 / 0.88), rgb(251 191 36 / 0.82))',
  'linear-gradient(to top, rgb(12 74 110 / 0.95), rgb(6 182 212 / 0.88), rgb(52 211 153 / 0.85))',
] as const;

/** 볼륨별 세로 막대 — 사용(하단)·여유(상단) 스택, 글래스 패널 */
function StorageVerticalColumn({
  label,
  usedPercent,
  subtitle,
  footLine,
  toneIndex,
}: {
  label: string;
  usedPercent: number;
  subtitle?: React.ReactNode;
  footLine?: React.ReactNode;
  toneIndex: number;
}) {
  const p = Math.min(100, Math.max(0, Math.round(usedPercent)));
  const free = Math.max(0, 100 - p);
  const grad = STORAGE_COLUMN_GRADIENTS[toneIndex % STORAGE_COLUMN_GRADIENTS.length];
  return (
    <div
      className="relative flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-amber-400/20 bg-gradient-to-b from-slate-900/50 via-black/55 to-black/80 p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.07),0_14px_48px_-12px_rgba(251,191,36,0.18)]"
      role="img"
      aria-label={`${label} 디스크 사용률 ${p}퍼센트`}
    >
      <div
        className="pointer-events-none absolute inset-0 rounded-2xl opacity-[0.35]"
        style={{
          backgroundImage:
            'repeating-linear-gradient(to bottom, transparent 0, transparent calc(25% - 1px), rgba(255,255,255,0.045) calc(25% - 1px), rgba(255,255,255,0.045) 25%)',
        }}
      />
      <div className="relative z-10 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-[10px] font-black uppercase tracking-[0.14em] text-amber-200/75">{label}</div>
          {subtitle ? <div className="mt-0.5 min-w-0 truncate text-[9px] text-slate-400/95">{subtitle}</div> : null}
        </div>
        <div className="shrink-0 text-right">
          <span className="font-black tabular-nums tracking-tight text-white" style={{ fontSize: 'calc(1.35rem + 3px)', lineHeight: 1 }}>
            {p}
          </span>
          <span className="text-[10px] font-bold text-white/45">%</span>
        </div>
      </div>
      <div className="relative z-10 mx-auto mt-3 flex h-[9.25rem] w-full max-w-[4.75rem] flex-col overflow-hidden rounded-xl border border-white/10 bg-slate-950/75 p-[3px] shadow-[inset_0_2px_12px_rgba(0,0,0,0.55)]">
        <div
          className="min-h-[3px] rounded-t-lg border-b border-white/5 bg-gradient-to-b from-slate-600/25 to-slate-900/65"
          style={{ flex: `${free} 1 0%` }}
        />
        <div
          className="relative min-h-[6px] rounded-b-lg shadow-[0_-6px_20px_rgba(34,211,238,0.22)]"
          style={{
            flex: `${p} 1 0%`,
            background: grad,
          }}
        >
          <div className="pointer-events-none absolute inset-0 rounded-b-lg bg-gradient-to-t from-black/25 via-transparent to-white/20 opacity-70" />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-white/30" />
        </div>
      </div>
      {footLine ? <div className="relative z-10 mt-2 border-t border-white/10 pt-2 text-[9px] leading-snug text-slate-300/95">{footLine}</div> : null}
    </div>
  );
}

function StatusMeter({ label, value, accent }: { label: string; value: number; accent: string }) {
  const v = Math.min(100, Math.max(0, Math.round(value)));
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold tracking-wide text-slate-300">{label}</span>
        <span className="text-xs font-black tabular-nums text-white">{v}%</span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full border border-white/20 bg-black/60 shadow-inner">
        <div
          className="relative h-full rounded-full"
          style={{
            width: `${v}%`,
            background: `linear-gradient(90deg, ${accent}, #fff 140%)`,
            boxShadow: `0 0 18px ${accent}, inset 0 1px 0 rgba(255,255,255,0.35)`,
          }}
        />
      </div>
    </div>
  );
}

export default function DashboardSystemOverview() {
  const rid = useId().replace(/:/g, '');
  const [data, setData] = useState<SystemOverviewResponse | null>(null);
  const [err, setErr] = useState<string | null>(null);
  /** 일시 네트워크 흔들림에도 토스트가 깜박이지 않도록 N회 연속 실패에서만 표시 */
  const failStreakRef = React.useRef(0);
  const inFlightRef = React.useRef(false);

  const load = useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    const ac = new AbortController();
    const t = window.setTimeout(() => ac.abort(), 12_000);
    try {
      const j = await fetchSystemOverview(ac.signal);
      setData(j);
      failStreakRef.current = 0;
      if (err) setErr(null);
    } catch (e) {
      failStreakRef.current += 1;
      // 3회 연속 실패한 경우에만 에러 토스트 표시 (데이터는 유지하여 차트 깜박임 방지)
      if (failStreakRef.current >= 3) {
        const msg = e instanceof Error ? e.message : String(e);
        setErr((prev) => (prev === msg ? prev : msg));
      }
    } finally {
      window.clearTimeout(t);
      inFlightRef.current = false;
    }
  }, [err]);

  useEffect(() => {
    void load();
    /** 5초마다 폴링 — 데이터/에러 상태가 변해도 주기는 그대로 */
    const id = window.setInterval(() => void load(), ADMIN_API_POLL_MS);
    return () => window.clearInterval(id);
  }, [load]);

  const volumes = useMemo(() => {
    if (data?.disks && data.disks.length > 0) return data.disks;
    if (data?.disk) return [data.disk];
    return [];
  }, [data]);

  const multiVolume = volumes.length > 1;

  const aggregateBytes = useMemo(() => {
    if (!volumes.length) return null;
    const total = volumes.reduce((s, v) => s + v.totalBytes, 0);
    const used = volumes.reduce((s, v) => s + v.usedBytes, 0);
    const free = volumes.reduce((s, v) => s + v.freeBytes, 0);
    return {
      totalBytes: total,
      usedBytes: used,
      freeBytes: free,
      usedPct: total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 0,
    };
  }, [volumes]);

  const storagePie = useMemo(() => {
    if (volumes.length === 1) {
      const d = volumes[0];
      const u = Math.max(0, d.usedBytes / 1e9);
      const f = Math.max(0, d.freeBytes / 1e9);
      return [
        { name: '사용 중', value: Math.round(u * 100) / 100, fill: '#2dd4bf' },
        { name: '여유', value: Math.round(f * 100) / 100, fill: '#475569' },
      ];
    }
    if (multiVolume && aggregateBytes) {
      const u = Math.max(0, aggregateBytes.usedBytes / 1e9);
      const f = Math.max(0, aggregateBytes.freeBytes / 1e9);
      return [
        { name: '사용 중', value: Math.round(u * 100) / 100, fill: '#2dd4bf' },
        { name: '여유', value: Math.round(f * 100) / 100, fill: '#475569' },
      ];
    }
    return DASHBOARD_STORAGE_SLICES;
  }, [data, volumes, multiVolume, aggregateBytes]);

  const storageTotalGb = useMemo(() => storagePie.reduce((s, x) => s + x.value, 0), [storagePie]);
  const usedGb = useMemo(
    () => storagePie.filter((x) => x.name !== '여유').reduce((s, x) => s + x.value, 0),
    [storagePie],
  );
  const usedPct =
    multiVolume && aggregateBytes
      ? aggregateBytes.usedPct
      : storageTotalGb > 0
        ? Math.round((usedGb / storageTotalGb) * 100)
        : 0;

  const hourlyChart = useMemo(() => {
    if (data?.hourlyConcurrent?.length === 24) return data.hourlyConcurrent;
    return DASHBOARD_HOURLY_CONCURRENT.map((d) => {
      const h = parseInt(d.name, 10) || 0;
      const factor = 0.58 + (h % 7) * 0.04;
      return { ...d, shadow: Math.max(18, Math.round(d.concurrent * factor)) };
    });
  }, [data]);

  const healthRadar = useMemo(() => {
    if (data?.healthRadar?.length) return data.healthRadar;
    return [
      { axis: 'CPU', score: 0 },
      { axis: '메모리', score: 0 },
      { axis: '디스크', score: 0 },
      { axis: '부하', score: 0 },
      { axis: 'Node힙', score: 0 },
    ];
  }, [data]);

  const radarMax = useMemo(() => Math.max(...healthRadar.map((x) => x.score), 1) * 1.08, [healthRadar]);

  const tt = {
    borderRadius: 12,
    border: '1px solid rgba(255,255,255,0.2)',
    background: 'rgba(2,6,23,0.92)',
    color: '#f8fafc',
  };

  const peak = Math.max(...hourlyChart.map((d) => d.concurrent), 0);

  const memPct = data?.memory?.usagePercent ?? 0;
  const cpuPct = data?.cpuUsagePercent ?? healthRadar.find((x) => x.axis === 'CPU')?.score ?? 0;

  return (
    <>
      {err ? (
        <div
          className="pointer-events-auto fixed bottom-4 left-1/2 z-[80] w-[min(100vw-1.5rem,40rem)] -translate-x-1/2 rounded-xl border border-rose-400/40 bg-rose-950/95 px-4 py-3 text-sm text-rose-100/95 shadow-[0_8px_32px_rgba(0,0,0,0.55)] backdrop-blur-sm"
          role="alert"
        >
          <span className="font-semibold">시스템 정보를 불러오지 못했습니다.</span>
          <span className="mt-1 line-clamp-3 block text-xs text-rose-200/90">{err}</span>
          <button
            type="button"
            className="mt-2 rounded-lg border border-rose-400/40 px-2 py-1 text-xs font-bold text-rose-100 hover:bg-rose-500/20"
            onClick={() => {
              failStreakRef.current = 0;
              setErr(null);
              void load();
            }}
          >
            다시 시도
          </button>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <div className={`${panelClass} min-h-[320px] border-fuchsia-500/35 shadow-[0_0_40px_rgba(217,70,239,0.18)]`}>
        <div className="relative z-10 flex items-start justify-between gap-3">
          <h3 className="flex items-center gap-2.5 text-lg font-black tracking-tight text-white">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-emerald-400/60 bg-emerald-500/25 shadow-[0_0_28px_rgba(52,211,153,0.45)]">
              <Server className="h-5 w-5 text-emerald-200" strokeWidth={2.2} />
            </span>
            서버 상태
          </h3>
          <div className="flex items-center gap-1.5 rounded-full border border-emerald-400/50 bg-emerald-500/15 px-2.5 py-1 shadow-[0_0_20px_rgba(52,211,153,0.35)]">
            <span className="flex h-2 w-2 shrink-0 rounded-full bg-emerald-300 shadow-[0_0_8px_rgba(52,211,153,0.85)]" aria-hidden />
            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-100">
              {data ? '실측' : err ? '오류' : '동기화'}
            </span>
          </div>
        </div>
        <p className="relative z-10 mt-1 text-base font-semibold text-cyan-200/90 [text-rendering:geometricPrecision]">
          {data?.cpuModel ? (
            <>
              {data.cpuModel} · {data.cpuCores}스레드 · {data.platform}
            </>
          ) : (
            <>호스트 CPU · 메모리 · 부하 (API 연동 시 실측)</>
          )}
        </p>

        <div className="relative z-10 mt-4 grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-white/15 bg-black/40 p-3.5">
            <div className="mb-3 flex items-center gap-2 text-emerald-200">
              <Cpu size={16} strokeWidth={2.2} />
              <span className="text-[15px] font-black uppercase tracking-[0.12em]">리소스</span>
            </div>
            <div className="space-y-3.5">
              <StatusMeter label="CPU 부하" value={cpuPct} accent="#34d399" />
              <StatusMeter label="시스템 메모리" value={memPct} accent="#22d3ee" />
            </div>
            <div className="mt-3 space-y-1 border-t border-white/10 pt-3 text-[15px] text-slate-200/95 [text-rendering:geometricPrecision]">
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">메모리 사용량</span>
                <span className="font-bold tabular-nums text-white">
                  {data?.memory ? `${formatBytes(data.memory.usedBytes)} / ${formatBytes(data.memory.totalBytes)}` : '—'}
                </span>
              </div>
              {data?.loadAverage ? (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Load (1·5·15m)</span>
                  <span className="font-mono text-[15px] text-cyan-100/90">
                    {data.loadAverage.map((x) => x.toFixed(2)).join(' · ')}
                  </span>
                </div>
              ) : null}
              {data?.node ? (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Node RSS / 가동</span>
                  <span className="font-mono text-[15px] text-fuchsia-100/90">
                    {formatBytes(data.node.rss)} · {formatUptime(data.node.uptimeSec)}
                  </span>
                </div>
              ) : null}
            </div>
          </div>
          <div className="rounded-xl border border-white/15 bg-black/40 p-3.5">
            <div className="mb-2 flex items-center gap-2 text-fuchsia-200">
              <Wifi size={16} strokeWidth={2.2} />
              <span className="text-[10px] font-black uppercase tracking-[0.14em]">종합 (0–100)</span>
            </div>
            <div className="h-[140px] w-full min-w-0">
              <SafeResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={1}>
                <RadarChart cx="50%" cy="50%" outerRadius="82%" data={healthRadar}>
                  <PolarGrid stroke="rgba(148,163,184,0.35)" />
                  <PolarAngleAxis dataKey="axis" tick={{ fill: '#e2e8f0', fontSize: 13, fontWeight: 700 }} />
                  <PolarRadiusAxis angle={30} domain={[0, radarMax]} tick={{ fill: '#64748b', fontSize: 11 }} />
                  <Radar
                    name="지표"
                    dataKey="score"
                    stroke="#f472b6"
                    fill="#22d3ee"
                    fillOpacity={0.45}
                    strokeWidth={2.5}
                    dot={{ r: 3, fill: '#12141a', stroke: '#fbbf24', strokeWidth: 2 }}
                  />
                  <Tooltip contentStyle={tt} formatter={(v: number) => [`${Math.round(v)}`, '점수']} />
                </RadarChart>
              </SafeResponsiveContainer>
            </div>
          </div>
        </div>

        <div className="relative z-10 mt-3 grid grid-cols-2 gap-2 border-t border-white/10 pt-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            [data?.hostname ? data.hostname.slice(0, 18) : '—', '호스트'],
            [data?.activeMobileSessions != null ? String(data.activeMobileSessions) : '—', '모바일세션'],
            [data?.node ? formatUptime(data.node.uptimeSec) : '—', 'Node가동'],
            [data?.serverTime ? new Date(data.serverTime).toLocaleTimeString('ko-KR') : '—', '수집시각'],
            [
              volumes.length
                ? `${Math.max(...volumes.map((v) => v.usedPercent || 0))}%`
                : data?.disk
                  ? `${data.disk.usedPercent}%`
                  : '—',
              volumes.length > 1 ? '디스크(최대)' : '디스크',
            ],
            [data?.gpus?.length ? `${data.gpus.length}장` : '—', 'GPU'],
          ].map(([a, b]) => (
            <div key={String(b)} className="rounded-lg border border-cyan-500/25 bg-cyan-500/10 px-2 py-1.5 text-center">
              <div className="truncate text-sm font-black text-white">{a}</div>
              <div className="text-sm font-bold uppercase tracking-wide text-cyan-200/85">{b}</div>
            </div>
          ))}
        </div>

        <div className="relative z-10 mt-3 flex flex-wrap items-start gap-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <MonitorPlay className="h-4 w-4 shrink-0 text-fuchsia-300" aria-hidden />
            <span className="text-[15px] font-bold text-fuchsia-100/90">그래픽</span>
            {data?.gpus?.length ? (
              data.gpus.map((g, i) => (
                <span
                  key={`${g.name}-${i}`}
                  className="max-w-[260px] truncate rounded-md border border-fuchsia-400/35 bg-fuchsia-950/40 px-2.5 py-1.5 text-sm font-bold text-fuchsia-100 shadow-[0_0_12px_rgba(232,121,249,0.25)]"
                  title={g.name}
                >
                  {g.name}
                </span>
              ))
            ) : (
              <span className="text-[15px] text-white/70">탐지된 GPU 없음 · Linux는 lspci, Windows는 WMI로 조회</span>
            )}
          </div>
        </div>
      </div>

      <div className={`${panelClass} min-h-0 border-amber-400/35 shadow-[0_0_40px_rgba(251,191,36,0.12)]`}>
        <div className="relative z-10 flex items-start justify-between gap-3">
          <h3 className="flex items-center gap-2.5 text-lg font-black tracking-tight text-white">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-amber-400/55 bg-amber-500/20 shadow-[0_0_28px_rgba(251,191,36,0.35)]">
              <HardDrive className="h-5 w-5 text-amber-200" strokeWidth={2.2} />
            </span>
            저장공간
          </h3>
          <div className="flex items-center gap-1.5 text-amber-100/90">
            <Database size={14} />
            <span className="text-base font-bold">
              {multiVolume && aggregateBytes
                ? `${volumes.length}볼륨 · 합계 ${formatBytes(aggregateBytes.totalBytes)}`
                : data?.disk
                  ? `${formatBytes(data.disk.totalBytes)} 총량`
                  : `총 ${storageTotalGb} GB (데모)`}
            </span>
          </div>
        </div>
        <p className="relative z-10 mt-1 text-base font-semibold text-violet-200/90 [text-rendering:geometricPrecision]">
          {multiVolume ? (
            <>
              마운트별 용량·여유 — 합산 사용률{' '}
              <span className="tabular-nums text-amber-100/90">{aggregateBytes?.usedPct ?? 0}%</span>
              {volumes[0]?.mediaHint ? (
                <>
                  {' '}
                  · 매체 힌트 <span className="text-cyan-100/90">{volumes[0].mediaHint}</span>
                </>
              ) : null}
            </>
          ) : data?.disk ? (
            <>
              매체: <span className="text-amber-100/90">{data.disk.mediaHint || 'unknown'}</span> · 파일시스템:{' '}
              <span className="text-cyan-100/90">{data.disk.fsLabel || data.disk.fsType}</span> · 마운트{' '}
              <span className="font-mono text-white/70">{data.disk.mountPath}</span>
            </>
          ) : (
            <>볼륨 분할 · 사용률 (API 연동 시 실디스크)</>
          )}
        </p>

        <div className="relative z-10 mt-4">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2 border-b border-amber-500/15 pb-2.5">
            <div>
              <p className="text-sm font-black uppercase tracking-[0.14em] text-amber-200/85">세로 볼륨 차트</p>
              <p className="mt-0.5 text-[15px] font-semibold text-slate-300/95">하단 = 사용 · 상단 = 여유 (100% 스택)</p>
            </div>
            <span className="rounded-lg border border-amber-400/25 bg-amber-500/10 px-2 py-0.5 text-lg font-black tabular-nums text-white">
              {usedPct}
              <span className="text-xs font-bold text-amber-200/80">%</span>
              <span className="ml-1.5 text-sm font-bold uppercase tracking-wide text-slate-300/90">합산</span>
            </span>
          </div>
          {volumes.length > 0 ? (
            <>
              <div
                className={`grid grid-cols-1 gap-3 ${volumes.length === 1 ? 'mx-auto max-w-[11rem]' : ''} ${volumes.length === 2 ? 'sm:grid-cols-2' : ''} ${volumes.length >= 3 ? 'sm:grid-cols-3' : ''}`}
              >
                {volumes.map((v, i) => (
                  <StorageVerticalColumn
                    key={`${v.mountPath}-${i}`}
                    label={v.mountPath === '/' ? '루트' : v.mountPath}
                    usedPercent={v.usedPercent}
                    toneIndex={i}
                    subtitle={
                      <span className="font-mono text-sm" title={String(v.source || '')}>
                        {v.source || '—'} · {v.fsLabel || v.fsType || '—'}
                      </span>
                    }
                    footLine={
                      <div className="flex flex-col gap-0.5 tabular-nums">
                        <span>
                          <span className="text-slate-500">사용 </span>
                          <span className="font-bold text-amber-100/90">{formatBytes(v.usedBytes)}</span>
                          <span className="text-slate-500"> / </span>
                          <span className="text-slate-300">{formatBytes(v.totalBytes)}</span>
                        </span>
                        <span>
                          <span className="text-slate-500">여유 </span>
                          <span className="font-bold text-cyan-200/90">{formatBytes(v.freeBytes)}</span>
                        </span>
                      </div>
                    }
                  />
                ))}
              </div>
              {multiVolume && aggregateBytes ? (
                <div className="mt-3 flex flex-wrap justify-between gap-2 rounded-xl border border-amber-500/20 bg-gradient-to-r from-amber-950/40 via-black/30 to-cyan-950/25 px-3 py-2 text-sm font-bold text-amber-50/95 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
                  <span>합계 사용 {formatBytes(aggregateBytes.usedBytes)}</span>
                  <span>합계 여유 {formatBytes(aggregateBytes.freeBytes)}</span>
                </div>
              ) : null}
            </>
          ) : (
            <div className="mx-auto max-w-[11rem]">
              <StorageVerticalColumn
                label="데모"
                usedPercent={usedPct}
                toneIndex={0}
                subtitle={<span className="text-slate-500">API 미연동 시 샘플</span>}
                footLine={
                  <span>
                    사용 <span className="font-bold text-white">{usedGb.toFixed(1)} GB</span>
                    <span className="text-slate-500"> · 여유 </span>
                    <span className="font-bold text-cyan-200/90">{(storageTotalGb - usedGb).toFixed(1)} GB</span>
                  </span>
                }
              />
            </div>
          )}
        </div>
      </div>

      <div className={`${panelClass} min-h-[300px] border-cyan-400/45 lg:col-span-2`}>
        <div className="relative z-10 flex flex-wrap items-start justify-between gap-3">
          <h3 className="flex items-center gap-2.5 text-lg font-black tracking-tight text-white">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-cyan-400/55 bg-cyan-500/25 shadow-[0_0_28px_rgba(34,211,238,0.45)]">
              <Activity className="h-5 w-5 text-cyan-100" strokeWidth={2.2} />
            </span>
            실시간 · 시간대별 동시 접속자
          </h3>
          <div className="flex flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-2">
            <div className="flex items-center gap-2 rounded-lg border border-cyan-400/45 bg-cyan-500/15 px-3 py-1.5 shadow-[0_0_22px_rgba(34,211,238,0.25)]">
              <span className="text-[10px] font-black uppercase tracking-wider text-cyan-100">피크(오늘)</span>
              <span className="text-sm font-black text-white">{peak.toLocaleString()}</span>
              <span className="text-[10px] font-bold text-cyan-200/80">명</span>
            </div>
            {data?.activeMobileSessions != null ? (
              <div className="rounded-lg border border-emerald-500/35 bg-emerald-950/30 px-2.5 py-1 text-[10px] font-bold text-emerald-100/90">
                현재 모바일 세션: {data.activeMobileSessions}
              </div>
            ) : null}
          </div>
        </div>
        <p className="relative z-10 mt-1 text-[11px] font-semibold text-fuchsia-200/80">
          {data
            ? 'Node 서버 기준 · ilkkun-* 로그인 세션 시간대별 최대치(어제는 참고 곡선)'
            : '오늘 vs 어제 그림자 곡선 (데모)'}
        </p>

        <div className="relative z-10 mt-3 h-[220px] w-full min-w-0">
          <SafeResponsiveContainer className="h-full w-full" width="100%" height="100%" minWidth={0} minHeight={1}>
            <AreaChart data={hourlyChart} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
              <defs>
                <linearGradient id={`${rid}-a1`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#22d3ee" stopOpacity={0.55} />
                  <stop offset="100%" stopColor="#22d3ee" stopOpacity={0} />
                </linearGradient>
                <linearGradient id={`${rid}-a2`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#f472b6" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="#f472b6" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="5 8" stroke="rgba(255,255,255,0.1)" vertical={false} />
              <XAxis
                dataKey="name"
                tickFormatter={(h) => `${h}시`}
                tick={{ fill: '#e2e8f0', fontSize: 14, fontWeight: 700 }}
                tickLine={false}
                axisLine={{ stroke: 'rgba(34,211,238,0.35)' }}
              />
              <YAxis tick={{ fill: '#94a3b8', fontSize: 13 }} width={40} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={tt} labelFormatter={(l) => `${l}시`} />
              <Legend wrapperStyle={{ fontSize: 14, fontWeight: 700 }} />
              <Area
                type="monotone"
                dataKey="shadow"
                name="어제(참고)"
                stroke="#a8b4c8"
                strokeWidth={2}
                strokeDasharray="6 5"
                fill={`url(#${rid}-a2)`}
              />
              <Area
                type="monotone"
                dataKey="concurrent"
                name="오늘"
                stroke="#fef08a"
                strokeWidth={3}
                fill={`url(#${rid}-a1)`}
                dot={{ r: 4, fill: '#12141a', stroke: '#22d3ee', strokeWidth: 2 }}
                activeDot={{ r: 6, stroke: '#fff', strokeWidth: 2 }}
              />
            </AreaChart>
          </SafeResponsiveContainer>
        </div>
      </div>
      </div>
    </>
  );
}
