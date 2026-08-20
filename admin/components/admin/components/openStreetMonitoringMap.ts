import type {
  MonitorMatchArrow,
  MonitorTradePin,
  MonitorTradeProgressParticipant,
  MonitorMemberPin,
  MatchSegmentLabel,
  TradePinKind,
} from '../../../services/monitoring/realtimeMonitoringPayload';

/** 동일 좌표 출발/도착 뱃지 1개 + 팝업에 묶인 매칭 전부 */
export type MatchEndpointMarkerGroup = {
  role: '출발' | '도착';
  lat: number;
  lng: number;
  /** 뱃지 세그먼트 색 — 묶음의 첫 매칭 기준 */
  segment: MatchSegmentLabel;
  /** 모바일 심부름 뱃지 좌측 강조 컬러 — 같은 글(originId)이면 출발·도착이 동일 색 */
  accentColor: string;
  matches: MonitorMatchArrow[];
};

const COORD_KEY_PRECISION = 1e6;

function coordKey(lat: number, lng: number): string {
  return `${Math.round(lat * COORD_KEY_PRECISION)}_${Math.round(lng * COORD_KEY_PRECISION)}`;
}

/** 출발/도착 팝업 복원·sessionStorage 키와 동일 규칙 */
export function matchEndpointCoordKey(lat: number, lng: number): string {
  return coordKey(lat, lng);
}

/** 매칭 글(또는 심부름 글) 단위 안정 색상 — 같은 ID에 항상 동일 색 */
const ERRAND_TITLE_PALETTE = [
  '#22d3ee',
  '#a855f7',
  '#f59e0b',
  '#34d399',
  '#fb7185',
  '#60a5fa',
  '#fbbf24',
  '#f472b6',
  '#4ade80',
  '#fde047',
];

function originKeyFromArrowId(id: string): string {
  if (!id) return '';
  if (id.startsWith('errand_')) return id.slice('errand_'.length);
  if (id.startsWith('match_')) {
    const rest = id.slice('match_'.length);
    return rest.split('_')[0] || rest;
  }
  return id;
}

export function colorForOriginKey(key: string): string {
  const k = String(key || '');
  if (!k) return ERRAND_TITLE_PALETTE[0];
  let h = 5381;
  for (let i = 0; i < k.length; i++) h = ((h << 5) + h + k.charCodeAt(i)) | 0;
  return ERRAND_TITLE_PALETTE[Math.abs(h) % ERRAND_TITLE_PALETTE.length];
}

/** 같은 출발지·같은 도착지 좌표끼리 묶어 지도 마커는 1개만 둠 */
export function buildMatchEndpointMarkerGroups(arrows: MonitorMatchArrow[]): MatchEndpointMarkerGroup[] {
  const dep = new Map<string, MonitorMatchArrow[]>();
  const arr = new Map<string, MonitorMatchArrow[]>();
  for (const a of arrows) {
    const dk = coordKey(a.from.lat, a.from.lng);
    const ak = coordKey(a.to.lat, a.to.lng);
    if (!dep.has(dk)) dep.set(dk, []);
    dep.get(dk)!.push(a);
    if (!arr.has(ak)) arr.set(ak, []);
    arr.get(ak)!.push(a);
  }
  const out: MatchEndpointMarkerGroup[] = [];
  for (const [, list] of dep) {
    if (!list.length) continue;
    const m0 = list[0];
    out.push({
      role: '출발',
      lat: m0.from.lat,
      lng: m0.from.lng,
      segment: m0.segment,
      accentColor: colorForOriginKey(originKeyFromArrowId(m0.id)),
      matches: list,
    });
  }
  for (const [, list] of arr) {
    if (!list.length) continue;
    const m0 = list[0];
    out.push({
      role: '도착',
      lat: m0.to.lat,
      lng: m0.to.lng,
      segment: m0.segment,
      accentColor: colorForOriginKey(originKeyFromArrowId(m0.id)),
      matches: list,
    });
  }
  return out;
}

/** 임의 좌표가 매칭(출발/도착) 좌표와 같은지 — 회원 핀 중복 제거에 사용 */
export function coordMatchesAnyEndpoint(lat: number, lng: number, arrows: MonitorMatchArrow[]): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  const key = coordKey(lat, lng);
  for (const a of arrows) {
    if (coordKey(a.from.lat, a.from.lng) === key) return true;
    if (coordKey(a.to.lat, a.to.lng) === key) return true;
  }
  return false;
}

const TRADE_HEX: Record<MonitorTradePin['kind'], string> = {
  부동산: '#ea580c',
  폐업제품: '#db2777',
};

import { MONITOR_SEGMENT_LINE, monitorMemberRelatedArrows } from '../../../services/monitoring/realtimeMonitoringPayload';
import { ERRAND_CATEGORY_CANONICAL } from '@ilkkun/errand-rules';
import {
  mapViewportMaxSpanKm,
  monitorBadgeScaleFromViewportSpanKm,
  MONITOR_GANGNAM_CENTER,
  MONITOR_DEFAULT_VIEW_MAX_SPAN_KM,
  boundsForCenterMaxSpanKm,
} from '../../../services/map/monitorMapView';
import {
  persistMatchEndpointPopup,
  readPersistedMatchEndpointPopup,
  clearPersistedMatchEndpointPopup,
  createMatchEndpointCloseDebounce,
} from '../../../services/monitoring/monitorMapPopupPersistence';
import {
  buildFutureBalloonMarkerHtml,
  futureBalloonMarkerDimensions,
  routeEndpointBalloonDimensions,
  routeEndpointBalloonOpts,
} from '@ilkkun/map-markers';

/** 실시간관제 지도 마커·뱃지 — 매칭 출발/도착 기준 scale */
const MON_BADGE_SIZE_MULT = 1.5;
/** 1치수 축소 (모바일 2치수=0.84 기준: 0.916²≈0.84) */
const MON_MARKER_SIZE_STEP = 0.916;
/** 부동산·상품판매 거래 핀 — 매칭 대비 축소 + 추가 3치수 (폰트·박스 scale 연동) */
const MON_TRADE_BADGE_SIZE_MULT =
  MON_BADGE_SIZE_MULT * 0.8 * 0.7 * 0.9 * MON_MARKER_SIZE_STEP ** 3;
function mpx(n: number): string {
  return `${Math.round(n * MON_BADGE_SIZE_MULT)}px`;
}

const SEGMENT_LINE: Record<MatchSegmentLabel, string> = MONITOR_SEGMENT_LINE;

/**
 * 모바일(SubPageView·DailyJobRegisterModal) 톤 유지:
 * - 거래 핀 보조 색: 출발지=cyan / 도착지=amber 링
 * - 출발/도착 팝업 헤더 색: 출발=cyan / 도착=amber
 * (회원 큰 뱃지는 제거 — 회원 위치는 항상 GPS 핀, 매칭은 출발/도착 뱃지로만 표현)
 */
const MOBILE_DEPARTURE_RING = '#22d3ee';
const MOBILE_ARRIVAL_RING = '#fbbf24';
const MOBILE_ARRIVAL_FILL = '#f59e0b';

export function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escBr(s: string): string {
  return esc(s).replace(/\n/g, '<br/>');
}

/** `기본:…` + 줄바꿈 `등록:…` 패턴이면 기본정보/등록 내용으로 분리 */
function registrantAsRows(detail?: string): { k: string; v: string }[] {
  const t = detail?.trim();
  if (!t) return [];
  const nl = /\n\s*등록\s*[:：]\s*/;
  if (/기본\s*[:：]/i.test(t) && nl.test(t)) {
    const [a, ...rest] = t.split(nl);
    const basic = a.replace(/^[\s\S]*?기본\s*[:：]\s*/i, '').trim();
    const reg = rest.join('\n').trim();
    const out: { k: string; v: string }[] = [];
    if (basic) out.push({ k: '기본정보', v: basic });
    if (reg) out.push({ k: '등록 내용', v: reg });
    return out;
  }
  return [{ k: '등록·비고', v: t }];
}

