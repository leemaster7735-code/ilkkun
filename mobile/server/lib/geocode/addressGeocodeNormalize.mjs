/**
 * 모바일 `services/map/geocodeNormalize.ts` 와 동일 규칙.
 */

/** `미아동42-74` → `미아동 42-74` */
export function spaceGluedKoreanLotNumbers(address) {
  return String(address || '')
    .replace(/([가-힣0-9]+(?:동|리|가))(\d)/g, '$1 $2')
    .replace(/([가-힣0-9]+(?:로|길))(\d)/g, '$1 $2');
}

export function extractTrailingLotToken(address) {
  const m = String(address || '')
    .trim()
    .match(/(\d+(?:\s*-\s*\d+)?)\s*$/);
  if (!m) return '';
  return m[1].replace(/\s+/g, '');
}

export function shouldPreferFreshGeocodeForAddress(address) {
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

export function normalizeAddressForGeocode(address) {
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

function stripNonGeocodableTokens(query) {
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

export function buildGeocodeQueryCandidates(normalizedQuery) {
  const query = stripNonGeocodableTokens(normalizeAddressForGeocode(normalizedQuery));
  if (!query) return [];
  const parts = query.split(/\s+/).filter(Boolean);
  /** @type {string[]} */
  const candidates = [query];
  if (parts.length > 4) candidates.push(parts.slice(0, 4).join(' '));
  if (parts.length > 3) candidates.push(parts.slice(0, 3).join(' '));
  if (parts.length > 2) candidates.push(parts.slice(0, 2).join(' '));
  return [...new Set(candidates.filter((c) => c.length >= 2))];
}

export function buildAddressCacheKey(query) {
  // v2: 짧은 지번 오탐 캐시(미아동42-74→옆필지) 무효화
  return `v2:${normalizeAddressForGeocode(query).toLowerCase()}`;
}

export function isGeocodableAddressNormalized(address) {
  const q = stripNonGeocodableTokens(normalizeAddressForGeocode(address));
  if (q.length < 2) return false;
  if (/^[—–\-.\s_]+$/.test(q)) return false;
  if (q === '미입력' || q === '없음') return false;
  return true;
}

export function geocodeItemAddressBlob(item) {
  const it = item && typeof item === 'object' ? item : {};
  return [it.roadAddress, it.jibunAddress, it.address, it.name, it.englishAddress, it.land]
    .map((s) => String(s || ''))
    .join(' ');
}

export function pickPreferredGeocodeItemIndex(items, query, hasCoords) {
  if (!Array.isArray(items) || !items.length) return -1;
  const lot = extractTrailingLotToken(query);
  const indices = items.map((_, i) => i).filter((i) => hasCoords(items[i]));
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

export function ensureKoreanAdminPrefix(address, sido, sigungu) {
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
