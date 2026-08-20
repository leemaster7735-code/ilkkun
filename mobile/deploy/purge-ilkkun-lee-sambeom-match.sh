#!/usr/bin/env bash
# 스크린샷 건: 기업 일꾼시스템 ↔ 신청자 이삼범 매칭내역 삭제
#   cd /var/www/ilkkun-mobile && bash deploy/purge-ilkkun-lee-sambeom-match.sh
#   cd /var/www/ilkkun-mobile && bash deploy/purge-ilkkun-lee-sambeom-match.sh --apply
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
[[ -f .env ]] && set -a && source .env && set +a

export OWNER_NAME="${OWNER_NAME:-일꾼시스템}"
export APPLICANT_NAME="${APPLICANT_NAME:-이삼범}"

if [[ "${1:-}" == "--apply" ]]; then
  export DRY_RUN=0
  export CONFIRM_PURGE=by-parties
else
  export DRY_RUN=1
fi

node server/scripts/purge-match-history-by-parties.mjs

if [[ "${1:-}" == "--apply" ]]; then
  sudo systemctl restart ilkkun-node 2>/dev/null || true
  echo "완료. 앱 매칭내역 탭을 나갔다 다시 열어 주세요."
fi
