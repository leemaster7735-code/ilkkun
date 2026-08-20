#!/usr/bin/env bash
# 서버에서: bash /var/www/ilkkun-mobile/deploy/diagnose-five-menu-api.sh
set -euo pipefail

APP="${ILKKUN_APP_ROOT:-/var/www/ilkkun-mobile}"
NGINX_SITE="${ILKKUN_NGINX_SITE:-/etc/nginx/sites-available/ilkkun.store}"

echo "=== Ilkkun 5대 메뉴 API 진단 ==="
echo "APP=$APP"
echo ""

echo "--- Node 프로세스 ---"
systemctl is-active ilkkun-node 2>/dev/null || echo "(ilkkun-node unit 없음)"
curl -sS -o /dev/null -w "GET :8888/api/health → %{http_code}\n" "http://127.0.0.1:8888/api/health" || echo "health FAIL"
curl -sS -o /dev/null -w "GET :8888/api/auth/status → %{http_code}\n" "http://127.0.0.1:8888/api/auth/status" || true
curl -sS -o /dev/null -w "GET :8888/api/jobs → %{http_code}\n" "http://127.0.0.1:8888/api/jobs" || true
curl -sS -o /dev/null -w "GET :8888/api/guin → %{http_code}\n" "http://127.0.0.1:8888/api/guin" || true
curl -sS -o /dev/null -w "GET :8888/api/jobs/matches → %{http_code}\n" "http://127.0.0.1:8888/api/jobs/matches" || true
echo ""

echo "--- 배포된 server 코드 (라우트 문자열) ---"
if [[ -f "$APP/server/index.mjs" ]]; then
  grep -n "api/guin\|api/jobs/matches\|registerFiveMenuApiAliases" "$APP/server/index.mjs" | head -20 || echo "(패턴 없음 → 구버전 index.mjs)"
else
  echo "[!!] $APP/server/index.mjs 없음"
fi
if [[ -f "$APP/server/lib/fiveMenuApiAliases.mjs" ]]; then
  echo "[OK] fiveMenuApiAliases.mjs 있음"
else
  echo "[!!] fiveMenuApiAliases.mjs 없음 → PC에서 npm run deploy:node 필요"
fi
echo ""

echo "--- nginx guin/auction/errand 프록시 ---"
if [[ -f "$NGINX_SITE" ]]; then
  if grep -q "location \^~ /api/guin" "$NGINX_SITE"; then
    echo "[OK] $NGINX_SITE 에 location ^~ /api/guin 있음"
  else
    echo "[!!] $NGINX_SITE 에 /api/guin 없음 → conf 갱신 후 nginx reload"
    if [[ -f "$APP/deploy/nginx-ilkkun-site.conf" ]]; then
      echo "    후보: sudo cp $APP/deploy/nginx-ilkkun-site.conf $NGINX_SITE"
    fi
  fi
  if grep -q "location \^~ /api/auth/" "$NGINX_SITE"; then
    echo "[OK] $NGINX_SITE 에 location ^~ /api/auth/ 있음"
  else
    echo "[!!] $NGINX_SITE 에 /api/auth/ → Node 없음 → GET /api/auth/status 가 Spring 404"
    echo "    deploy/nginx-ilkkun-site.conf 반영 또는 location ^~ /api/auth/ { proxy_pass :8888; } 추가"
  fi
else
  echo "[!!] nginx site 없음: $NGINX_SITE"
  echo "    실제 경로: ls /etc/nginx/sites-enabled/"
fi

echo ""
echo "=== 조치 요약 ==="
echo "1) :8888/api/guin 이 404 → PC: cd mobile && npm run deploy:node  후 ilkkun-node 재시작"
echo "2) :8888 은 200인데 https 404 → nginx conf 반영 (위 cp) && sudo nginx -t && sudo systemctl reload nginx"
