#!/usr/bin/env bash
# 서버에서: bash diagnose-nginx-ilkkun.sh
# (레포의 deploy/에 있거나, 내용만 복사해 실행)
set +e
echo "=== 1) 디스크의 ilkkun 파일 ==="
ILKKUN="/etc/nginx/sites-available/ilkkun"
if [[ -f "$ILKKUN" ]]; then
  echo "File: $ILKKUN  lines: $(wc -l < "$ILKKUN")"
  grep -n "server_name\|listen \|mobile/assets\|default_server" "$ILKKUN" | head -40
else
  echo "MISSING: $ILKKUN"
fi
echo ""
echo "=== 2) sites-enabled 링크 ==="
ls -la /etc/nginx/sites-enabled/ilkkun 2>/dev/null || echo "no sites-enabled/ilkkun"
readlink -f /etc/nginx/sites-enabled/ilkkun 2>/dev/null
echo ""
echo "=== 3) 병합 설정에 ilkkun.store / mobile/assets ==="
OUT="$(nginx -T 2>/dev/null)"
echo "$OUT" | grep -c "server_name ilkkun.store" || true
echo -n "mobile/assets occurrences in nginx -T: "
echo "$OUT" | grep -c "mobile/assets" || true
echo ""
echo "=== 4) listen 80 default_server (중복이면 의심) ==="
echo "$OUT" | grep -E "listen.*80.*default_server" || echo "(none matched)"
echo ""
echo "=== 5) listen 443 ssl (앞부분만) ==="
echo "$OUT" | grep -E "listen.*443" | head -20
echo ""
echo "=== 결론 ==="
# shellcheck disable=SC2155
MC=$(echo "$OUT" | grep -c "mobile/assets" || true)
SN=$(echo "$OUT" | grep -c "server_name ilkkun.store" || true)
if [[ "$MC" -eq 0 ]] || [[ "$SN" -eq 0 ]]; then
  echo "문제: nginx -T에 ilkkun.store 또는 mobile/assets가 없음 → sites-available/ilkkun 내용이 레포의 nginx-ilkkun-site.conf와 다르거나, include가 안 됨."
  echo "조치: PC에서 Get-Content ... | ssh ... tee /etc/nginx/sites-available/ilkkun 실행 후 다시 이 스크립트 실행."
else
  echo "설정은 로드된 것으로 보임. 그래도 500이면: curl -v -H 'Host: ilkkun.store' http://127.0.0.1/ 및 error.log 확인."
fi
