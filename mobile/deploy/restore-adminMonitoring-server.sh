#!/usr/bin/env bash
# adminMonitoring.mjs SyntaxError 복구 — Node 기동 불가 시
set -euo pipefail
MON="/var/www/ilkkun-mobile/server/lib/adminMonitoring.mjs"
B64="/var/www/ilkkun-mobile/deploy/adminMonitoring.mjs.b64"

if [[ -f "$B64" ]]; then
  echo ">>> restore from deploy base64"
  cp -a "$MON" "${MON}.broken.$(date +%Y%m%d%H%M%S)" 2>/dev/null || true
  base64 -d "$B64" > "$MON"
else
  echo ">>> restore tail from marker (deploy b64 없음)"
  cp -a "$MON" "${MON}.broken.$(date +%Y%m%d%H%M%S)" 2>/dev/null || true
  python3 <<'PY'
from pathlib import Path
path = Path("/var/www/ilkkun-mobile/server/lib/adminMonitoring.mjs")
text = path.read_text(encoding="utf-8")
marker = "/**\n * 메뉴별 격리 테이블 직접 조회"
idx = text.find(marker)
if idx < 0:
    bak = sorted(Path("/var/www/ilkkun-mobile/server/lib").glob("adminMonitoring.mjs.bak*"))
    if bak:
        text = bak[-1].read_text(encoding="utf-8")
        idx = text.find(marker)
        if idx < 0:
            raise SystemExit("backup also missing marker — scp from PC required")
    else:
        raise SystemExit("marker not found and no .bak — scp C:\\ilkkun\\mobile\\server\\lib\\adminMonitoring.mjs from PC")
tail = r'''/**
 * 메뉴별 격리 테이블 직접 조회 — 관제 API 전용 (전체 목록 스캔 대신 해당 테이블만 256건)
 */
export async function readMonitorSegmentList(segment, deps) {
  const {
    getRemoteConfigPool,
    useMobileJobsIsolationStorage,
    readJobsForPublicApi,
    readJobsFile,
    applyPublicJobsOutputPipeline,
    menuTableName,
    jobFromPgRow,
  } = deps;
  try {
    const pool = getRemoteConfigPool();
    if (!pool) return [];
    const isolation = await useMobileJobsIsolationStorage(deps);
    if (!isolation) {
      return readJobsForPublicApi({ readJobsFile, applyPublicJobsOutputPipeline });
    }
    const mk = MONITOR_SEGMENT_TO_MENU_KEY[segment] || 'recruit';
    const table = menuTableName(mk);
    const { rows } = await pool.query(
      `SELECT id, body, updated_at FROM ${table} ORDER BY updated_at DESC LIMIT 256`,
    );
    const out = [];
    for (const row of rows) {
      try {
        const j = jobFromPgRow(row);
        if (j) out.push(j);
      } catch (rowErr) {
        console.warn(`[monitor] ${segment} row parse failed`, rowErr);
      }
    }
    return out;
  } catch (e) {
    console.error('[monitor] readMonitorSegmentList', segment, e);
    return [];
  }
}
'''
path.write_text(text[:idx] + tail, encoding="utf-8")
print("restored tail OK")
PY
fi

node --check "$MON"
systemctl restart ilkkun-node
sleep 4
ss -tlnp | grep ':8888' || { echo "Node not listening"; systemctl status ilkkun-node --no-pager -l | tail -15; exit 1; }
echo "Node OK on :8888"
