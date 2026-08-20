#!/bin/sh
# GET /api/users/:loginId/signup-address → Spring 404 복구 (Node registrationApi)
set -eu

SITE="${ILKKUN_NGINX_SITE:-/etc/nginx/sites-available/ilkkun}"

if [ ! -f "$SITE" ]; then
  echo "FAIL: missing $SITE"
  exit 2
fi

cp "$SITE" "${SITE}.bak.$(date +%Y%m%d%H%M%S)"

if grep -q 'signup-address' "$SITE"; then
  echo "OK: signup-address location already present"
else
  echo ">>> insert signup-address proxy after /api/users/me/"
  awk '
    /location \^~ \/api\/users\/me\// { in_me=1 }
    in_me && /^[[:space:]]*}[[:space:]]*$/ && !done {
      print
      print ""
      print "    # 매칭 지도 — 타 회원 가입 주소·좌표 (Node registrationApi; Spring 미구현)"
      print "    location ~ ^/api/users/[^/]+/signup-address$ {"
      print "        proxy_pass http://ilkkun_node_api;"
      print "        include proxy_params;"
      print "        proxy_http_version 1.1;"
      print "        proxy_set_header Authorization $http_authorization;"
      print "    }"
      done=1
      in_me=0
      next
    }
    { print }
  ' "$SITE" > "${SITE}.tmp" && mv "${SITE}.tmp" "$SITE"
fi

nginx -t
systemctl reload nginx

echo ""
curl -sS -o /dev/null -w 'Node :8888 signup-address -> %{http_code}\n' \
  http://127.0.0.1:8888/api/users/test/signup-address || true
curl -sS -o /dev/null -w 'HTTPS signup-address -> %{http_code}\n' \
  https://ilkkun.store/api/users/test/signup-address || true
echo "기대: Node·HTTPS 모두 401(인증 없음). HTTPS 404면 nginx 블록 미반영."
