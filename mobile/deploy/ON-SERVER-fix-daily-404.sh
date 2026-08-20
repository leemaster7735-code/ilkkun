#!/usr/bin/env bash
# 일당 GET /api/daily → 404 (Spring) 복구 — Nginx에 ^~ /api/daily → Node(8888)
# 서버에서:
#   sudo bash /var/www/ilkkun-mobile/deploy/ON-SERVER-fix-daily-404.sh
set -eu

MOBILE_ROOT="${ILKKUN_MOBILE_ROOT:-/var/www/ilkkun-mobile}"
FIVE="$MOBILE_ROOT/deploy/snippets/ilkkun-five-menu-api.conf"
SEG="$MOBILE_ROOT/deploy/snippets/ilkkun-menu-segment-api.conf"

echo "=== 1) Node :8888 (라우트 있어야 200) ==="
code_node=$(curl -sS -o /dev/null -w '%{http_code}' http://127.0.0.1:8888/api/daily || echo 000)
echo "  GET :8888/api/daily -> $code_node"
if [ "$code_node" = "404" ] || [ "$code_node" = "000" ]; then
  echo "  [!!] Node에 /api/daily 없음 — PC: cd mobile && npm run deploy:node"
  echo "       서버: sudo systemctl restart ilkkun-node"
fi

echo ""
echo "=== 2) Nginx snippet (daily location) ==="
if [ -f "$FIVE" ]; then
  sudo mkdir -p /etc/nginx/snippets
  sudo cp "$FIVE" /etc/nginx/snippets/ilkkun-five-menu-api.conf
  sudo chmod 644 /etc/nginx/snippets/ilkkun-five-menu-api.conf
  echo "  [OK] installed ilkkun-five-menu-api.conf (guin·daily·alba·…)"
elif [ -f "$SEG" ]; then
  if ! grep -q 'location \^~ /api/daily' "$SEG" 2>/dev/null; then
    echo "  [!!] $SEG 에 /api/daily 없음 — PC에서 mobile 레포 최신 deploy:node 후 재실행"
    exit 2
  fi
  sudo mkdir -p /etc/nginx/snippets
  sudo cp "$SEG" /etc/nginx/snippets/ilkkun-menu-segment-api.conf
  sudo chmod 644 /etc/nginx/snippets/ilkkun-menu-segment-api.conf
  echo "  [OK] installed ilkkun-menu-segment-api.conf"
else
  echo "  FAIL: snippets 없음 — PC: npm run deploy:node 또는 scp deploy/snippets/"
  exit 2
fi

SITE=""
for cand in /etc/nginx/sites-enabled/ilkkun /etc/nginx/sites-enabled/ilkkun.store; do
  if [ -e "$cand" ]; then
    SITE="$(readlink -f "$cand" 2>/dev/null || echo "$cand")"
    break
  fi
done
SITE="${SITE:-/etc/nginx/sites-available/ilkkun}"
MARK="ilkkun-five-menu-api.conf"

if [ ! -f "$SITE" ]; then
  echo "  FAIL: nginx site 없음: $SITE"
  exit 3
fi

if grep -q "$MARK" "$SITE" 2>/dev/null; then
  echo "  [OK] $SITE already includes five-menu snippet"
else
  echo "  >>> $SITE 에 include 삽입"
  TMP="$(mktemp)"
  awk -v mark="$MARK" '
    /listen[[:space:]]+443/ { in443=1 }
    in443 && /client_max_body_size/ && !done {
      print
      print ""
      print "    include /etc/nginx/snippets/" mark ";"
      done=1
      next
    }
    { print }
  ' "$SITE" > "$TMP" && sudo mv "$TMP" "$SITE"
  if ! grep -q "$MARK" "$SITE" 2>/dev/null; then
    echo "  수동 추가 (location /api/ 보다 위):"
    echo "    include /etc/nginx/snippets/ilkkun-five-menu-api.conf;"
    exit 4
  fi
fi

if ! grep -q 'location \^~ /api/daily' /etc/nginx/snippets/ilkkun-five-menu-api.conf 2>/dev/null \
   && ! grep -q 'location \^~ /api/daily' "$SITE" 2>/dev/null; then
  echo "  [!!] active config에 api/daily location 없음"
  echo "  전체 conf 교체: sudo cp $MOBILE_ROOT/deploy/nginx-ilkkun-site.conf $SITE"
  exit 5
fi

sudo nginx -t
sudo systemctl reload nginx

echo ""
echo "=== 3) HTTPS 확인 (Express 헤더 = Node) ==="
for ep in /api/daily /api/alba /api/guin; do
  hdr=$(curl -sSI "https://ilkkun.store${ep}" | tr -d '\r' | grep -iE '^HTTP/|^X-Powered-By' | tr '\n' ' ')
  code=$(curl -sS -o /dev/null -w '%{http_code}' "https://ilkkun.store${ep}")
  echo "  $ep -> $code | $hdr"
done
echo ""
echo "기대: daily·alba·guin 모두 HTTP 200 + X-Powered-By: Express"
echo "daily만 404면 nginx -T | grep api/daily 로 실제 vhost 확인"
