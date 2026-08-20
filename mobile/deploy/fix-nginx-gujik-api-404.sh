#!/bin/sh
# GET https://ilkkun.store/api/gujik → Spring 404 복구
set -eu

SITE="${ILKKUN_NGINX_SITE:-/etc/nginx/sites-available/ilkkun}"

if [ ! -f "$SITE" ]; then
  echo "FAIL: missing $SITE"
  exit 2
fi

cp "$SITE" "${SITE}.bak.$(date +%Y%m%d%H%M%S)"

# snippet include + inline location 중복 → reload 불가. include 제거 후 inline 만 사용.
if grep -q 'include /etc/nginx/snippets/ilkkun-five-menu-api.conf;' "$SITE"; then
  echo ">>> remove duplicate snippet include"
  sed -i '/include \/etc\/nginx\/snippets\/ilkkun-five-menu-api.conf;/d' "$SITE"
fi

if grep -q 'location \^~ /api/gujik' "$SITE"; then
  echo "OK: /api/gujik already present"
else
  echo ">>> insert /api/gujik before /api/seekers"
  awk '
    /# 레거시 구버전 번들 — GET \/api\/seekers/ && !done {
      print "    location ^~ /api/gujik {"
      print "        proxy_pass http://ilkkun_node_api;"
      print "        include proxy_params;"
      print "        proxy_http_version 1.1;"
      print "        proxy_set_header Authorization $http_authorization;"
      print "        client_max_body_size 5m;"
      print "    }"
      print ""
      done=1
    }
    { print }
  ' "$SITE" > "${SITE}.tmp" && mv "${SITE}.tmp" "$SITE"
fi

nginx -t
systemctl reload nginx

echo ""
curl -sS -o /dev/null -w 'Node :8888/api/gujik -> %{http_code}\n' http://127.0.0.1:8888/api/gujik || true
curl -sS -o /dev/null -w 'HTTPS /api/gujik -> %{http_code}\n' https://ilkkun.store/api/gujik || true
