import React, { useCallback, useEffect, useRef, useState } from 'react';
import MobilePremiumBackButton from '../common/MobilePremiumBackButton';
import { MapPin, RefreshCw } from 'lucide-react';
import RealtimeMonitorMap, { type LocationItem } from '../../common/map/RealtimeMonitorMap';
import { guinRepo, USE_MOCK_FLAG } from '../../../services/guin/guinRepoAccess';
import { gujikRepo } from '../../../services/gujik/gujikRepoAccess';
import { errandRepo } from '../../../services/errand/errandRepoAccess';
import type { Job } from '../../../services/repositories/commonJobUtils';
import { AppView } from '../../../types';
import {
  fetchAdminRealtimeMapBundle,
  type AdminRealtimeMapStoreRow,
} from '../../../services/api/adminRealtimeMapBundle';
import type { MonitorPolylineInput } from '../../../services/map/mapService';
import { isErrandCategoryRow, ERRAND_CATEGORY_CANONICAL, ERRAND_SUBPAGE_OR_LIST_CONTEXT } from '@ilkkun/errand-rules';
import { subscribeAllMenuListRefresh } from '../../../services/menuIsolation/subscribeAllMenuListRefresh';

function monitorBundleKey(
  stores: LocationItem[],
  members: LocationItem[],
  polylines: MonitorPolylineInput[],
): string {
  const row = (i: LocationItem) =>
    `${i.id}\u0001${i.lat ?? ''}\u0001${i.lng ?? ''}\u0001${(i.address || '').trim()}`;
  const line = (l: MonitorPolylineInput) =>
    `${l.id}\u0001${l.from.lat},${l.from.lng}\u0001${l.to.lat},${l.to.lng}`;
  return `${stores.map(row).join('\u0002')}\u0003${members.map(row).join('\u0002')}\u0004${polylines.map(line).join('\u0005')}`;
}

function bundleRowToLocation(r: AdminRealtimeMapStoreRow): LocationItem {
  return {
    id: r.id,
    address: r.address,
    lat: r.latitude ?? undefined,
    lng: r.longitude ?? undefined,
    name: r.name,
    segment: r.segment,
    category: r.category,
    status: r.status,
  };
}

function jobToLocation(job: Job, segmentHint?: string): LocationItem {
  const cat = String((job as any).category || '').trim();
  return {
    id: job.id,
    address: job.address,
    lat: (job as any).latitude,
    lng: (job as any).longitude,
    name: job.name || (job as any).title,
    segment: segmentHint || cat || undefined,
    category: cat || undefined,
    status: String((job as any).status || '').trim() || undefined,
  };
}

