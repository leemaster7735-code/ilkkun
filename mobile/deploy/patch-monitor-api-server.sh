#!/usr/bin/env bash
# PC관리자 상품경매/심부름 관제 500 — jobsRoutes direct import + jobsStorageDeps + adminMonitoring fatal guard
set -euo pipefail
APP="${ILKKUN_APP_ROOT:-/var/www/ilkkun-mobile}"
ROUTES="$APP/server/lib/routes/jobsRoutes.mjs"
INDEX="$APP/server/index.mjs"
MON="$APP/server/lib/adminMonitoring.mjs"

echo ">>> 1) jobsRoutes — import adminMonitoring helpers directly"
python3 <<PY
from pathlib import Path
p = Path("$ROUTES")
t = p.read_text(encoding="utf-8")
imp = """import {
  filterMonitorJobsBySegment,
  buildRealtimeMonitoringMapBundle,
  readMonitorSegmentList,
} from '../adminMonitoring.mjs';
"""
anchor = "import { ERRAND_CATEGORY_CANONICAL } from '../../../services/errand/errandMatchHistoryRules.mjs';"
if "from '../adminMonitoring.mjs'" not in t:
    t = t.replace(anchor, anchor + "\\n" + imp, 1)
    print("  added adminMonitoring import")
else:
    print("  adminMonitoring import already present")
# remove from deps destructuring (optional duplicates)
for line in (
    "    readMonitorSegmentList,\\n",
    "    filterMonitorJobsBySegment,\\n",
    "    buildRealtimeMonitoringMapBundle,\\n",
):
    t = t.replace(line, "")
p.write_text(t, encoding="utf-8")
PY

echo ">>> 2) index.mjs — pass jobsStorageDeps to createJobsRouter"
python3 <<PY
from pathlib import Path
p = Path("$INDEX")
t = p.read_text(encoding="utf-8")
if "  jobsStorageDeps," in t and "createJobsRouter" in t:
    print("  jobsStorageDeps already in createJobsRouter")
else:
    t = t.replace(
        "  hourlyConcurrentStore,\\n  readMonitorSegmentList,",
        "  hourlyConcurrentStore,\\n  jobsStorageDeps,",
        1,
    )
    t = t.replace(
        "  hourlyConcurrentStore,\\n  filterMonitorJobsBySegment,",
        "  hourlyConcurrentStore,\\n  jobsStorageDeps,",
        1,
    )
    if "  jobsStorageDeps," not in t.split("createJobsRouter")[1].split("}));")[0]:
        t = t.replace(
            "  hourlyConcurrentStore,\\n}));",
            "  hourlyConcurrentStore,\\n  jobsStorageDeps,\\n}));",
            1,
        )
    p.write_text(t, encoding="utf-8")
    print("  index.mjs patched")
PY

echo ">>> 3) jobsRoutes — destructure jobsStorageDeps"
python3 <<PY
from pathlib import Path
p = Path("$ROUTES")
t = p.read_text(encoding="utf-8")
if "    jobsStorageDeps," in t:
    print("  jobsStorageDeps already in destructuring")
else:
    t = t.replace(
        "    isRemoteConfigPostgres,\\n    DATA_DIR,",
        "    isRemoteConfigPostgres,\\n    jobsStorageDeps,\\n    DATA_DIR,",
        1,
    )
    p.write_text(t, encoding="utf-8")
    print("  jobsRoutes jobsStorageDeps added")
PY

echo ">>> 4) adminMonitoring — outer try/catch on readMonitorSegmentList"
python3 <<PY
from pathlib import Path
p = Path("$MON")
t = p.read_text(encoding="utf-8")
if "readMonitorSegmentList fatal" in t:
    print("  adminMonitoring fatal guard already present")
elif "export async function readMonitorSegmentList(segment, deps) {" in t:
    t = t.replace(
        "export async function readMonitorSegmentList(segment, deps) {\\n  const {",
        "export async function readMonitorSegmentList(segment, deps) {\\n  try {\\n  const {",
        1,
    )
    # append fatal catch before final closing brace of function
    marker = "    console.error(\`[monitor] \${segment} table read failed\`, e);\\n    return [];\\n  }\\n}"
    repl = marker + "\\n  } catch (fatal) {\\n    console.error('[monitor] readMonitorSegmentList fatal', segment, fatal);\\n    return [];\\n  }\\n}"
    if marker in t:
        t = t.replace(marker, repl, 1)
        p.write_text(t, encoding="utf-8")
        print("  adminMonitoring patched")
    else:
        print("  adminMonitoring: manual outer try/catch needed")
PY

node --check "$INDEX"
node --check "$ROUTES"
node --check "$MON"

systemctl restart ilkkun-node
sleep 4

TOKEN=$(grep -E '^ILKKUN_ADMIN_TOKEN=' "$APP/.env" 2>/dev/null | cut -d= -f2- | tr -d '\r"' || true)
echo ">>> 5) probe"
for seg in product-auction errand; do
  echo "--- $seg ---"
  curl -sS -H "Authorization: Bearer $TOKEN" \
    "http://127.0.0.1:8888/api/admin/realtime-monitoring/$seg" | head -c 400
  echo
done
