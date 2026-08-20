/** 클라이언트·서버 공통 규칙과 동일 — 지오코딩용 주소 정규화 */

/**
 * `미아동42-74` → `미아동 42-74`, `테헤란로152` → `테헤란로 152`
 * 동·리·가·로·길에 번지가 붙어 있으면 Naver/Nominatim 이 다른 필지로 오탐하기 쉽습니다.
 */
export function spaceGluedKoreanLotNumbers(address: string): string {
  return String(address || '')
    .replace(/([가-힣0-9]+(?:동|리|가))(\d)/g, '$1 $2')
    .replace(/([가-힣0-9]+(?:로|길))(\d)/g, '$1 $2');
}

/** 주소 끝의 지번/건물번호 (예: 42-74, 197-1, 152) */
export function extractTrailingLotToken(address: string): string {
  const m = String(address || '')
    .trim()
    .match(/(\d+(?:\s*-\s*\d+)?)\s*$/);
  if (!m) return '';
  return m[1].replace(/\s+/g, '');
}

/**
 * 시·군·구 없이 `동+지번`만 있거나, 지번이 동명에 붙어 있으면
 * 저장된 lat/lng 를 그대로 믿지 말고 주소로 다시 지오코딩하는 편이 안전합니다.
 * (예: 미아동42-74 등록 → 미아동197-1 인근 좌표로 캐시된 경우)
 */
export function shouldPreferFreshGeocodeForAddress(address: string): boolean {
  const raw = String(address || '').trim();
  if (!raw || raw === '—' || raw === '-') return false;
  if (/[가-힣0-9]+(?:동|리|가|로|길)\d/.test(raw)) return true;

  const n = normalizeAddressForGeocode(raw);
  if (!n) return false;
  const hasAdmin =
    /(특별시|광역시|특별자치시|특별자치도|\b도\b|\b시\b|\b군\b|\b구\b)/.test(n) ||
    /(?:시|군|구)\s/.test(n);
  const isDongLot = /^[가-힣0-9]+(?:동|리|가)\s+\d/.test(n);
  return isDongLot && !hasAdmin;
}

export function normalizeAddressForGeocode(address: string): string {
  return spaceGluedKoreanLotNumbers(
    String(address || '')
      .replace(/\[\d{5}\]\s*/g, ' ')
      .replace(/\s*\(내\s*위치\)\s*/gi, ' ')
      .replace(/\s*\([^)]*\)\s*/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  )
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripNonGeocodableTokens(query: string): string {
  const parts = String(query || '')
    .split(/\s+/)
    .filter(Boolean)
    .filter((part) => {
      if (/^[\u3131-\u318E\u1100-\u11FF]+$/.test(part)) return false;
      if (/^[—–\-.\s_]+$/.test(part)) return false;
      if (part === '미입력' || part === '없음') return false;
      return true;
    });
  return parts.join(' ').trim();
}

export function buildGeocodeQueryCandidates(normalizedQuery: string): string[] {
  const query = stripNonGeocodableTokens(normalizeAddressForGeocode(normalizedQuery));
  if (!query) return [];
  const parts = query.split(/\s+/).filter(Boolean);
  const candidates = [query];
  if (parts.length > 4) candidates.push(parts.slice(0, 4).join(' '));
  if (parts.length > 3) candidates.push(parts.slice(0, 3).join(' '));
  if (parts.length > 2) candidates.push(parts.slice(0, 2).join(' '));
  return [...new Set(candidates.filter((c) => c.length >= 2))];
}

export function isGeocodableAddress(address: string): boolean {
  const q = stripNonGeocodableTokens(normalizeAddressForGeocode(address));
  if (q.length < 2) return false;
  if (/^[—–\-.\s_]+$/.test(q)) return false;
  if (q === '미입력' || q === '없음') return false;
  return true;
}

/** 지오코딩 결과 행에서 주소 문자열 묶음 */
export function geocodeItemAddressBlob(item: unknown): string {
  const it = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
  return [it.roadAddress, it.jibunAddress, it.address, it.name, it.englishAddress, it.land]
    .map((s) => String(s || ''))
    .join(' ');
}

/**
 * 여러 후보 중 요청 지번(예: 42-74)이 주소 문자열에 포함된 항목을 우선 선택.
 * 지번이 쿼리에 있으면 **일치 항목이 없을 때 -1** (잘못된 옆 필지로 폴백하지 않음).
 */
export function pickPreferredGeocodeItemIndex(
  items: unknown[],
  query: string,
  hasCoords: (item: unknown) => boolean,
): number {
  if (!Array.isArray(items) || !items.length) return -1;
  const lot = extractTrailingLotToken(query);
  const indices = items.map((it, i) => i).filter((i) => hasCoords(items[i]));
  if (!indices.length) return -1;
  if (!lot) return indices[0];

  const exact = indices.find((i) => geocodeItemAddressBlob(items[i]).includes(lot));
  if (exact != null) return exact;

  const main = lot.split('-')[0];
  if (main) {
    const re = new RegExp(`(?:^|[^0-9])${main}(?:-[0-9]+)?(?![0-9])`);
    const mainHit = indices.find((i) => re.test(geocodeItemAddressBlob(items[i])));
    if (mainHit != null) return mainHit;
  }
  return -1;
}

/** 시·군·구가 빠진 짧은 주소에 Daum sido/sigungu 를 붙입니다. */
export function ensureKoreanAdminPrefix(address: string, sido?: string, sigungu?: string): string {
  const a = spaceGluedKoreanLotNumbers(String(address || '').trim()).replace(/\s+/g, ' ').trim();
  const si = String(sido || '').trim();
  const gu = String(sigungu || '').trim();
  if (!a) return [si, gu].filter(Boolean).join(' ').trim();
  if (si && a.includes(si)) return a;
  if (gu) {
    const guCompact = gu.replace(/\s+/g, '');
    if (guCompact && a.replace(/\s+/g, '').includes(guCompact)) return a;
  }
  const prefix = [si, gu].filter(Boolean).join(' ').trim();
  if (!prefix) return a;
  if (a.startsWith(prefix)) return a;
  return `${prefix} ${a}`.replace(/\s+/g, ' ').trim();
}
