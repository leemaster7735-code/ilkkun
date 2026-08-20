/**
 * listSigV1 — 모바일 `jobsPollSignature` · Node GET /api/jobs ifSig 와 동일 계약.
 * 변경 시 `scripts/verify-list-sig-contract.mjs` 및 mobile test 필수.
 */
export function computeListSigV1(rows: unknown[]): string {
  if (!Array.isArray(rows) || rows.length === 0) return '0';
  let acc = rows.length;
  const cap = Math.min(rows.length, 256);
  for (let i = 0; i < cap; i++) {
    const r = rows[i] as Record<string, unknown> | null;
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
