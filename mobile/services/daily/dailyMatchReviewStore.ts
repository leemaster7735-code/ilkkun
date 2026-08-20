export type DailyMatchReviewRecord = {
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

const STORAGE_KEY = 'ilkkun_daily_match_reviews_v1';

function readAll(): DailyMatchReviewRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as DailyMatchReviewRecord[]) : [];
  } catch {
    return [];
  }
}

function writeAll(rows: DailyMatchReviewRecord[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(rows.slice(0, 5000)));
  } catch {
    /* ignore */
  }
}

export function getDailyMatchReview(
  matchHistoryId: string,
  reviewerLoginId: string,
  reviewerRole: 'owner' | 'applicant',
): DailyMatchReviewRecord | null {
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

export function saveDailyMatchReview(input: {
  matchHistoryId: string;
  reviewerLoginId: string;
  reviewerRole: 'owner' | 'applicant';
  subjectLoginId: string;
  subjectDisplayName: string;
  rating: number;
  comment: string;
}): DailyMatchReviewRecord {
  const now = new Date().toISOString();
  const rating = Math.min(5, Math.max(1, Math.round(Number(input.rating) || 5)));
  const all = readAll();
  const idx = all.findIndex(
    (r) =>
      r.matchHistoryId === input.matchHistoryId &&
      r.reviewerLoginId === input.reviewerLoginId &&
      r.reviewerRole === input.reviewerRole,
  );
  const rec: DailyMatchReviewRecord = {
    id:
      idx >= 0
        ? all[idx].id
        : `djr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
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
