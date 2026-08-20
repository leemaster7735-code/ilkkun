/**
 * 부동산·점포임대 — 지도·지오코드용 전체 주소.
 * 목록 API는 `address` 를 제거하고 summary·recruitWork*·registrantSignupAddress 만 유지한다.
 */
function stripMyLocationSuffix(raw: string): string {
  return raw.replace(/\s*\(내\s*위치\)\s*/gi, ' ').replace(/\s+/g, ' ').trim();
}

/** 지도 핀 라벨·InfoWindow — 도로명+상세 등 전체 표시용 */
export function resolveStorePropertyListingMapAddress(
  row: Record<string, unknown> | null | undefined,
): string {
  if (!row) return '';

  const direct = stripMyLocationSuffix(String(row.address || '').trim());
  if (direct && direct !== '미입력') return direct;

  const workJoined = joinStorePropertyRecruitWorkAddress(row);
  if (workJoined) return workJoined;

  const signup = stripMyLocationSuffix(String(row.registrantSignupAddress || '').trim());
  if (signup) return signup;

  const summary = String(row.addressListSummary || '').trim();
  if (summary) return summary;

  for (const key of ['addr', 'location'] as const) {
    const v = String(row[key] || '').trim();
    if (v) return v;
  }
  return '';
}

function joinStorePropertyRecruitWorkAddress(row: Record<string, unknown>): string {
  const road = String(row.recruitWorkRoad || '').trim();
  const detail = String(row.recruitWorkDetail || '').trim();
  return [road, detail].filter(Boolean).join(' ').trim();
}

/** 지오코딩 API·SDK — 도로명만 우선(상세·호수는 geocode 실패를 유발) */
export function resolveStorePropertyListingGeocodeAddress(
  row: Record<string, unknown> | null | undefined,
): string {
  if (!row) return '';
  const road = String(row.recruitWorkRoad || '').trim();
  if (road) return road;

  const direct = stripMyLocationSuffix(String(row.address || '').trim());
  if (direct && direct !== '미입력') return direct;

  const signup = stripMyLocationSuffix(String(row.registrantSignupAddress || '').trim());
  if (signup) return signup;

  const summary = String(row.addressListSummary || '').trim();
  if (summary) return summary;

  return joinStorePropertyRecruitWorkAddress(row);
}

export function isStorePropertyListingRow(row: Record<string, unknown>): boolean {
  const cat = String(row.category || '');
  const page = String(row.page || row.matchSourcePage || '');
  return (
    cat === '부동산' ||
    cat === '매장 양도양수' ||
    cat === '점포임대' ||
    cat === '상점임대' ||
    cat === '상가임대' ||
    page.includes('승계') ||
    page.includes('임대')
  );
}
