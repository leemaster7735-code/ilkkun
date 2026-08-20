/**
 * 지도 마커 SSOT — 프리미엄 미래형 문자 말풍선.
 * (출발지·도착지·부동산·상품판매 · 모바일/PC 관리자 공통)
 *
 * 설계 원칙: colored drop-shadow/text-shadow 금지(지도 타일 위 색 번짐),
 * chip·라벨 영역 분리(겹침 방지), 꼬리는 SVG 1개.
 */

/** @typedef {'departure'|'destination'|'tradeEstate'|'tradeProduct'|'generic'} FutureBalloonKind */

/**
 * @param {FutureBalloonKind} kind
 * @param {string} [accentOverride]
 */
export function futureBalloonTheme(kind, accentOverride) {
  const base = {
    panel: 'linear-gradient(168deg,rgba(10,16,30,0.97) 0%,rgba(6,10,20,0.98) 55%,rgba(4,7,14,0.99) 100%)',
    panelInner: 'rgba(255,255,255,0.04)',
    shadow: '0 5px 14px rgba(0,0,0,0.42)',
    tailFill: '#0a1020',
  };
  if (accentOverride) {
    return {
      ...base,
      accent: accentOverride,
      rim: accentOverride,
      chip: kind === 'departure' ? 'DEP' : kind === 'destination' ? 'ARR' : 'LOC',
      chipColor: accentOverride,
      chipBg: 'rgba(255,255,255,0.06)',
      label: '#f8fafc',
      sub: 'rgba(203,213,225,0.78)',
      hairline: `${accentOverride}99`,
    };
  }
  if (kind === 'destination') {
    return {
      ...base,
      accent: '#fbbf24',
      rim: '#d97706',
      chip: 'ARR',
      chipColor: '#fcd34d',
      chipBg: 'rgba(251,191,36,0.12)',
      label: '#fffbeb',
      sub: 'rgba(253,230,138,0.82)',
      hairline: 'rgba(251,191,36,0.55)',
      tailFill: '#141008',
    };
  }
  if (kind === 'departure') {
    return {
      ...base,
      accent: '#22d3ee',
      rim: '#0891b2',
      chip: 'DEP',
      chipColor: '#67e8f9',
      chipBg: 'rgba(34,211,238,0.1)',
      label: '#ecfeff',
      sub: 'rgba(125,211,252,0.78)',
      hairline: 'rgba(34,211,238,0.5)',
      tailFill: '#081018',
    };
  }
  if (kind === 'tradeEstate') {
    return {
      ...base,
      panel:
        'linear-gradient(168deg,rgba(52,28,10,0.98) 0%,rgba(34,18,8,0.99) 48%,rgba(22,12,5,0.99) 100%)',
      panelInner: 'rgba(251,146,60,0.11)',
      accent: '#fb923c',
      rim: '#ea580c',
      chip: 'EST',
      chipColor: '#fed7aa',
      chipBg: 'rgba(234,88,12,0.22)',
      label: '#fff7ed',
      sub: 'rgba(254,215,170,0.88)',
      hairline: 'rgba(251,146,60,0.65)',
      tailFill: '#2a1608',
    };
  }
  if (kind === 'tradeProduct') {
    return {
      ...base,
      panel:
        'linear-gradient(168deg,rgba(46,10,38,0.98) 0%,rgba(30,8,26,0.99) 48%,rgba(18,5,16,0.99) 100%)',
      panelInner: 'rgba(232,121,249,0.12)',
      accent: '#e879f9',
      rim: '#c026d3',
      chip: 'SALE',
      chipColor: '#f5d0fe',
      chipBg: 'rgba(192,38,211,0.24)',
      label: '#fdf4ff',
      sub: 'rgba(245,208,254,0.88)',
      hairline: 'rgba(232,121,249,0.62)',
      tailFill: '#220818',
    };
  }
  return {
    ...base,
    accent: '#94a3b8',
    rim: '#64748b',
    chip: 'LOC',
    chipColor: '#cbd5e1',
    chipBg: 'rgba(148,163,184,0.1)',
    label: '#f1f5f9',
    sub: 'rgba(203,213,225,0.78)',
    hairline: 'rgba(148,163,184,0.45)',
  };
}

