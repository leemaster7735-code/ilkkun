#!/usr/bin/env bash
# 운영 점검(DB/Node/백업) 원샷 스크립트
# 사용:
#   cd /var/www/ilkkun-api
#   sudo APP_ROOT=/var/www/ilkkun-api BACKUP_ROOT=/var/backups/ilkkun bash deploy/db-ops-check.sh

set -euo pipefail

APP_ROOT="${APP_ROOT:-/var/www/ilkkun-api}"
APP_ENV_FILE="${APP_ENV_FILE:-$APP_ROOT/.env}"
BACKUP_ROOT="${BACKUP_ROOT:-/var/backups/ilkkun}"
SERVICE_NAME="${SERVICE_NAME:-ilkkun-node}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:8888/api/health}"

OK_COUNT=0
WARN_COUNT=0
FAIL_COUNT=0
WARN_ITEMS=()
FAIL_ITEMS=()

ok() {
  OK_COUNT=$((OK_COUNT + 1))
  printf '[OK] %s\n' "$1"
}
warn() {
  WARN_COUNT=$((WARN_COUNT + 1))
  WARN_ITEMS+=("$1")
  printf '[WARN] %s\n' "$1"
}
fail() {
  FAIL_COUNT=$((FAIL_COUNT + 1))
  FAIL_ITEMS+=("$1")
  printf '[FAIL] %s\n' "$1"
}

echo "== ilkkun 운영 점검 =="
echo "APP_ROOT=$APP_ROOT"
echo "APP_ENV_FILE=$APP_ENV_FILE"
echo "BACKUP_ROOT=$BACKUP_ROOT"
echo "SERVICE_NAME=$SERVICE_NAME"
echo ""

if systemctl is-active --quiet "$SERVICE_NAME"; then
  ok "systemd 서비스 활성: $SERVICE_NAME"
else
  fail "systemd 서비스 비활성: $SERVICE_NAME"
fi

if [[ ! -f "$APP_ENV_FILE" ]]; then
  fail ".env 파일이 없습니다: $APP_ENV_FILE"
fi

db_url=""
if [[ -f "$APP_ENV_FILE" ]]; then
  db_url_line="$(grep -E '^ILKKUN_DATABASE_URL=' "$APP_ENV_FILE" || true)"
  if [[ -z "$db_url_line" ]]; then
    fail "ILKKUN_DATABASE_URL 이 .env에 없습니다."
  else
    db_url="${db_url_line#ILKKUN_DATABASE_URL=}"
    if [[ -z "$db_url" ]]; then
      fail "ILKKUN_DATABASE_URL 값이 비어 있습니다."
    else
      ok ".env 에 ILKKUN_DATABASE_URL 존재"
    fi
  fi
fi

if [[ -n "$db_url" ]] && psql "$db_url" -v ON_ERROR_STOP=1 -Atqc "select current_user || '@' || current_database();" >/tmp/ilkkun_db_check.out 2>/tmp/ilkkun_db_check.err; then
  ident="$(tr -d '\r\n' </tmp/ilkkun_db_check.out)"
  ok "DB 연결 성공: ${ident:-unknown}"
else
  if [[ -n "$db_url" ]]; then
    fail "DB 연결 실패 (28P01 여부 확인 필요)"
    sed -n '1,3p' /tmp/ilkkun_db_check.err || true
  else
    warn "DB 연결 테스트 건너뜀(ILKKUN_DATABASE_URL 없음)"
  fi
fi

if curl -sfS -o /dev/null "$HEALTH_URL"; then
  ok "Node health 성공: $HEALTH_URL"
else
  fail "Node health 실패: $HEALTH_URL"
fi

if [[ -d "$BACKUP_ROOT" ]]; then
  latest_dump="$(ls -1t "$BACKUP_ROOT"/ilkkun_*.dump 2>/dev/null | head -n 1 || true)"
  latest_data="$(ls -1t "$BACKUP_ROOT"/server_data_*.tar.gz 2>/dev/null | head -n 1 || true)"

  if [[ -n "$latest_dump" ]]; then
    ok "최신 DB 백업: $(basename "$latest_dump")"
  else
    warn "DB 백업 파일 없음: $BACKUP_ROOT/ilkkun_*.dump"
  fi

  if [[ -n "$latest_data" ]]; then
    ok "최신 server/data 백업: $(basename "$latest_data")"
  else
    warn "server/data 백업 파일 없음: $BACKUP_ROOT/server_data_*.tar.gz"
  fi
else
  warn "백업 디렉터리가 없습니다: $BACKUP_ROOT"
fi

echo ""
echo "== 최근 node 로그(에러 키워드) =="
journalctl -u "$SERVICE_NAME" -n 120 --no-pager | grep -E "28P01|password authentication failed|FATAL" || echo "(최근 인증 에러 없음)"

echo ""
echo "== 요약 =="
echo "OK=$OK_COUNT WARN=$WARN_COUNT FAIL=$FAIL_COUNT"

if [[ "$WARN_COUNT" -gt 0 ]]; then
  echo ""
  echo "[WARN 목록]"
  for item in "${WARN_ITEMS[@]}"; do
    echo " - $item"
  done
fi

if [[ "$FAIL_COUNT" -gt 0 ]]; then
  echo ""
  echo "[FAIL 목록]"
  for item in "${FAIL_ITEMS[@]}"; do
    echo " - $item"
  done
  echo ""
  echo "완료: FAIL 항목부터 조치 후 재실행하세요."
  exit 2
fi

echo ""
echo "완료: 치명 오류 없음(FAIL=0). WARN 항목만 필요 시 조치하세요."
