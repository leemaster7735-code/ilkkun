/**
 * jobs JSONB 저장소 — Soft Delete (파일 잠금 없이 UPDATE 만 사용)
 */

export function isJobSoftDeleted(job) {
  if (!job || typeof job !== 'object') return false;
  return job.isDeleted === true || String(job.isDeleted || '').toLowerCase() === 'true';
}

/**
 * @param {Record<string, unknown>} job
 * @returns {Record<string, unknown>}
 */
export function markJobSoftDeleted(job) {
  const now = Date.now();
  return {
    ...job,
    isDeleted: true,
    deletedAt: now,
    updatedAt: new Date(now).toISOString(),
    hideFromMatchList: true,
    hideFromGuinList: true,
    hideFromGujikList: true,
    hideFromDailyList: true,
    hideFromAlbaList: true,
    archivedToAdminRealtime: true,
  };
}