function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** @param {string} hex @param {number} alpha */
function hexToRgba(hex, alpha) {
  const h = String(hex || '').replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return `rgba(10,16,30,${alpha})`;
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

/**
 * 출발·도착 — 반투명 흰 패널 + 검정 라벨 + accent 테두리·꼬리 강조
 * @param {FutureBalloonKind} kind
 * @param {string} [accent]
 */
function futureBalloonTranslucentWhiteTheme(kind, accent) {
  const fallback =
    kind === 'departure' ? '#0e7490' : kind === 'destination' ? '#b45309' : '#475569';
  const rim = accent || fallback;
  return {
    panel: 'rgba(255,255,255,0.58)',
    panelInner: 'transparent',
    headerBar: rim,
    shadow: '0 3px 12px rgba(15,23,42,0.18)',
    tailFill: rim,
    accent: rim,
    rim,
    chip: kind === 'departure' ? 'DEP' : kind === 'destination' ? 'ARR' : 'LOC',
    chipColor: '#ffffff',
    chipBg: 'transparent',
    label: '#000000',
    sub: '#000000',
    hairline: 'transparent',
  };
}

/**
 * 출발·도착 — 지도 위 반투명 accent 패널 (레거시)
 * @param {ReturnType<typeof futureBalloonTheme>} t
 * @param {FutureBalloonKind} kind
 * @param {string} [accent]
 */
function futureBalloonTranslucentTheme(t, kind, accent) {
  const fallback =
    kind === 'departure' ? '#0891b2' : kind === 'destination' ? '#d97706' : '#64748b';
  const a = accent || t.accent || fallback;
  return {
    ...t,
    panel: `linear-gradient(168deg, rgba(10,16,28,0.28) 0%, ${hexToRgba(a, 0.2)} 48%, rgba(8,12,22,0.34) 100%)`,
    panelInner: 'rgba(255,255,255,0.04)',
    rim: hexToRgba(a, 0.82),
    accent: a,
    label: '#ffffff',
    sub: '#ffffff',
    chipColor: '#ffffff',
    chipBg: hexToRgba(a, 0.26),
    hairline: hexToRgba(a, 0.45),
    tailFill: hexToRgba(a, 0.58),
    shadow: '0 3px 10px rgba(0,0,0,0.28)',
  };
}

/**
 * @param {string} mainLabel
 * @param {string} [subLabel]
 * @param {number} [scale]
 * @param {{ subLabelFontTier?: 'main'|'sub'; panelVariant?: 'solid'|'translucent'|'translucentWhite'; endpointRoleInHeader?: boolean }} [opts]
 */
export function futureBalloonMarkerDimensions(mainLabel, subLabel, scale = 1, opts = {}) {
  const subLabelFontTier = opts.subLabelFontTier || 'sub';
  const panelVariant = opts.panelVariant || 'solid';
  const endpointRoleInHeader = Boolean(opts.endpointRoleInHeader && subLabel);
  const mainLen = Math.max(2, String(mainLabel || '').replace(/\s/g, '').length);
  const subLen = subLabel ? Math.max(2, String(subLabel).replace(/\s/g, '').length) : 0;
  const charW = Math.max(mainLen, subLen);
  const baseW = endpointRoleInHeader
    ? Math.max(88, Math.min(124, charW * 14 + 52))
    : Math.max(72, Math.min(108, charW * 12 + 42));
  /** endpointRoleInHeader — 상·하 50% 분할(헤더=역할, 본문=카테고리) */
  const roleHalfH = 38;
  const headerH = endpointRoleInHeader ? roleHalfH : 16;
  /** endpointRoleInHeader — 역할(sub)은 accent 헤더, 카테고리(main)만 본문 */
  const bodyH = subLabel
    ? endpointRoleInHeader
      ? roleHalfH
      : panelVariant === 'translucentWhite'
        ? 56
        : subLabelFontTier === 'main'
          ? 50
          : 34
    : 28;
  const tailH = 10;
  const bubbleH = headerH + bodyH;
  const w = Math.round(baseW * scale);
  const h = Math.round((bubbleH + tailH) * scale);
  return {
    w,
    h,
    bubbleH: Math.round(bubbleH * scale),
    tailH: Math.round(tailH * scale),
    anchorX: w / 2,
    anchorY: h,
  };
}

/**
 * @param {{
 *   subLabel?: string;
 *   mainLabel: string;
 *   kind?: FutureBalloonKind;
 *   accent?: string;
 *   chip?: string;
 *   scale?: number;
 *   fontScale?: number;
 *   subLabelFontTier?: 'main'|'sub';
 *   panelVariant?: 'solid'|'translucent'|'translucentWhite';
 *   endpointRoleInHeader?: boolean;
 *   pointerEvents?: 'auto'|'none';
 *   title?: string;
 * }} opts
 */
export function buildFutureBalloonMarkerHtml(opts) {
  const {
    subLabel = '',
    mainLabel,
    kind = 'generic',
    accent,
    chip,
    scale = 1,
    fontScale,
    subLabelFontTier = 'sub',
    panelVariant = 'solid',
    endpointRoleInHeader = false,
    pointerEvents = 'auto',
    title,
  } = opts;
  const textScale = fontScale ?? scale;
  let t = futureBalloonTheme(kind, accent);
  if (panelVariant === 'translucentWhite') {
    t = futureBalloonTranslucentWhiteTheme(kind, accent);
  } else if (panelVariant === 'translucent') {
    t = futureBalloonTranslucentTheme(t, kind, accent);
  }
  const roleInHeader = Boolean(endpointRoleInHeader && subLabel);
  const dim = futureBalloonMarkerDimensions(mainLabel, subLabel, scale, {
    subLabelFontTier,
    panelVariant,
    endpointRoleInHeader: roleInHeader,
  });
  const chipText = chip || t.chip;
  const isRouteWhite = panelVariant === 'translucentWhite';
  const subBase = isRouteWhite ? 16 : subLabelFontTier === 'main' ? 12.5 : 8.5;
  const mainFs = Math.round((isRouteWhite ? 16 : subLabel ? 12.5 : 13.5) * textScale);
  const subFs = Math.round(subBase * textScale);
  const chipFs = Math.round(6.5 * textScale);
  const padX = Math.round(11 * scale);
  const radius = Math.round(11 * scale);
  const tailW = Math.round(13 * scale);
  const tailH = dim.tailH;
  const headerH = Math.round((roleInHeader ? 38 : 16) * scale);
  const bodyPadBottom = Math.round((roleInHeader ? 8 : subLabelFontTier === 'main' ? 9 : 7) * scale);
  const titleAttr = title ? ` title="${esc(title)}"` : subLabel ? ` title="${esc(subLabel)}"` : '';

  const subColor =
    panelVariant === 'translucentWhite' || panelVariant === 'translucent'
      ? t.label
      : subLabelFontTier === 'main'
        ? t.label
        : t.sub;
  const subWeight = subLabelFontTier === 'main' ? 800 : 700;

  const subBlock =
    subLabel && !roleInHeader
      ? `<div style="font-size:${subFs}px;font-weight:${subWeight};letter-spacing:0.06em;color:${subColor};line-height:1.2;margin-bottom:${Math.round(3 * scale)}px;">${esc(subLabel)}</div>`
      : '';

  const headerRoleFs = Math.round((roleInHeader && isRouteWhite ? 22 : isRouteWhite ? 14 : 12.5) * textScale);
  const headerRoleBlock = roleInHeader
    ? `<span style="font-size:${headerRoleFs}px;font-weight:800;letter-spacing:0.03em;color:#ffffff;line-height:1.1;word-break:keep-all;text-align:center;">${esc(subLabel)}</span>`
    : `<span style="display:inline-flex;align-items:center;justify-content:center;min-width:${Math.round(22 * scale)}px;padding:${Math.round(2 * scale)}px ${Math.round(6 * scale)}px;border-radius:${Math.round(4 * scale)}px;font:${800} ${chipFs}px/1 ui-monospace,monospace;letter-spacing:0.14em;color:${t.chipColor};background:${t.chipBg};flex-shrink:0;">${esc(chipText)}</span>`;

  const cx = dim.w / 2;
  const tailStrong = isRouteWhite;
  const tailSvg = tailStrong
    ? `<svg xmlns="http://www.w3.org/2000/svg" width="${dim.w}" height="${tailH + 2}" viewBox="0 0 ${dim.w} ${tailH + 2}" aria-hidden="true" style="display:block;flex-shrink:0;margin-top:-1px;filter:drop-shadow(0 2px 3px rgba(15,23,42,0.28));">
  <path d="M ${cx - tailW / 2} 0 L ${cx + tailW / 2} 0 L ${cx} ${tailH + 1.5} Z" fill="${t.rim}"/>
</svg>`
    : `<svg xmlns="http://www.w3.org/2000/svg" width="${dim.w}" height="${tailH + 1}" viewBox="0 0 ${dim.w} ${tailH + 1}" aria-hidden="true" style="display:block;flex-shrink:0;margin-top:-1px;">
  <path d="M ${cx - tailW / 2} 0 L ${cx + tailW / 2} 0 L ${cx} ${tailH + 0.5} Z" fill="${t.rim}"/>
  <path d="M ${cx - tailW / 2 + 1.2} 0.8 L ${cx + tailW / 2 - 1.2} 0.8 L ${cx} ${tailH - 0.5} Z" fill="${t.tailFill}"/>
</svg>`;

  const panelGlass = isRouteWhite || panelVariant === 'translucent'
    ? 'backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);'
    : '';
  const panelOverflow = isRouteWhite || panelVariant === 'translucent' ? 'visible' : 'hidden';
  const panelBorderW = isRouteWhite ? 2.5 : 1;
  const headerBarBg = isRouteWhite ? t.headerBar || t.rim : 'transparent';
  const headerDivider = isRouteWhite ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.06)';
  const headerRadius = isRouteWhite
    ? `border-radius:${radius}px ${radius}px 0 0;`
    : '';
  const panelInnerBlock =
    t.panelInner && t.panelInner !== 'transparent'
      ? `<div style="position:absolute;inset:0;border-radius:inherit;pointer-events:none;background:${t.panelInner};"></div>`
      : '';
  const topHairline =
    t.hairline && t.hairline !== 'transparent'
      ? `<div style="position:absolute;top:0;left:${padX}px;right:${padX}px;height:1px;background:linear-gradient(90deg,transparent,${t.hairline},transparent);pointer-events:none;"></div>`
      : '';
  const bottomHairline =
    t.hairline && t.hairline !== 'transparent'
      ? `<div style="position:absolute;bottom:0;left:${padX}px;right:${padX}px;height:1px;background:linear-gradient(90deg,transparent,${t.hairline}44,transparent);pointer-events:none;"></div>`
      : '';
  const rootExtra =
    panelVariant !== 'solid'
      ? `data-ilk-panel-variant="${panelVariant}"`
      : 'data-ilk-panel-variant="solid"';

  return `<div ${rootExtra}${titleAttr} style="width:${dim.w}px;height:${dim.h}px;box-sizing:border-box;display:flex;flex-direction:column;align-items:stretch;justify-content:flex-end;pointer-events:${pointerEvents};cursor:${pointerEvents === 'auto' ? 'pointer' : 'default'};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','Malgun Gothic',sans-serif;filter:drop-shadow(0 ${Math.round(4 * scale)}px ${Math.round(10 * scale)}px rgba(0,0,0,0.32));-webkit-font-smoothing:antialiased;">
  <div style="position:relative;box-sizing:border-box;width:100%;border-radius:${radius}px ${radius}px ${Math.round(radius - 1)}px ${Math.round(radius - 1)}px;background:${t.panel};border:${panelBorderW}px solid ${t.rim};box-shadow:${t.shadow};overflow:${panelOverflow};${panelGlass}">
    ${panelInnerBlock}
    ${topHairline}
    <div style="position:relative;z-index:1;display:flex;align-items:center;justify-content:center;height:${headerH}px;padding:0 ${padX}px;box-sizing:border-box;background:${headerBarBg};${headerRadius}border-bottom:1px solid ${headerDivider};">
      ${headerRoleBlock}
    </div>
    <div style="position:relative;z-index:1;padding:${Math.round(roleInHeader ? 7 : 6) * scale}px ${padX}px ${bodyPadBottom}px;text-align:center;box-sizing:border-box;">
      ${subBlock}
      <div style="font-size:${mainFs}px;font-weight:800;letter-spacing:0.04em;color:${t.label};line-height:1.25;word-break:keep-all;">${esc(mainLabel)}</div>
    </div>
    ${bottomHairline}
  </div>
  ${tailSvg}
</div>`;
}

