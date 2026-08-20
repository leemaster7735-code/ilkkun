export type StoreMatchReviewRecord = {
  id: string;
  matchHistoryId: string;
  reviewerLoginId: string;
  reviewerRole: 'owner' | 'applicant';
  subjectLoginId: string;
  subjectDisplayName: string;
  rating: number;
  comment: string;
  kind: 'cancel' | 'progress' | 'final';
  createdAt: string;
  updatedAt: string;
};

export type StoreMatchReviewInvite = {
  matchHistoryId: string;
  inviteeLoginId: string;
  inviteeRole: 'owner' | 'applicant';
  subjectLoginId: string;
  subjectDisplayName: string;
  kind: 'cancel' | 'progress' | 'final';
  createdAt: string;
};

const REVIEW_KEY = 'ilkkun_store_match_reviews_v1';
const INVITE_KEY = 'ilkkun_store_match_review_invites_v1';

function readReviews(): StoreMatchReviewRecord[] {
  try {
    const raw = localStorage.getItem(REVIEW_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as StoreMatchReviewRecord[]) : [];
  } catch {
    return [];
  }
}

function writeReviews(rows: StoreMatchReviewRecord[]): void {
  try {
    localStorage.setItem(REVIEW_KEY, JSON.stringify(rows.slice(0, 5000)));
  } catch {
    /* ignore */
  }
}

function readInvites(): StoreMatchReviewInvite[] {
  try {
    const raw = localStorage.getItem(INVITE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as StoreMatchReviewInvite[]) : [];
  } catch {
    return [];
  }
}

function writeInvites(rows: StoreMatchReviewInvite[]): void {
  try {
    localStorage.setItem(INVITE_KEY, JSON.stringify(rows.slice(0, 2000)));
  } catch {
    /* ignore */
  }
}

export function getStoreMatchReview(
  matchHistoryId: string,
  reviewerLoginId: string,
  reviewerRole: 'owner' | 'applicant',
): StoreMatchReviewRecord | null {
  const mh = String(matchHistoryId || '').trim();
  const lid = String(reviewerLoginId || '').trim();
  if (!mh || !lid) return null;
  return (
    readReviews().find(
      (r) =>
        r.matchHistoryId === mh &&
        r.reviewerLoginId === lid &&
        r.reviewerRole === reviewerRole,
    ) ?? null
  );
}

export function saveStoreMatchReview(input: {
  matchHistoryId: string;
  reviewerLoginId: string;
  reviewerRole: 'owner' | 'applicant';
  subjectLoginId: string;
  subjectDisplayName: string;
  rating: number;
  comment: string;
  kind: 'cancel' | 'progress' | 'final';
}): StoreMatchReviewRecord {
  const now = new Date().toISOString();
  const rating = Math.min(5, Math.max(1, Math.round(Number(input.rating) || 5)));
  const all = readReviews();
  const idx = all.findIndex(
    (r) =>
      r.matchHistoryId === input.matchHistoryId &&
      r.reviewerLoginId === input.reviewerLoginId &&
      r.reviewerRole === input.reviewerRole,
  );
  const rec: StoreMatchReviewRecord = {
    id:
      idx >= 0
        ? all[idx].id
        : `sr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    matchHistoryId: input.matchHistoryId,
    reviewerLoginId: input.reviewerLoginId,
    reviewerRole: input.reviewerRole,
    subjectLoginId: input.subjectLoginId,
    subjectDisplayName: input.subjectDisplayName,
    rating,
    comment: String(input.comment || '').trim().slice(0, 500),
    kind: input.kind,
    createdAt: idx >= 0 ? all[idx].createdAt : now,
    updatedAt: now,
  };
  if (idx >= 0) all[idx] = rec;
  else all.unshift(rec);
  writeReviews(all);
  clearStoreMatchReviewInvite(input.matchHistoryId, input.reviewerLoginId);
  return rec;
}

/** 상대방도 리뷰 작성할 수 있도록 초대 저장 */
export function enqueueStoreMatchReviewInvite(input: {
  matchHistoryId: string;
  inviteeLoginId: string;
  inviteeRole: 'owner' | 'applicant';
  subjectLoginId: string;
  subjectDisplayName: string;
  kind: 'cancel' | 'progress' | 'final';
}): void {
  const mh = String(input.matchHistoryId || '').trim();
  const lid = String(input.inviteeLoginId || '').trim();
  if (!mh || !lid) return;
  const all = readInvites().filter(
    (r) => !(r.matchHistoryId === mh && r.inviteeLoginId === lid),
  );
  all.unshift({
    matchHistoryId: mh,
    inviteeLoginId: lid,
    inviteeRole: input.inviteeRole,
    subjectLoginId: String(input.subjectLoginId || '').trim(),
    subjectDisplayName: String(input.subjectDisplayName || '').trim() || '상대방',
    kind: input.kind,
    createdAt: new Date().toISOString(),
  });
  writeInvites(all);
}

export function peekStoreMatchReviewInvite(
  inviteeLoginId: string,
): StoreMatchReviewInvite | null {
  const lid = String(inviteeLoginId || '').trim();
  if (!lid) return null;
  return readInvites().find((r) => r.inviteeLoginId === lid) ?? null;
}

export function clearStoreMatchReviewInvite(
  matchHistoryId: string,
  inviteeLoginId: string,
): void {
  const mh = String(matchHistoryId || '').trim();
  const lid = String(inviteeLoginId || '').trim();
  writeInvites(
    readInvites().filter(
      (r) => !(r.matchHistoryId === mh && r.inviteeLoginId === lid),
    ),
  );
}
