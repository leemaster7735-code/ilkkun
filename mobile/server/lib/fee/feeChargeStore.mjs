/**
 * 수수료 결제·환급 원장 (`mobile_fee_charges`) 접근 계층.
 *
 * 표는 038 마이그레이션에서 만든다. **표가 없으면(마이그레이션 전 배포)**
 * `feeChargesTableReady()` 가 false 를 돌려주고 상위 게이트가 열린 상태로 동작해
 * 등록·매칭이 통째로 막히지 않게 한다(요금 0원과 같은 취급).
 */

const TABLE = 'mobile_fee_charges';
const RECHECK_MS = 60_000;

let tableState = { ready: false, checkedAt: 0 };

export function resetFeeChargesTableProbe() {
  tableState = { ready: false, checkedAt: 0 };
}

export async function feeChargesTableReady(pool) {
  if (!pool) return false;
  if (tableState.ready) return true;
  if (Date.now() - tableState.checkedAt < RECHECK_MS) return false;
  tableState = { ready: false, checkedAt: Date.now() };
  try {
    await pool.query(`SELECT 1 FROM ${TABLE} LIMIT 1`);
    tableState = { ready: true, checkedAt: Date.now() };
    return true;
  } catch (e) {
    if (e?.code !== '42P01') {
      console.warn('[feeChargeStore] table probe failed', e?.message || e);
    }
    return false;
  }
}

function rowToCharge(r) {
  if (!r) return null;
  return {
    id: String(r.id || ''),
    kind: String(r.kind || ''),
    menuKey: String(r.menu_key || ''),
    loginId: String(r.login_id || ''),
    targetId: String(r.target_id || ''),
    originId: r.origin_id ? String(r.origin_id) : undefined,
    supplyWon: Math.floor(Number(r.supply_won) || 0),
    vatWon: Math.floor(Number(r.vat_won) || 0),
    totalWon: Math.floor(Number(r.total_won) || 0),
    status: String(r.status || 'paid'),
    paidAtMs: r.paid_at ? new Date(r.paid_at).getTime() : 0,
    consumedAtMs: r.consumed_at ? new Date(r.consumed_at).getTime() : undefined,
    refundedAtMs: r.refunded_at ? new Date(r.refunded_at).getTime() : undefined,
    refundReason: r.refund_reason ? String(r.refund_reason) : undefined,
    memo: r.memo ? String(r.memo) : undefined,
  };
}

const SELECT_COLS = `id, kind, menu_key, login_id, target_id, origin_id, supply_won, vat_won,
    total_won, status, paid_at, consumed_at, refunded_at, refund_reason, memo`;

/** 멱등 키로 기존 결제 조회 (더블탭·재시도) */
export async function findFeeChargeByIdempotencyKey(pool, idempotencyKey) {
  const key = String(idempotencyKey || '').trim();
  if (!pool || !key) return null;
  const { rows } = await pool.query(
    `SELECT ${SELECT_COLS} FROM ${TABLE} WHERE idempotency_key = $1 LIMIT 1`,
    [key],
  );
  return rowToCharge(rows[0]);
}

/**
 * 게이트용 — 결제 id 로 조회. 클라이언트가 등록·신청 요청에 `feeChargeId` 를 넣어 보내며
 * (글 id 는 서버에서 확정되므로) **회원·종류가 일치해야만** 유효로 본다.
 */
export async function findFeeChargeById(pool, { id, kind, loginId }) {
  const cid = String(id || '').trim();
  const l = String(loginId || '').trim().toLowerCase();
  if (!pool || !cid || !l) return null;
  const { rows } = await pool.query(
    `SELECT ${SELECT_COLS} FROM ${TABLE}
      WHERE id = $1 AND login_id = $2 AND kind = $3 AND status <> 'refunded'
      LIMIT 1`,
    [cid, l, String(kind || '')],
  );
  return rowToCharge(rows[0]);
}

/**
 * 게이트용 — 이 회원이 이 대상(글/매칭내역)에 낸 살아있는 결제.
 * 환급된 행은 제외한다.
 */
export async function findLiveFeeCharge(pool, { kind, targetId, loginId }) {
  const k = String(kind || '').trim();
  const t = String(targetId || '').trim();
  const l = String(loginId || '').trim().toLowerCase();
  if (!pool || !k || !t || !l) return null;
  const { rows } = await pool.query(
    `SELECT ${SELECT_COLS} FROM ${TABLE}
      WHERE kind = $1 AND target_id = $2 AND login_id = $3 AND status <> 'refunded'
      ORDER BY paid_at DESC
      LIMIT 1`,
    [k, t, l],
  );
  return rowToCharge(rows[0]);
}

