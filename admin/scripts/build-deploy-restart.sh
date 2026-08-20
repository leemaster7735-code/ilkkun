#!/usr/bin/env bash
# 빌드 → dist 동기화 → 원격 후처리(기본: nginx reload)
#   npm run deploy:restart:unix
#
#   DEPLOY_SSH_TARGET=user@host DEPLOY_REMOTE_PATH=/var/www/ilkkun-admin npm run deploy:restart:unix
#   DEPLOY_SSH_POST_CMD='sudo systemctl restart ilkkun-node' npm run deploy:restart:unix
#   DEPLOY_SSH_SKIP equivalent: 빈 문자열이면 post 생략하려면 아래 한 줄 주석 처리 후 deploy.sh 직접 호출

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

export DEPLOY_SSH_TARGET="${DEPLOY_SSH_TARGET:-root@175.126.82.222}"
export DEPLOY_REMOTE_PATH="${DEPLOY_REMOTE_PATH:-/var/www/ilkkun-admin}"
export DEPLOY_SSH_POST_CMD="${DEPLOY_SSH_POST_CMD:-sudo nginx -s reload}"

echo ">>> npm run build"
npm run build

export SKIP_BUILD=1
exec "$ROOT/scripts/deploy.sh"
