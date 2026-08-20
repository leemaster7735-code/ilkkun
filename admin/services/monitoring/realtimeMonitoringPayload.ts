import { jobsRepo } from '../repositories';
import { ensureNaverMapsReady } from '../map/naverMapsLoader';
import { geocodeAddressToCoords, type MapCoords } from '../map/naverGeocode';
import {
  fetchMemberDirectoryFromRegistrationApi,
  isMemberSignupApiEnabled,
} from '../admin/memberSignupApi';
import { fetchRealEstateListingsFromApi, isRealEstateListingsApiEnabled } from '../admin/realEstateListingsApi';
import { fetchLiveMatchingAdmin, isLiveMatchingAdminApiEnabled } from '../admin/liveMatchingAdminApi';
import {
  fetchMonitorMapBundleAdmin,
  fetchMonitorPostingsAdmin,
  isMonitorPostingsAdminApiEnabled,
  type MonitorMapBundleLine,
  type MonitorMapBundleMember,
  type MonitorMapBundleStore,
} from '../admin/monitorPostingsAdminApi';
import { liveMatchingPayloadToMonitorJobs, mergeMonitorJobsById } from './liveMatchingForMonitorMap';
import { isErrandCategoryRow, ERRAND_CATEGORY_CANONICAL } from '@ilkkun/errand-rules';
import {
  errandDepartureGeocodeLine,
  errandDepartureLine,
  errandDestinationGeocodeLine,
  errandDestinationLine,
  errandStoredEndpointCoords,
} from '../../utils/errandAdmin';
import type { UserRegistrationData } from '../../types';
import type { RealEstateAdminListing } from '../../components/admin/data/mockRealEstateListings';

type AnyJob = Record<string, unknown>;

const USE_MOCK =
  String((import.meta as unknown as { env?: { VITE_USE_MOCK?: string } }).env?.VITE_USE_MOCK ?? 'false') === 'true';

async function fetchJobsByContext(context: '구인' | '구직'): Promise<AnyJob[]> {
  if (USE_MOCK) {
    return (jobsRepo as { getJobsList: (c: string) => Promise<AnyJob[]> }).getJobsList(context);
  }
  if (context === '구직') {
    return (jobsRepo as { getJobsList: (c: string) => Promise<AnyJob[]> }).getJobsList('구직');
  }
  return (jobsRepo as { getJobsList: (c: string) => Promise<AnyJob[]> }).getJobsList('구인');
}

export type MatchSegmentLabel =
  | '구인'
  | '구직'
  | '일당'
  | '아르바이트'
  | typeof ERRAND_CATEGORY_CANONICAL;
export type TradePinKind = '부동산' | '폐업제품';

/** 동일 거래에 복수 참여자 — 지도 팝업에서 카드(224px)를 인원만큼 가로 배치 */
export interface MonitorTradeProgressParticipant {
  name: string;
  /** 진행 단계·비고 등 */
  status?: string;
}

export interface MonitorMatchArrow {
  id: string;
  segment: MatchSegmentLabel;
  initiatedBy: 'worker' | 'employer';
  from: { name: string; lat: number; lng: number; address?: string };
  to: { name: string; lat: number; lng: number; address?: string };
  /** 매칭 사유·지원 동기(관제 팝업 — 매칭신청자 카드) */
  matchReason?: string;
  /**
   * 출발 측(지원자 등) 등록자 정보 — 기본·등록 내용을 한 필드에 줄바꿈으로 구분 가능
   * API: `fromRegistrantDetail`, `applicantRegistrantDetail` 등
   */
  fromRegistrantDetail?: string;
  /** 도착 측(기업 등) 등록자 정보 — `도착지 · 내 정보` 패널 */
  toRegistrantDetail?: string;
}

export interface MonitorTradePin {
  id: string;
  kind: TradePinKind;
  title: string;
  lat: number;
  lng: number;
  address: string;
  /** 상점경매(폐업제품): 출발지·도착지 핀 구분 — 그 외 거래는 도착지 */
  endpointRole?: '출발' | '도착';
  /** API·목 데이터에 `progressParticipants` 등으로 전달 시 팝업에 인원별 카드 표시 */
  progressParticipants?: MonitorTradeProgressParticipant[];
}

