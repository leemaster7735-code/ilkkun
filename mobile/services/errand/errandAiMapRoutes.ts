/**
 * AI 자동배차·진행 상세 — 다중 출발/도착 경로 빌드.
 */
import {
  isErrandMatchHistoryRow,
  isErrandMatchHistoryProgressPendingStatus,
} from '@ilkkun/errand-rules';
import {
  getErrandDepartureLatLng,
  getErrandDestinationLatLng,
} from './errandAiGeo';
import { getErrandAiProposalId } from './errandAiAutoDispatchRuntime';
import {
  getErrandDepartureLineForMap,
  getErrandDestinationLineForMap,
  mergeErrandOriginIntoMatchRow,
} from './errandListingDisplay';
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import type { ErrandProgressMapRoute } from '../../components/common/map/ErrandProgressMultiRouteMap';

function lineFromJob(job: Record<string, unknown>, kind: 'departure' | 'destination'): string {
  if (kind === 'departure') {
    return [job.errandDepartureRoad, job.errandDepartureDetail].filter(Boolean).join(' ').trim();
  }
  return [job.errandDestinationRoad, job.errandDestinationDetail].filter(Boolean).join(' ').trim();
}

/** 주소 문자열 또는 등록 시 저장 좌표로 지도 경로 가능 */
export function errandJobHasMapGeometry(job: Record<string, unknown> | null | undefined): boolean {
  if (!job) return false;
  const dep = lineFromJob(job, 'departure');
  const dest = lineFromJob(job, 'destination');
  if (dep && dest) return true;
  return !!(getErrandDepartureLatLng(job) && getErrandDestinationLatLng(job));
}

function resolveOriginFromPool(
  scanItems: ReadonlyArray<Record<string, unknown>>,
  originId: string,
): Record<string, unknown> | null {
  if (!originId) return null;
  for (const row of scanItems) {
    if (isErrandMatchHistoryRow(row as Record<string, unknown>)) continue;
    if (String(getItemId(row) || '').trim() === originId) return row as Record<string, unknown>;
  }
  return null;
}

function isViewerApplicantOnMh(
  row: Record<string, unknown>,
  viewer: { userName?: string; authUserId?: string },
): boolean {
  const uid = String(viewer.authUserId || '').trim();
  const reqUid = String(row.matchRequesterUserId || '').trim();
  if (uid && reqUid && uid === reqUid) return true;
  const reqName = String(row.matchRequesterName || '').trim();
  const userName = String(viewer.userName || '').trim();
  return reqName !== '' && userName !== '' && reqName === userName;
}

function pushRoute(
  routes: ErrandProgressMapRoute[],
  seen: Set<string>,
  row: Record<string, unknown>,
  scanItems: ReadonlyArray<Record<string, unknown>>,
): void {
  const id = String(getItemId(row) || '').trim();
  if (!id || seen.has(id)) return;
  const oid = String(row.matchOriginId || '').trim();
  const origin = resolveOriginFromPool(scanItems, oid);
  const merged = origin ? mergeErrandOriginIntoMatchRow(row, origin) : row;
  const dep = getErrandDepartureLineForMap(merged, origin) || lineFromJob(merged, 'departure');
  const dest = getErrandDestinationLineForMap(merged, origin) || lineFromJob(merged, 'destination');
  if (!dep && !dest && !errandJobHasMapGeometry(merged)) return;
  seen.add(id);
  routes.push({
    id,
    departureLine: dep || '출발지',
    destinationLine: dest || '도착지',
    job: merged,
  });
}

export function buildErrandAiProposalMapRoutes(
  proposalJob: Record<string, unknown> | null | undefined,
  scanItems: ReadonlyArray<Record<string, unknown>>,
  viewer: { userName?: string; authUserId?: string },
): ErrandProgressMapRoute[] {
  const routes: ErrandProgressMapRoute[] = [];
  const seen = new Set<string>();

  /** 본인 진행 중 MH — AI 제안과 함께 지도에 표시 */
  for (const row of scanItems) {
    if (!isErrandMatchHistoryRow(row as Record<string, unknown>)) continue;
    const st = String((row as Record<string, unknown>).status || '').trim();
    if (!isErrandMatchHistoryProgressPendingStatus(st)) continue;
    if (!isViewerApplicantOnMh(row as Record<string, unknown>, viewer)) continue;
    pushRoute(routes, seen, row as Record<string, unknown>, scanItems);
  }

  if (proposalJob && errandJobHasMapGeometry(proposalJob)) {
    const pid = getErrandAiProposalId(proposalJob) || 'proposal';
    if (!seen.has(pid)) {
      const dep = lineFromJob(proposalJob, 'departure');
      const dest = lineFromJob(proposalJob, 'destination');
      seen.add(pid);
      routes.push({
        id: pid,
        departureLine: dep || '출발지',
        destinationLine: dest || '도착지',
        job: proposalJob,
      });
    }
  }

  return routes;
}
