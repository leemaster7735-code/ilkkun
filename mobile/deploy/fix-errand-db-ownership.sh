#!/usr/bin/env bash
# errand_* 테이블 OWNER → ILKKUN_DATABASE_URL 의 current_user (이전 postgres 수동 적용 복구)
#
# 서버에서:
#   sudo bash /var/www/ilkkun-mobile/deploy/fix-errand-db-ownership.sh
# PC에서:
#   npm run deploy:db -- -SkipUpload   (run-remote-sql-migrations.ps1 에 동일 로직 포함)

set -euo pipefail

APP_ROOT="${APP_ROOT:-/var/www/ilkkun-mobile}"
ENV_FILE="$APP_ROOT/.env"
DB_URL=""
if [ -f "$ENV_FILE" ]; then
  DB_URL="$(grep -E '^ILKKUN_DATABASE_URL=' "$ENV_FILE" | head -1 | cut -d= -f2- | tr -d '\r' || true)"
fi
if [ -z "$DB_URL" ] && [ -f "$ENV_FILE" ]; then
  DB_URL="$(grep -E '^DATABASE_URL=' "$ENV_FILE" | head -1 | cut -d= -f2- | tr -d '\r' || true)"
fi
if [ -z "$DB_URL" ]; then
  echo "ILKKUN_FAIL missing ILKKUN_DATABASE_URL in $ENV_FILE"
  exit 20
fi

APP_DB_USER="$(psql "$DB_URL" -Atqc "select current_user;" | tr -d '\r\n')"
APP_DB_NAME="$(psql "$DB_URL" -Atqc "select current_database();" | tr -d '\r\n')"
echo ">>> align errand_* OWNER -> $APP_DB_USER (db=$APP_DB_NAME)"

if [ "$(id -u)" -eq 0 ]; then
  PSQL=(sudo -u postgres psql -d "$APP_DB_NAME" -v ON_ERROR_STOP=1)
elif command -v sudo >/dev/null 2>&1 && id postgres >/dev/null 2>&1; then
  PSQL=(sudo -u postgres psql -d "$APP_DB_NAME" -v ON_ERROR_STOP=1)
else
  echo "ILKKUN_FAIL run as root or with sudo access to postgres user"
  exit 21
fi

"${PSQL[@]}" <<EOSQL
ALTER TABLE IF EXISTS public.errand_driver_locations OWNER TO "$APP_DB_USER";
ALTER TABLE IF EXISTS public.errand_driver_active_trips OWNER TO "$APP_DB_USER";
ALTER TABLE IF EXISTS public.errand_dispatch_runs OWNER TO "$APP_DB_USER";
ALTER TABLE IF EXISTS public.errand_dispatch_candidates OWNER TO "$APP_DB_USER";
ALTER TABLE IF EXISTS public.errand_dispatch_acceptances OWNER TO "$APP_DB_USER";
ALTER TABLE IF EXISTS public.errand_proposals OWNER TO "$APP_DB_USER";
EOSQL

echo "OK: errand table ownership"