/**
 * @param {Parameters<typeof buildFutureBalloonMarkerHtml>[0]} opts
 */
export function createFutureBalloonMarkerElement(opts) {
  const wrap = document.createElement('div');
  wrap.innerHTML = buildFutureBalloonMarkerHtml(opts);
  return /** @type {HTMLElement} */ (wrap.firstElementChild);
}

/** InfoWindow용 — 말풍선 패널(주소 본문) */
export function buildFutureBalloonInfoHtml(badgeLabel, bodyText, kind = 'generic') {
  const t = futureBalloonTheme(kind);
  const b = esc(badgeLabel);
  const body = esc(bodyText);
  return `<div style="min-width:220px;max-width:300px;padding:0;border-radius:12px;overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','Malgun Gothic',sans-serif;background:${t.panel};border:1px solid ${t.rim};box-shadow:${t.shadow};">
  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 12px 8px;border-bottom:1px solid rgba(255,255,255,0.07);">
    <span style="font:800 7px/1 ui-monospace,monospace;letter-spacing:0.14em;color:${t.chipColor};padding:2px 5px;border-radius:4px;background:${t.chipBg};border:1px solid ${t.rim}55;">${esc(t.chip)}</span>
    <span style="font-size:11px;font-weight:800;letter-spacing:0.06em;color:${t.label};">${b}</span>
  </div>
  <div style="padding:11px 13px 13px;font-size:12px;line-height:1.55;font-weight:600;color:${t.label};word-break:keep-all;">${body}</div>
</div>`;
}