/** 지도 — 회원(로그인·주소 기준 위치) */
export interface MonitorMemberPin {
  id: string;
  name: string;
  role: string;
  /** Worker → 개인회원, 그 외 → 기업회원 */
  memberKindLabel: '개인회원' | '기업회원';
  /** 신규가입신청(Pending) vs 승인 회원 — 뱃지·팝업 구분 */
  registrationStatus?: 'Pending' | 'Active' | 'Hold';
  lat: number;
  lng: number;
  address: string;
  /** 연락처(디렉터리·API 제공 시 팝업 기본정보) */
  phone?: string;
  /**
   * 앱/웹 접속 등 실시간 표시 — 관리자 동기화 시 서버·클라이언트가 채움(없으면 표시 안 함).
   * 주기 갱신과 함께 갱신되면 “실시간”에 가깝게 보임.
   */
  isOnline?: boolean;
  /** 참여 중인 매칭 화살표 id (`MonitorMatchArrow.id`). 없으면 이름 일치로 자동 연결 시도 */
  activeMatchIds?: string[];
}

export const MONITOR_SEGMENT_LINE: Record<MatchSegmentLabel, string> = {
  구인: '#2563eb',
  구직: '#0891b2',
  일당: '#059669',
  아르바이트: '#7c3aed',
  [ERRAND_CATEGORY_CANONICAL]: '#e11d48',
};

/**
 * 강남역 일대 약 300m 안에 배치한 데모 10점 — 매칭 출발·도착 6 + 회원 2 + 상점 2
 * (세그먼트·역할을 달리해 출력 확인용)
 */
const S = {
  cLat: 37.498,
  cLng: 127.0275,
} as const;

/** 지도 검증용 — 출발·도착 뱃지(연결선 없음) × 3건 */
export const MONITOR_SAMPLE_MATCH_ARROWS: MonitorMatchArrow[] = [
  {
    id: '_sample_m1',
    segment: '구인',
    initiatedBy: 'employer',
    from: {
      name: '[샘플1] 출발(구인)',
      lat: S.cLat + 0.00035,
      lng: S.cLng - 0.00022,
      address: '강남구 강남대로 (데모 출발)',
    },
    to: {
      name: '[샘플1] 도착',
      lat: S.cLat + 0.00008,
      lng: S.cLng + 0.00018,
      address: '강남구 역삼동 인근 (데모 도착)',
    },
  },
  {
    id: '_sample_m2',
    segment: '구직',
    initiatedBy: 'worker',
    from: {
      name: '[샘플2] 출발(구직)',
      lat: S.cLat - 0.00032,
      lng: S.cLng - 0.00012,
      address: '강남구 논현로 (데모)',
    },
    to: {
      name: '[샘플2] 도착',
      lat: S.cLat - 0.00005,
      lng: S.cLng + 0.00025,
      address: '강남구 테헤란로 (데모)',
    },
  },
  {
    id: '_sample_m3',
    segment: ERRAND_CATEGORY_CANONICAL,
    initiatedBy: 'employer',
    from: {
      name: `[샘플3] 출발(${ERRAND_CATEGORY_CANONICAL})`,
      lat: S.cLat + 0.00012,
      lng: S.cLng - 0.00035,
      address: '강남구 학동로 (데모)',
    },
    to: {
      name: '[샘플3] 도착',
      lat: S.cLat + 0.00028,
      lng: S.cLng - 0.00012,
      address: '강남구 봉은사로 (데모)',
    },
  },
  /** 기업 뱃지 데모: 지원자(출발) → 동일 기업(도착) 선 3개 — 팝업 가로 카드 확인용 */
  {
    id: '_sample_ent_a',
    segment: '구인',
    initiatedBy: 'worker',
    matchReason: '공고 조건(주방 보조·경력 1년+) 부합, 역삼·논현권 통근 가능.',
    fromRegistrantDetail:
      '기본: 만 28세 · 경력 2년(브랜드 카페)\n등록: 바리스타 자격·위생교육 이수, 희망 시급 협의',
    toRegistrantDetail:
      '기본: 사업자등록 · HR 담당\n등록: 프랜차이즈 카페 본사, 역삼 인근 직영점, 직원 20명 규모',
    from: {
      name: '[샘플] 매칭신청 1',
      lat: S.cLat - 0.00045,
      lng: S.cLng - 0.00018,
      address: '강남구 논현로 (지원자1)',
    },
    to: {
      name: '[샘플] 기업 실시간',
      lat: S.cLat + 0.00038,
      lng: S.cLng + 0.00012,
      address: '역삼동 인근 (기업 회원 데모)',
    },
  },
  {
    id: '_sample_ent_b',
    segment: '구인',
    initiatedBy: 'worker',
    matchReason: '야간 근무 가능·주말 근무 협의, 테헤란로 인근 거주.',
    fromRegistrantDetail:
      '기본: 만 31세 · 서빙·홀 경력\n등록: 주 5일 오전·저녁 교대 가능, 4대보험 희망',
    toRegistrantDetail:
      '기본: 사업자등록 · HR 담당\n등록: 프랜차이즈 카페 본사, 역삼 인근 직영점, 직원 20명 규모',
    from: {
      name: '[샘플] 매칭신청 2',
      lat: S.cLat - 0.0002,
      lng: S.cLng + 0.00028,
      address: '강남구 테헤란로 (지원자2)',
    },
    to: {
      name: '[샘플] 기업 실시간',
      lat: S.cLat + 0.00038,
      lng: S.cLng + 0.00012,
      address: '역삼동 인근 (기업 회원 데모)',
    },
  },
  {
    id: '_sample_ent_c',
    segment: '구인',
    initiatedBy: 'worker',
    matchReason: '학동로 인근 거주·조리 보조 지원, 브랜드 매뉴얼 숙지 의지.',
    fromRegistrantDetail:
      '기본: 만 26세 · 조리 보조 경력 6개월\n등록: 식품위생 교육 이수, 조기 출근 가능',
    toRegistrantDetail:
      '기본: 사업자등록 · HR 담당\n등록: 프랜차이즈 카페 본사, 역삼 인근 직영점, 직원 20명 규모',
    from: {
      name: '[샘플] 매칭신청 3',
      lat: S.cLat + 0.00005,
      lng: S.cLng - 0.00038,
      address: '강남구 학동로 (지원자3)',
    },
    to: {
      name: '[샘플] 기업 실시간',
      lat: S.cLat + 0.00038,
      lng: S.cLng + 0.00012,
      address: '역삼동 인근 (기업 회원 데모)',
    },
  },
];

