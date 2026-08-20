#!/usr/bin/env bash
# 서버에 그대로 붙여넣기 가능 — alba / store-transfer / lease HTTPS 404 복구
#   curl -sSL 없이: nano 로 저장 후  sudo bash ON-SERVER-menu-segment-404.sh
set -eu

UP="${ILKKUN_NGINX_UPSTREAM:-ilkkun_node_api}"
SITE=""
for cand in /etc/nginx/sites-enabled/ilkkun /etc/nginx/sites-enabled/ilkkun.store; do
  [ -e "$cand" ] || continue
  SITE="$(readlink -f "$cand")"
  break
done
SITE="${SITE:-/etc/nginx/sites-available/ilkkun}"
[ -f "$SITE" ] || { echo "FAIL: nginx site not found: $SITE"; exit 2; }

patch_file="$(mktemp)"
cat >"$patch_file" <<PATCH
    location ^~ /api/alba {
        proxy_pass http://${UP};
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_set_header Authorization \$http_authorization;
        client_max_body_size 5m;
    }

    location ^~ /api/store-transfer {
        proxy_pass http://${UP};
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_set_header Authorization \$http_authorization;
        client_max_body_size 5m;
    }

    location ^~ /api/lease {
        proxy_pass http://${UP};
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_set_header Authorization \$http_authorization;
        client_max_body_size 5m;
    }

PATCH

if grep -q 'location \^~ /api/alba' "$SITE"; then
  echo "[OK] nginx already has /api/alba in $SITE"
else
  echo ">>> insert 3 locations after /api/auction block in $SITE"
  awk -v block="$(cat "$patch_file")" '
    /location \^~ \/api\/auction/ { ina=1 }
    ina && /^[[:space:]]*}[[:space:]]*$/ && !done {
      print
      print block
      done=1
      next
    }
    { print }
  ' "$SITE" >"${SITE}.new"
  cp "$SITE" "${SITE}.bak.$(date +%s)"
  mv "${SITE}.new" "$SITE"
  nginx -t
  systemctl reload nginx
  echo "[OK] nginx reloaded"
fi
rm -f "$patch_file"

echo ""
echo "=== Node :8888 (라우트 없으면 PC deploy:node 필요) ==="
for ep in /api/alba /api/store-transfer /api/lease; do
  c=$(curl -sS -o /dev/null -w '%{http_code}' "http://127.0.0.1:8888${ep}" || echo 000)
  echo "  :8888${ep} -> $c"
done
if ! grep -q "app.get('/api/alba'" /var/www/ilkkun-mobile/server/index.mjs 2>/dev/null; then
  echo "[!!] index.mjs 에 /api/alba 없음 → PC: cd mobile && npm run deploy:node"
  echo "     서버: sudo systemctl restart ilkkun-node"
fi

echo ""
echo "=== HTTPS ==="
for ep in /api/auction /api/alba /api/store-transfer /api/lease; do
  curl -sS -o /dev/null -w "  https://ilkkun.store${ep} -> %{http_code}\n" "https://ilkkun.store${ep}" || true
done