/** 출발/도착·매칭 뱃지 — 미래형 말풍선 × MON_BADGE_SIZE_MULT */
const _monitorBalloonSample = routeEndpointBalloonDimensions({
  kind: 'departure',
  scale: MON_BADGE_SIZE_MULT,
});
export const MONITOR_MATCH_BADGE_W = _monitorBalloonSample.w;
export const MONITOR_MATCH_BADGE_H = _monitorBalloonSample.h;

/** 부동산·상품판매 거래 핀 — 20% 축소된 말풍선 크기(앵커·iconSize 상한) */
const _tradeEstateSample = futureBalloonMarkerDimensions('부동산', '도착지', MON_TRADE_BADGE_SIZE_MULT, {
  subLabelFontTier: 'main',
  panelVariant: 'translucentWhite',
  endpointRoleInHeader: true,
});
const _tradeProductSample = futureBalloonMarkerDimensions('상품판매', '도착지', MON_TRADE_BADGE_SIZE_MULT, {
  subLabelFontTier: 'main',
  panelVariant: 'translucentWhite',
  endpointRoleInHeader: true,
});
export const MONITOR_TRADE_BADGE_W = Math.max(_tradeEstateSample.w, _tradeProductSample.w);
export const MONITOR_TRADE_BADGE_H = Math.max(_tradeEstateSample.h, _tradeProductSample.h);

/** 심부름 출발·도착 — 부동산 거래 핀과 동일 scale */
function matchEndpointBadgeScale(segment?: MatchSegmentLabel): number {
  return segment === ERRAND_CATEGORY_CANONICAL ? MON_TRADE_BADGE_SIZE_MULT : MON_BADGE_SIZE_MULT;
}

/** 매칭 출발·도착 마커 iconSize — 심부름은 부동산 핀과 동일 크기 */
export function matchEndpointMarkerDimensions(
  segment: MatchSegmentLabel,
  role: '출발' | '도착',
): { w: number; h: number } {
  const kind = role === '출발' ? 'departure' : 'destination';
  return routeEndpointBalloonDimensions({ kind, scale: matchEndpointBadgeScale(segment) });
}

function tradePinSubLabel(tp: MonitorTradePin): string | undefined {
  const isProduct = tp.kind === '폐업제품';
  if (isProduct && tp.endpointRole) {
    return tp.endpointRole === '출발' ? '출발지' : '도착지';
  }
  if (!isProduct) return '도착지';
  return undefined;
}

/** 거래 핀 1건당 실제 HTML 크기(앵커·Leaf iconSize) */
export function tradePinMarkerDimensions(tp: MonitorTradePin): { w: number; h: number } {
  const isProduct = tp.kind === '폐업제품';
  const main = isProduct ? '상품판매' : '부동산';
  const sub = tradePinSubLabel(tp);
  const d = futureBalloonMarkerDimensions(main, sub, MON_TRADE_BADGE_SIZE_MULT, {
    subLabelFontTier: sub ? 'main' : 'sub',
    panelVariant: sub === '출발지' || sub === '도착지' ? 'translucentWhite' : 'solid',
    endpointRoleInHeader: sub === '출발지' || sub === '도착지',
  });
  return { w: d.w, h: d.h };
}

/**
 * 모바일 GPS 오버레이 비율 유지 — 진행 건 없이 위치만 표시할 때 회원 핀
 * (개인: routeSky 시안 / 기업: auctionVivid 골드)
 */
/** 회원 GPS 핀 — 거래/출발·도착 말풍선보다 작게 (줌 scale 제외 기준 26px) */
export const MONITOR_MEMBER_GPS_BADGE_W = 26;
export const MONITOR_MEMBER_GPS_BADGE_H = 26;

/** 공통: 짧은 텍스트 뱃지 + 선택 보조 한 줄(출발지/도착지 등) */
function monitorMapBadgeShell(tailColor: string, ring: string, main: string, sub?: string): string {
  const pad = sub ? `${mpx(7)} ${mpx(12)} ${mpx(6)}` : `${mpx(8)} ${mpx(16)}`;
  const mainFs = sub ? mpx(15) : mpx(16);
  const subHtml = sub
    ? `<div style="font-size:${mpx(12)};font-weight:800;color:#fff;opacity:0.95;margin-top:${mpx(2)};letter-spacing:-0.02em;">${esc(sub)}</div>`
    : '';
  return `
<div style="width:${MONITOR_MATCH_BADGE_W}px;height:${MONITOR_MATCH_BADGE_H}px;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;pointer-events:auto;cursor:pointer;filter:drop-shadow(0 ${mpx(5)} ${mpx(12)} rgba(0,0,0,.42));">
  <div style="display:flex;flex-direction:column;align-items:center;">
  <div style="
    background:linear-gradient(180deg,${tailColor},${tailColor}dd);
    color:#fff;font-weight:800;font-size:${mainFs};letter-spacing:0.04em;
    padding:${pad};border-radius:${mpx(10)};border:${mpx(2)} solid ${ring};
    box-shadow:inset 0 ${mpx(1)} 0 rgba(255,255,255,.25);text-align:center;line-height:1.15;
  ">${esc(main)}</div>
  ${subHtml}
  <div style="width:${mpx(4)};height:${mpx(10)};background:${tailColor};border-radius:999px;margin-top:${mpx(1)};box-shadow:0 0 ${mpx(7)} rgba(0,0,0,.35);opacity:0.98;"></div>
  <div style="width:0;height:0;border-left:${mpx(10)} solid transparent;border-right:${mpx(10)} solid transparent;border-top:${mpx(13)} solid ${tailColor};margin-top:-${mpx(1)};filter:drop-shadow(0 ${mpx(1)} ${mpx(2)} rgba(0,0,0,.55)) drop-shadow(0 0 ${mpx(5)} rgba(255,255,255,.18));opacity:1;"></div>
  </div>
</div>`;
}

/**
 * 매칭 출발·도착 뱃지 — 모바일 심부름상세 `buildErrandRouteLabeledBadgeIcon`(accent)와 동일 형태:
 * 다크 슬레이트 박스 + 좌측 강조 컬러 라인 + 상단 작은 「출발지/도착지」 + 본문 「출발/도착」 + 하단 꼬리.
 * 같은 글(originId)의 출발·도착은 동일 accent 색.
 */
/** 매칭 출발·도착 — 모바일 미래형 말풍선 SSOT (심부름은 부동산 핀 scale) */
export function matchEndpointHtml(
  role: '출발' | '도착',
  accentColor: string,
  segment?: MatchSegmentLabel,
): string {
  const kind = role === '출발' ? 'departure' : 'destination';
  return buildFutureBalloonMarkerHtml({
    ...routeEndpointBalloonOpts(kind, {
      accent: String(accentColor || ERRAND_TITLE_PALETTE[0]),
    }),
    scale: matchEndpointBadgeScale(segment),
  });
}

/** 거래 핀 뱃지 — 부동산(오렌지) · 상품판매(로즈) 메뉴별 고정 색 */
export function tradePinBadgeHtml(tp: MonitorTradePin): string {
  const isProduct = tp.kind === '폐업제품';
  const main = isProduct ? '상품판매' : '부동산';
  const sub = tradePinSubLabel(tp);
  const isRouteEndpoint = sub === '출발지' || sub === '도착지';
  const routeKind = sub === '출발지' ? 'departure' : sub === '도착지' ? 'destination' : undefined;
  return buildFutureBalloonMarkerHtml({
    mainLabel: main,
    ...(sub ? { subLabel: sub } : {}),
    kind: isRouteEndpoint ? routeKind! : isProduct ? 'tradeProduct' : 'tradeEstate',
    scale: MON_TRADE_BADGE_SIZE_MULT,
    ...(isRouteEndpoint
      ? {
          panelVariant: 'translucentWhite' as const,
          subLabelFontTier: 'main' as const,
          endpointRoleInHeader: true,
        }
      : sub
        ? { subLabelFontTier: 'main' as const }
        : {}),
  });
}

/** 팝업·라벨용 거래 유형 문구 */
export function tradeMonitorContentLabel(kind: TradePinKind): string {
  if (kind === '폐업제품') return '상품판매';
  return kind;
}

