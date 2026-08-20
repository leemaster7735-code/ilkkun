#!/usr/bin/env bash
# ilkkun-node 가 /var/www/ilkkun-api 를 쓰는데 server/ 가 불완전할 때
# (예: bannerRoutes.mjs 누락 → ERR_MODULE_NOT_FOUND crash loop)
#
#   sudo bash /var/www/ilkkun-mobile/deploy/fix-ilkkun-api-server-sync.sh
#
set -euo pipefail

API_ROOT="${ILKKUN_API_ROOT:-/var/www/ilkkun-api}"
MOBILE_ROOT="${ILKKUN_MOBILE_ROOT:-/var/www/ilkkun-mobile}"
SRC="${MOBILE_ROOT}/server"
DST="${API_ROOT}/server"

if [[ ! -f "${SRC}/index.mjs" ]]; then
  echo "[!!] ${SRC}/index.mjs 없음 — PC에서 npm run deploy:node -- -AppRoot ${API_ROOT}"
  exit 2
fi

echo ">>> stop ilkkun-node"
systemctl stop ilkkun-node || true

echo ">>> rsync ${SRC}/ -> ${DST}/"
mkdir -p "${DST}"
rsync -a "${SRC}/" "${DST}/"

if [[ ! -f "${DST}/lib/routes/bannerRoutes.mjs" ]]; then
  echo "[!!] bannerRoutes.mjs still missing after sync"
  exit 3
fi

# .env: api 쪽 DB URL 을 mobile 에도 (systemd 가 mobile 을 쓸 때)
if [[ -f "${API_ROOT}/.env" ]] && [[ -f "${MOBILE_ROOT}/.env" ]]; then
  if ! grep -q '^ILKKUN_DATABASE_URL=' "${MOBILE_ROOT}/.env" 2>/dev/null; then
    line=$(grep '^ILKKUN_DATABASE_URL=' "${API_ROOT}/.env" || true)
    if [[ -n "${line}" ]]; then
      echo "${line}" >> "${MOBILE_ROOT}/.env"
      echo ">>> appended ILKKUN_DATABASE_URL to ${MOBILE_ROOT}/.env"
    fi
  fi
fi

echo ">>> restart ilkkun-node"
systemctl restart ilkkun-node
sleep 2

if curl -sfS "http://127.0.0.1:8888/api/health" >/dev/null; then
  echo "[OK] GET /api/health"
else
  echo "[!!] Node still down"
  journalctl -u ilkkun-node -n 30 --no-pager || true
  exit 4
fi

code=$(curl -sS -o /dev/null -w '%{http_code}' -X POST "http://127.0.0.1:8888/api/registrations/login" \
  -H 'Content-Type: application/json' \
  -d '{"username":"probe","password":"x"}' || echo "000")
echo "[..] POST /registrations/login → ${code} (401/400 이면 정상)"
