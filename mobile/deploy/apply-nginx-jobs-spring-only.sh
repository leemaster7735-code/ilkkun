#!/usr/bin/env bash
# /api/jobs · /api/match · /api/matches 가 Spring 인지 확인·패치 (rewrite 사용 안 함)
set -euo pipefail
CONF="${1:-/etc/nginx/sites-available/ilkkun}"

for needle in '/api/jobs' '/api/match' '/api/matches'; do
  if ! grep -A3 "location \\^~ ${needle}" "$CONF" | grep -q 'ilkkun_spring_api'; then
    sed -i "/location \\^~ \\/api\\/jobs/,/^[[:space:]]*}/ s|proxy_pass http://ilkkun_node_api|proxy_pass http://ilkkun_spring_api|" "$CONF" 2>/dev/null || true
    sed -i "/location \\^~ \\/api\\/match/,/^[[:space:]]*}/ s|proxy_pass http://ilkkun_node_api|proxy_pass http://ilkkun_spring_api|" "$CONF" 2>/dev/null || true
    sed -i "/location \\^~ \\/api\\/matches/,/^[[:space:]]*}/ s|proxy_pass http://ilkkun_node_api|proxy_pass http://ilkkun_spring_api|" "$CONF" 2>/dev/null || true
  fi
done

nginx -t
systemctl reload nginx
grep -A2 'location \^~ /api/jobs' "$CONF"
