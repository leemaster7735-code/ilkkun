import React, { useId, useMemo, useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Legend,
  Rectangle,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Flame, MapPin, Orbit, Sparkles, UserPlus } from 'lucide-react';
import SafeResponsiveContainer from '../charts/SafeResponsiveContainer';
import { DASHBOARD_MEMBER_YEAR } from '../data/mockAdminData';
import {
  fetchSignupRegionStatsAdmin,
  mergeSignupRegionsForChart,
  type SignupRegionStatItem,
} from '../../../services/stats/signupRegionStatsAdmin';
import {
  fetchSignupMonthlyStatsAdmin,
  type SignupMonthlyStatsResponse,
} from '../../../services/stats/signupMonthlyStatsAdmin';
import { ADMIN_API_POLL_MS } from '../../../services/admin/adminApiPollInterval';

const frame =
  'relative overflow-hidden rounded-2xl border-2 border-cyan-500/35 bg-black/30 p-4 shadow-[0_0_32px_rgba(34,211,238,0.14)] md:p-5';

const scan =
  'pointer-events-none absolute inset-0 opacity-[0.1] mix-blend-screen [background:linear-gradient(105deg,transparent_40%,rgba(255,255,255,0.35)_50%,transparent_60%)_0_0/200%_100%] animate-[nexus-deck-scan_5s_linear_infinite]';

type RegionSignupRow = { name: string; workerCount: number; employerCount: number; total: number };

type MonthChartRow = {
  name: string;
  monthIndex: number;
  /** 해당 월 1일 0시 기준 누적(= 전월 말까지 합계) */
  carry: number;
  /** 당월 신규 중 일반 구간 */
  newBody: number;
  /** 당월 신규 중 당일 강조 */
  sameDay: number;
  monthNewTotal: number;
  /** 해당 월 말 누적 */
  cumulativeEnd: number;
};

function fmtCount(v: unknown): string {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n) || n <= 0) return '';
  return n.toLocaleString();
}

function fmtNum(n: number): string {
  if (!Number.isFinite(n)) return '—';
  return `${n.toLocaleString()}명`;
}

/** 막대 호버: 아래쪽 기준 살짝 확대 */
function makeStackActiveBar() {
  return function ActiveBarFn(props: Record<string, unknown>) {
    const x = Number(props.x);
    const y = Number(props.y);
    const w = Number(props.width);
    const h = Number(props.height);
    const fill = String(props.fill ?? 'currentColor');
    if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return null;
    const scale = 1.07;
    const cx = x + w / 2;
    const by = y + h;
    return (
      <g transform={`translate(${cx},${by}) scale(${scale}) translate(${-cx},${-by})`}>
        <Rectangle
          x={x}
          y={y}
          width={w}
          height={h}
          rx={5}
          ry={5}
          fill={fill}
          stroke="rgba(255,255,255,0.42)"
          strokeWidth={1.25}
          style={{ filter: 'drop-shadow(0 0 14px rgba(34,211,238,0.35))' }}
        />
      </g>
    );
  };
}

