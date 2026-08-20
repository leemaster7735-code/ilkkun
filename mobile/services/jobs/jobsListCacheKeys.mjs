export function normalizeJobsListWantType(typeQuery) {
  const t = String(typeQuery ?? '').trim();
  if (t === 'seeker') return 'seeker';
  if (t === 'posting') return 'posting';
  return '_full';
}

export function resolveJobsListCacheScopeFromWantType(wantType) {
  if (wantType === 'seeker') return { menuKey: 'search', wantType: 'seeker' };
  if (wantType === '_full') return { menuKey: 'match', wantType: '_full' };
  return { menuKey: 'recruit', wantType: 'posting' };
}

/**
 * 5대 메뉴 전용 경로 — Redis sig/body 키 스코프.
 * @param {'guin'|'auction'|'errand'|'match'|'alba'|'storeTransfer'|'lease'|undefined} menuSegment
 * @param {string} [routeWantType] posting | seeker | ''
 */
export function resolveJobsListCacheScopeFromRoute(menuSegment, routeWantType = '') {
  const wt = String(routeWantType || '').trim();
  if (menuSegment === 'match') return { menuKey: 'match', wantType: '_full' };
  if (menuSegment === 'auction') return { menuKey: 'auction', wantType: 'posting' };
  if (menuSegment === 'storeTransfer') return { menuKey: 'store', wantType: 'posting' };
    if (menuSegment === 'alba') return { menuKey: 'alba', wantType: '_full' };
  if (menuSegment === 'daily') return { menuKey: 'daily', wantType: '_full' };
  if (menuSegment === 'gujik') return { menuKey: 'gujik', wantType: 'seeker' };
  if (menuSegment === 'errand') return { menuKey: 'errand', wantType: 'posting' };
  if (menuSegment === 'guin') {
    if (wt === 'seeker') return { menuKey: 'guin', wantType: 'seeker' };
    return { menuKey: 'guin', wantType: 'posting' };
  }
  return resolveJobsListCacheScopeFromWantType(normalizeJobsListWantType(wt || undefined));
}

export function jobsListSigRedisKey(menuKey, wantType) {
  return `jobs:list:sig:${menuKey}:${wantType}`;
}

export function jobsListBodyRedisKey(menuKey, wantType) {
  return `jobs:list:body:${menuKey}:${wantType}`;
}
