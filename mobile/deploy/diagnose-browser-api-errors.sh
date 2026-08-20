#!/bin/sh
# 브라우저 Network 빨간 줄과 대응하는 API 점검
#   sudo sh /var/www/ilkkun-mobile/deploy/diagnose-browser-api-errors.sh
set -eu

BASE="${1:-https://ilkkun.store}"

check() {
  name="$1"
  path="$2"
  code=$(curl -sS -o /dev/null -w '%{http_code}' "${BASE}${path}" || echo "000")
  echo "$name -> $code  ($path)"
}

echo "=== $BASE ==="
check "guin" "/api/guin"
check "health" "/api/health"
check "auth/status (구번들)" "/api/auth/status"
check "page-notices" "/api/mobile-page-notices"
check "page-banners/top" "/api/mobile-banners/top"
check "config sidebar" "/api/config/prefix/admin.sidebar"
check "config dashboard" "/api/config/prefix/mobile.dashboard"
check "config sidemenu" "/api/config/prefix/mobile.sidemenu"
check "config payment" "/api/config/prefix/mobile.payment"
echo ""
echo "SSE(200이어도 DevTools에 빨간 줄처럼 보일 수 있음):"
check "config stream" "/api/config/stream"
check "jobs events stream" "/api/jobs/events/stream"
