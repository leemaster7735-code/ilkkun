export type GujikMatchReviewRecord = {
  id: string;
  matchHistoryId: string;
  reviewerLoginId: string;
  reviewerRole: 'owner' | 'applicant';
  subjectLoginId: string;
  subjectDisplayName: string;
  rating: number;
  comment: string;
  createdAt: string;
  updatedAt: string;
};

const STORAGE_KEY = 'ilkkun_gujik_match_reviews_v1';

function readAll(): GujikMatchReviewRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as GujikMatchReviewRecord[]) : [];
  } catch {
    return [];
  }
}

function writeAll(rows: GujikMatchReviewRecord[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(rows.slice(0, 5000)));
  } catch {
    /* ignore */
  }
}

export function getGujikMatchReview(
  matchHistoryId: string,
  reviewerLoginId: string,
  reviewerRole: 'owner' | 'applicant',
): GujikMatchReviewRecord | null {
  const mh = String(matchHistoryId || '').trim();
  const lid = String(reviewerLoginId || '').trim();
  if (!mh || !lid) return null;
  return (
    readAll().find(
      (r) =>
        r.matchHistoryId === mh &&
        r.reviewerLoginId === lid &&
        r.reviewerRole === reviewerRole,
    ) ?? null
  );
}

export function saveGujikMatchReview(input: {
  matchHistoryId: string;
  reviewerLoginId: string;
  reviewerRole: 'owner' | 'applicant';
  subjectLoginId: string;
  subjectDisplayName: string;
  rating: number;
  comment: string;
}): GujikMatchReviewRecord {
  const now = new Date().toISOString();
  const rating = Math.min(5, Math.max(1, Math.round(Number(input.rating) || 5)));
  const all = readAll();
  const idx = all.findIndex(
    (r) =>
      r.matchHistoryId === input.matchHistoryId &&
      r.reviewerLoginId === input.reviewerLoginId &&
      r.reviewerRole === input.reviewerRole,
  );
  const rec: GujikMatchReviewRecord = {
    id:
      idx >= 0
        ? all[idx].id
        : `gjr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    matchHistoryId: input.matchHistoryId,
    reviewerLoginId: input.reviewerLoginId,
    reviewerRole: input.reviewerRole,
    subjectLoginId: input.subjectLoginId,
    subjectDisplayName: input.subjectDisplayName,
    rating,
    comment: String(input.comment || '').trim().slice(0, 500),
    createdAt: idx >= 0 ? all[idx].createdAt : now,
    updatedAt: now,
  };
  if (idx >= 0) all[idx] = rec;
  else all.unshift(rec);
  writeAll(all);
  return rec;
}
