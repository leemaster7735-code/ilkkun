#!/usr/bin/env bash
# 매칭내역(MH) DB 전부 삭제 — Linux 서버용 (PowerShell 불필요)
#
#   cd /var/www/ilkkun-mobile
#   bash deploy/purge-match-history-all.sh          # 미리보기
#   bash deploy/purge-match-history-all.sh --apply  # 실제 삭제 + ilkkun-node 재시작
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

APPLY=0
if [[ "${1:-}" == "--apply" ]]; then
  APPLY=1
fi

if [[ ! -f server/scripts/purge-match-history-all.mjs ]]; then
  echo "FAIL: server/scripts/purge-match-history-all.mjs 없음 — git pull 또는 scp 로 최신 코드 배포 후 다시 실행"
  exit 1
fi

if [[ -f .env ]]; then
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
fi

if [[ -z "${ILKKUN_DATABASE_URL:-}" && -z "${DATABASE_URL:-}" ]]; then
  echo "WARN: .env 에 ILKKUN_DATABASE_URL 또는 DATABASE_URL 이 없습니다."
  echo "      jobs.json 만 지우게 되며 운영 PG 는 그대로일 수 있습니다."
fi

export DRY_RUN=1
node server/scripts/purge-match-history-all.mjs

if [[ "$APPLY" -ne 1 ]]; then
  echo ""
  echo "실제 삭제: bash deploy/purge-match-history-all.sh --apply"
  exit 0
fi

export DRY_RUN=0
export CONFIRM_PURGE=match-history-all
node server/scripts/purge-match-history-all.mjs

if command -v systemctl >/dev/null 2>&1; then
  sudo systemctl restart ilkkun-node || true
fi

echo "Done. 앱에서 매칭내역 탭을 나갔다 다시 들어가세요."
