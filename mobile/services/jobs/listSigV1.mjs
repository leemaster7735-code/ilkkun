/**
 * Node server · verify:contracts 용 listSigV1 ( @ilkkun/api/src/jobs/listSigV1.ts 와 동기화 ).
 */
export function computeListSigV1(rows = []) {
  if (!Array.isArray(rows) || rows.length === 0) return '0';
  let acc = rows.length;
  const cap = Math.min(rows.length, 256);
  for (let i = 0; i < cap; i++) {
    const r = rows[i];
    if (!r || typeof r !== 'object') continue;
    const id = String(r.id ?? r.matchOriginId ?? i);
    acc = (acc * 31 + id.length) | 0;
    const stamp =
      r.updatedAt ??
      r._localUpdatedAt ??
      r.createdAt ??
      r.matchedAt ??
      r.recruitMatchedAt ??
      0;
    acc = (acc * 31 + Number(stamp)) | 0;
    acc = (acc * 31 + Number(r.recruitCurrent ?? r.errandApplyCount ?? 0)) | 0;
    acc = (acc * 31 + String(r.status ?? '').length) | 0;
    const ackAt = r.matchRegistrantAckAt;
    if (ackAt != null && String(ackAt).trim()) {
      acc = (acc * 31 + String(ackAt).length) | 0;
    }
    const completedAt = r.matchCompletedAt;
    if (completedAt != null && String(completedAt).trim()) {
      acc = (acc * 31 + String(completedAt).length) | 0;
    }
    const applicants = r.recruitApplicantCount ?? r.applicantCount;
    if (applicants != null && applicants !== '') {
      acc = (acc * 31 + Number(applicants)) | 0;
    }
  }
  return `${rows.length}:${acc}`;
}
