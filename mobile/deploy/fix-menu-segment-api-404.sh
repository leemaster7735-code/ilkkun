#!/usr/bin/env bash
# alba / store-transfer / lease — HTTPS 404 복구 (Node 라우트 + Nginx 프록시)
#   sudo bash /var/www/ilkkun-mobile/deploy/fix-menu-segment-api-404.sh
set -eu

MOBILE_ROOT="${ILKKUN_MOBILE_ROOT:-/var/www/ilkkun-mobile}"
SNIP_SRC="$MOBILE_ROOT/deploy/snippets/ilkkun-menu-segment-api.conf"
NGINX_REF="$MOBILE_ROOT/deploy/nginx-ilkkun-site.conf"
SNIP_DST=/etc/nginx/snippets/ilkkun-menu-segment-api.conf

endpoints=(/api/gujik /api/alba /api/daily /api/store-transfer /api/lease /api/auction)

echo "=== 1) Node :8888 (라우트 등록 여부) ==="
node_ok=1
for ep in "${endpoints[@]}"; do
  code=$(curl -sS -o /dev/null -w '%{http_code}' "http://127.0.0.1:8888${ep}" || echo "000")
  echo "  GET :8888${ep} -> $code"
  if [ "$code" = "404" ] || [ "$code" = "000" ]; then
    node_ok=0
  fi
done

if [ "$node_ok" -eq 0 ]; then
  echo ""
  echo "[조치 A] Node 코드가 옛 버전입니다. PC에서:"
  echo "  cd mobile && npm run deploy:node"
  echo "서버에서:"
  echo "  sudo systemctl restart ilkkun-node"
  echo "  (또는: sudo systemctl restart ilkun-node — 유닛 이름 확인: systemctl status ilkkun-node)"
fi

echo ""
echo "=== 2) Nginx location (HTTPS 프록시) ==="
SITE=""
for cand in /etc/nginx/sites-enabled/ilkkun /etc/nginx/sites-enabled/ilkkun.store; do
  if [ -e "$cand" ]; then
    SITE="$(readlink -f "$cand" 2>/dev/null || echo "$cand")"
    break
  fi
done
SITE="${SITE:-/etc/nginx/sites-available/ilkkun}"

need_nginx=0
for ep in /api/gujik /api/alba /api/daily /api/store-transfer /api/lease; do
  if [ -f "$SITE" ] && grep -q "location \^~ $ep" "$SITE" 2>/dev/null; then
    echo "  [OK] $SITE has $ep"
  else
    echo "  [!!] $SITE missing $ep"
    need_nginx=1
  fi
done

if [ "$need_nginx" -eq 1 ]; then
  echo ""
  echo "[조치 B] Nginx 반영"
  if [ -f "$NGINX_REF" ]; then
    echo "  전체 conf 복사: $NGINX_REF -> /etc/nginx/sites-available/ilkkun"
    cp "$NGINX_REF" /etc/nginx/sites-available/ilkkun
    ln -sf /etc/nginx/sites-available/ilkkun /etc/nginx/sites-enabled/ilkkun
  elif [ -f "$SNIP_SRC" ]; then
    echo "  snippet 설치: $SNIP_DST"
    cp "$SNIP_SRC" "$SNIP_DST"
    if ! grep -q 'ilkkun-menu-segment-api.conf' "$SITE" 2>/dev/null; then
      echo "  $SITE 에 include 한 줄 추가 필요 (location /api/ 위):"
      echo "    include $SNIP_DST;"
    fi
  else
    echo "  FAIL: $NGINX_REF 없음 — PC에서 deploy:node 먼저"
    exit 2
  fi
  nginx -t
  systemctl reload nginx
fi

echo ""
echo "=== 3) HTTPS 재확인 ==="
for ep in "${endpoints[@]}"; do
  curl -sS -o /dev/null -w "  GET https://ilkkun.store${ep} -> %{http_code}\n" "https://ilkkun.store${ep}" || true
done
echo "기대: 네 경로 모두 200 (또는 304). :8888 만 200이고 HTTPS 404면 Nginx, 둘 다 404면 Node 재배포."