/**
 * 네이버 InfoWindow pixelOffset (마커 앵커 기준): y 양수 → 아래로(뱃지에 가까워짐), 음수 → 위로.
 * disableAnchor + HTML 말꼬리 사용 시 과한 음수면 말풍선이 뱃지에서 멀어짐 → 0 근처~소량 양수로 붙임.
 */
/** 뱃지 바로 위(말꼬리·뱃지 미세 간격). 가리면 2~6 줄이고, 멀면 2~6 늘리기 — 뱃지 확대에 맞춤 */
export const MONITOR_NAVER_IW_OFFSET_Y = Math.round(26 * MON_BADGE_SIZE_MULT);
/** Leaflet(OSM): 네이버와 동일하게 한 치수씩 맞춤 */
export const MONITOR_LEAFLET_POPUP_OFFSET_CLOSE: [number, number] = [0, 2];

/** 하위 호환(동일 값) */
export const MONITOR_DEPARTURE_IW_OFFSET_NAVER_Y = MONITOR_NAVER_IW_OFFSET_Y;
export const MONITOR_DEPARTURE_POPUP_OFFSET_LEAFLET = MONITOR_LEAFLET_POPUP_OFFSET_CLOSE;
export const MONITOR_ARRIVAL_IW_OFFSET_NAVER_Y = MONITOR_NAVER_IW_OFFSET_Y;
export const MONITOR_ARRIVAL_POPUP_OFFSET_LEAFLET = MONITOR_LEAFLET_POPUP_OFFSET_CLOSE;

/** 출발·도착·거래 도착 뱃지와 동일 픽셀 — 진행 매칭 있을 때 회원 핀(개인/기업 큰 뱃지) */
export const MONITOR_MEMBER_BADGE_W = MONITOR_MATCH_BADGE_W;
export const MONITOR_MEMBER_BADGE_H = MONITOR_MATCH_BADGE_H;

/**
 * 마커 앵커·아이콘 크기 — 회원 위치는 항상 GPS 핀(36×1.5).
 * 진행 매칭은 별도 출발/도착 뱃지로 표현, 신규(Pending)는 GPS 핀 우측 상단 「신규」 도트.
 */
export function memberMarkerBadgeDimensions(
  _mp: Pick<MonitorMemberPin, 'registrationStatus'>,
  _hasActiveMatches: boolean,
): { w: number; h: number } {
  return { w: MONITOR_MEMBER_GPS_BADGE_W, h: MONITOR_MEMBER_GPS_BADGE_H };
}

/**
 * 구인·구직 지도 실시간 내 위치 마커와 동일 SVG(모바일 `buildGoldGpsSvgOverlay`).
 * 개인=시안(routeSky), 기업=골드(auctionVivid).
 */
function memberLocationGpsBadgeHtml(
  memberKindLabel: '개인회원' | '기업회원',
  online?: boolean,
): string {
  const isPerson = memberKindLabel === '개인회원';
  const tip = isPerson ? '개인 회원 · 실시간 내 위치' : '기업 회원 · 실시간 내 위치';
  const onlineDot =
    online === true
      ? '<div title="접속 중" style="position:absolute;top:-1px;right:-1px;width:8px;height:8px;border-radius:50%;background:#22c55e;border:1.5px solid rgba(0,0,0,.5);box-shadow:0 0 6px rgba(34,197,94,.85);z-index:2;"></div>'
      : '';
  const svg = isPerson
    ? `<svg xmlns="http://www.w3.org/2000/svg" width="${MONITOR_MEMBER_GPS_BADGE_W}" height="${MONITOR_MEMBER_GPS_BADGE_H}" viewBox="0 0 36 36" style="display:block;overflow:visible;" aria-hidden="true">
  <g transform="rotate(0 18 18)">
    <circle cx="18" cy="18" r="13" fill="rgba(34,211,238,0.45)" stroke="#ecfeff" stroke-width="2.5"/>
    <path d="M 18 5 L 25.5 23 L 18 18 L 10.5 23 Z" fill="#22d3ee" stroke="#0c4a6e" stroke-width="1.5" stroke-linejoin="round"/>
    <circle cx="18" cy="18" r="4.5" fill="#ffffff" stroke="#0891b2" stroke-width="2"/>
  </g>
</svg>`
    : `<svg xmlns="http://www.w3.org/2000/svg" width="${MONITOR_MEMBER_GPS_BADGE_W}" height="${MONITOR_MEMBER_GPS_BADGE_H}" viewBox="0 0 36 36" style="display:block;overflow:visible;" aria-hidden="true">
  <g transform="rotate(0 18 18)">
    <circle cx="18" cy="18" r="13" fill="rgba(250,204,21,0.5)" stroke="#fef08a" stroke-width="2.5"/>
    <path d="M 18 5 L 25.5 23 L 18 18 L 10.5 23 Z" fill="#facc15" stroke="#1c1917" stroke-width="1.5" stroke-linejoin="round"/>
    <circle cx="18" cy="18" r="4.5" fill="#ffffff" stroke="#ca8a04" stroke-width="2"/>
  </g>
</svg>`;
  return `<div data-ilk-badge-scale="fixed" title="${esc(tip)}" style="position:relative;width:${MONITOR_MEMBER_GPS_BADGE_W}px;height:${MONITOR_MEMBER_GPS_BADGE_H}px;box-sizing:border-box;pointer-events:auto;cursor:pointer;filter:drop-shadow(0 2px 4px rgba(0,0,0,.5));">${onlineDot}${svg}</div>`;
}

/**
 * 회원 위치 뱃지 — 모바일 `buildGoldGpsSvgOverlay`와 동일 GPS 핀.
 * 개인=시안(routeSky), 기업=골드(auctionVivid). Pending이면 우측 상단에 작은 「신규」 도트만 덧붙임.
 * 진행 매칭은 별도 출발/도착 뱃지로 표시하므로 회원 핀은 항상 GPS 한 가지로 통일.
 */
export function memberLocationHtml(
  _name: string,
  memberKindLabel: '개인회원' | '기업회원',
  registrationStatus?: MonitorMemberPin['registrationStatus'],
  opts?: { online?: boolean; hasActiveMatches?: boolean },
): string {
  const html = memberLocationGpsBadgeHtml(memberKindLabel, opts?.online === true);
  if (registrationStatus !== 'Pending') return html;
  const newBadge = '<div title="신규 가입 신청" style="position:absolute;top:-3px;right:-3px;padding:1px 3px;background:linear-gradient(180deg,#fbbf24,#d97706);color:#1a1206;font-size:7px;font-weight:900;border-radius:3px;border:1px solid #fcd34d;box-shadow:0 1px 4px rgba(0,0,0,0.45);letter-spacing:0.05em;z-index:3;line-height:1;">신규</div></div>';
  return html.replace(/<\/div>\s*$/, newBadge);
}

const POPUP_W = 'min(94vw, 360px)';
/** 기업 회원 + 다건 매칭: 매칭신청자 카드 가로 배치 */
const POPUP_ROW_W = 'min(96vw, 960px)';
/** 출발/도착 뱃지: 내용 너비에 맞춤 · 상한만 제한 */
const POPUP_MATCH_ENDPOINT_OUTER_W = 'max-content';
const POPUP_MATCH_ENDPOINT_OUTER_MAX = 'min(98vw, 1100px)';
const POPUP_FONT = "ui-monospace, 'SF Mono', 'Consolas', system-ui, sans-serif";

/** 전술 PC 대시보드 톤: 올리브 다크 + 네온 그린 */
const TACTICAL_PANEL =
  'background:linear-gradient(168deg,rgba(26,36,26,0.92) 0%,rgba(18,24,18,0.9) 48%,rgba(14,20,14,0.93) 100%);' +
  'backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);' +
  'border:1px solid rgba(168,255,90,0.42);' +
  'box-shadow:0 8px 28px rgba(0,0,0,0.35),0 0 24px rgba(80,200,70,0.08),inset 0 1px 0 rgba(168,255,90,0.12);';
