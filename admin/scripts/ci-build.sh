#!/usr/bin/env bash
# 빌드 서버 / CI에서 사용: 의존성 설치 후 프로덕션 빌드
# 사용: chmod +x scripts/ci-build.sh && ./scripts/ci-build.sh
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [[ -f package-lock.json ]]; then
  npm ci
else
  npm install
fi

npm run build

echo "OK: dist -> $ROOT/dist"
