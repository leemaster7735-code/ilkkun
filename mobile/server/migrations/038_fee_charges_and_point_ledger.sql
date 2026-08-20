-- 038_fee_charges_and_point_ledger.sql
-- 모바일 수수료(건당등록비·건당매칭비용) 포인트 결제·환급 원장 + 정산
--
-- 배경
--   지금까지 등록비·매칭비는 클라이언트 localStorage 홀드(`holdPoints`)로만 처리돼
--   (1) 앱을 지우면 결제가 사라지고 (2) 서버는 결제 여부를 몰라 무료 등록이 가능했다.
--   이 마이그레이션으로 **서버가 결제 사실을 보유**하고, 등록·매칭 신청 API 가
--   결제 행을 확인한 뒤에만 생성을 허용한다.
--
-- 표 두 개
--   1) mobile_point_ledger  — 포인트 증감 원장(행 단위). 기존 registration_docs
--      `member_point_ledger` JSON 문서는 매 결제마다 전체 문서를 다시 쓰는 O(n) 구조라
--      동시 접속 시 병목이었다. 신규 증감은 이 표에 append 하고, 관리자 조회는
--      표 + 구 JSON 문서를 합쳐 보여준다(기존 데이터 보존).
--   2) mobile_fee_charges   — 수수료 결제 1건(등록비/매칭비) + 환급 상태. 정산 집계 소스.
--
-- 멱등성
--   `mobile_fee_charges.idempotency_key` UNIQUE 로 더블탭·재시도 중복 결제를 차단한다.
--   키 형식: `<kind>:<menuKey>:<targetId>:<loginId>` (예: `match:심부름:mh_1_2:rider01`)
--
-- 환급 규칙(서버 강제)
--   매칭 신청자(requester)가 취소 → `refunded` 로 전이 + 포인트 credit 자동 반환.
--   등록자(글 주인)는 환급 없음 → 등록비 행은 환급 API 대상이 아니다.
--
-- 적용:
--   cd mobile && npm run deploy:db
--   또는 psql -v ON_ERROR_STOP=1 -d ilkkun -f server/migrations/038_fee_charges_and_point_ledger.sql

BEGIN;

