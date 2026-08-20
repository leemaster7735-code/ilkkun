/**
 * 매칭 순수 유틸리티 — 요청에서 jobId/requesterId 추출, 매칭 ID 생성 등.
 */

export function readMatchPair(req) {
  const j = req.body && typeof req.body === 'object' ? req.body : {};
  const q = req.query && typeof req.query === 'object' ? req.query : {};
  const jobId = String(j.jobId || q.jobId || '').trim();
  const requesterId = String(j.requesterId || q.requesterId || '').trim();
  return { jobId, requesterId };
}

export function newMatchId(jobId) {
  return `srv_mh_${jobId || 'job'}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}