/** 모바일 출발/도착 핀 — 기본 대비 2단계 축소(scale 1 → 0.84) */
export const ROUTE_ENDPOINT_MOBILE_SCALE = 0.84;

/** InfoWindow — 출발/도착 마커(translucentWhite)와 동일 색상 */
export function buildRouteEndpointInfoHtml(badgeLabel, bodyText, kind = 'generic', accent) {
  const routeKind =
    kind === 'departure' || kind === 'destination'
      ? kind
      : /출발/.test(String(badgeLabel || ''))
        ? 'departure'
        : /도착/.test(String(badgeLabel || ''))
          ? 'destination'
          : 'departure';
  const t = futureBalloonTranslucentWhiteTheme(routeKind, accent);
  const b = esc(badgeLabel);
  const body = esc(bodyText);
  return `<div style="min-width:188px;max-width:272px;padding:0;border-radius:11px;overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','Malgun Gothic',sans-serif;background:${t.panel};border:2.5px solid ${t.rim};box-shadow:${t.shadow};backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);">
  <div style="display:flex;align-items:center;justify-content:center;gap:7px;padding:7px 10px;background:${t.headerBar};border-bottom:1px solid rgba(255,255,255,0.22);">
    <span style="font:800 7px/1 ui-monospace,monospace;letter-spacing:0.14em;color:${t.chipColor};">${esc(t.chip)}</span>
    <span style="font-size:12px;font-weight:800;letter-spacing:0.04em;color:${t.chipColor};">${b}</span>
  </div>
  <div style="padding:10px 12px 12px;font-size:12px;line-height:1.5;font-weight:600;color:${t.label};word-break:keep-all;">${body}</div>
</div>`;
}

/** 출발/도착 지도 핀 — 모바일·관리자 공통 (반투명 흰 배경 + accent 테두리·상단바) */
export function routeEndpointBalloonOpts(kind, extra = {}) {
  const label = kind === 'departure' ? '출발지' : '도착지';
  const scale = extra.scale ?? ROUTE_ENDPOINT_MOBILE_SCALE;
  return {
    mainLabel: label,
    kind,
    panelVariant: 'translucentWhite',
    ...extra,
    scale,
  };
}

/** @param {Parameters<typeof routeEndpointBalloonOpts>[1]} [extra] */
export function routeEndpointBalloonDimensions(extra = {}) {
  const kind = extra.kind === 'destination' ? 'destination' : 'departure';
  const o = routeEndpointBalloonOpts(kind, extra);
  return futureBalloonMarkerDimensions(o.mainLabel, undefined, o.scale, {
    panelVariant: 'translucentWhite',
  });
}

/** 출발/도착 kind 추론 */
export function futureBalloonKindFromLabels(subLabel, mainLabel) {
  const s = `${subLabel || ''}${mainLabel || ''}`;
  if (/출발/.test(s)) return 'departure';
  if (/도착/.test(s)) return 'destination';
  return 'generic';
}
