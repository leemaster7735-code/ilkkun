#!/usr/bin/env bash
# ilkkun-node 를 /var/www/ilkkun-mobile (전체 앱·node_modules·services) 로 고정.
# /var/www/ilkkun-api 는 server/ 만 두고 WD 로 쓰면 @ilkkun/* · services/ 누락으로 crash.
#
#   sudo bash /var/www/ilkkun-mobile/deploy/fix-ilkkun-node-use-mobile-root.sh
#
set -euo pipefail

MOBILE_ROOT="${ILKKUN_MOBILE_ROOT:-/var/www/ilkkun-mobile}"
API_ENV="${ILKKUN_API_ENV:-/var/www/ilkkun-api/.env}"
MOBILE_ENV="${MOBILE_ROOT}/.env"

if [[ ! -f "${MOBILE_ROOT}/server/index.mjs" ]]; then
  echo "[!!] ${MOBILE_ROOT}/server/index.mjs 없음"
  exit 2
fi

echo ">>> merge .env (api → mobile)"
if [[ -f "${API_ENV}" ]]; then
  touch "${MOBILE_ENV}"
  for key in ILKKUN_DATABASE_URL DATABASE_URL ILKKUN_ADMIN_TOKEN PORT HOST JWT_SECRET; do
    line=$(grep -m1 "^${key}=" "${API_ENV}" 2>/dev/null || true)
    if [[ -n "${line}" ]]; then
      if grep -q "^${key}=" "${MOBILE_ENV}" 2>/dev/null; then
        sed -i "s|^${key}=.*|${line}|" "${MOBILE_ENV}"
      else
        echo "${line}" >> "${MOBILE_ENV}"
      fi
    fi
  done
fi
grep -q '^PORT=' "${MOBILE_ENV}" 2>/dev/null || echo 'PORT=8888' >> "${MOBILE_ENV}"
grep -q '^HOST=' "${MOBILE_ENV}" 2>/dev/null || echo 'HOST=127.0.0.1' >> "${MOBILE_ENV}"

if [[ ! -f "${MOBILE_ROOT}/services/errand/errandMatchHistoryRules.mjs" ]]; then
  echo "[!!] ${MOBILE_ROOT}/services/errand/ 없음 — PC deploy:node 필요"
  exit 3
fi

if [[ ! -d "${MOBILE_ROOT}/node_modules" ]] || [[ ! -d "${MOBILE_ROOT}/node_modules/express" ]]; then
  echo ">>> npm ci --omit=dev (${MOBILE_ROOT})"
  cd "${MOBILE_ROOT}"
  if command -v npm >/dev/null 2>&1; then
    npm ci --omit=dev || npm install --omit=dev
  else
    echo "[!!] npm 없음 — Node 의존성 설치 후 재실행"
    exit 4
  fi
fi

# monorepo @ilkkun/api (file:../packages/ilkkun-api)
if [[ ! -d "${MOBILE_ROOT}/node_modules/@ilkkun/api" ]]; then
  PKG_SRC="$(dirname "${MOBILE_ROOT}")/packages/ilkkun-api"
  if [[ -d "${PKG_SRC}" ]]; then
    echo ">>> npm install file:packages/ilkkun-api"
    cd "${MOBILE_ROOT}"
    npm install "file:${PKG_SRC}" --omit=dev --no-save || true
  else
    echo "[WARN] node_modules/@ilkkun/api 없음 — server 일부 import 실패 가능"
  fi
fi

echo ">>> systemd → WorkingDirectory=${MOBILE_ROOT}"
ILKKUN_APP_ROOT="${MOBILE_ROOT}" bash "$(dirname "$0")/fix-ilkkun-node-service-path.sh"
