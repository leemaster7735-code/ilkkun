#!/usr/bin/env bash
# ilkkun-node 가 WorkingDirectory=/var/www/ilkkun-mobile 인데
# deploy:admin-node 만 /var/www/ilkkun-api/server 에 올린 경우 — 운영 경로로 동기화
#
#   sudo bash /var/www/ilkkun-mobile/deploy/sync-node-server-ilkkun-api-to-mobile.sh
#   sudo systemctl restart ilkkun-node

set -euo pipefail
SRC="${ILKKUN_API_SERVER:-/var/www/ilkkun-api/server}"
DST="${ILKKUN_MOBILE_SERVER:-/var/www/ilkkun-mobile/server}"

if [ ! -f "$SRC/index.mjs" ]; then
  echo "FAIL: missing $SRC/index.mjs"
  exit 1
fi

mkdir -p "$DST/lib"
rsync -a --delete "$SRC/" "$DST/"
echo "OK: synced $SRC -> $DST"
grep -rl 'v3-20260530-ultimate-cleanup' "$DST" | head -3 || true