export const MONITOR_SAMPLE_MEMBER_PINS: MonitorMemberPin[] = [
  {
    id: '_sample_mem_a',
    name: '[샘플] 개인 실시간',
    role: 'Worker',
    memberKindLabel: '개인회원',
    lat: S.cLat - 0.00042,
    lng: S.cLng + 0.00008,
    address: '강남역 인근 (개인 회원 데모)',
    phone: '010-9000-0001',
    isOnline: true,
    activeMatchIds: ['_sample_m2'],
  },
  {
    id: '_sample_mem_b',
    name: '[샘플] 기업 실시간',
    role: 'Employer',
    memberKindLabel: '기업회원',
    lat: S.cLat + 0.00038,
    lng: S.cLng + 0.00012,
    address: '역삼동 인근 (기업 회원 데모)',
    phone: '02-9000-0002',
    isOnline: true,
    activeMatchIds: ['_sample_ent_a', '_sample_ent_b', '_sample_ent_c'],
  },
];

export const MONITOR_SAMPLE_TRADE_PINS: MonitorTradePin[] = [
  {
    id: '_sample_tr1',
    kind: '부동산',
    title: '[샘플] 상가 양도',
    lat: S.cLat + 0.00022,
    lng: S.cLng - 0.00028,
    address: '강남구 (부동산 데모)',
    endpointRole: '도착',
    progressParticipants: [
      { name: '김매수', status: '서류 검토' },
      { name: '이매수', status: '현장 방문 예정' },
      { name: '박매수', status: '협상 중' },
    ],
  },
  {
    id: '_sample_tr2a',
    kind: '폐업제품',
    title: '[샘플] 경매 (출발)',
    lat: S.cLat - 0.00028,
    lng: S.cLng + 0.00022,
    address: '강남구 (폐업제품 출발 데모)',
    endpointRole: '출발',
  },
  {
    id: '_sample_tr2b',
    kind: '폐업제품',
    title: '[샘플] 경매 (도착)',
    lat: S.cLat - 0.00012,
    lng: S.cLng + 0.00038,
    address: '강남구 (폐업제품 거래장소 데모)',
    endpointRole: '도착',
  },
];

function normCat(raw: unknown): string {
  return String(raw ?? '').trim();
}

/** 목·API 공통: 참여자 배열을 MonitorTradePin용으로 정규화 */
function tradeProgressParticipantsFromJob(job: Record<string, unknown>): MonitorTradeProgressParticipant[] | undefined {
  const raw =
    job.progressParticipants ??
    job.tradeProgressParticipants ??
    job.monitorProgressParticipants ??
    job.auctionParticipants;
  if (!raw || !Array.isArray(raw)) return undefined;
  const out: MonitorTradeProgressParticipant[] = [];
  for (const item of raw) {
    if (typeof item === 'string') {
      const name = item.trim();
      if (name) out.push({ name });
      continue;
    }
    if (item && typeof item === 'object') {
      const o = item as Record<string, unknown>;
      const name = String(o.name ?? o.label ?? o.userName ?? '').trim();
      if (!name) continue;
      const status = String(o.status ?? o.stage ?? o.note ?? '').trim() || undefined;
      out.push(status ? { name, status } : { name });
    }
  }
  return out.length > 0 ? out : undefined;
}

/** 레거시 DB·목 데이터 호환 */
export function isJeompoLeaseCategory(_cat: string): boolean {
  return false;
}

