#!/bin/sh
# 구 ilkkun vhost 에 5대 메뉴 Node 프록시만 끼워 넣기 (전체 conf 교체 없이)
#   sudo sh /var/www/ilkkun-mobile/deploy/install-five-menu-nginx-snippet.sh
set -eu

SRC="${ILKKUN_SNIPPET_SRC:-/var/www/ilkkun-mobile/deploy/snippets/ilkkun-five-menu-api.conf}"
DEST="/etc/nginx/snippets/ilkkun-five-menu-api.conf"
SITE="${ILKKUN_NGINX_SITE:-/etc/nginx/sites-available/ilkkun}"
MARK="ilkkun-five-menu-api.conf"

if [ ! -f "$SRC" ]; then
  echo "FAIL: missing $SRC"
  echo "PC에서: scp C:\\ilkkun\\mobile\\deploy\\snippets\\ilkkun-five-menu-api.conf root@서버:/var/www/ilkkun-mobile/deploy/snippets/"
  exit 2
fi

mkdir -p /etc/nginx/snippets
cp "$SRC" "$DEST"
chmod 644 "$DEST"

if [ ! -f "$SITE" ]; then
  echo "FAIL: missing $SITE"
  exit 3
fi

if grep -q "$MARK" "$SITE" 2>/dev/null; then
  echo "OK: $SITE already includes $MARK"
else
  echo ">>> insert include into $SITE"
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
  ' "$SITE" > "$TMP" && mv "$TMP" "$SITE"
  if ! grep -q "$MARK" "$SITE"; then
    echo "WARN: auto-insert failed — 수동으로 443 server 블록 안에 다음 한 줄 추가:"
    echo "    include /etc/nginx/snippets/ilkkun-five-menu-api.conf;"
    exit 4
  fi
fi

nginx -t
systemctl reload nginx

echo ""
echo "=== verify ==="
grep -c 'api/guin' "$DEST" || true
nginx -T 2>/dev/null | grep 'api/guin' | head -3 || echo "(nginx -T 에 api/guin 없음 — sudo nginx -T 로 재확인)"
curl -sS -o /dev/null -w 'Node :8888/api/guin -> %{http_code}\n' http://127.0.0.1:8888/api/guin || true
curl -sS -o /dev/null -w 'Node :8888/api/daily -> %{http_code}\n' http://127.0.0.1:8888/api/daily || true
curl -sS -o /dev/null -w 'HTTPS ilkkun.store/api/guin -> %{http_code}\n' https://ilkkun.store/api/guin || true
curl -sS -o /dev/null -w 'Node :8888/api/gujik -> %{http_code}\n' http://127.0.0.1:8888/api/gujik || true
curl -sS -o /dev/null -w 'HTTPS ilkkun.store/api/gujik -> %{http_code}\n' https://ilkkun.store/api/gujik || true
curl -sS -o /dev/null -w 'HTTPS ilkkun.store/api/daily -> %{http_code}\n' https://ilkkun.store/api/daily || true