function MonthInsightTooltip({
  active,
  payload,
  chartYear,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload: MonthChartRow }>;
  chartYear: number;
}) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  const totalStack = d.carry + d.newBody + d.sameDay;
  if (totalStack <= 0) {
    return (
      <div className="pointer-events-none min-w-[200px] rounded-2xl border border-white/10 bg-slate-950/92 px-4 py-3 shadow-[0_20px_50px_rgba(0,0,0,0.55)] backdrop-blur-xl">
        <p className="m-0 text-[11px] font-bold tracking-wide text-slate-400">{d.name}</p>
        <p className="mt-1.5 m-0 text-xs font-semibold text-slate-500">아직 해당 월 데이터가 없습니다.</p>
      </div>
    );
  }

  return (
    <div className="pointer-events-none min-w-[240px] rounded-2xl border border-cyan-400/25 bg-gradient-to-br from-slate-950/95 via-slate-900/95 to-slate-950/95 px-4 py-3.5 shadow-[0_24px_60px_rgba(0,0,0,0.55),0_0_1px_rgba(34,211,238,0.35)] backdrop-blur-xl">
      <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-2">
        <p className="m-0 text-xs font-black uppercase tracking-[0.18em] text-cyan-200/90">{chartYear}</p>
        <p className="m-0 text-sm font-black text-white">{d.name}</p>
      </div>
      <dl className="mt-3 space-y-2.5 m-0">
        <div className="flex items-center justify-between gap-4">
          <dt className="m-0 flex items-center gap-2 text-[11px] font-semibold text-slate-400">
            <span className="h-2 w-2 rounded-full bg-gradient-to-br from-indigo-400 to-cyan-400 shadow-[0_0_8px_rgba(99,102,241,0.6)]" />
            전월까지 누적
          </dt>
          <dd className="m-0 text-sm font-bold tabular-nums text-indigo-100">{fmtNum(d.carry)}</dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="m-0 flex items-center gap-2 text-[11px] font-semibold text-slate-400">
            <span className="h-2 w-2 rounded-full bg-gradient-to-br from-slate-400 to-slate-600" />
            당월 신규(일반)
          </dt>
          <dd className="m-0 text-sm font-bold tabular-nums text-slate-100">{fmtNum(d.newBody)}</dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="m-0 flex items-center gap-2 text-[11px] font-semibold text-slate-400">
            <span className="h-2 w-2 rounded-full bg-gradient-to-br from-amber-300 to-orange-500 shadow-[0_0_8px_rgba(251,191,36,0.45)]" />
            당일 강조
          </dt>
          <dd className="m-0 text-sm font-bold tabular-nums text-amber-100">{fmtNum(d.sameDay)}</dd>
        </div>
      </dl>
      <div className="mt-3 flex items-center justify-between rounded-xl border border-cyan-500/20 bg-cyan-500/10 px-3 py-2">
        <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-200/80">월말 누적</span>
        <span className="text-sm font-black tabular-nums text-cyan-50">{fmtNum(d.cumulativeEnd)}</span>
      </div>
      <p className="mb-0 mt-2 text-[10px] leading-relaxed text-slate-500">
        막대 높이 = 전월 말 누적 + 당월 신규. 다음 달 막대의 바닥(회색)이 곧 이번 달 말 누적입니다.
      </p>
    </div>
  );
}

function RegionSignupTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ name?: string; value?: number; payload?: RegionSignupRow }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  const worker = row?.workerCount ?? 0;
  const employer = row?.employerCount ?? 0;
  const total = row?.total ?? worker + employer;

  return (
    <div className="pointer-events-none min-w-[220px] rounded-2xl border border-cyan-400/25 bg-gradient-to-br from-slate-950/95 via-slate-900/95 to-slate-950/95 px-4 py-3.5 shadow-[0_24px_60px_rgba(0,0,0,0.55),0_0_1px_rgba(34,211,238,0.35)] backdrop-blur-xl">
      <div className="border-b border-white/10 pb-2">
        <p className="m-0 text-sm font-black text-white">{label}</p>
        <p className="mt-0.5 m-0 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          가입 시 주소 기준 · 승인 완료 회원
        </p>
      </div>
      <dl className="mt-3 space-y-2.5 m-0">
        <div className="flex items-center justify-between gap-4">
          <dt className="m-0 flex items-center gap-2 text-[11px] font-semibold text-slate-400">
            <span className="h-2 w-2 rounded-full bg-gradient-to-br from-indigo-400 to-cyan-400 shadow-[0_0_8px_rgba(99,102,241,0.55)]" />
            개인 회원
          </dt>
          <dd className="m-0 text-sm font-bold tabular-nums text-indigo-100">{fmtNum(worker)}</dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="m-0 flex items-center gap-2 text-[11px] font-semibold text-slate-400">
            <span className="h-2 w-2 rounded-full bg-gradient-to-br from-amber-300 to-orange-500" />
            기업 회원
          </dt>
          <dd className="m-0 text-sm font-bold tabular-nums text-amber-100">{fmtNum(employer)}</dd>
        </div>
      </dl>
      <div className="mt-3 flex items-center justify-between rounded-xl border border-fuchsia-500/20 bg-fuchsia-500/10 px-3 py-2">
        <span className="text-[10px] font-bold uppercase tracking-wider text-fuchsia-200/85">합계</span>
        <span className="text-sm font-black tabular-nums text-fuchsia-50">{fmtNum(total)}</span>
      </div>
    </div>
  );
}