const TACTICAL_LABEL = '#9fe870';
const TACTICAL_MUTED = 'rgba(180,230,140,0.72)';
const TACTICAL_VALUE = '#eaffdc';
const TACTICAL_DIV = 'rgba(168,255,90,0.14)';
const POPUP_RADIUS = 18;

/** 진행 상황 카드(가로 나열) — 너비 통일 */
export const MONITOR_PROGRESS_CARD_WIDTH = 224;

function progressCardInnerHtml(opts: {
  pillar: string;
  title: string;
  subtitle?: string;
  rows: { k: string; v: string }[];
}): string {
  const rowsH = opts.rows
    .map((r, i) => {
      const top =
        i === 0
          ? 'margin-top:8px;'
          : 'margin-top:8px;padding-top:8px;border-top:1px solid ' + TACTICAL_DIV;
      return `<div style="${top}">
        <div style="font-size:12px;font-weight:700;letter-spacing:0.05em;color:${TACTICAL_LABEL};">${esc(r.k)}</div>
        <div style="font-size:13px;font-weight:600;color:${TACTICAL_VALUE};line-height:1.45;margin-top:3px;">${esc(r.v)}</div>
      </div>`;
    })
    .join('');
  const sub = opts.subtitle
    ? `<div style="font-size:12px;font-weight:600;color:${TACTICAL_MUTED};margin-top:3px;line-height:1.35;">${esc(opts.subtitle)}</div>`
    : '';
  return `<div style="flex:0 0 auto;width:${MONITOR_PROGRESS_CARD_WIDTH}px;min-width:${MONITOR_PROGRESS_CARD_WIDTH}px;max-width:${MONITOR_PROGRESS_CARD_WIDTH}px;box-sizing:border-box;border-radius:12px;border:1px solid ${TACTICAL_DIV};background:rgba(0,0,0,0.22);overflow:hidden;">
    <div style="padding:10px 10px 10px;border-left:3px solid ${opts.pillar};">
      <div style="font-size:12px;font-weight:800;letter-spacing:0.08em;color:${TACTICAL_LABEL};">${esc(opts.title)}</div>
      ${sub}
      ${rowsH}
    </div>
  </div>`;
}

/** 값에 줄바꿈이 있으면 `<br/>`로 표시(등록 내용·매칭 사유) — 내 정보·신청자 동일 카드 틀 */
function progressCardInnerHtmlMultiline(opts: {
  pillar: string;
  title: string;
  subtitle?: string;
  /** 우상단 배지(예: 내 정보 / 신청) */
  tag?: string;
  rows: { k: string; v: string }[];
}): string {
  const rowsH = opts.rows
    .map((r, i) => {
      const top =
        i === 0
          ? 'margin-top:6px;'
          : 'margin-top:8px;padding-top:8px;border-top:1px solid ' + TACTICAL_DIV;
      const vHtml = escBr(r.v);
      return `<div style="${top}">
        <div style="font-size:22px;font-weight:700;letter-spacing:0.05em;color:${TACTICAL_LABEL};">${esc(r.k)}</div>
        <div style="font-size:22px;font-weight:600;color:${TACTICAL_VALUE};line-height:1.45;margin-top:3px;">${vHtml}</div>
      </div>`;
    })
    .join('');
  const sub = opts.subtitle
    ? `<div style="font-size:22px;font-weight:600;color:${TACTICAL_MUTED};margin-top:4px;line-height:1.35;">${esc(opts.subtitle)}</div>`
    : '';
  const tagHtml = opts.tag
    ? `<span style="flex-shrink:0;font-size:22px;font-weight:800;padding:3px 8px;border-radius:999px;border:1px solid ${TACTICAL_DIV};color:${TACTICAL_LABEL};letter-spacing:0.1em;text-transform:uppercase;background:rgba(0,0,0,0.35);">${esc(opts.tag)}</span>`
    : '';
  return `<div style="flex:0 0 auto;width:${MONITOR_PROGRESS_CARD_WIDTH}px;min-width:${MONITOR_PROGRESS_CARD_WIDTH}px;max-width:${MONITOR_PROGRESS_CARD_WIDTH}px;box-sizing:border-box;border-radius:12px;border:1px solid ${TACTICAL_DIV};background:linear-gradient(165deg,rgba(0,0,0,0.38) 0%,rgba(12,18,12,0.55) 100%);overflow:hidden;box-shadow:inset 0 1px 0 rgba(255,255,255,0.06);">
    <div style="padding:10px 10px 10px;border-left:3px solid ${opts.pillar};">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;">
        <div style="min-width:0;flex:1;">
          <div style="font-size:22px;font-weight:800;letter-spacing:0.1em;color:${TACTICAL_LABEL};">${esc(opts.title)}</div>
          ${sub}
        </div>
        ${tagHtml}
      </div>
      <div style="height:2px;margin:8px 0 4px;background:linear-gradient(90deg,${opts.pillar},transparent);opacity:0.8;border-radius:1px;"></div>
      ${rowsH}
    </div>
  </div>`;
}

/** 하단 말꼬리(뱃지 방향) + 둥근 카드 래퍼 — 네이버/Leaflet 공통 HTML */
function tacticalPopupWithTailRowSized(innerBodyHtml: string, widthCss: string): string {
  const tailGlow =
    'filter:drop-shadow(0 4px 8px rgba(0,0,0,0.45)) drop-shadow(0 0 14px rgba(120,220,90,0.22)) drop-shadow(0 0 1px rgba(168,255,90,0.5));';
  return `<div style="width:${widthCss};position:relative;box-sizing:border-box;padding-bottom:11px;font-family:${POPUP_FONT};display:flex;flex-direction:column;align-items:center;">
  <div style="width:100%;border-radius:${POPUP_RADIUS}px;overflow:hidden;${TACTICAL_PANEL}">
    ${innerBodyHtml}
  </div>
  <div style="position:absolute;left:50%;bottom:1px;transform:translateX(-50%);${tailGlow}pointer-events:none;">
    <div style="position:relative;width:30px;height:15px;">
      <div style="position:absolute;left:50%;bottom:0;transform:translateX(-50%);width:0;height:0;border-left:15px solid transparent;border-right:15px solid transparent;border-top:14px solid rgba(168,255,90,0.55);"></div>
      <div style="position:absolute;left:50%;bottom:1px;transform:translateX(-50%);width:0;height:0;border-left:12px solid transparent;border-right:12px solid transparent;border-top:12px solid rgba(30,42,28,0.98);"></div>
      <div style="position:absolute;left:50%;bottom:4px;transform:translateX(-50%);width:0;height:0;border-left:9px solid transparent;border-right:9px solid transparent;border-top:9px solid rgba(48,64,44,0.96);"></div>
      <div style="position:absolute;left:50%;bottom:7px;transform:translateX(-50%);width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:6px solid rgba(120,200,95,0.35);"></div>
    </div>
  </div>
</div>`;
}

function tacticalPopupWithTailRow(innerBodyHtml: string): string {
  return tacticalPopupWithTailRowSized(innerBodyHtml, POPUP_ROW_W);
}

/** 출발/도착 묶음 팝업 — 바깥 상자가 카드 수에 맞게 줄어듦 */
function tacticalPopupMatchEndpointShell(innerBodyHtml: string): string {
  const tailGlow =
    'filter:drop-shadow(0 4px 8px rgba(0,0,0,0.45)) drop-shadow(0 0 14px rgba(120,220,90,0.22)) drop-shadow(0 0 1px rgba(168,255,90,0.5));';
  return `<div style="display:inline-block;vertical-align:top;width:fit-content;max-width:${POPUP_MATCH_ENDPOINT_OUTER_MAX};position:relative;box-sizing:border-box;padding-bottom:11px;font-family:${POPUP_FONT};">
  <div style="border-radius:${POPUP_RADIUS}px;overflow:hidden;${TACTICAL_PANEL};width:fit-content;max-width:100%;">
    ${innerBodyHtml}
  </div>
  <div style="position:absolute;left:50%;bottom:1px;transform:translateX(-50%);${tailGlow}pointer-events:none;">
    <div style="position:relative;width:30px;height:15px;">
      <div style="position:absolute;left:50%;bottom:0;transform:translateX(-50%);width:0;height:0;border-left:15px solid transparent;border-right:15px solid transparent;border-top:14px solid rgba(168,255,90,0.55);"></div>
      <div style="position:absolute;left:50%;bottom:1px;transform:translateX(-50%);width:0;height:0;border-left:12px solid transparent;border-right:12px solid transparent;border-top:12px solid rgba(30,42,28,0.98);"></div>
      <div style="position:absolute;left:50%;bottom:4px;transform:translateX(-50%);width:0;height:0;border-left:9px solid transparent;border-right:9px solid transparent;border-top:9px solid rgba(48,64,44,0.96);"></div>
      <div style="position:absolute;left:50%;bottom:7px;transform:translateX(-50%);width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:6px solid rgba(120,200,95,0.35);"></div>
    </div>
  </div>
</div>`;
}

