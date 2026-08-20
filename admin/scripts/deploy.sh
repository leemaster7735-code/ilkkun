#!/usr/bin/env bash
# 빌드 후 정적 파일을 원격 서버로 배포 (Linux / macOS / WSL / Git Bash)
#
# 환경 변수 (또는 아래 기본값):
#   DEPLOY_SSH_TARGET   예: deploy@your-server.com
#   DEPLOY_REMOTE_PATH  예: /var/www/ilkkun-admin  (웹 루트에 dist 내용이 올라가는 경로)
#
# 사용:
#   chmod +x scripts/deploy.sh
#   ./scripts/deploy.sh
#   DEPLOY_SSH_TARGET=user@host DEPLOY_REMOTE_PATH=/var/www/ilkkun-admin ./scripts/deploy.sh
#
# 원격 디렉터리는 미리 생성: ssh user@host "sudo mkdir -p /var/www/ilkkun-admin && sudo chown \$USER:\$USER /var/www/ilkkun-admin"
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [[ "${SKIP_BUILD:-}" != "1" ]]; then
  echo ">>> npm run build"
  npm run build
else
  echo ">>> SKIP_BUILD=1 — using existing dist/"
fi

DIST="$ROOT/dist"
if [[ ! -d "$DIST" ]]; then
  echo "ERROR: dist 폴더가 없습니다." >&2
  exit 1
fi

TARGET="${DEPLOY_SSH_TARGET:-}"
REMOTE="${DEPLOY_REMOTE_PATH:-/var/www/ilkkun-admin}"

if [[ -z "$TARGET" ]]; then
  echo ""
  echo "빌드 완료: $DIST"
  echo "배포하려면:"
  echo "  export DEPLOY_SSH_TARGET=user@your-server"
  echo "  export DEPLOY_REMOTE_PATH=$REMOTE"
  echo "  ./scripts/deploy.sh"
  exit 0
fi

echo ">>> sync dist/ -> ${TARGET}:${REMOTE}/"
if command -v rsync >/dev/null 2>&1; then
  rsync -avz --delete "$DIST/" "${TARGET}:${REMOTE}/"
else
  echo "(rsync 없음) scp 사용"
  ssh "${TARGET}" "mkdir -p '${REMOTE}'"
  scp -r "$DIST"/* "${TARGET}:${REMOTE}/"
fi

if [[ -n "${DEPLOY_SSH_POST_CMD:-}" ]]; then
  echo ">>> ssh post: ${DEPLOY_SSH_POST_CMD}"
  ssh "${TARGET}" "${DEPLOY_SSH_POST_CMD}"
fi

echo ">>> 배포 완료: ${TARGET}:${REMOTE}"
