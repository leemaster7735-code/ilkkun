#!/usr/bin/env bash
# 서버(SSH)에서 실행: 공지 API 502 원인 좁히기
set -euo pipefail

echo "=== 1) Node 직접 (8888) ==="
curl -sS -o /dev/null -w "HTTP %{http_code}\n" "http://127.0.0.1:8888/api/mobile-page-notices" || echo "curl 실패"

echo "=== 2) 이 머신의 Nginx(443)로만 요청 (앞단 CDN/LB 우회) ==="
curl -sk -o /dev/null -w "HTTP %{http_code}\n" --resolve "ilkkun.store:443:127.0.0.1" "https://ilkkun.store/api/mobile-page-notices" || echo "curl 실패"

echo "=== 3) 8888 리슨 여부 ==="
ss -tlnp 2>/dev/null | grep 8888 || netstat -tlnp 2>/dev/null | grep 8888 || echo "(ss/netstat 없음 — 수동 확인)"

echo "=== 4) 활성 설정에 mobile-page-notices 있는지 ==="
if command -v nginx >/dev/null; then
  sudo nginx -T 2>/dev/null | grep -n "mobile-page-notices" || echo "nginx -T 에 mobile-page-notices 없음 — 다른 vhost/미적용 가능"
else
  echo "nginx 명령 없음"
fi

echo "=== 5) Nginx 에러 로그 (최근 upstream 메시지) ==="
for f in /var/log/nginx/error.log /var/log/nginx/ilkkun.error.log; do
  if [[ -r "$f" ]]; then
    echo "--- $f ---"
    sudo tail -n 25 "$f" | grep -iE "upstream|8888|mobile-page|connect\(\)|refused|timed out" || sudo tail -n 8 "$f"
  fi
done

echo "=== 끝 ==="
echo "해석: (1)이 200이 아니면 Node/포트 문제. (1)은 200인데 (2)가 502면 Nginx location/upstream 문제. (1)(2) 모두 200인데 외부 curl만 502면 앞단 프록시/CDN."