function tacticalPopupWithTail(innerBodyHtml: string): string {
  const tailGlow =
    'filter:drop-shadow(0 4px 8px rgba(0,0,0,0.45)) drop-shadow(0 0 14px rgba(120,220,90,0.22)) drop-shadow(0 0 1px rgba(168,255,90,0.5));';
  return `<div style="width:${POPUP_W};position:relative;box-sizing:border-box;padding-bottom:11px;font-family:${POPUP_FONT};display:flex;flex-direction:column;align-items:center;">
  <div style="width:100%;border-radius:${POPUP_RADIUS}px;overflow:hidden;${TACTICAL_PANEL}">
    ${innerBodyHtml}
  </div>
  <div style="position:absolute;left:50%;bottom:1px;transform:translateX(-50%);${tailGlow}pointer-events:none;">
    <div style="position:relative;width:30px;height:15px;">
      <div style="position:absolute;left:50%;bottom:0;transform:translateX(-50%);width:0;height:0;border-left:15px solid transparent;border-right:15px solid transparent;border-top:14px solid rgba(168,255,90,0.55);"></div>
      <div style="position:absolute;left:50%;bottom:1px;transform:translateX(-50%);width:0;height:0;border-left:12px solid transparent;border-right:12px solid transparent;border-top:12px solid rgba(30,42,28,0.98);"></div>
      <div style="position:absolute;left:50%;bottom:4px;transform:translateX(-50%);width:0;height:0;border-left:9px solid transparent;border-right:9px solid transparent;border-top:9px solid rgba(48,64,44,0.96);"></div>
      <div style="position:absolute;left:50%;bottom:7px;transform:translateX(-50%);width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:6px solid rgba(120,200,95,0.35);"></div>
    </div>
  </div>
</div>`;
}

export function memberRelatedMatches(mp: MonitorMemberPin, arrows: MonitorMatchArrow[]): MonitorMatchArrow[] {
  return monitorMemberRelatedArrows(mp, arrows);
}

/** 지도 뱃지: 진행 건(매칭 선) 유무 — 큰 뱃지 vs GPS 핀 구분 */
export function memberPinHasActiveMatches(mp: MonitorMemberPin, arrows: MonitorMatchArrow[]): boolean {
  return memberRelatedMatches(mp, arrows).length > 0;
}

function initiatedLabel(by: MonitorMatchArrow['initiatedBy']): string {
  return by === 'employer' ? '고용주 발의' : '구직자 발의';
}

/** 거래 팝업: 참여자 2명 이상이면 가로 스크롤 레이아웃(Leaflet maxWidth 등과 함께 사용) */
export function monitorTradePinUsesWidePopup(tp: MonitorTradePin): boolean {
  return (tp.progressParticipants?.length ?? 0) > 1;
}

/**
 * 매칭 출발/도착 클릭 — 같은 좌표로 모인 매칭 전부(`matches`)를 반영.
 * 왼쪽: 해당 지점 내 정보(등록자 요약 포함) · 오른쪽: 연결 건수만큼 224px 카드 가로
 */
export function monitorMatchEndpointPopupLine(role: '출발' | '도착', matches: MonitorMatchArrow[]): string {
  if (matches.length === 0) {
    return tacticalPopupWithTailRowSized(
      `<div style="padding:12px;color:${TACTICAL_VALUE};font-size:22px;">매칭 정보가 없습니다.</div>`,
      `${POPUP_MATCH_ENDPOINT_OUTER_W};max-width:${POPUP_MATCH_ENDPOINT_OUTER_MAX}`,
    );
  }
  const m0 = matches[0];
  const me = role === '출발' ? m0.from : m0.to;
  const meRegistrant =
    role === '도착' ? m0.toRegistrantDetail?.trim() : m0.fromRegistrantDetail?.trim();
  const locLabel = role === '출발' ? '출발지' : '도착지';
  const headBar =
    role === '출발'
      ? 'linear-gradient(90deg,rgba(30,44,32,1),rgba(34,211,238,0.45))'
      : 'linear-gradient(90deg,rgba(30,44,32,1),rgba(245,158,11,0.5))';
  const n = matches.length;
  const myPillar = role === '출발' ? MOBILE_DEPARTURE_RING : MOBILE_ARRIVAL_FILL;

  const myCard = progressCardInnerHtmlMultiline({
    pillar: myPillar,
    title: '내 정보',
    subtitle: `${locLabel} · 현재 지점`,
    tag: 'MY',
    rows: (() => {
      const base: { k: string; v: string }[] = [
        { k: '성명·상호', v: me.name },
        { k: '주소', v: me.address?.trim() || '등록된 주소가 없습니다.' },
      ];
      if (meRegistrant) base.push(...registrantAsRows(meRegistrant));
      base.push({ k: '연결', v: `매칭 ${n}건` });
      return base;
    })(),
  });

  const cards = matches
    .map((ar, i) => {
      const lineRgb = SEGMENT_LINE[ar.segment];
      const sub = `${ar.segment} · 연결 ${i + 1}/${n}`;
      const counterpartReg =
        role === '도착' ? ar.fromRegistrantDetail?.trim() : ar.toRegistrantDetail?.trim();

      if (role === '도착') {
        const rows: { k: string; v: string }[] = [
          { k: '발의', v: initiatedLabel(ar.initiatedBy) },
          { k: '매칭신청자', v: ar.from.name },
        ];
        rows.push(...registrantAsRows(counterpartReg));
        if (ar.matchReason?.trim()) rows.push({ k: '매칭 사유', v: ar.matchReason.trim() });
        rows.push(
          { k: '출발지', v: (ar.from.address ?? '').trim() || '—' },
          { k: '도착 상대', v: ar.to.name },
        );
        return progressCardInnerHtmlMultiline({
          pillar: lineRgb,
          title: '신청자',
          subtitle: sub,
          tag: 'APP',
          rows,
        });
      }
      const rows: { k: string; v: string }[] = [
        { k: '발의', v: initiatedLabel(ar.initiatedBy) },
        { k: '성명·상호', v: ar.to.name },
      ];
      rows.push(...registrantAsRows(counterpartReg));
      if (ar.matchReason?.trim()) rows.push({ k: '매칭 사유', v: ar.matchReason.trim() });
      rows.push(
        { k: '도착지', v: (ar.to.address ?? '').trim() || '—' },
        { k: '상대(출발)', v: ar.from.name },
      );
      return progressCardInnerHtmlMultiline({
        pillar: lineRgb,
        title: '신청자',
        subtitle: sub,
        tag: 'APP',
        rows,
      });
    })
    .join('');

  const inner = `<div style="height:3px;background:${headBar};"></div>
  <div style="display:flex;flex-direction:row;align-items:stretch;width:max-content;max-width:100%;box-sizing:border-box;">
    <div style="flex:0 0 auto;padding:10px 0 10px 10px;box-sizing:border-box;">${myCard}</div>
    <div style="flex:0 0 auto;display:flex;flex-direction:row;gap:8px;flex-wrap:nowrap;padding:10px 10px 10px 8px;box-sizing:border-box;-webkit-overflow-scrolling:touch;align-items:stretch;overflow-x:auto;border-left:1px solid ${TACTICAL_DIV};">
      ${cards}
    </div>
  </div>`;
  return tacticalPopupMatchEndpointShell(inner);
}