/**
 * 매칭 게이트·환급용 — (원글, 신청자) 의 살아있는 매칭비 결제.
 * 매칭내역 id 는 재시도마다 달라질 수 있어 원글+회원 조합으로도 찾는다.
 */
export async function findLiveMatchFeeChargeByOrigin(pool, { originId, loginId }) {
  const o = String(originId || '').trim();
  const l = String(loginId || '').trim().toLowerCase();
  if (!pool || !o || !l) return null;
  const { rows } = await pool.query(
    `SELECT ${SELECT_COLS} FROM ${TABLE}
      WHERE kind = 'match' AND origin_id = $1 AND login_id = $2 AND status <> 'refunded'
      ORDER BY paid_at DESC
      LIMIT 1`,
    [o, l],
  );
  return rowToCharge(rows[0]);
}

/**
 * 게이트 호환 폴백 — 결제는 했는데 `feeChargeId` 를 함께 보내지 못하는 **구버전 앱**용.
 *
 * 결제 직후 아직 쓰이지 않은(`status='paid'`) 같은 회원·같은 메뉴의 결제 1건을 찾는다.
 * `consumed` 로 표시된 행은 대상이 아니므로 한 번 낸 돈으로 두 건을 등록할 수는 없다.
 */
export async function findRecentUnusedFeeCharge(pool, { kind, menuKey, loginId, withinMs = 30 * 60_000 }) {
  const k = String(kind || '').trim();
  const m = String(menuKey || '').trim();
  const l = String(loginId || '').trim().toLowerCase();
  if (!pool || !k || !m || !l) return null;
  const seconds = Math.max(60, Math.floor(Number(withinMs) || 0) / 1000);
  const { rows } = await pool.query(
    `SELECT ${SELECT_COLS} FROM ${TABLE}
      WHERE kind = $1 AND menu_key = $2 AND login_id = $3
        AND status = 'paid'
        AND paid_at >= now() - ($4 || ' seconds')::interval
      ORDER BY paid_at DESC
      LIMIT 1`,
    [k, m, l, String(Math.floor(seconds))],
  );
  return rowToCharge(rows[0]);
}

/**
 * 결제 행 생성. 멱등 키 충돌 시 기존 행을 돌려준다(중복 차감 방지).
 * @returns {Promise<{ charge: object, created: boolean }>}
 */
export async function insertFeeCharge(pool, row) {
  const { rows } = await pool.query(
    `INSERT INTO ${TABLE}
       (id, kind, menu_key, login_id, target_id, origin_id, supply_won, vat_won, total_won,
        status, idempotency_key, ledger_id, memo, body, paid_at, created_at, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb, now(), now(), now())
     ON CONFLICT (idempotency_key) DO NOTHING
     RETURNING ${SELECT_COLS}`,
    [
      row.id,
      row.kind,
      row.menuKey,
      String(row.loginId || '').toLowerCase(),
      row.targetId,
      row.originId || null,
      Math.max(0, Math.floor(Number(row.supplyWon) || 0)),
      Math.max(0, Math.floor(Number(row.vatWon) || 0)),
      Math.max(0, Math.floor(Number(row.totalWon) || 0)),
      row.status || 'paid',
      row.idempotencyKey,
      row.ledgerId || null,
      row.memo || null,
      JSON.stringify(row.body && typeof row.body === 'object' ? row.body : {}),
    ],
  );
  if (rows[0]) return { charge: rowToCharge(rows[0]), created: true };
  const existing = await findFeeChargeByIdempotencyKey(pool, row.idempotencyKey);
  return { charge: existing, created: false };
}

/** 등록·매칭 신청이 실제로 만들어진 순간 표시 */
export async function markFeeChargeConsumed(pool, chargeId, patch = {}) {
  const id = String(chargeId || '').trim();
  if (!pool || !id) return false;
  try {
    const { rowCount } = await pool.query(
      `UPDATE ${TABLE}
          SET status = 'consumed',
              consumed_at = now(),
              target_id = COALESCE($2, target_id),
              origin_id = COALESCE($3, origin_id),
              updated_at = now()
        WHERE id = $1 AND status = 'paid'`,
      [id, patch.targetId ? String(patch.targetId) : null, patch.originId ? String(patch.originId) : null],
    );
    return rowCount > 0;
  } catch (e) {
    console.warn('[feeChargeStore] markFeeChargeConsumed failed', e?.message || e);
    return false;
  }
}

/**
 * 환급 확정 — `paid`/`consumed` → `refunded` 로 **한 번만** 전이한다.
 * 조건부 UPDATE 라 동시 취소 요청이 두 번 환급되지 않는다.
 * @returns {Promise<boolean>} true 면 이 호출이 환급을 확정했다.
 */
