#!/bin/bash
set -euo pipefail
set -a
[ -f /var/www/ilkkun-mobile/.env ] && . /var/www/ilkkun-mobile/.env
set +a
CONN="${ILKKUN_DATABASE_URL:-${DATABASE_URL:-}}"
if [ -z "$CONN" ]; then
  echo NO_DATABASE_URL
  exit 1
fi
psql "$CONN" -At -c "SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name LIKE 'mobile_jobs_%' ORDER BY 1;"
for t in mobile_jobs_recruit mobile_jobs_search mobile_jobs_daily mobile_jobs_alba mobile_jobs_match; do
  psql "$CONN" -At -c "SELECT '${t} total='||count(*) FROM ${t};"
  psql "$CONN" -At -c "SELECT '${t} active='||count(*) FROM ${t} WHERE coalesce(body->>'isDeleted','false') NOT IN ('true','1');"
done
echo '--- search sample ---'
psql "$CONN" -c "SELECT id, body->>'type' AS type, body->>'page' AS page, body->>'name' AS name, updated_at FROM mobile_jobs_search ORDER BY updated_at DESC LIMIT 5;"
echo '--- daily sample ---'
psql "$CONN" -c "SELECT id, body->>'type' AS type, body->>'page' AS page, body->>'employmentType' AS emp, body->>'name' AS name FROM mobile_jobs_daily ORDER BY updated_at DESC LIMIT 5;"
echo '--- alba sample ---'
psql "$CONN" -c "SELECT id, body->>'type' AS type, body->>'page' AS page, body->>'employmentType' AS emp, body->>'name' AS name FROM mobile_jobs_alba ORDER BY updated_at DESC LIMIT 5;"
echo '--- match sample ---'
psql "$CONN" -c "SELECT id, body->>'matchSourcePage' AS msp, body->>'employmentType' AS emp, body->>'isMatchHistory' AS mh, body->>'status' AS st, body->>'name' AS name FROM mobile_jobs_match WHERE coalesce(body->>'isDeleted','false') NOT IN ('true','1') ORDER BY updated_at DESC LIMIT 10;"
