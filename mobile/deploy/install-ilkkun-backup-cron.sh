#!/usr/bin/env bash
# root crontab 에 ilkkun DB·server/data 자동 백업 한 줄을 추가합니다. (중복 시 스킵)
# 사용: sudo bash /var/www/ilkkun-api/deploy/install-ilkkun-backup-cron.sh
#
# 수동으로 한 줄만 넣고 싶으면 deploy/cron-ilkkun-backup.line 파일 내용을 복사하세요.

set -euo pipefail

if [[ "${EUID:-0}" -ne 0 ]]; then
  echo "root 로 실행: sudo bash $0"
  exit 1
fi

CRON_LINE='15 3 * * * cd /var/www/ilkkun-api && /usr/bin/env APP_ROOT=/var/www/ilkkun-api PGDATABASE=ilkkun /bin/bash deploy/backup-ilkkun.sh >>/var/log/ilkkun-pg-backup.log 2>&1'

if crontab -l 2>/dev/null | grep -Fq 'deploy/backup-ilkkun.sh'; then
  echo "[건너뜀] 이미 등록된 백업 cron 이 있습니다."
  crontab -l | grep -F 'backup-ilkkun.sh' || true
  exit 0
fi

( crontab -l 2>/dev/null || true; echo "$CRON_LINE" ) | crontab -
echo "[OK] 자동 백업 cron 을 등록했습니다. 확인:"
crontab -l
