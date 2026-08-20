#!/usr/bin/env bash
# 빌드 → dist 동기화 한 번에 (Git Bash / WSL / macOS / Linux)
#   chmod +x scripts/build-deploy.sh
#   npm run build:deploy:unix
#
#   DEPLOY_SSH_TARGET=user@host DEPLOY_REMOTE_PATH=/var/www/app npm run build:deploy:unix

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

export DEPLOY_SSH_TARGET="${DEPLOY_SSH_TARGET:-root@175.126.82.222}"
export DEPLOY_REMOTE_PATH="${DEPLOY_REMOTE_PATH:-/var/www/ilkkun-admin}"

echo ">>> npm run build"
npm run build

export SKIP_BUILD=1
exec "$ROOT/scripts/deploy.sh"
