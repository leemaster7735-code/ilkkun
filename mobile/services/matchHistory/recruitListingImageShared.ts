/** 매칭내역·jobs repo 공용 placeholder 판별 */
const DEFAULT_JOB_IMAGE =
  'https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=400&auto=format&fit=crop&q=80';

export function isRecruitListingPlaceholderImage(url: unknown): boolean {
  const u = String(url ?? '').trim();
  if (!u) return true;
  if (u === DEFAULT_JOB_IMAGE) return true;
  if (u.includes('unsplash.com')) return true;
  if (u.includes('pravatar.cc')) return true;
  return false;
}
