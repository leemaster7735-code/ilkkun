#!/usr/bin/env bash
# 반복 테스트 — 구인·4메뉴·매칭내역 DB 초기화
#
#   cd /var/www/ilkkun-mobile
#   bash deploy/reset-test-recruit-data.sh          # 미리보기
#   bash deploy/reset-test-recruit-data.sh --apply  # 실제 삭제 + Node 재시작
#
#   SCOPE=mh bash deploy/reset-test-recruit-data.sh --apply   # MH만
#
# PC에서 pipe 실행(bash -s) 시 $0 이 파일 경로가 아니므로 ILKKUN_MOBILE_ROOT 사용.
set -euo pipefail

if [[ -n "${BASH_SOURCE[0]:-}" && "${BASH_SOURCE[0]}" != "-" && "${BASH_SOURCE[0]}" != "bash" && -f "${BASH_SOURCE[0]}" ]]; then
  ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
else
  ROOT="${ILKKUN_MOBILE_ROOT:-/var/www/ilkkun-mobile}"
fi

cd "$ROOT" || { echo "[reset] cd failed: $ROOT" >&2; exit 2; }

if [[ ! -f server/scripts/reset-test-recruit-data.mjs ]]; then
  echo "[reset] missing: $ROOT/server/scripts/reset-test-recruit-data.mjs" >&2
  echo "[reset] PC에서: npm run ship:production -- -SkipWeb" >&2
  exit 2
fi

[[ -f .env ]] && set -a && source .env && set +a
[[ -f server/.env ]] && set -a && source server/.env && set +a
API_ENV="${ILKKUN_API_ENV:-/var/www/ilkkun-api/.env}"
if [[ -z "${ILKKUN_DATABASE_URL:-}" && -z "${DATABASE_URL:-}" && -f "$API_ENV" ]]; then
  set -a && source "$API_ENV" && set +a
fi

export SCOPE="${SCOPE:-recruit}"
export DRY_RUN=1
node server/scripts/reset-test-recruit-data.mjs

if [[ "${1:-}" != "--apply" ]]; then
  echo ""
  echo "실제 삭제: bash deploy/reset-test-recruit-data.sh --apply"
  exit 0
fi

export DRY_RUN=0
export CONFIRM_RESET=test-recruit
node server/scripts/reset-test-recruit-data.mjs
sudo systemctl restart ilkkun-node 2>/dev/null || true
echo "Done."
