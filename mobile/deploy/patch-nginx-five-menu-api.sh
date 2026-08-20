#!/usr/bin/env bash
# ilkkun.store nginx — 5대 메뉴·auth·배너가 Node(8888)로 가는지 점검
#   sudo bash /var/www/ilkkun-mobile/deploy/patch-nginx-five-menu-api.sh
set -eu

REF="${ILKKUN_NGINX_REF:-/var/www/ilkkun-mobile/deploy/nginx-ilkkun-site.conf}"
SITE="${ILKKUN_NGINX_SITE:-}"

if [ -z "$SITE" ]; then
  for cand in /etc/nginx/sites-enabled/ilkkun /etc/nginx/sites-enabled/ilkkun.store /etc/nginx/sites-available/ilkkun /etc/nginx/sites-available/ilkkun.store; do
    if [ -f "$cand" ] || [ -L "$cand" ]; then
      SITE="$(readlink -f "$cand" 2>/dev/null || echo "$cand")"
      break
    fi
  done
fi
SITE="${SITE:-/etc/nginx/sites-available/ilkkun}"

echo "=== nginx 5대 메뉴 API 점검 ==="
echo "ACTIVE_SITE=$SITE"
echo "sites-enabled:"
ls -la /etc/nginx/sites-enabled/ 2>/dev/null || true
echo ""

need=0
for loc in '/api/guin' '/api/auction' '/api/alba' '/api/store-transfer' '/api/lease' '/api/errand' '/api/jobs' '/api/auth/' '/api/mobile-banners'; do
  if [ -f "$SITE" ] && grep -q "location \^~ $loc" "$SITE" 2>/dev/null; then
    echo "[OK] $SITE has location ^~ $loc"
  else
    echo "[!!] $SITE missing location ^~ $loc"
    need=1
  fi
done

echo ""
echo "=== nginx -T (실제 로드된 api/guin) ==="
nginx -T 2>/dev/null | grep -n 'location.*api/guin' | head -5 || echo "(api/guin 없음 — 다른 vhost가 HTTPS 처리 중)"

if [ "$need" -eq 1 ]; then
  echo ""
  echo "조치: 활성 사이트에 최신 conf 반영"
  echo "  sudo bash /var/www/ilkkun-mobile/deploy/apply-nginx-ilkkun-active-site.sh"
fi

echo ""
echo "=== Node :8888 / HTTPS ==="
for ep in /api/guin /api/auction /api/alba /api/store-transfer /api/lease; do
  curl -sS -o /dev/null -w "  :8888${ep} -> %{http_code}\n" "http://127.0.0.1:8888${ep}" || true
  curl -sS -o /dev/null -w "  https://ilkkun.store${ep} -> %{http_code}\n" "https://ilkkun.store${ep}" || true
done
