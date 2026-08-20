-- ─────────────────────────────────────────────────────────────────────────────
-- 037 심부름 매칭내역(MH) 조회 성능 — 동시 접속자 대비 인덱스
--
-- 배경: `readUserMatchHistoryFromPostgres` 는 body JSONB 표현식 OR 로 조회해
--       인덱스를 타지 못하고 테이블을 훑었다(진행 탭 진입·SSE 갱신마다 1회).
--       025 정규화 컬럼(requester_login_id / poster_login_id / origin_id)을 쓰는
--       UNION ALL 브랜치로 재작성했고, 이 파일은 각 브랜치용 인덱스를 만든다.
--
-- 브랜치 ↔ 인덱스 대응
--   1) m.requester_login_id = $1                  → *_requester_updated_idx
--   2) m.poster_login_id    = $1                  → *_poster_updated_idx
--   3) 정규화 컬럼 없는 레거시 행                 → *_legacy_cols_updated_idx
--   4) body->>'matchOriginAuthorUserId' = $1      → *_origin_author_idx
--   5) 원글 소유자 → origin_id 조인               → mobile_jobs_errand_owner_*_idx
--
-- 적용: cd mobile && npm run deploy:db  (deploy/run-remote-sql-migrations.ps1)
-- ─────────────────────────────────────────────────────────────────────────────

BEGIN;

-- 1) 신청자 목록 — 정렬(updated_at DESC, id DESC) 까지 인덱스로 해결
CREATE INDEX IF NOT EXISTS mobile_jobs_errand_match_requester_updated_idx
  ON mobile_jobs_errand_match (requester_login_id, updated_at DESC, id DESC)
  WHERE requester_login_id IS NOT NULL;

-- 2) 등록자 목록
CREATE INDEX IF NOT EXISTS mobile_jobs_errand_match_poster_updated_idx
  ON mobile_jobs_errand_match (poster_login_id, updated_at DESC, id DESC)
  WHERE poster_login_id IS NOT NULL;

-- 3) 025 이전 생성된 레거시 행만 — body JSONB 폴백 브랜치의 스캔 범위를 좁힌다
CREATE INDEX IF NOT EXISTS mobile_jobs_errand_match_legacy_cols_updated_idx
  ON mobile_jobs_errand_match (updated_at DESC, id DESC)
  WHERE requester_login_id IS NULL
     OR poster_login_id IS NULL
     OR origin_id IS NULL;

-- 4) 등록자 스냅샷 id (authorLoginId 가 비어 poster_login_id 가 없는 행 대비)
CREATE INDEX IF NOT EXISTS mobile_jobs_errand_match_origin_author_idx
  ON mobile_jobs_errand_match (
    (lower(trim(coalesce(body->>'matchOriginAuthorUserId', ''))))
  );

-- 5) 원글 소유자 → MH 조인 브랜치. 원글 쪽 소유자 표현식 5종을 BitmapOr 로 묶는다.
CREATE INDEX IF NOT EXISTS mobile_jobs_errand_owner_author_user_idx
  ON mobile_jobs_errand ((lower(trim(coalesce(body->>'authorUserId', '')))));

CREATE INDEX IF NOT EXISTS mobile_jobs_errand_owner_author_login_idx
  ON mobile_jobs_errand ((lower(trim(coalesce(body->>'authorLoginId', '')))));

CREATE INDEX IF NOT EXISTS mobile_jobs_errand_owner_user_id_idx
  ON mobile_jobs_errand ((lower(trim(coalesce(body->>'userId', '')))));

CREATE INDEX IF NOT EXISTS mobile_jobs_errand_owner_created_by_idx
  ON mobile_jobs_errand ((lower(trim(coalesce(body->>'createdBy', '')))));

CREATE INDEX IF NOT EXISTS mobile_jobs_errand_owner_login_id_idx
  ON mobile_jobs_errand ((lower(trim(coalesce(body->>'loginId', '')))));

-- 6) MH 중복 신청 조회 — (원글, 신청자) 멱등성/권한 증명 쿼리
--    UNIQUE 는 걸지 않는다(취소 후 재신청·완료 행 보존을 막지 않기 위해).
CREATE INDEX IF NOT EXISTS mobile_jobs_errand_match_origin_requester_idx
  ON mobile_jobs_errand_match (origin_id, requester_login_id)
  WHERE origin_id IS NOT NULL AND requester_login_id IS NOT NULL;

COMMENT ON INDEX mobile_jobs_errand_match_requester_updated_idx IS
  '신청자 매칭내역 목록 — body JSONB 스캔 제거';
COMMENT ON INDEX mobile_jobs_errand_match_poster_updated_idx IS
  '등록자 매칭내역 목록 — body JSONB 스캔 제거';
COMMENT ON INDEX mobile_jobs_errand_match_origin_requester_idx IS
  'MH 생성 멱등성·신청자 권한 증명 조회';

COMMIT;