export async function claimFeeChargeRefund(pool, chargeId, { refundLedgerId, reason } = {}) {
  const id = String(chargeId || '').trim();
  if (!pool || !id) return false;
  const { rowCount } = await pool.query(
    `UPDATE ${TABLE}
        SET status = 'refunded',
            refunded_at = now(),
            refund_ledger_id = COALESCE($2, refund_ledger_id),
            refund_reason = COALESCE($3, refund_reason),
            updated_at = now()
      WHERE id = $1 AND status <> 'refunded'`,
    [id, refundLedgerId ? String(refundLedgerId) : null, reason ? String(reason).slice(0, 200) : null],
  );
  return rowCount > 0;
}

export async function setFeeChargeRefundLedgerId(pool, chargeId, refundLedgerId) {
  if (!pool || !chargeId || !refundLedgerId) return;
  try {
    await pool.query(`UPDATE ${TABLE} SET refund_ledger_id = $2, updated_at = now() WHERE id = $1`, [
      String(chargeId),
      String(refundLedgerId),
    ]);
  } catch (e) {
    console.warn('[feeChargeStore] setFeeChargeRefundLedgerId failed', e?.message || e);
  }
}

/** 환급 실패 시 원복 — 포인트가 돌아가지 않았다면 상태도 되돌린다 */
export async function revertFeeChargeRefund(pool, chargeId) {
  if (!pool || !chargeId) return;
  try {
    await pool.query(
      `UPDATE ${TABLE}
          SET status = CASE WHEN consumed_at IS NULL THEN 'paid' ELSE 'consumed' END,
              refunded_at = NULL,
              refund_reason = NULL,
              updated_at = now()
        WHERE id = $1 AND status = 'refunded' AND refund_ledger_id IS NULL`,
      [String(chargeId)],
    );
  } catch (e) {
    console.warn('[feeChargeStore] revertFeeChargeRefund failed', e?.message || e);
  }
}

/** 관리자 정산 — 기간·종류·메뉴 필터 목록 + 집계 */
export async function listFeeCharges(pool, opts = {}) {
  if (!pool) return { rows: [], summary: [] };
  const where = [];
  const params = [];
  const fromYmd = String(opts.fromYmd || '').trim();
  const toYmd = String(opts.toYmd || '').trim();
  if (fromYmd) {
    params.push(`${fromYmd} 00:00:00+09`);
    where.push(`paid_at >= $${params.length}::timestamptz`);
  }
  if (toYmd) {
    params.push(`${toYmd} 23:59:59.999+09`);
    where.push(`paid_at <= $${params.length}::timestamptz`);
  }
  if (opts.kind) {
    params.push(String(opts.kind));
    where.push(`kind = $${params.length}`);
  }
  if (opts.menuKey) {
    params.push(String(opts.menuKey));
    where.push(`menu_key = $${params.length}`);
  }
  if (opts.loginId) {
    params.push(String(opts.loginId).toLowerCase());
    where.push(`login_id = $${params.length}`);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const limit = Math.max(1, Math.min(5000, Math.floor(Number(opts.limit) || 500)));

  const [listRes, sumRes] = await Promise.all([
    pool.query(
      `SELECT ${SELECT_COLS} FROM ${TABLE} ${whereSql} ORDER BY paid_at DESC, id DESC LIMIT ${limit}`,
      params,
    ),
    pool.query(
      `SELECT kind, menu_key,
              count(*) FILTER (WHERE status <> 'refunded')                        AS paid_count,
              coalesce(sum(supply_won) FILTER (WHERE status <> 'refunded'), 0)     AS supply_won,
              coalesce(sum(vat_won)    FILTER (WHERE status <> 'refunded'), 0)     AS vat_won,
              coalesce(sum(total_won)  FILTER (WHERE status <> 'refunded'), 0)     AS total_won,
              count(*) FILTER (WHERE status = 'refunded')                          AS refunded_count,
              coalesce(sum(total_won)  FILTER (WHERE status = 'refunded'), 0)      AS refunded_won
         FROM ${TABLE} ${whereSql}
        GROUP BY kind, menu_key
        ORDER BY kind, menu_key`,
      params,
    ),
  ]);

  return {
    rows: listRes.rows.map(rowToCharge),
    summary: sumRes.rows.map((r) => {
      const totalWon = Math.floor(Number(r.total_won) || 0);
      const refundedWon = Math.floor(Number(r.refunded_won) || 0);
      return {
        kind: String(r.kind || ''),
        menuKey: String(r.menu_key || ''),
        paidCount: Math.floor(Number(r.paid_count) || 0),
        supplyWon: Math.floor(Number(r.supply_won) || 0),
        vatWon: Math.floor(Number(r.vat_won) || 0),
        totalWon,
        refundedCount: Math.floor(Number(r.refunded_count) || 0),
        refundedWon,
        netWon: totalWon - refundedWon,
      };
    }),
  };
}
