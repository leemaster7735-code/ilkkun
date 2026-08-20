#!/usr/bin/env bash
# 모노레포 루트(ilkkun)에서 관리자·모바일 순차 빌드 (Unix / WSL / macOS).
# 선행 검증은 PR CI의 `reusable-verify-all.yml` 과 같이 기본적으로 `npm run verify:all` 입니다.
# 사용:  bash deploy/build-all.sh
#        bash deploy/build-all.sh --skip-verify
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [[ "${1:-}" != "--skip-verify" ]]; then
  echo ">> npm run verify:all"
  npm run verify:all
fi

echo ">> admin npm run build"
npm run build --prefix admin

echo ">> mobile npm run build"
npm run build --prefix mobile

echo "Done."