function classifyPostingSegment(job: Record<string, unknown>): MatchSegmentLabel | null {
  if (isErrandCategoryRow(job)) return ERRAND_CATEGORY_CANONICAL;
  const cat = normCat(job.category);
  const et = String(job.employmentType ?? '');
  const payType = String(job.payType ?? '');
  if (et.includes('일당') || payType.includes('일당')) return '일당';
  if (et.includes('아르바이트') || et.includes('알바') || cat.includes('아르바이트')) return '아르바이트';
  return '구인';
}

function classifySeekerSegment(): MatchSegmentLabel {
  return '구직';
}

async function coordsFor(addr: string): Promise<MapCoords> {
  const a = addr.trim();
  if (!a) return geocodeAddressToCoords('서울특별시 중구');
  return geocodeAddressToCoords(a);
}

async function buildErrandMonitorArrows(postings: AnyJob[]): Promise<MonitorMatchArrow[]> {
  const out: MonitorMatchArrow[] = [];
  for (const job of postings) {
    if (!isErrandCategoryRow(job)) continue;
    const fromDisplay = errandDepartureLine(job);
    const toDisplay = errandDestinationLine(job);
    const fromGeo = errandDepartureGeocodeLine(job);
    const toGeo = errandDestinationGeocodeLine(job);
    if (!fromGeo.trim() || !toGeo.trim()) continue;

    const stored = errandStoredEndpointCoords(job);
    const from =
      stored.dep ?? (await geocodeAddressToCoords(fromGeo));
    const to =
      stored.dest ?? (await geocodeAddressToCoords(toGeo));
    const j = job as Record<string, unknown>;
    out.push({
      id: `errand-${String(job.id)}`,
      segment: ERRAND_CATEGORY_CANONICAL,
      initiatedBy: 'employer',
      from: {
        name: String(j.name ?? j.title ?? ERRAND_CATEGORY_CANONICAL),
        lat: from.lat,
        lng: from.lng,
        address: fromDisplay || fromGeo,
      },
      to: {
        name: String(j.matchCounterpartName ?? '도착'),
        lat: to.lat,
        lng: to.lng,
        address: toDisplay || toGeo,
      },
    });
  }
  return out;
}

async function buildMatchArrows(postings: AnyJob[], seekers: AnyJob[]): Promise<MonitorMatchArrow[]> {
  const out: MonitorMatchArrow[] = [];

  for (const job of postings) {
    if (!job.isMatching) continue;
    const segment = classifyPostingSegment(job);
    if (segment === ERRAND_CATEGORY_CANONICAL) continue;
    const name = String(job.name ?? job.title ?? '게시글');
    const fromAddr = String(job.address ?? '');
    const toAddrRaw = String(job.matchCounterpartAddress || job.counterpartAddress || '');
    if (!fromAddr.trim() || !toAddrRaw.trim()) continue;

    const from = await coordsFor(fromAddr);
    const to = await coordsFor(toAddrRaw);
    const j = job as Record<string, unknown>;
    const pickStr = (...keys: string[]): string | undefined => {
      for (const k of keys) {
        const v = j[k];
        if (v != null && String(v).trim()) return String(v).trim();
      }
      return undefined;
    };
    out.push({
      id: `p-${String(job.id)}`,
      segment,
      initiatedBy: 'employer',
      from: { name, lat: from.lat, lng: from.lng, address: fromAddr },
      to: {
        name: String(job.matchCounterpartName || '매칭 상대'),
        lat: to.lat,
        lng: to.lng,
        address: toAddrRaw,
      },
      matchReason: pickStr('matchReason', 'matchingReason', 'message'),
      fromRegistrantDetail: pickStr('fromRegistrantDetail', 'applicantRegistrantDetail', 'seekerRegistrantDetail'),
      toRegistrantDetail: pickStr('toRegistrantDetail', 'employerRegistrantDetail', 'registrantDetail'),
    });
  }

  for (const s of seekers) {
    if (!s.isMatching) continue;
    const segment = classifySeekerSegment();
    const name = String(s.name ?? '구직자');
    const fromAddr = String(s.address ?? '');
    const toAddr = String(s.matchCounterpartAddress ?? '');
    if (!fromAddr.trim() || !toAddr.trim()) continue;
    const from = await coordsFor(fromAddr);
    const to = await coordsFor(toAddr);
    const j = s as Record<string, unknown>;
    const pickStr = (...keys: string[]): string | undefined => {
      for (const k of keys) {
        const v = j[k];
        if (v != null && String(v).trim()) return String(v).trim();
      }
      return undefined;
    };
    out.push({
      id: `s-${String(s.id)}`,
      segment,
      initiatedBy: 'worker',
      from: { name, lat: from.lat, lng: from.lng, address: fromAddr },
      to: {
        name: String(s.matchCounterpartName || '매칭 상대'),
        lat: to.lat,
        lng: to.lng,
        address: toAddr,
      },
      matchReason: pickStr('matchReason', 'matchingReason', 'message'),
      fromRegistrantDetail: pickStr('fromRegistrantDetail', 'seekerRegistrantDetail'),
      toRegistrantDetail: pickStr('toRegistrantDetail', 'employerRegistrantDetail'),
    });
  }

  return out;
}

