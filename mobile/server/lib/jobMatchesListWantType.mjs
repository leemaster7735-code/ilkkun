/**
 * 목록 GET `?type=posting|seeker` — body.type 누락 레거시 PG 행 보정.
 * (mobile_jobs_by_menu 에 type 없이 저장된 구인·구직 포함)
 */

/**
 * @param {Record<string, unknown> | null | undefined} job
 * @param {'posting' | 'seeker' | '_full'} wantType
 */
export function jobMatchesListWantType(job, wantType) {
  if (!job || typeof job !== 'object') return false;
  if (wantType === '_full') return true;

  const wt = wantType === 'seeker' ? 'seeker' : 'posting';
  const t = String(job.type || '').trim().toLowerCase();
  if (t === wt) return true;
  if (t && t !== wt) return false;

  if (job.isMatchHistory === true) return false;

  const cat = String(job.category || '').trim();
  const page = String(job.page || job.matchSourcePage || '').trim();

  if (wt === 'seeker') {
    return cat === '구직' || page === '구직' || page === 'search';
  }

  if (cat === '구직' || page === '구직' || page === 'search') return false;
  if (cat === '진행내역' || cat === '매칭내역' || page === 'match') return false;

  return true;
}
