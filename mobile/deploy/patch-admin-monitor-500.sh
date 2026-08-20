#!/usr/bin/env bash
# PC 관리자 상품경매/심부름 관제 API 500 — readMonitorSegmentList deps 미전달 수정
set -euo pipefail
APP="${ILKKUN_APP_ROOT:-/var/www/ilkkun-mobile}"
MON="$APP/server/lib/adminMonitoring.mjs"
ROUTES="$APP/server/lib/routes/jobsRoutes.mjs"

if [[ ! -f "$MON" ]]; then
  echo "missing $MON" >&2
  exit 1
fi

echo ">>> patch $MON"
python3 - <<'PY'
from pathlib import Path
import re

path = Path("/var/www/ilkkun-mobile/server/lib/adminMonitoring.mjs")
text = path.read_text(encoding="utf-8")
new_fn = '''export async function readMonitorSegmentList(segment, deps) {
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
    return rows.map(jobFromPgRow).filter(Boolean);
  } catch (e) {
    console.error(`[monitor] ${segment} table read failed`, e);
    return [];
  }
}'''
pat = r"export async function readMonitorSegmentList\(segment, deps\) \{[\s\S]*?\n\}"
if not re.search(pat, text):
    raise SystemExit("readMonitorSegmentList block not found — already patched or unexpected file")
text = re.sub(pat, new_fn + "\n", text, count=1)
path.write_text(text, encoding="utf-8")
print("adminMonitoring.mjs OK")
PY

if [[ -f "$ROUTES" ]]; then
  echo ">>> patch $ROUTES monitorReadDeps"
  if ! grep -q 'readJobsFile,' "$ROUTES" || ! grep -A8 'const monitorReadDeps' "$ROUTES" | grep -q readJobsFile; then
    python3 - <<'PY'
from pathlib import Path
import re
path = Path("/var/www/ilkkun-mobile/server/lib/routes/jobsRoutes.mjs")
text = path.read_text(encoding="utf-8")
old = """const monitorReadDeps = {
  getRemoteConfigPool,
  useMobileJobsIsolationStorage,
  readJobsForPublicApi,
  menuTableName,
  jobFromPgRow,
};"""
new = """const monitorReadDeps = {
  getRemoteConfigPool,
  useMobileJobsIsolationStorage,
  readJobsForPublicApi,
  readJobsFile,
  applyPublicJobsOutputPipeline,
  menuTableName,
  jobFromPgRow,
};"""
if old not in text and new in text:
    print("jobsRoutes monitorReadDeps already OK")
elif old in text:
    text = text.replace(old, new, 1)
    text = text.replace(
        "list = await readJobsForPublicApi();",
        "list = await readJobsForPublicApi({ readJobsFile, applyPublicJobsOutputPipeline });",
        1,
    )
    path.write_text(text, encoding="utf-8")
    print("jobsRoutes.mjs OK")
else:
    print("jobsRoutes: manual check monitorReadDeps / readJobsForPublicApi() call")
PY
  else
    echo "jobsRoutes monitorReadDeps already has readJobsFile"
  fi
fi

echo ">>> restart ilkkun-node"
systemctl restart ilkkun-node
sleep 3
TOKEN=$(grep -E '^ILKKUN_ADMIN_TOKEN=' "$APP/.env" 2>/dev/null | cut -d= -f2- | tr -d '\r"'"'" || true)
if [[ -n "$TOKEN" ]]; then
  for seg in product-auction errand; do
    code=$(curl -sS -o /dev/null -w '%{http_code}' \
      -H "Authorization: Bearer $TOKEN" \
      "http://127.0.0.1:8888/api/admin/realtime-monitoring/$seg" || echo 000)
    echo "  $seg: HTTP $code"
  done
else
  echo "  (skip curl — ILKKUN_ADMIN_TOKEN not in .env)"
fi
echo "Done."