-- ─────────────────────────────────────────────────────────────────────────────
-- 1) 포인트 원장 (행 단위 append)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS mobile_point_ledger (
  id                TEXT PRIMARY KEY,
  login_id          TEXT NOT NULL,
  /** 'credit'(증가) | 'debit'(감소) */
  direction         TEXT NOT NULL,
  amount_won        BIGINT NOT NULL CHECK (amount_won > 0),
  /** 처리 직후 잔액 — 관리자 내역 화면 표시용 */
  balance_after     BIGINT NOT NULL DEFAULT 0,
  /** 'listing_fee' | 'match_fee' | 'match_fee_refund' | 'admin_adjust' | 'etc' */
  kind              TEXT NOT NULL DEFAULT 'etc',
  /** 결제 행 id(mobile_fee_charges.id) 등 참조 키 */
  ref_id            TEXT,
  /** 재시도 중복 방지 — 같은 키는 1행만 */
  idempotency_key   TEXT,
  memo              TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS mobile_point_ledger_login_created_idx
  ON mobile_point_ledger (login_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS mobile_point_ledger_kind_created_idx
  ON mobile_point_ledger (kind, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS mobile_point_ledger_idem_uidx
  ON mobile_point_ledger (login_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

COMMENT ON TABLE mobile_point_ledger IS
  '회원 포인트 증감 원장 — 구 registration_docs.member_point_ledger JSON 문서의 표 버전';

-- ─────────────────────────────────────────────────────────────────────────────
-- 2) 수수료 결제·환급 (정산 소스)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS mobile_fee_charges (
  id                TEXT PRIMARY KEY,
  /** 'listing'(건당등록비) | 'match'(건당매칭비용) */
  kind              TEXT NOT NULL,
  /** 카테고리 키 — 구인·구직·일당·아르바이트·부동산·상품판매·심부름 */
  menu_key          TEXT NOT NULL,
  /** 결제한 회원 */
  login_id          TEXT NOT NULL,
  /** 등록비: 글 id / 매칭비: 매칭내역(MH) id */
  target_id         TEXT NOT NULL,
  /** 매칭비: 원글 id (등록비는 NULL) */
  origin_id         TEXT,
  /** 공급가(부가세 제외) */
  supply_won        BIGINT NOT NULL DEFAULT 0,
  vat_won           BIGINT NOT NULL DEFAULT 0,
  /** 실제 차감액 = supply + vat */
  total_won         BIGINT NOT NULL DEFAULT 0,
  /** 'paid'(결제완료·미사용) | 'consumed'(등록/신청 확정) | 'refunded'(환급) */
  status            TEXT NOT NULL DEFAULT 'paid',
  idempotency_key   TEXT NOT NULL,
  /** 차감 원장 행 id */
  ledger_id         TEXT,
  /** 환급 원장 행 id */
  refund_ledger_id  TEXT,
  refund_reason     TEXT,
  memo              TEXT,
  paid_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  consumed_at       TIMESTAMPTZ,
  refunded_at       TIMESTAMPTZ,
  body              JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS mobile_fee_charges_idem_uidx
  ON mobile_fee_charges (idempotency_key);

-- 등록·매칭 게이트 조회: (kind, target, 회원) 로 결제 존재 확인
CREATE INDEX IF NOT EXISTS mobile_fee_charges_target_idx
  ON mobile_fee_charges (kind, target_id, login_id);

-- 매칭 취소 환급 조회: (원글, 신청자) 의 살아있는 매칭비 결제
CREATE INDEX IF NOT EXISTS mobile_fee_charges_match_origin_idx
  ON mobile_fee_charges (origin_id, login_id, status)
  WHERE kind = 'match';

-- 관리자 정산 목록·집계
CREATE INDEX IF NOT EXISTS mobile_fee_charges_paid_at_idx
  ON mobile_fee_charges (paid_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS mobile_fee_charges_menu_kind_paid_idx
  ON mobile_fee_charges (menu_key, kind, paid_at DESC);

CREATE INDEX IF NOT EXISTS mobile_fee_charges_login_paid_idx
  ON mobile_fee_charges (login_id, paid_at DESC);

COMMENT ON TABLE mobile_fee_charges IS
  '모바일 등록비·매칭비 포인트 결제 1건 + 환급 상태 (PC 관리자 정산 집계 소스)';
COMMENT ON COLUMN mobile_fee_charges.idempotency_key IS
  '<kind>:<menuKey>:<targetId>:<loginId> — 중복 결제 차단';
COMMENT ON COLUMN mobile_fee_charges.status IS
  'paid=결제완료(등록/신청 전) · consumed=등록/신청 확정 · refunded=신청자 취소 환급';

-- ─────────────────────────────────────────────────────────────────────────────
-- 3) 정산 집계 뷰 — 관리자 「모바일매칭비용」·등록비 정산 화면
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE VIEW mobile_fee_charge_daily_summary AS
SELECT
  (paid_at AT TIME ZONE 'Asia/Seoul')::date        AS ymd,
  kind,
  menu_key,
  count(*) FILTER (WHERE status <> 'refunded')     AS paid_count,
  coalesce(sum(supply_won) FILTER (WHERE status <> 'refunded'), 0) AS supply_won,
  coalesce(sum(vat_won)    FILTER (WHERE status <> 'refunded'), 0) AS vat_won,
  coalesce(sum(total_won)  FILTER (WHERE status <> 'refunded'), 0) AS total_won,
  count(*) FILTER (WHERE status = 'refunded')      AS refunded_count,
  coalesce(sum(total_won)  FILTER (WHERE status = 'refunded'), 0)  AS refunded_won
FROM mobile_fee_charges
GROUP BY 1, 2, 3;

COMMENT ON VIEW mobile_fee_charge_daily_summary IS
  '일자·종류·메뉴별 수수료 결제/환급 집계 (Asia/Seoul 기준)';

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'ilkkun_config') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_point_ledger TO ilkkun_config;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_fee_charges TO ilkkun_config;
    GRANT SELECT ON mobile_fee_charge_daily_summary TO ilkkun_config;
  END IF;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'ilkkun') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_point_ledger TO ilkkun;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_fee_charges TO ilkkun;
    GRANT SELECT ON mobile_fee_charge_daily_summary TO ilkkun;
  END IF;
END
$$;

COMMIT;