function tradeKindFromCategory(cat: string): TradePinKind | null {
  if (cat === '부동산' || cat.includes('양도')) return '부동산';
  if (cat === '폐업제품' || cat.includes('폐업')) return '폐업제품';
  
  return null;
}

function memberKindFromRole(role: string): '개인회원' | '기업회원' {
  return String(role).trim() === 'Worker' ? '개인회원' : '기업회원';
}

function monitorMapMemberName(u: UserRegistrationData): string {
  if (String(u.role).trim() === 'Worker') return u.name || u.id;
  const trade = (u.tradeName || u.business?.name || '').trim();
  return trade || u.name || u.id;
}

function monitorMapMemberAddress(u: UserRegistrationData): string {
  const main = (u.addressMain || '').trim();
  const det = (u.detailAddress || '').trim();
  if (main || det) return `${main} ${det}`.trim();
  const bm = (u.businessAddressMain || '').trim();
  const bd = (u.businessDetailAddress || '').trim();
  if (bm || bd) return `${bm} ${bd}`.trim();
  return String(u.address || '').trim();
}

export type MonitorMemberGeoInput = {
  id: string;
  name: string;
  address: string;
  role: string;
  status?: 'Pending' | 'Active' | 'Hold';
  geo?: { lat: number; lng: number };
  phone?: string;
  /** 관리자가 디렉터리에서 알 수 있으면 표시(실시간 접속) */
  isOnline?: boolean;
};

async function resolveMemberGeoInputs(
  options: { members?: MonitorMemberGeoInput[]; signal?: AbortSignal },
): Promise<MonitorMemberGeoInput[]> {
  if (isMemberSignupApiEnabled()) {
    try {
      const dir = await fetchMemberDirectoryFromRegistrationApi(options.signal);
      if (dir) {
        const toInput = (u: UserRegistrationData, status: 'Pending' | 'Active'): MonitorMemberGeoInput => ({
          id: u.id,
          name: monitorMapMemberName(u),
          address: monitorMapMemberAddress(u) || String(u.address || '').trim() || '—',
          role: u.role,
          status,
          geo: u.geo,
          phone: u.phone?.trim() || undefined,
          isOnline: undefined,
        });
        return [...dir.pending.map((u) => toInput(u, 'Pending')), ...dir.approved.map((u) => toInput(u, 'Active'))];
      }
    } catch {
      /* fall through */
    }
  }
  return options.members ?? [];
}

async function buildStorePinsFromRealEstateListings(listings: RealEstateAdminListing[]): Promise<MonitorTradePin[]> {
  const pins: MonitorTradePin[] = [];
  const slice = listings.slice(0, 80);
  for (const li of slice) {
    const addr =
      String(li.address || '').trim() ||
      monitorMapMemberAddress(li.registrant) ||
      String(li.registrant?.address || '').trim();
    if (!addr) continue;
    const g = li.registrant?.geo;
    let lat: number;
    let lng: number;
    if (g != null && Number.isFinite(g.lat) && Number.isFinite(g.lng)) {
      lat = g.lat;
      lng = g.lng;
    } else {
      const c = await geocodeAddressToCoords(addr);
      lat = c.lat;
      lng = c.lng;
    }
    const kind: TradePinKind = '부동산';
    pins.push({
      id: `re-store-${String(li.id)}`,
      kind,
      title: String(li.title || li.kind || '상점'),
      lat,
      lng,
      address: addr,
      endpointRole: '도착',
    });
  }
  return pins;
}

function normMonitorMemberName(s: string): string {
  return String(s || '')
    .trim()
    .replace(/\s+/g, ' ');
}

/**
 * 회원 핀 ↔ 매칭 선 연결.
 * - 출발/도착 표시명이 회원 이름과 같으면 매칭
 * - `match_{구인글id}_{구직글id}` 이면 `job-posting-구인글id` · `job-pin-구직글id` 핀과 연결 (제목·성명 불일치 대비)
 * - `errand_{글id}` 심부름은 동일 id 의 job 핀과 연결
 */
