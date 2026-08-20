#!/usr/bin/env bash
# 상품경매/심부름 PC관리자 관제 API 500 복구 — adminMonitoring.mjs tail 교체
set -euo pipefail
APP="${ILKKUN_APP_ROOT:-/var/www/ilkkun-mobile}"
MON="$APP/server/lib/adminMonitoring.mjs"
MARKER="메뉴별 격리 테이블 직접 조회"

if [[ ! -f "$MON" ]]; then
  echo "missing $MON" >&2
  exit 1
fi

echo ">>> backup"
cp -a "$MON" "${MON}.bak.$(date +%Y%m%d%H%M%S)"

echo ">>> rewrite readMonitorSegmentList (marker-based, no fragile regex)"
python3 - "$MON" <<'PY'
import sys
from pathlib import Path

path = Path(sys.argv[1])
text = path.read_text(encoding="utf-8")
marker = "/**\n * 메뉴별 격리 테이블 직접 조회"
idx = text.find(marker)
if idx < 0:
    raise SystemExit("marker not found — upload full adminMonitoring.mjs from PC")

tail = '''/**
 * 메뉴별 격리 테이블 직접 조회 — 관제 API 전용 (전체 목록 스캔 대신 해당 테이블만 256건)
 * @param {string} segment
 * @param {object} deps
 * @param {() => object|null} deps.getRemoteConfigPool
 * @param {() => Promise<boolean>} deps.useMobileJobsIsolationStorage
 * @param {() => Promise<unknown[]>} deps.readJobsForPublicApi
 * @param {(mk: string) => string} deps.menuTableName
 * @param {(row: unknown) => unknown|null} deps.jobFromPgRow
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
  const pool = getRemoteConfigPool();
  if (!pool) return [];
  const isolation = await useMobileJobsIsolationStorage(deps);
  if (!isolation) {
    return readJobsForPublicApi({ readJobsFile, applyPublicJobsOutputPipeline });
  }
  const mk = MONITOR_SEGMENT_TO_MENU_KEY[segment] || 'recruit';
  const table = menuTableName(mk);
  try {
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
    console.error(`[monitor] ${segment} table read failed`, e);
    return [];
  }
}
'''
path.write_text(text[:idx] + tail, encoding="utf-8")
print("OK:", path)
PY

echo ">>> patch jobsRoutes deps (filterMonitorJobsBySegment)"
python3 - <<'PY'
from pathlib import Path
path = Path("/var/www/ilkkun-mobile/server/lib/routes/jobsRoutes.mjs")
text = path.read_text(encoding="utf-8")
needle = "    readMonitorSegmentList,\n    writeBottomBannersFile,"
repl = "    readMonitorSegmentList,\n    filterMonitorJobsBySegment,\n    buildRealtimeMonitoringMapBundle,\n    writeBottomBannersFile,"
if "filterMonitorJobsBySegment," in text and "const {" in text.split("filterMonitorJobsBySegment")[0][-200:]:
    print("jobsRoutes destructuring already OK")
elif needle in text:
    path.write_text(text.replace(needle, repl, 1), encoding="utf-8")
    print("jobsRoutes destructuring patched")
else:
    print("jobsRoutes: manual add filterMonitorJobsBySegment to createJobsRouter deps destructuring")
PY

echo ">>> patch index.mjs createJobsRouter deps"
python3 - <<'PY'
from pathlib import Path
path = Path("/var/www/ilkkun-mobile/server/index.mjs")
text = path.read_text(encoding="utf-8")
needle = "  readMonitorSegmentList,\n}));"
repl = "  readMonitorSegmentList,\n  filterMonitorJobsBySegment,\n  buildRealtimeMonitoringMapBundle,\n}));"
if "filterMonitorJobsBySegment," in text and "createJobsRouter" in text:
    print("index.mjs createJobsRouter already OK")
elif needle in text:
    path.write_text(text.replace(needle, repl, 1), encoding="utf-8")
    print("index.mjs patched")
else:
    print("index.mjs: manual add filterMonitorJobsBySegment + buildRealtimeMonitoringMapBundle before }));")
PY

echo ">>> syntax check"
node --check "$APP/server/index.mjs"
node --check "$APP/server/lib/routes/jobsRoutes.mjs"

echo ">>> restart ilkkun-node"
systemctl restart ilkkun-node
sleep 4

TOKEN=$(grep -E '^ILKKUN_ADMIN_TOKEN=' "$APP/.env" 2>/dev/null | cut -d= -f2- | tr -d '\r"' || true)
if [[ -z "$TOKEN" ]]; then
  echo "WARN: ILKKUN_ADMIN_TOKEN missing in $APP/.env"
  exit 0
fi

for seg in product-auction errand; do
  code=$(curl -sS -o /tmp/mon-${seg}.json -w '%{http_code}' \
    -H "Authorization: Bearer $TOKEN" \
    "http://127.0.0.1:8888/api/admin/realtime-monitoring/$seg" || echo 000)
  echo "  $seg: HTTP $code ($(wc -c < /tmp/mon-${seg}.json) bytes)"
done

if [[ "$(curl -sS -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $TOKEN" http://127.0.0.1:8888/api/admin/realtime-monitoring/errand)" != "200" ]]; then
  echo ">>> last node errors:"
  journalctl -u ilkkun-node -n 15 --no-pager | tail -10
fi