export default function NexusAnalyticsDeck() {
  const rid = useId().replace(/:/g, '');
  const monthActiveBar = useMemo(() => makeStackActiveBar(), []);
  const regionActiveBar = useMemo(() => makeStackActiveBar(), []);

  const [regionRawItems, setRegionRawItems] = useState<SignupRegionStatItem[]>([]);
  const [regionTotals, setRegionTotals] = useState({ workers: 0, employers: 0, members: 0 });
  const [regionLoading, setRegionLoading] = useState(true);
  const [regionFetchOk, setRegionFetchOk] = useState(false);
  const [regionFetchError, setRegionFetchError] = useState<string | null>(null);

  const [monthlyData, setMonthlyData] = useState<SignupMonthlyStatsResponse | null>(null);
  const [monthlyLoading, setMonthlyLoading] = useState(true);
  const [monthlyFetchOk, setMonthlyFetchOk] = useState(false);
  const [monthlyFetchError, setMonthlyFetchError] = useState<string | null>(null);

  const loadRegionStats = useCallback(async (background = false) => {
    if (!background) setRegionLoading(true);
    const result = await fetchSignupRegionStatsAdmin();
    setRegionFetchOk(result.ok);
    setRegionFetchError(result.ok ? null : result.error);
    setRegionRawItems(result.data?.items ?? []);
    const t = result.data?.totals;
    setRegionTotals(
      t
        ? {
            workers: Math.max(0, t.workers),
            employers: Math.max(0, t.employers),
            members: Math.max(0, t.members),
          }
        : { workers: 0, employers: 0, members: 0 },
    );
    if (!background) setRegionLoading(false);
  }, []);

  const loadMonthlyStats = useCallback(async (background = false) => {
    if (!background) setMonthlyLoading(true);
    const result = await fetchSignupMonthlyStatsAdmin(DASHBOARD_MEMBER_YEAR);
    setMonthlyFetchOk(result.ok);
    setMonthlyFetchError(result.ok ? null : result.error);
    setMonthlyData(result.data);
    if (!background) setMonthlyLoading(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void loadRegionStats(false).catch(() => {
      if (cancelled) return;
      setRegionLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [loadRegionStats]);

  useEffect(() => {
    let cancelled = false;
    void loadMonthlyStats(false).catch(() => {
      if (cancelled) return;
      setMonthlyLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [loadMonthlyStats]);

  useEffect(() => {
    let cancelled = false;
    const id = window.setInterval(() => {
      if (cancelled) return;
      void loadRegionStats(true).catch(() => {});
      void loadMonthlyStats(true).catch(() => {});
    }, ADMIN_API_POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [loadRegionStats, loadMonthlyStats]);

  const chartYear =
    monthlyFetchOk && monthlyData && Number.isFinite(monthlyData.year)
      ? monthlyData.year
      : DASHBOARD_MEMBER_YEAR;

  const regionRows: RegionSignupRow[] = useMemo(
    () => mergeSignupRegionsForChart(regionRawItems),
    [regionRawItems],
  );

  const regionYAxisMax = useMemo(() => {
    let m = 0;
    for (const r of regionRows) {
      if (r.total > m) m = r.total;
      const stack = r.workerCount + r.employerCount;
      if (stack > m) m = stack;
    }
    return Math.max(4, Math.ceil(m * 1.08));
  }, [regionRows]);

  const monthRows: MonthChartRow[] = useMemo(() => {
    const now = new Date();
    const curM = now.getMonth() + 1;
    const y = now.getFullYear();
    const maxPastMonth = y > chartYear ? 12 : y < chartYear ? 0 : curM;

    let running = 0;
    const rows: MonthChartRow[] = [];

    for (let m = 1; m <= 12; m++) {
      const isFuture = m > maxPastMonth;
      let newM = 0;
      let sameD = 0;
      if (!isFuture) {
        if (monthlyFetchOk && monthlyData?.months?.length) {
          const hit = monthlyData.months.find((r) => r.month === m);
          newM = Math.max(0, Math.floor(hit?.total ?? 0));
          sameD = 0;
        }
      }
      const newBody = isFuture ? 0 : Math.max(0, newM - sameD);
      const carry = isFuture ? 0 : running;
      const cumulativeEnd = isFuture ? 0 : running + newM;

      rows.push({
        name: `${m}월`,
        monthIndex: m,
        carry,
        newBody,
        sameDay: sameD,
        monthNewTotal: newM,
        cumulativeEnd,
      });

      if (!isFuture) running += newM;
    }
    return rows;
  }, [chartYear, monthlyFetchOk, monthlyData]);

  const hasMonthlyApiData = useMemo(
    () => monthlyFetchOk && monthRows.some((r) => r.monthNewTotal > 0),
    [monthlyFetchOk, monthRows],
  );

  const monthTooltipFn = useCallback(
    (props: { active?: boolean; payload?: ReadonlyArray<{ payload: MonthChartRow }> }) => (
      <MonthInsightTooltip active={props.active} payload={props.payload} chartYear={chartYear} />
    ),
    [chartYear],
  );

  const monthSummary = useMemo(() => {
    const now = new Date();
    const thisMonth = now.getMonth() + 1;
    const sameCalYear = now.getFullYear() === chartYear;
    const thisRow = sameCalYear
      ? monthRows.find((r) => r.monthIndex === thisMonth) ?? monthRows[monthRows.length - 1]
      : monthRows.reduce((best, cur) => (cur.monthNewTotal > best.monthNewTotal ? cur : best), monthRows[0]);
    const maxNewRow = monthRows.reduce((best, cur) => (cur.monthNewTotal > best.monthNewTotal ? cur : best), monthRows[0]);
    const yearJoinTotal = monthRows.reduce((sum, r) => sum + r.monthNewTotal, 0);
    return {
      thisRow,
      maxNewRow,
      yearJoinTotal,
    };
  }, [monthRows, chartYear]);

  const regionTooltipFn = useCallback(
    (props: {
      active?: boolean;
      payload?: ReadonlyArray<{ name?: string; value?: number; payload?: RegionSignupRow }>;
      label?: string;
    }) => <RegionSignupTooltip active={props.active} payload={props.payload} label={props.label} />,
    [],
  );

  return (
    <div className="space-y-5">
      <style>{`
        @keyframes nexus-deck-scan {
          0% { background-position: 200% 0; }
          100% { background-position: -200% 0; }
        }
      `}</style>

      <div className="flex flex-wrap items-end justify-between gap-4 px-0.5">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/45 bg-gradient-to-r from-cyan-500/20 to-fuchsia-600/15 px-3 py-1 text-[10px] font-black uppercase tracking-[0.2em] text-cyan-50">
            <Sparkles size={12} className="text-amber-300" />
            지역 · 월별
          </div>
          <h2 className="mt-2 bg-gradient-to-r from-white via-cyan-100 to-fuchsia-200 bg-clip-text text-xl font-black tracking-tight text-transparent md:text-2xl">
            지역별 가입자
          </h2>
          <p className="mt-1 max-w-2xl text-xs font-medium text-slate-400">
            <span className="font-semibold text-cyan-200">지역별</span> 막대는 Node{' '}
            <code className="rounded bg-white/10 px-1 text-[10px] text-cyan-100/90">/api/stats/signups-by-region</code> 실데이터입니다.
            개인은 가입 시 거주지 주소, 기업은 사업장 주소에서 시·도를 추출해 집계합니다(승인 완료 회원만). 월별 차트는{' '}
            <code className="rounded bg-white/10 px-1 text-[10px] text-fuchsia-100/85">/api/stats/signups-by-month</code> 연동 시{' '}
            <span className="font-semibold text-fuchsia-200/90">{DASHBOARD_MEMBER_YEAR}년 신규 가입(월별)</span> 실데이터를 쓰고, 실패 시
            같은 연도 데모 분포를 표시합니다.
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <div className="flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-[10px] font-bold text-amber-100">
            <Flame size={14} />
            {regionLoading ? '불러오는 중…' : `${regionRows.length}개 시·도`}
          </div>
          {!regionLoading ? (
            <p className="m-0 text-[10px] font-semibold tabular-nums text-slate-400">
              전체 {regionTotals.members.toLocaleString()}명 · 개인 {regionTotals.workers.toLocaleString()} · 기업{' '}
              {regionTotals.employers.toLocaleString()}
              {regionFetchOk ? '' : ' · (API 미연동 시 아래 막대는 0만 표시)'}
            </p>
          ) : null}
          {!regionLoading && !regionFetchOk && regionFetchError ? (
            <p className="m-0 max-w-[280px] text-right text-[10px] font-medium leading-snug text-rose-300/85">
              API 연결 실패: {regionFetchError}
            </p>
          ) : null}
        </div>
      </div>

      <div className={frame}>
        <div className={scan} />
        <div className="relative z-10 mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-black text-white md:text-base">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-400/50 bg-cyan-500/20 text-cyan-100">
              <MapPin size={16} />
            </span>
            지역별 가입자
          </h3>
          <span className="text-[10px] font-bold text-slate-400">세로 막대 · 개인+기업 스택</span>
        </div>
        <div className="relative z-10 h-[420px] w-full min-w-0 md:h-[460px]">
          {regionLoading ? (
            <div className="flex h-full min-h-[280px] flex-col items-center justify-center gap-3 text-sm font-medium text-slate-400">
              <div className="h-9 w-9 animate-spin rounded-full border-2 border-white/15 border-t-cyan-400/80" />
              지역별 가입 통계를 불러오는 중입니다…
            </div>
          ) : (
            <SafeResponsiveContainer className="h-full w-full" width="100%" height="100%" minWidth={0} minHeight={320}>
              <BarChart
                data={regionRows}
                margin={{ top: 20, right: 12, left: 4, bottom: 8 }}
                barCategoryGap={regionRows.length > 14 ? '14%' : '18%'}
              >
                <defs>
                  <linearGradient id={`${rid}-vy`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#a5b4fc" />
                    <stop offset="55%" stopColor="#6366f1" />
                    <stop offset="100%" stopColor="#312e81" />
                  </linearGradient>
                  <linearGradient id={`${rid}-vt`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#fde68a" />
                    <stop offset="45%" stopColor="#f59e0b" />
                    <stop offset="100%" stopColor="#c2410c" />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="4 6" stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: '#e2e8f0', fontSize: 11, fontWeight: 700 }}
                  tickLine={false}
                  axisLine={{ stroke: 'rgba(34,211,238,0.25)' }}
                  interval={0}
                  angle={-32}
                  textAnchor="end"
                  height={72}
                />
                <YAxis
                  domain={[0, regionYAxisMax]}
                  tick={{ fill: '#94a3b8', fontSize: 13 }}
                  tickLine={false}
                  axisLine={false}
                  width={48}
                  allowDecimals={false}
                  tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${v}`)}
                />
                <Tooltip
                  cursor={false}
                  content={regionTooltipFn}
                  wrapperStyle={{ outline: 'none', zIndex: 50 }}
                />
                <Legend wrapperStyle={{ fontSize: 13, paddingTop: 4 }} />
                <Bar
                  dataKey="workerCount"
                  name="개인 회원"
                  stackId="region"
                  fill={`url(#${rid}-vy)`}
                  radius={[0, 0, 0, 0]}
                  maxBarSize={44}
                  activeBar={regionActiveBar}
                  style={{ filter: 'drop-shadow(0 6px 14px rgba(79,70,229,0.22))' }}
                >
                  <LabelList
                    dataKey="workerCount"
                    position="center"
                    fill="rgba(255,255,255,0.92)"
                    fontSize={11}
                    fontWeight={700}
                    formatter={fmtCount}
                  />
                </Bar>
                <Bar
                  dataKey="employerCount"
                  name="기업 회원"
                  stackId="region"
                  fill={`url(#${rid}-vt)`}
                  radius={[7, 7, 0, 0]}
                  maxBarSize={44}
                  activeBar={regionActiveBar}
                  style={{ filter: 'drop-shadow(0 6px 16px rgba(245,158,11,0.28))' }}
                >
                  <LabelList
                    dataKey="employerCount"
                    position="center"
                    fill="rgba(15,23,42,0.92)"
                    fontSize={11}
                    fontWeight={700}
                    formatter={fmtCount}
                  />
                </Bar>
              </BarChart>
            </SafeResponsiveContainer>
          )}
        </div>
      </div>

      <div className={frame}>
        <div className={scan} />
        <div className="relative z-10 mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-black text-white md:text-base">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-fuchsia-400/50 bg-fuchsia-500/20 text-fuchsia-100">
              <UserPlus size={16} />
            </span>
            월별 가입자
          </h3>
          <span className="text-[10px] font-bold text-slate-400">
            {chartYear}년 · 1~12월 · 전월말 누적 + 당월
            {monthlyLoading ? ' · 불러오는 중…' : monthlyFetchOk ? '' : ' · (API 미연동 시 데모)'}
          </span>
        </div>
        {!monthlyLoading && !monthlyFetchOk && monthlyFetchError ? (
          <p className="relative z-10 mb-2 px-0 text-[10px] font-medium text-rose-300/85">{monthlyFetchError}</p>
        ) : null}
        <div className="relative z-10 h-[340px] w-full min-w-0 md:h-[360px]">
          <SafeResponsiveContainer className="h-full w-full" width="100%" height="100%" minWidth={0} minHeight={280}>
            <BarChart data={monthRows} margin={{ top: 18, right: 10, left: 2, bottom: 4 }} barCategoryGap="14%">
              <defs>
                <linearGradient id={`${rid}-mc`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#94a3b8" />
                  <stop offset="50%" stopColor="#64748b" />
                  <stop offset="100%" stopColor="#334155" />
                </linearGradient>
                <linearGradient id={`${rid}-mb`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#cbd5e1" />
                  <stop offset="100%" stopColor="#475569" />
                </linearGradient>
                <linearGradient id={`${rid}-ms`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#fde047" />
                  <stop offset="40%" stopColor="#f59e0b" />
                  <stop offset="100%" stopColor="#ea580c" />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="4 7" stroke="rgba(255,255,255,0.06)" vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fill: '#e2e8f0', fontSize: 13, fontWeight: 700 }}
                tickLine={false}
                axisLine={{ stroke: 'rgba(244,114,182,0.28)' }}
                interval={0}
              />
              <YAxis tick={{ fill: '#94a3b8', fontSize: 13 }} width={40} tickLine={false} axisLine={false} allowDecimals={false} />
              <Tooltip
                cursor={false}
                content={monthTooltipFn}
                wrapperStyle={{ outline: 'none', zIndex: 50 }}
              />
              <Legend wrapperStyle={{ fontSize: 13, paddingTop: 2 }} />
              <Bar
                dataKey="carry"
                name="전월까지 누적"
                stackId="month"
                fill={`url(#${rid}-mc)`}
                radius={[0, 0, 0, 0]}
                maxBarSize={48}
                activeBar={monthActiveBar}
                style={{ filter: 'drop-shadow(0 6px 14px rgba(51,65,85,0.35))' }}
              >
                <LabelList
                  dataKey="carry"
                  position="center"
                  fill="rgba(255,255,255,0.88)"
                  fontSize={12}
                  fontWeight={700}
                  formatter={fmtCount}
                />
              </Bar>
              <Bar
                dataKey="newBody"
                name="당월(일반)"
                stackId="month"
                fill={`url(#${rid}-mb)`}
                radius={[0, 0, 0, 0]}
                maxBarSize={48}
                activeBar={monthActiveBar}
                style={{ filter: 'drop-shadow(0 4px 12px rgba(71,85,105,0.3))' }}
              >
                <LabelList
                  dataKey="newBody"
                  position="center"
                  fill="rgba(15,23,42,0.88)"
                  fontSize={12}
                  fontWeight={700}
                  formatter={fmtCount}
                />
              </Bar>
              <Bar
                dataKey="sameDay"
                name="당일 강조"
                stackId="month"
                fill={`url(#${rid}-ms)`}
                radius={[8, 8, 0, 0]}
                maxBarSize={48}
                activeBar={monthActiveBar}
                style={{ filter: 'drop-shadow(0 8px 18px rgba(234,88,12,0.35))' }}
              >
                <LabelList
                  dataKey="sameDay"
                  position="center"
                  fill="rgba(15,23,42,0.9)"
                  fontSize={12}
                  fontWeight={700}
                  formatter={fmtCount}
                />
                <LabelList
                  dataKey="monthNewTotal"
                  position="top"
                  fill="rgba(244,244,245,0.95)"
                  fontSize={11}
                  fontWeight={800}
                  formatter={fmtCount}
                />
              </Bar>
            </BarChart>
          </SafeResponsiveContainer>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="relative overflow-hidden rounded-2xl border border-fuchsia-400/35 bg-gradient-to-br from-fuchsia-950/45 via-slate-950/80 to-slate-900/90 p-4 shadow-[0_12px_40px_rgba(168,85,247,0.2)]">
          <div className="pointer-events-none absolute inset-0 opacity-30 [background:radial-gradient(circle_at_90%_10%,rgba(244,114,182,0.25),transparent_42%)]" />
          <p className="relative z-10 text-[10px] font-black uppercase tracking-[0.18em] text-fuchsia-200/80">이번달 신규</p>
          <p className="relative z-10 mt-2 text-2xl font-black tabular-nums text-white">
            {hasMonthlyApiData ? `${monthSummary.thisRow.monthNewTotal.toLocaleString()}명` : '—'}
          </p>
          <p className="relative z-10 mt-1 text-[11px] text-slate-300/85">
            {monthSummary.thisRow.name} · 당일 강조 {monthSummary.thisRow.sameDay.toLocaleString()}명
          </p>
        </div>
        <div className="relative overflow-hidden rounded-2xl border border-cyan-400/35 bg-gradient-to-br from-cyan-950/45 via-slate-950/80 to-slate-900/90 p-4 shadow-[0_12px_40px_rgba(34,211,238,0.18)]">
          <div className="pointer-events-none absolute inset-0 opacity-30 [background:radial-gradient(circle_at_85%_12%,rgba(34,211,238,0.26),transparent_46%)]" />
          <p className="relative z-10 text-[10px] font-black uppercase tracking-[0.18em] text-cyan-200/80">연간 신규 합계</p>
          <p className="relative z-10 mt-2 text-2xl font-black tabular-nums text-white">
            {monthSummary.yearJoinTotal.toLocaleString()}명
          </p>
          <p className="relative z-10 mt-1 text-[11px] text-slate-300/85">{chartYear}년 기준 누적 신규</p>
        </div>
        <div className="relative overflow-hidden rounded-2xl border border-amber-400/35 bg-gradient-to-br from-amber-950/45 via-slate-950/80 to-slate-900/90 p-4 shadow-[0_12px_40px_rgba(245,158,11,0.2)]">
          <div className="pointer-events-none absolute inset-0 opacity-30 [background:radial-gradient(circle_at_88%_10%,rgba(251,191,36,0.25),transparent_45%)]" />
          <p className="relative z-10 text-[10px] font-black uppercase tracking-[0.18em] text-amber-200/80">최고 월 신규</p>
          <p className="relative z-10 mt-2 text-2xl font-black tabular-nums text-white">
            {hasMonthlyApiData ? `${monthSummary.maxNewRow.monthNewTotal.toLocaleString()}명` : '—'}
          </p>
          <p className="relative z-10 mt-1 text-[11px] text-slate-300/85">
            {hasMonthlyApiData
              ? `${monthSummary.maxNewRow.name} · 월말 누적 ${monthSummary.maxNewRow.cumulativeEnd.toLocaleString()}명`
              : '월별 신규 데이터 수집 전'}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-center gap-2 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">
        <Orbit size={12} className="text-cyan-400" />
        Nexus analytics
        {regionFetchOk || monthlyFetchOk ? ' · live stats' : ' · demo fallback'}
      </div>
    </div>
  );
}