export function monitorMemberRelatedArrows(mp: MonitorMemberPin, arrows: MonitorMatchArrow[]): MonitorMatchArrow[] {
  const out: MonitorMatchArrow[] = [];
  const mn = normMonitorMemberName(mp.name);
  const pid = String(mp.id || '');

  for (const a of arrows) {
    if (normMonitorMemberName(a.from.name) === mn || normMonitorMemberName(a.to.name) === mn) {
      out.push(a);
      continue;
    }
    const aid = String(a.id || '');
    const parts = aid.match(/^match_(.+?)_(.+)$/);
    if (parts) {
      const postJobId = parts[1];
      const seekerJobId = parts[2];
      if (pid === `job-posting-${postJobId}` || pid === `job-pin-${seekerJobId}`) {
        out.push(a);
        continue;
      }
    }
    if (aid.startsWith('errand_')) {
      const ej = aid.slice('errand_'.length);
      if (ej && (pid === `job-pin-${ej}` || pid === `job-posting-${ej}`)) {
        out.push(a);
      }
    }
  }
  return out;
}

function enrichMemberPinsWithActiveMatches(members: MonitorMemberPin[], arrows: MonitorMatchArrow[]): MonitorMemberPin[] {
  return members.map((mp) => {
    const related = monitorMemberRelatedArrows(mp, arrows);
    if (related.length === 0) return mp;
    return { ...mp, activeMatchIds: related.map((r) => r.id) };
  });
}

function indexJobsById(postings: AnyJob[], seekers: AnyJob[]): Map<string, AnyJob> {
  const m = new Map<string, AnyJob>();
  for (const j of postings) {
    const id = String((j as { id?: unknown }).id ?? '').trim();
    if (id) m.set(id, j);
  }
  for (const j of seekers) {
    const id = String((j as { id?: unknown }).id ?? '').trim();
    if (id) m.set(id, j);
  }
  return m;
}

function normBundleSegment(raw: string): MatchSegmentLabel {
  const t = String(raw || '').trim();
  if (t === '구직') return '구직';
  if (t === '일당') return '일당';
  if (t === '아르바이트' || t.includes('알바')) return '아르바이트';
  if (isErrandCategoryRow({ category: t })) return ERRAND_CATEGORY_CANONICAL;
  return '구인';
}

/** 모바일 서버 `map-bundle` — 저장된 위경도로만 선 생성(목·잘못된 지오코딩 배제) */
function matchArrowsFromMapBundle(lines: MonitorMapBundleLine[], byId: Map<string, AnyJob>): MonitorMatchArrow[] {
  const out: MonitorMatchArrow[] = [];
  for (const ln of lines) {
    if (!ln || typeof ln !== 'object') continue;
    const from = ln.from;
    const to = ln.to;
    if (!from || !to) continue;
    const flat = Number(from.lat);
    const flng = Number(from.lng);
    const tlat = Number(to.lat);
    const tlng = Number(to.lng);
    if (![flat, flng, tlat, tlng].every((n) => Number.isFinite(n))) continue;
    const kind = String(ln.kind || '');
    const seg = normBundleSegment(String(ln.segment || '구인'));
    const id = String(ln.id || `${kind}_${flat}_${tlng}`);

    if (kind === 'errand') {
      const jid = id.replace(/^errand_/, '');
      const job = jid ? byId.get(jid) : undefined;
      const j = job as Record<string, unknown> | undefined;
      const title = String(j?.name ?? j?.title ?? ERRAND_CATEGORY_CANONICAL);
      out.push({
        id,
        segment: ERRAND_CATEGORY_CANONICAL,
        initiatedBy: 'employer',
        from: {
          name: title,
          lat: flat,
          lng: flng,
          address: String(j?.errandDepartureRoad ?? j?.address ?? ''),
        },
        to: {
          name: String(j?.matchCounterpartName ?? '도착'),
          lat: tlat,
          lng: tlng,
          address: String(j?.errandDestinationRoad ?? j?.matchCounterpartAddress ?? ''),
        },
      });
      continue;
    }

    if (kind === 'match') {
      const m = id.match(/^match_(.+?)_(.+)$/);
      const pid = m ? m[1] : '';
      const sid = m ? m[2] : '';
      const p = pid ? (byId.get(pid) as Record<string, unknown> | undefined) : undefined;
      const s = sid ? (byId.get(sid) as Record<string, unknown> | undefined) : undefined;
      const pName = String(p?.name ?? p?.title ?? '구인');
      const sName = String(s?.name ?? s?.title ?? '구직');
      out.push({
        id,
        segment: seg,
        initiatedBy: String(s?.type) === 'seeker' ? 'worker' : 'employer',
        from: { name: pName, lat: flat, lng: flng, address: String(p?.address ?? '') },
        to: { name: sName, lat: tlat, lng: tlng, address: String(s?.address ?? '') },
      });
    }
  }
  return out;
}

