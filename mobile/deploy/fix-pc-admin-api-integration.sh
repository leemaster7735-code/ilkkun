#!/usr/bin/env bash
# PC 관리자 API 연동 — 격리 테이블 관제 필터·부동산 목록 복구
set -eu
APP="${APP_ROOT:-/var/www/ilkkun-mobile}"

echo ">>> node syntax"
node --check "$APP/server/lib/adminMonitoring.mjs"
node --check "$APP/server/lib/jobUtils.mjs"
node --check "$APP/server/lib/routes/jobsRoutes.mjs"
node --check "$APP/server/index.mjs"

echo ">>> restart ilkkun-node"
systemctl restart ilkkun-node
sleep 4

TOKEN=$(grep -E '^ILKKUN_ADMIN_TOKEN=' "$APP/.env" 2>/dev/null | cut -d= -f2- | tr -d '\r"' || true)
if [ -z "$TOKEN" ]; then
  echo "WARN: ILKKUN_ADMIN_TOKEN missing — skip admin probes"
  exit 0
fi

probe() {
  label="$1"
  path="$2"
  code=$(curl -sS -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $TOKEN" "http://127.0.0.1:8888${path}" || echo 000)
  echo "${label}:${code}"
}

probe auction "/api/admin/realtime-monitoring/product-auction"
probe errand "/api/admin/realtime-monitoring/errand"
probe store "/api/admin/realtime-monitoring/store-transfer"
probe lease "/api/admin/realtime-monitoring/store-lease"
probe realestate "/api/admin/real-estate/listings"
probe live "/api/admin/live-matching"
probe complete "/api/admin/jobs/realtime-complete?matchSourcePage=%EA%B5%AC%EC%9D%B8"
probe stats "/api/stats/dashboard?range=today"

echo ">>> public list parity (same DB source)"
probe pub_auction "/api/auction"
probe pub_errand "/api/errand"
probe pub_store "/api/store-transfer"
probe pub_lease "/api/lease"

echo "Done. Deploy admin SPA from PC: cd ilkkun/admin && npm run deploy"