/** 기업 회원 + 진행 매칭: 왼쪽 기본정보 · 오른쪽으로 매칭신청자 카드 가로 스크롤 */
function monitorEnterpriseMemberRowPopup(
  mp: MonitorMemberPin,
  related: MonitorMatchArrow[],
  headBar: string,
  avatarBg: string,
  kindShort: string,
  statusLine: string,
): string {
  const presence =
    mp.isOnline === true
      ? '<span style="font-size:9px;font-weight:800;padding:2px 7px;border-radius:6px;background:rgba(34,197,94,0.2);color:#86efac;border:1px solid rgba(34,197,94,0.45);">접속 중</span>'
      : '';
  const phoneBlock = mp.phone?.trim()
    ? `<p style="margin:10px 0 0;font-size:9px;font-weight:800;letter-spacing:0.12em;color:${TACTICAL_LABEL};">연락처</p>
       <p style="margin:3px 0 0;font-size:12px;font-weight:600;color:${TACTICAL_VALUE};">${esc(mp.phone.trim())}</p>`
    : '';

  const cards = related
    .map((ar) => {
      const applicant = ar.to.name === mp.name ? ar.from : ar.to;
      const lineRgb = SEGMENT_LINE[ar.segment];
      const entAddr = ar.to.name === mp.name ? ar.to.address : ar.from.address;
      return progressCardInnerHtml({
        pillar: lineRgb,
        title: '매칭 신청자',
        subtitle: `${ar.segment} · ${initiatedLabel(ar.initiatedBy)}`,
        rows: [
          { k: '성명·상호', v: applicant.name },
          { k: '신청자 위치', v: (applicant.address ?? '').trim() || '—' },
          { k: '기업(도착) 주소', v: (entAddr ?? '').trim() || '—' },
        ],
      });
    })
    .join('');

  const inner = `<div style="height:3px;background:${headBar};"></div>
  <div style="display:flex;flex-direction:row;align-items:stretch;max-width:100%;">
    <div style="flex:0 0 min(260px,34vw);min-width:200px;padding:14px 12px 16px;border-right:1px solid ${TACTICAL_DIV};box-sizing:border-box;">
      <div style="display:flex;align-items:flex-start;gap:10px;">
        <span style="width:38px;height:38px;flex-shrink:0;border-radius:10px;background:${avatarBg};display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:800;color:#fff;border:1px solid rgba(168,255,90,0.35);">기</span>
        <div style="min-width:0;">
          <div style="font-size:13px;font-weight:800;color:${TACTICAL_LABEL};letter-spacing:0.02em;">${esc(mp.name)}</div>
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:4px;">
            <span style="font-size:10px;font-weight:600;color:${TACTICAL_MUTED};">${esc(kindShort)} · ${esc(statusLine)}</span>
            ${presence}
          </div>
        </div>
      </div>
      <p style="margin:12px 0 0;font-size:11px;line-height:1.5;font-weight:600;color:${TACTICAL_VALUE};">${esc(mp.address?.trim() || '—')}</p>
      ${phoneBlock}
      <p style="margin:12px 0 0;font-size:9px;font-weight:800;color:${TACTICAL_LABEL};">진행 매칭 ${related.length}건</p>
      <p style="margin:4px 0 0;font-size:10px;color:${TACTICAL_MUTED};line-height:1.4;">지도에는 기업 위치로 신청자별 연결선이 표시됩니다.</p>
    </div>
    <div style="flex:1;min-width:0;display:flex;flex-direction:row;gap:10px;overflow-x:auto;padding:12px 12px 14px 10px;box-sizing:border-box;-webkit-overflow-scrolling:touch;align-items:stretch;">
      ${cards}
    </div>
  </div>`;
  return tacticalPopupWithTailRow(inner);
}

/** 개인 회원 + 진행 매칭: 기업과 동일 레이아웃 · 카드 너비 통일 */
function monitorPersonMemberRowPopup(
  mp: MonitorMemberPin,
  related: MonitorMatchArrow[],
  headBar: string,
  avatarBg: string,
  kindShort: string,
  statusLine: string,
  liveHint: string,
): string {
  const presence =
    mp.isOnline === true
      ? '<span style="font-size:9px;font-weight:800;padding:2px 7px;border-radius:6px;background:rgba(34,197,94,0.2);color:#86efac;border:1px solid rgba(34,197,94,0.45);">접속 중</span>'
      : '';
  const phoneBlock = mp.phone?.trim()
    ? `<p style="margin:10px 0 0;font-size:9px;font-weight:800;letter-spacing:0.12em;color:${TACTICAL_LABEL};">연락처</p>
       <p style="margin:3px 0 0;font-size:12px;font-weight:600;color:${TACTICAL_VALUE};">${esc(mp.phone.trim())}</p>`
    : '';

  const cards = related
    .map((ar) => {
      const counterpart = mp.name === ar.from.name ? ar.to : ar.from;
      const lineRgb = SEGMENT_LINE[ar.segment];
      return progressCardInnerHtml({
        pillar: lineRgb,
        title: '진행 상황',
        subtitle: `${ar.segment} · ${initiatedLabel(ar.initiatedBy)}`,
        rows: [
          { k: '상대', v: counterpart.name },
          { k: '출발', v: (ar.from.address ?? '').trim() || '—' },
          { k: '도착', v: (ar.to.address ?? '').trim() || '—' },
        ],
      });
    })
    .join('');

  const inner = `<div style="height:3px;background:${headBar};"></div>
  <div style="display:flex;flex-direction:row;align-items:stretch;max-width:100%;">
    <div style="flex:0 0 min(260px,34vw);min-width:200px;padding:14px 12px 16px;border-right:1px solid ${TACTICAL_DIV};box-sizing:border-box;">
      <div style="display:flex;align-items:flex-start;gap:10px;">
        <span style="width:38px;height:38px;flex-shrink:0;border-radius:10px;background:${avatarBg};display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:800;color:#fff;border:1px solid rgba(168,255,90,0.35);">개</span>
        <div style="min-width:0;">
          <div style="font-size:13px;font-weight:800;color:${TACTICAL_LABEL};letter-spacing:0.02em;">${esc(mp.name)}</div>
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:4px;">
            <span style="font-size:10px;font-weight:600;color:${TACTICAL_MUTED};">${esc(kindShort)} · ${esc(statusLine)}${liveHint}</span>
            ${presence}
          </div>
        </div>
      </div>
      <p style="margin:12px 0 0;font-size:11px;line-height:1.5;font-weight:600;color:${TACTICAL_VALUE};">${esc(mp.address?.trim() || '—')}</p>
      ${phoneBlock}
      <p style="margin:12px 0 0;font-size:9px;font-weight:800;color:${TACTICAL_LABEL};">진행 매칭 ${related.length}건</p>
    </div>
    <div style="flex:1;min-width:0;display:flex;flex-direction:row;gap:10px;overflow-x:auto;padding:12px 12px 14px 10px;box-sizing:border-box;-webkit-overflow-scrolling:touch;align-items:stretch;">
      ${cards}
    </div>
  </div>`;
  return tacticalPopupWithTailRow(inner);
}

