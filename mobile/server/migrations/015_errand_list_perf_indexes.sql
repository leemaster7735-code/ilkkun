-- 심부름 목록·배차 조회 성능 (015)
-- mobile_jobs_errand: 목록 정렬(updated_at DESC) + 삭제 제외 partial index
-- errand_dispatch_runs: created_at 단독 정렬·범위 조회

CREATE INDEX IF NOT EXISTS mobile_jobs_errand_active_updated_idx
  ON mobile_jobs_errand (updated_at DESC, id DESC)
  WHERE (body->>'isDeleted') IS DISTINCT FROM 'true';

COMMENT ON INDEX mobile_jobs_errand_active_updated_idx IS
  'GET /api/errand 목록 — 활성(비삭제) 심부름만 updated_at 역순';

CREATE INDEX IF NOT EXISTS errand_dispatch_runs_created_at_idx
  ON errand_dispatch_runs (created_at DESC);

COMMENT ON INDEX errand_dispatch_runs_created_at_idx IS
  '배차 run 시간순 조회·모니터링 (status_created 복합 인덱스 보조)';