function applyBundleStoreCoordsToTradePins(pins: MonitorTradePin[], stores: MonitorMapBundleStore[]): MonitorTradePin[] {
  const coord = new Map<string, { lat: number; lng: number; address?: string }>();
  for (const st of stores) {
    const id = String(st.id ?? '').trim();
    if (!id) continue;
    const lat = Number(st.latitude);
    const lng = Number(st.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const addr = String(st.address || '').trim();
    coord.set(id, { lat, lng, ...(addr ? { address: addr } : {}) });
  }
  if (coord.size === 0) return pins;
  return pins.map((p) => {
    const m = /^trade-(\d+)(?:-[se])?$/.exec(p.id);
    const jid = m ? m[1] : '';
    if (!jid) return p;
    const c = coord.get(jid);
    if (!c) return p;
    return { ...p, lat: c.lat, lng: c.lng, ...(c.address ? { address: c.address } : {}) };
  });
}

function memberPinsFromBundleMembers(members: MonitorMapBundleMember[]): MonitorMemberPin[] {
  const out: MonitorMemberPin[] = [];
  for (const mm of members) {
    const id = String(mm.id ?? '').trim();
    if (!id) continue;
    const lat = Number(mm.latitude);
    const lng = Number(mm.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const pinRole = String((mm as { pinRole?: unknown }).pinRole || '')
      .trim()
      .toLowerCase();
    const isEmployer = pinRole === 'employer';
    out.push({
      id: isEmployer ? `job-posting-${id}` : `job-pin-${id}`,
      name: String(mm.name ?? (mm as { title?: unknown }).title ?? '회원'),
      role: isEmployer ? 'Employer' : 'Worker',
      memberKindLabel: isEmployer ? '기업회원' : '개인회원',
      lat,
      lng,
      address: String(mm.address || '').trim() || '—',
    });
  }
  return out;
}

async function buildMemberPins(members: MonitorMemberGeoInput[]): Promise<MonitorMemberPin[]> {
  const out: MonitorMemberPin[] = [];
  const slice = members.slice(0, 120);
  for (const m of slice) {
    let lat: number;
    let lng: number;
    if (m.geo != null && Number.isFinite(m.geo.lat) && Number.isFinite(m.geo.lng)) {
      lat = m.geo.lat;
      lng = m.geo.lng;
    } else if (String(m.address ?? '').trim() && String(m.address).trim() !== '—') {
      const c = await coordsFor(String(m.address));
      lat = c.lat;
      lng = c.lng;
    } else {
      continue;
    }
    const reg = m.status === 'Pending' || m.status === 'Active' || m.status === 'Hold' ? m.status : undefined;
    out.push({
      id: m.id,
      name: m.name,
      role: m.role,
      memberKindLabel: memberKindFromRole(m.role),
      registrationStatus: reg,
      lat,
      lng,
      address: String(m.address ?? ''),
      phone: m.phone?.trim() || undefined,
      ...(typeof m.isOnline === 'boolean' ? { isOnline: m.isOnline } : {}),
    });
  }
  return out;
}

async function buildTradePins(postings: AnyJob[]): Promise<MonitorTradePin[]> {
  const pins: MonitorTradePin[] = [];
  for (const job of postings) {
    const cat = normCat(job.category);
    const kind = tradeKindFromCategory(cat);
    if (!kind) continue;

    const title = String(job.name ?? job.title ?? kind);
    const progressParticipants = tradeProgressParticipantsFromJob(job);

    if (kind === '폐업제품') {
      const depAddr = String(job.address || '').trim();
      const arrAddr = String(job.tradeLocationAddress || job.auctionTradeAddress || '').trim();
      if (depAddr && arrAddr && depAddr !== arrAddr) {
        const cDep = await geocodeAddressToCoords(depAddr);
        const cArr = await geocodeAddressToCoords(arrAddr);
        pins.push({
          id: `trade-${String(job.id)}-s`,
          kind,
          title,
          lat: cDep.lat,
          lng: cDep.lng,
          address: depAddr,
          endpointRole: '출발',
          ...(progressParticipants ? { progressParticipants } : {}),
        });
        pins.push({
          id: `trade-${String(job.id)}-e`,
          kind,
          title,
          lat: cArr.lat,
          lng: cArr.lng,
          address: arrAddr,
          endpointRole: '도착',
          ...(progressParticipants ? { progressParticipants } : {}),
        });
        continue;
      }
    }

    const addr =
      kind === '폐업제품'
        ? String(job.tradeLocationAddress || job.auctionTradeAddress || job.address || '')
        : String(job.address || '');
    if (!addr.trim()) continue;

    const { lat, lng } = await geocodeAddressToCoords(addr);
    pins.push({
      id: `trade-${String(job.id)}`,
      kind,
      title,
      lat,
      lng,
      address: addr,
      endpointRole: '도착',
      ...(progressParticipants ? { progressParticipants } : {}),
    });
  }
  return pins;
}

export async function loadRealtimeMonitoringPayload(options?: {
  members?: MonitorMemberGeoInput[];
  signal?: AbortSignal;
}): Promise<{
  matchArrows: MonitorMatchArrow[];
  tradePins: MonitorTradePin[];
  memberPins: MonitorMemberPin[];
}> {
  try {
    await ensureNaverMapsReady();
    /** 관리자 API 연동 시 로컬 목(mock) 구인/구직을 섞지 않음 — 모바일 `jobs.json` API만 사용 */
    const apiMonitor = isMonitorPostingsAdminApiEnabled();
    let postings: AnyJob[] = apiMonitor ? [] : ((await fetchJobsByContext('구인')) as AnyJob[]);
    let seekers: AnyJob[] = apiMonitor ? [] : ((await fetchJobsByContext('구직')) as AnyJob[]);

    if (isLiveMatchingAdminApiEnabled()) {
      try {
        const live = await fetchLiveMatchingAdmin(options?.signal);
        const conv = liveMatchingPayloadToMonitorJobs(live);
        postings = mergeMonitorJobsById(postings, conv.postings as AnyJob[]);
        seekers = mergeMonitorJobsById(seekers, conv.seekers as AnyJob[]);
      } catch {
        /* 목·/jobs만 사용 */
      }
    }

    if (apiMonitor) {
      try {
        const extra = await fetchMonitorPostingsAdmin(options?.signal);
        postings = mergeMonitorJobsById(postings, extra.postings as AnyJob[]);
        seekers = mergeMonitorJobsById(seekers, extra.seekers as AnyJob[]);
      } catch {
        /* ignore */
      }
    }

    const byId = indexJobsById(postings, seekers);
    let bundle: Awaited<ReturnType<typeof fetchMonitorMapBundleAdmin>> = null;
    if (apiMonitor) {
      bundle = await fetchMonitorMapBundleAdmin(options?.signal);
    }
    const bundleLines = bundle?.lines ?? [];
    const arrowsFromBundle = matchArrowsFromMapBundle(bundleLines, byId);
    const bundleNonErrand = arrowsFromBundle.filter((a) => a.segment !== ERRAND_CATEGORY_CANONICAL);
    const errandArrows = await buildErrandMonitorArrows(postings);
    const bundleErrand = arrowsFromBundle.filter((a) => a.segment === ERRAND_CATEGORY_CANONICAL);
    let matchArrowsBuilt = [
      ...bundleNonErrand,
      ...(errandArrows.length > 0 ? errandArrows : bundleErrand),
    ];
    if (matchArrowsBuilt.length === 0) {
      matchArrowsBuilt = await buildMatchArrows(postings, seekers);
    }

    let tradePinsBuilt = await buildTradePins(postings);
    if (bundle?.stores?.length) {
      tradePinsBuilt = applyBundleStoreCoordsToTradePins(tradePinsBuilt, bundle.stores);
    }

    let storePinsFromApi: MonitorTradePin[] = [];
    if (isRealEstateListingsApiEnabled()) {
      try {
        const listings = await fetchRealEstateListingsFromApi(options?.signal);
        storePinsFromApi = await buildStorePinsFromRealEstateListings(listings);
      } catch {
        /* ignore */
      }
    }
    const tradePinsMerged = [...tradePinsBuilt, ...storePinsFromApi];

    const memberInputs = await resolveMemberGeoInputs({
      members: options?.members,
      signal: options?.signal,
    });
    const memberPinsBuilt = memberInputs.length ? await buildMemberPins(memberInputs) : [];
    if (bundle?.members?.length) {
      const extraPins = memberPinsFromBundleMembers(bundle.members);
      const seen = new Set(memberPinsBuilt.map((p) => p.id));
      for (const p of extraPins) {
        if (!seen.has(p.id)) {
          seen.add(p.id);
          memberPinsBuilt.push(p);
        }
      }
    }
    const matchArrows = matchArrowsBuilt;
    const tradePins = tradePinsMerged;
    const memberPinsBase = memberPinsBuilt;
    const memberPins = enrichMemberPinsWithActiveMatches(memberPinsBase, matchArrows);

    return {
      matchArrows,
      tradePins,
      memberPins,
    };
  } catch (e) {
    console.warn('[loadRealtimeMonitoringPayload] 네이버/지오코딩 실패 — 빈 데이터 반환', e);
    return {
      matchArrows: [],
      tradePins: [],
      memberPins: [],
    };
  }
}
