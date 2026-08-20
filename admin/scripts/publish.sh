#!/usr/bin/env bash
# 한방 배포 (Linux / macOS / WSL / Git Bash): npm ci → build → rsync/scp
# chmod +x scripts/publish.sh && ./scripts/publish.sh

set -euo pipefail

# ========= 여기만 수정 =========
DEPLOY_SSH_TARGET="${DEPLOY_SSH_TARGET:-root@175.126.82.222}"
DEPLOY_REMOTE_PATH="${DEPLOY_REMOTE_PATH:-/var/www/ilkkun-admin}"
USE_NPM_CI="${USE_NPM_CI:-1}"
# ===============================

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [[ "$USE_NPM_CI" == "1" ]]; then
  echo ">>> npm ci"
  npm ci
else
  echo ">>> npm install"
  npm install
fi

echo ">>> npm run build"
npm run build

export DEPLOY_SSH_TARGET
export DEPLOY_REMOTE_PATH
export SKIP_BUILD=1
"$ROOT/scripts/deploy.sh"
