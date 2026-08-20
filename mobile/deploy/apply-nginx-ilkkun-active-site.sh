#!/usr/bin/env bash
# ilkkun.store HTTPS 가 실제로 쓰는 vhost 에 5대 메뉴 Node 프록시 반영
#   sudo bash /var/www/ilkkun-mobile/deploy/apply-nginx-ilkkun-active-site.sh
set -eu

SRC="${ILKKUN_NGINX_REF:-/var/www/ilkkun-mobile/deploy/nginx-ilkkun-site.conf}"
AVAIL_ILKKUN=/etc/nginx/sites-available/ilkkun
AVAIL_STORE=/etc/nginx/sites-available/ilkkun.store
ENABLED=/etc/nginx/sites-enabled/ilkkun
ENABLED_STORE=/etc/nginx/sites-enabled/ilkkun.store

if [ ! -f "$SRC" ]; then
  echo "FAIL: missing $SRC — PC에서 npm run deploy:node 먼저"
  exit 2
fi

echo ">>> copy $SRC -> $AVAIL_ILKKUN"
cp "$SRC" "$AVAIL_ILKKUN"

echo ">>> symlink sites-enabled/ilkkun"
ln -sf "$AVAIL_ILKKUN" "$ENABLED"

# ilkkun.store 이름으로만 쓰는 환경 호환
if [ -e "$ENABLED_STORE" ] || [ -e "$AVAIL_STORE" ]; then
  echo ">>> also copy -> $AVAIL_STORE (ilkkun.store 별칭)"
  cp "$SRC" "$AVAIL_STORE"
  ln -sf "$AVAIL_STORE" "$ENABLED_STORE"
fi

nginx -t
systemctl reload nginx

echo ""
echo ">>> verify (5대 메뉴 + 세그먼트 API)"
for ep in /api/guin /api/auction /api/alba /api/store-transfer /api/lease /api/errand; do
  curl -sS -o /dev/null -w "  Node  :8888${ep} -> %{http_code}\n" "http://127.0.0.1:8888${ep}" || true
  curl -sS -o /dev/null -w "  HTTPS ilkkun.store${ep} -> %{http_code}\n" "https://ilkkun.store${ep}" || true
done
echo "기대: 모두 200 (또는 304). :8888=200 & HTTPS=404 → Nginx. 둘 다 404 → systemctl restart ilkkun-node + deploy:node."