/** 회원: 진행 매칭이 있으면 상세, 없으면 안내 문구만 */
export function monitorMemberPopupLine(mp: MonitorMemberPin, arrows: MonitorMatchArrow[]): string {
  const related = memberRelatedMatches(mp, arrows);
  const kindShort = mp.memberKindLabel === '개인회원' ? '개인 회원' : '기업 회원';
  const statusLine =
    mp.registrationStatus === 'Pending'
      ? '신규 가입 신청 · 위치(주소/좌표) 기준'
      : mp.registrationStatus === 'Active'
        ? '승인 회원 · 위치 기준'
        : mp.registrationStatus === 'Hold'
          ? '보류/반려 이력'
          : '위치 기준';
  const headBar =
    mp.memberKindLabel === '개인회원'
      ? 'linear-gradient(90deg,rgba(30,44,32,1),rgba(34,197,210,0.45))'
      : 'linear-gradient(90deg,rgba(30,44,32,1),rgba(192,132,252,0.45))';
  const avatarBg =
    mp.memberKindLabel === '개인회원'
      ? 'linear-gradient(145deg,rgba(34,197,210,0.5),rgba(8,145,178,0.65))'
      : 'linear-gradient(145deg,rgba(192,132,252,0.5),rgba(124,58,237,0.65))';

  const liveHint = mp.isOnline === true ? ' · 접속 중(실시간)' : '';
  const phoneHint = mp.phone?.trim()
    ? `<p style="margin:8px 0 0;font-size:9px;font-weight:800;letter-spacing:0.14em;color:${TACTICAL_LABEL};">연락처</p>
       <p style="margin:0;font-size:12px;line-height:1.5;font-weight:600;color:${TACTICAL_VALUE};">${esc(mp.phone.trim())}</p>`
    : '';

  if (mp.memberKindLabel === '기업회원' && related.length > 0) {
    return monitorEnterpriseMemberRowPopup(mp, related, headBar, avatarBg, kindShort, statusLine);
  }

  if (mp.memberKindLabel === '개인회원' && related.length > 0) {
    return monitorPersonMemberRowPopup(mp, related, headBar, avatarBg, kindShort, statusLine, liveHint);
  }

  if (related.length === 0) {
    const innerEmpty = `<div style="height:3px;background:${headBar};"></div>
    <div style="padding:14px 16px 16px;color:${TACTICAL_VALUE};">
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px;">
        <span style="width:36px;height:36px;border-radius:10px;background:${avatarBg};display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:800;color:#fff;border:1px solid rgba(168,255,90,0.35);">${esc(kindShort.slice(0, 1))}</span>
        <div>
          <div style="font-size:13px;font-weight:800;color:${TACTICAL_LABEL};letter-spacing:0.02em;">${esc(mp.name)}</div>
          <div style="font-size:10px;font-weight:600;color:${TACTICAL_MUTED};margin-top:2px;">${esc(kindShort)} · ${esc(statusLine)}${liveHint}</div>
        </div>
      </div>
      <div style="border-radius:12px;padding:12px 14px;background:rgba(0,0,0,0.22);border:1px solid ${TACTICAL_DIV};">
        <p style="margin:0 0 6px;font-size:9px;font-weight:800;letter-spacing:0.14em;color:${TACTICAL_LABEL};">주소</p>
        <p style="margin:0;font-size:12px;line-height:1.5;font-weight:600;color:${TACTICAL_VALUE};">${esc(mp.address?.trim() || '—')}</p>
        ${phoneHint}
        <p style="margin:8px 0 0;font-size:9px;font-weight:800;letter-spacing:0.14em;color:${TACTICAL_LABEL};">매칭</p>
        <p style="margin:0;font-size:13px;line-height:1.5;font-weight:600;color:${TACTICAL_VALUE};">진행 중인 매칭·거래가 없습니다. 지도 핀은 구인 페이지와 같은 「실시간 내 위치」표시(개인·시안, 기업·골드)입니다.</p>
      <p style="margin:8px 0 0;font-size:12px;line-height:1.45;color:${TACTICAL_MUTED};">매칭이 생기면 큰 「개인」「기업」뱃지로 바뀌며 아래 카드에 진행 정보가 표시됩니다.</p>
      </div>
    </div>`;
    return tacticalPopupWithTail(innerEmpty);
  }

  return tacticalPopupWithTail(
    `<div style="padding:12px 12px;color:${TACTICAL_VALUE};font-size:14px;">진행 매칭 정보를 표시할 수 없습니다.</div>`,
  );
}

/** 거래 핀 클릭 — 진행 상황(유형·출발/도착 구분) · 참여자별 동일 너비 카드 가로 배치 */
export function monitorTradePinPopupLine(tp: MonitorTradePin): string {
  const fill = TRADE_HEX[tp.kind];
  const addr = tp.address.trim() || '등록된 주소가 없습니다.';
  const typeLabel = tradeMonitorContentLabel(tp.kind);
  const locHint =
    tp.kind === '폐업제품' && tp.endpointRole
      ? tp.endpointRole === '출발'
        ? '출발지'
        : '도착지'
      : '도착지';
  const baseSub = `${typeLabel} · ${locHint}`;
  const participants = (tp.progressParticipants ?? []).filter((p) => p.name?.trim());

  const cardForParticipant = (p: MonitorTradeProgressParticipant, idx: number, total: number) =>
    progressCardInnerHtml({
      pillar: fill,
      title: '진행 상황',
      subtitle: total > 1 ? `${baseSub} · 참여자 ${idx + 1}/${total}` : baseSub,
      rows: [
        { k: '참여자', v: p.name.trim() },
        ...(p.status?.trim() ? [{ k: '상태', v: p.status.trim() }] : []),
        { k: '제목', v: tp.title },
        { k: '주소', v: addr },
        { k: '동기화', v: '관제 데이터 기준 위치' },
      ],
    });

  let cardsHtml: string;
  if (participants.length > 0) {
    const total = participants.length;
    cardsHtml = participants.map((p, i) => cardForParticipant(p, i, total)).join('');
  } else {
    cardsHtml = progressCardInnerHtml({
      pillar: fill,
      title: '진행 상황',
      subtitle: baseSub,
      rows: [
        { k: '제목', v: tp.title },
        { k: '주소', v: addr },
        { k: '동기화', v: '관제 데이터 기준 위치' },
      ],
    });
  }

  const head = `<div style="height:3px;background:linear-gradient(90deg,${fill},transparent);"></div>`;
  const body = `<div style="display:flex;flex-direction:row;gap:10px;padding:12px 14px 14px;overflow-x:auto;-webkit-overflow-scrolling:touch;">${cardsHtml}</div>`;
  const multi = participants.length > 1;
  return multi ? tacticalPopupWithTailRow(head + body) : tacticalPopupWithTail(head + body);
}

async function resolveLeaflet(): Promise<typeof import('leaflet')> {
  const m = await import('leaflet');
  const L = (m as { default?: typeof import('leaflet') }).default ?? (m as unknown as typeof import('leaflet'));
  if (!L?.map || typeof (L as { latLng?: unknown }).latLng !== 'function') {
    throw new Error('Leaflet 모듈(default)을 불러오지 못했습니다.');
  }
  return L;
}

const LEAFLET_PREMIUM_POPUP_OPTS = {
  maxWidth: 340,
  className: 'monitor-map-premium-popup',
  autoPanPaddingTopLeft: [20, 20] as [number, number],
  autoPanPaddingBottomRight: [20, 20] as [number, number],
};

const LEAFLET_MEMBER_POPUP_OPTS_WIDE = {
  ...LEAFLET_PREMIUM_POPUP_OPTS,
  maxWidth: 980,
};

/** Leaflet `maxWidth`는 콘텐츠보다 작으면 줄바꿈 유발 — 넉넉히 두고 CSS로 실제 폭 제한 */
const LEAFLET_MATCH_ENDPOINT_POPUP_OPTS = {
  maxWidth: 10000,
  className: 'monitor-map-premium-popup monitor-map-match-endpoint-popup',
  autoPanPaddingTopLeft: [20, 20] as [number, number],
  autoPanPaddingBottomRight: [20, 20] as [number, number],
};

function leafletBindTogglePopup(map: import('leaflet').Map, markers: import('leaflet').Marker[]): void {
  markers.forEach((mk) => {
    mk.off('click');
    mk.on('click', () => {
      if (mk.isPopupOpen()) {
        mk.closePopup();
        return;
      }
      markers.forEach((o) => {
        if (o !== mk && o.isPopupOpen()) o.closePopup();
      });
      mk.openPopup();
    });
  });
}

function divIconForHtml(
  L: typeof import('leaflet'),
  html: string,
  w: number,
  h: number,
): import('leaflet').DivIcon {
  return L.divIcon({
    className: 'leaflet-div-icon osm-monitor-badge-wrap',
    html,
    iconSize: [w, h],
    iconAnchor: [w / 2, h],
  });
}

