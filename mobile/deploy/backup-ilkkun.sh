#!/usr/bin/env bash
# PostgreSQL 덤프(-Fc) + server/data 아카이브 → /var/backups/ilkkun
#
# 서버에 덮어쓰기 (예):
#   scp deploy/backup-ilkkun.sh root@서버:/var/www/ilkkun-api/deploy/backup-ilkkun.sh
#   ssh root@서버 'chmod +x /var/www/ilkkun-api/deploy/backup-ilkkun.sh'
#
# 실행 (root):
#   cd /var/www/ilkkun-api && sudo APP_ROOT=/var/www/ilkkun-api PGDATABASE=ilkkun bash deploy/backup-ilkkun.sh
#
# 환경변수:
#   APP_ROOT     Node 앱 루트 (기본 /var/www/ilkkun-api)
#   BACKUP_ROOT  백업 저장 디렉터리 (기본 /var/backups/ilkkun)
#   PGDATABASE   pg_dump 대상 DB 이름 (기본 ilkkun)

set -uo pipefail

if [[ "${EUID:-0}" -ne 0 ]]; then
  echo "root 로 실행하세요: sudo APP_ROOT=/var/www/ilkkun-api PGDATABASE=ilkkun bash $0"
  exit 1
fi

APP_ROOT="${APP_ROOT:-/var/www/ilkkun-api}"
BACKUP_ROOT="${BACKUP_ROOT:-/var/backups/ilkkun}"
PGDATABASE="${PGDATABASE:-ilkkun}"
TS=$(date +%Y%m%d_%H%M)

mkdir -p "$BACKUP_ROOT"
# pg_dump -f 는 postgres 유저가 직접 쓰므로 디렉터리 쓰기 권한 필요
chown postgres:postgres "$BACKUP_ROOT"
chmod 750 "$BACKUP_ROOT"

if ! sudo -u postgres pg_dump -d "$PGDATABASE" -Fc -f "$BACKUP_ROOT/ilkkun_${PGDATABASE}_${TS}.dump"; then
  echo "[오류] pg_dump 실패 — DB 이름(PGDATABASE=$PGDATABASE)·postgres 접속 확인"
  exit 1
fi

if [[ -d "$APP_ROOT/server/data" ]]; then
  tar czf "$BACKUP_ROOT/server_data_${TS}.tar.gz" -C "$APP_ROOT" server/data
  echo "[OK] server/data → $BACKUP_ROOT/server_data_${TS}.tar.gz"
else
  echo "[건너뜀] $APP_ROOT/server/data 없음"
fi

echo "[OK] DB → $BACKUP_ROOT/ilkkun_${PGDATABASE}_${TS}.dump"

find "$BACKUP_ROOT" -type f -mtime +14 -delete 2>/dev/null || true
