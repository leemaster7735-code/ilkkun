#!/usr/bin/env bash
set -euo pipefail
ENV_FILE=/var/www/ilkkun-mobile/.env
DB_URL=$(grep -E '^ILKKUN_DATABASE_URL=' "$ENV_FILE" | head -1 | cut -d= -f2- | tr -d '\r' || true)
if [ -z "$DB_URL" ]; then
  DB_URL=$(grep -E '^DATABASE_URL=' "$ENV_FILE" | head -1 | cut -d= -f2- | tr -d '\r' || true)
fi
if [ -z "$DB_URL" ]; then
  echo "No DB URL in $ENV_FILE" >&2
  exit 1
fi
psql "$DB_URL" -v ON_ERROR_STOP=1 -f /tmp/017_menu_match_tables.sql
echo "OK: tables + data migrate"
# VIEW 소유자가 postgres 인 경우
if [ -f /tmp/017b_menu_match_view.sql ]; then
  sudo -u postgres psql -d ilkkun -v ON_ERROR_STOP=1 -f /tmp/017b_menu_match_view.sql
  echo "OK: unified view"
fi
