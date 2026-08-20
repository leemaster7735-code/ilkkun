/** HTTP `?type=` → Redis wantType (빈 값·누락 → `_full`, trailing colon 금지). */
export type JobsListWantType = 'posting' | 'seeker' | '_full';

export function normalizeJobsListWantType(typeQuery: unknown): JobsListWantType {
  const t = String(typeQuery ?? '').trim();
  if (t === 'seeker') return 'seeker';
  if (t === 'posting') return 'posting';
  return '_full';
}

/**
 * Phase 0 ifSig: HTTP type 만으로 캐시 스코프 결정 (구인·구직·매칭 full-list).
 * 일당/상점 2-fetch 는 recruit:posting + search:seeker 각각 호출.
 */
export function resolveJobsListCacheScopeFromWantType(wantType: JobsListWantType): {
  menuKey: string;
  wantType: JobsListWantType;
} {
  if (wantType === 'seeker') return { menuKey: 'search', wantType };
  if (wantType === '_full') return { menuKey: 'match', wantType };
  return { menuKey: 'recruit', wantType: 'posting' };
}

export function jobsListSigRedisKey(menuKey: string, wantType: JobsListWantType): string {
  return `jobs:list:sig:${menuKey}:${wantType}`;
}

export function jobsListBodyRedisKey(menuKey: string, wantType: JobsListWantType): string {
  return `jobs:list:body:${menuKey}:${wantType}`;
}