function numCoord(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/** API 번들 실패·모크 시: 구인+심부름 공고 / 구직 + 좌표 있는 심부름·매칭 직선(저장 좌표가 있을 때만) */
async function buildMonitorFromJobsRepo(): Promise<{
  stores: LocationItem[];
  members: LocationItem[];
  polylines: MonitorPolylineInput[];
}> {
  const [postingList, seekerList, errandList] = await Promise.all([
    guinRepo.getJobsList('구인'),
    gujikRepo.getGujikSeekerList(),
    errandRepo.getErrandList(),
  ]);

  const seenStore = new Set<string>();
  const stores: LocationItem[] = [];
  for (const j of [...(postingList as Job[]), ...(errandList as Job[])]) {
    const id = String((j as any)?.id ?? '');
    if (!id || seenStore.has(id)) continue;
    if ((j.address || '').trim() || (j as any).latitude != null) {
      seenStore.add(id);
      const seg = isErrandCategoryRow(j)
          ? ERRAND_CATEGORY_CANONICAL
          : String((j as any).matchSourcePage || (j as any).employmentType || '구인').trim() || '구인';
      stores.push(jobToLocation(j, seg));
    }
  }

  const members = (seekerList as Job[])
    .filter((j) => (j.address || '').trim() || (j as any).latitude != null)
    .map((j) => jobToLocation(j, '구직'));

  const allJobs = [...(postingList as Job[]), ...(seekerList as Job[]), ...(errandList as Job[])];
  const byId = new Map<string, Job>();
  for (const j of allJobs) {
    const id = String((j as any)?.id ?? '');
    if (id) byId.set(id, j);
  }

  const polylines: MonitorPolylineInput[] = [];
  for (const j of errandList as Job[]) {
    const flat = numCoord((j as any).errandDepartureLat);
    const flng = numCoord((j as any).errandDepartureLng);
    const tlat = numCoord((j as any).errandDestinationLat);
    const tlng = numCoord((j as any).errandDestinationLng);
    if (flat != null && flng != null && tlat != null && tlng != null) {
      polylines.push({
        id: `errand_${j.id}`,
        kind: 'errand',
        from: { lat: flat, lng: flng },
        to: { lat: tlat, lng: tlng },
      });
    }
  }

  const activeMatch = new Set(['매칭중', '확정대기', '일정협의중', '매칭확정']);
  const seekerByUserId = new Map<string, Job>();
  for (const j of seekerList as Job[]) {
    const uid = String((j as any).userId || (j as any).authorUserId || '')
      .trim()
      .toLowerCase();
    if (uid) seekerByUserId.set(uid, j);
  }
  for (const p of postingList as Job[]) {
    if ((p as any).isMatchHistory) continue;
    const st = String((p as any).status || '');
    if (!activeMatch.has(st)) continue;
    const uid = String((p as any).matchRequesterUserId || '')
      .trim()
      .toLowerCase();
    if (!uid) continue;
    const s = seekerByUserId.get(uid);
    if (!s) continue;
    const plat = numCoord((p as any).latitude);
    const plng = numCoord((p as any).longitude);
    const slat = numCoord((s as any).latitude);
    const slng = numCoord((s as any).longitude);
    if (plat == null || plng == null || slat == null || slng == null) continue;
    polylines.push({
      id: `match_${p.id}_${s.id}`,
      kind: 'match',
      from: { lat: plat, lng: plng },
      to: { lat: slat, lng: slng },
    });
  }

  return { stores, members, polylines };
}

interface RealtimeMonitorViewProps {
  setCurrentView: (view: AppView) => void;
}

const RealtimeMonitorView: React.FC<RealtimeMonitorViewProps> = ({ setCurrentView }) => {
  const [stores, setStores] = useState<LocationItem[]>([]);
  const [members, setMembers] = useState<LocationItem[]>([]);
  const [polylines, setPolylines] = useState<MonitorPolylineInput[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [usedFallback, setUsedFallback] = useState(false);

  const bundleKeyRef = useRef('');
  const fetchInFlightRef = useRef(false);

  const applyBundle = useCallback(
    (next: {
      stores: LocationItem[];
      members: LocationItem[];
      polylines: MonitorPolylineInput[];
      usedFallback: boolean;
      lastSync: string;
      error: string | null;
    }) => {
      const key = monitorBundleKey(next.stores, next.members, next.polylines);
      if (key !== bundleKeyRef.current) {
        bundleKeyRef.current = key;
        setStores(next.stores);
        setMembers(next.members);
        setPolylines(next.polylines);
      }
      setUsedFallback(next.usedFallback);
      setLastSync(next.lastSync);
      setError(next.error);
    },
    [],
  );

  const fetchData = useCallback(async (opts?: { showPageLoading?: boolean }) => {
    if (fetchInFlightRef.current) return;
    fetchInFlightRef.current = true;
    const showPageLoading = opts?.showPageLoading === true;
    if (showPageLoading) setLoading(true);
    try {
      if (USE_MOCK_FLAG) {
        const m = await buildMonitorFromJobsRepo();
        applyBundle({
          stores: m.stores,
          members: m.members,
          polylines: m.polylines,
          usedFallback: true,
          lastSync: new Date().toISOString(),
          error: null,
        });
      } else {
        try {
          const b = await fetchAdminRealtimeMapBundle();
          applyBundle({
            stores: b.stores.map(bundleRowToLocation),
            members: b.members.map(bundleRowToLocation),
            polylines: (b.lines || []).map((l) => ({
              id: l.id,
              kind: l.kind,
              from: l.from,
              to: l.to,
            })),
            usedFallback: false,
            lastSync: b.serverTime || new Date().toISOString(),
            error: null,
          });
        } catch (e) {
          console.warn('[RealtimeMonitor] map-bundle failed, fallback jobs list', e);
          const m = await buildMonitorFromJobsRepo();
          applyBundle({
            stores: m.stores,
            members: m.members,
            polylines: m.polylines,
            usedFallback: true,
            lastSync: new Date().toISOString(),
            error:
              '관제 통합 API를 쓰지 못해 목록 API로 대체했습니다. (관리자 토큰·서버 경로 확인)\n' +
                (e instanceof Error ? e.message : String(e)),
          });
        }
      }
    } catch (e) {
      console.error('RealtimeMonitor fetch error:', e);
      setError('목록을 불러오지 못했습니다.');
    } finally {
      fetchInFlightRef.current = false;
      if (showPageLoading) setLoading(false);
    }
  }, [applyBundle]);

  /** 5초 폴링 없음 — `ilkkun_jobs_list_refresh`(SSE·등록·매칭 후 notify) 시에만 갱신 */
  useEffect(() => {
    void fetchData({ showPageLoading: true });
    const onRefresh = () => {
      void fetchData({ showPageLoading: false });
    };
    return subscribeAllMenuListRefresh(onRefresh);
  }, [fetchData]);

  const goBack = () => setCurrentView('ADMIN_DASHBOARD' as import('../../../types').AppView);

  return (
    <div className="flex h-full w-full flex-col bg-[#050B14] text-white">
      <header className="flex h-14 flex-shrink-0 items-center justify-between border-b border-white/10 bg-slate-900/90 px-3 sm:px-4">
        <div className="flex items-center gap-3">
          <MobilePremiumBackButton onClick={goBack} ariaLabel="뒤로" />
          <h1 className="flex items-center gap-2 text-lg font-bold text-white">
            <MapPin size={20} className="text-cyan-400" />
            실시간관제
          </h1>
        </div>
        <button
          type="button"
          onClick={() => void fetchData({ showPageLoading: true })}
          disabled={loading}
          className="rounded-full p-2 text-white/70 transition-colors hover:bg-white/5 hover:text-white disabled:opacity-50"
          aria-label="새로고침"
        >
          <RefreshCw size={20} className={loading ? 'animate-spin' : ''} />
        </button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-3 p-3 sm:p-4">
        <div className="flex flex-shrink-0 flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
          <span>상점·공고 {stores.length}</span>
          <span>개인(구직 등) {members.length}</span>
          <span>직선 {polylines.length}</span>
          <span className="text-[10px] text-slate-500">
            {USE_MOCK_FLAG ? '모크' : usedFallback ? '목록 폴백' : '통합 API'} · 이벤트 갱신
          </span>
          {lastSync && (
            <span className="font-mono text-[10px] text-slate-600">
              동기: {lastSync.slice(11, 19)}
            </span>
          )}
        </div>
        {error && (
          <div className="flex-shrink-0 rounded-lg bg-rose-500/15 px-3 py-2 text-xs leading-snug text-rose-300">
            {error}
          </div>
        )}
        <div className="ilkkun-map-frame flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="ilkkun-double-frame-inner flex min-h-0 min-w-0 flex-1 flex-col">
            <RealtimeMonitorMap
              stores={stores}
              members={members}
              polylines={polylines}
              height="100%"
              className="h-full min-h-[400px] min-w-0"
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default RealtimeMonitorView;
