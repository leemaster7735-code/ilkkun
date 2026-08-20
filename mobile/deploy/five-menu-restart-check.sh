#!/usr/bin/env bash
# 배포·재시작 후 5대 메뉴 API 동작 확인
#   sudo bash /var/www/ilkkun-mobile/deploy/five-menu-restart-check.sh
set -euo pipefail

ROOT="${ILKKUN_APP_ROOT:-/var/www/ilkkun-mobile}"
IDX="$ROOT/server/index.mjs"

echo ">>> index.mjs five-menu markers"
grep -n "_menu_api_probe\|ensureFiveMenuListRoutesAtStartup" "$IDX" | head -5

for f in "$ROOT/server/lib/wrapAsyncRoute.mjs" "$ROOT/server/lib/fiveMenuApiAliases.mjs"; do
  if [[ ! -f "$f" ]]; then
    echo "MISSING: $f — PC에서 npm run deploy:node 필요"
    exit 2
  fi
done

echo ">>> restart ilkkun-node"
systemctl restart ilkkun-node
sleep 3

if ! systemctl is-active --quiet ilkkun-node; then
  echo "FAIL: ilkkun-node not active"
  journalctl -u ilkkun-node -n 40 --no-pager || true
  exit 3
fi

journalctl -u ilkkun-node -n 15 --no-pager | grep -E 'five-menu|listening|Error|Cannot find' || true

probe=$(curl -sS -w '\n%{http_code}' http://127.0.0.1:8888/api/_menu_api_probe || echo "000")
code_probe=$(echo "$probe" | tail -1)
body_probe=$(echo "$probe" | head -n -1)
echo "probe HTTP $code_probe body=$body_probe"

guin_code=$(curl -sS -o /dev/null -w '%{http_code}' http://127.0.0.1:8888/api/guin || echo "000")
matches_code=$(curl -sS -o /dev/null -w '%{http_code}' http://127.0.0.1:8888/api/jobs/matches || echo "000")
echo "guin=$guin_code matches=$matches_code"

if [[ "$code_probe" != "200" ]] || ! echo "$body_probe" | grep -q 'five-menu-v2'; then
  echo "FAIL: Node가 최신 index.mjs 를 로드하지 않았습니다. deploy:node 후 이 스크립트를 다시 실행하세요."
  exit 4
fi

if [[ "$guin_code" != "200" && "$guin_code" != "304" ]]; then
  echo "FAIL: GET /api/guin → $guin_code"
  exit 5
fi

if [[ "$matches_code" != "200" && "$matches_code" != "304" ]]; then
  echo "FAIL: GET /api/jobs/matches → $matches_code"
  curl -sS http://127.0.0.1:8888/api/jobs/matches | head -c 120 || true
  echo
  exit 6
fi

echo "OK: five-menu Node routes"