/** NCP 키 없거나 네이버 SDK 실패 시 — OSM + 출발/도착·상점위치 뱃지 */
export async function mountOpenStreetMap(
  container: HTMLDivElement,
  matchArrows: MonitorMatchArrow[],
  tradePins: MonitorTradePin[],
  memberPins: MonitorMemberPin[] = [],
): Promise<{
  map: import('leaflet').Map;
  /** localStorage 기준으로 출발/도착 팝업 재오픈(F5·데이터 갱신 후) */
  restoreMatchEndpointPopup: () => void;
}> {
  const L = await resolveLeaflet();
  await import('leaflet/dist/leaflet.css');

  const map = L.map(container, {
    zoomControl: true,
    closePopupOnClick: true,
  }).setView([MONITOR_GANGNAM_CENTER.lat, MONITOR_GANGNAM_CENTER.lng], 17);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: 19,
  }).addTo(map);

  const badgeMarkers: import('leaflet').Marker[] = [];
  const badgeScaleRoots: HTMLElement[] = [];

  tradePins.forEach((tp) => {
    const dim = tradePinMarkerDimensions(tp);
    const icon = divIconForHtml(L, tradePinBadgeHtml(tp), dim.w, dim.h);
    const tradeWide = monitorTradePinUsesWidePopup(tp);
    const mk = L.marker([tp.lat, tp.lng], { icon, zIndexOffset: 800 })
      .addTo(map)
      .bindPopup(monitorTradePinPopupLine(tp), {
        ...(tradeWide ? LEAFLET_MEMBER_POPUP_OPTS_WIDE : LEAFLET_PREMIUM_POPUP_OPTS),
        offset: MONITOR_LEAFLET_POPUP_OFFSET_CLOSE,
      });
    badgeMarkers.push(mk);
    const el = mk.getElement();
    if (el) {
      el.style.transformOrigin = 'bottom center';
      badgeScaleRoots.push(el);
    }
  });

  matchArrows.forEach((a) => {
    L.polyline(
      [
        [a.from.lat, a.from.lng],
        [a.to.lat, a.to.lng],
      ],
      { color: SEGMENT_LINE[a.segment], weight: 3, opacity: 0.88 },
    )
      .addTo(map)
      .bringToBack();
  });

  const endpointGroups = buildMatchEndpointMarkerGroups(matchArrows);
  const endpointCloseDeb = createMatchEndpointCloseDebounce(clearPersistedMatchEndpointPopup);
  map.on('click', () => {
    map.closePopup();
    endpointCloseDeb.schedule();
  });
  const endpointLeafletPairs: { g: MatchEndpointMarkerGroup; mk: import('leaflet').Marker }[] = [];
  endpointGroups.forEach((g, idx) => {
    const dim = matchEndpointMarkerDimensions(g.segment, g.role);
    const icon = divIconForHtml(
      L,
      matchEndpointHtml(g.role, g.accentColor, g.segment),
      dim.w,
      dim.h,
    );
    const mk = L.marker([g.lat, g.lng], { icon, zIndexOffset: 900 + idx })
      .addTo(map)
      .bindPopup(monitorMatchEndpointPopupLine(g.role, g.matches), {
        ...LEAFLET_MATCH_ENDPOINT_POPUP_OPTS,
        offset: MONITOR_LEAFLET_POPUP_OFFSET_CLOSE,
      });
    endpointLeafletPairs.push({ g, mk });
    mk.on('popupopen', () => {
      endpointCloseDeb.cancel();
      persistMatchEndpointPopup(g.role, matchEndpointCoordKey(g.lat, g.lng));
    });
    mk.on('popupclose', () => {
      endpointCloseDeb.schedule();
    });
    badgeMarkers.push(mk);
    const el = mk.getElement();
    if (el) {
      el.style.transformOrigin = 'bottom center';
      badgeScaleRoots.push(el);
    }
  });

  const restoreMatchEndpointPopup = (): void => {
    const st = readPersistedMatchEndpointPopup();
    if (!st) return;
    const hit = endpointLeafletPairs.find(
      (p) => p.g.role === st.role && matchEndpointCoordKey(p.g.lat, p.g.lng) === st.coordKey,
    );
    if (!hit) return;
    window.setTimeout(() => {
      try {
        hit.mk.openPopup();
      } catch {
        /* ignore */
      }
    }, 50);
  };

  memberPins.forEach((mp) => {
    /** 같은 좌표가 출발/도착 뱃지로 이미 표시되면 회원 GPS 핀은 생략(중복 제거) */
    if (coordMatchesAnyEndpoint(mp.lat, mp.lng, matchArrows)) return;
    const hasActive = memberPinHasActiveMatches(mp, matchArrows);
    const dim = memberMarkerBadgeDimensions(mp, hasActive);
    const icon = divIconForHtml(
      L,
      memberLocationHtml(mp.name, mp.memberKindLabel, mp.registrationStatus, {
        online: mp.isOnline,
        hasActiveMatches: hasActive,
      }),
      dim.w,
      dim.h,
    );
    const wide =
      (mp.memberKindLabel === '기업회원' || mp.memberKindLabel === '개인회원') &&
      memberRelatedMatches(mp, matchArrows).length > 0;
    const mk = L.marker([mp.lat, mp.lng], { icon, zIndexOffset: hasActive ? 900 : 800 })
      .addTo(map)
      .bindPopup(monitorMemberPopupLine(mp, matchArrows), {
        ...(wide ? LEAFLET_MEMBER_POPUP_OPTS_WIDE : LEAFLET_PREMIUM_POPUP_OPTS),
        offset: MONITOR_LEAFLET_POPUP_OFFSET_CLOSE,
      });
    badgeMarkers.push(mk);
    {
      const el = mk.getElement();
      if (el) {
        el.style.transformOrigin = 'bottom center';
        badgeScaleRoots.push(el);
      }
    }
  });

  const b300 = boundsForCenterMaxSpanKm(
    MONITOR_GANGNAM_CENTER.lat,
    MONITOR_GANGNAM_CENTER.lng,
    MONITOR_DEFAULT_VIEW_MAX_SPAN_KM,
  );
  const initB = L.latLngBounds(L.latLng(b300.sw.lat, b300.sw.lng), L.latLng(b300.ne.lat, b300.ne.lng));
  map.fitBounds(initB, { padding: [48, 48], maxZoom: 19 });

  // 마커는 생성 시 addTo(map)으로 이미 연결되었습니다.
  // 드래그/줌 중 매번 hasLayer/addTo를 다시 도는 동작이 마커가 많아질수록 큰 렉을 유발해 제거합니다.
  let lastScaleRatio = 0;
  let syncRafId = 0;
  const syncBadgeMarkers = () => {
    try {
      const span = mapViewportMaxSpanKm(map.getBounds());
      const s = monitorBadgeScaleFromViewportSpanKm(span);
      // 미세 차이는 무시해 layout/composite 재계산을 줄입니다.
      if (Math.abs(s - lastScaleRatio) < 0.01) return;
      lastScaleRatio = s;
      const css = `scale(${s})`;
      badgeScaleRoots.forEach((el) => {
        if (!el.isConnected) return;
        if (el.matches('[data-ilk-badge-scale="fixed"]') || el.querySelector('[data-ilk-badge-scale="fixed"]')) {
          return;
        }
        el.style.transform = css;
      });
    } catch {
      /* ignore */
    }
  };
  const scheduleSyncBadgeMarkers = () => {
    if (syncRafId) return;
    syncRafId = window.requestAnimationFrame(() => {
      syncRafId = 0;
      syncBadgeMarkers();
    });
  };
  // 줌 변경만 뱃지 scale에 영향을 주므로 zoomend 한 가지만 구독해 렉을 최소화합니다.
  map.on('zoomend', scheduleSyncBadgeMarkers);
  syncBadgeMarkers();

  leafletBindTogglePopup(map, badgeMarkers);

  map.whenReady(() => {
    window.setTimeout(() => restoreMatchEndpointPopup(), 80);
  });

  [100, 400, 800].forEach((delay) => {
    window.setTimeout(() => {
      try {
        map.invalidateSize();
      } catch {
        /* ignore */
      }
    }, delay);
  });

  return { map, restoreMatchEndpointPopup };
}
