#!/usr/bin/env bash
# Ubuntu 서버에서 실행: bash deploy/server-smoke-check.sh
# Node·Spring이 127.0.0.1 에서 떠 있는지 curl 로 확인합니다.

set -uo pipefail

ok() { printf '  [OK] %s\n' "$1"; }
fail() { printf '  [!!] %s\n' "$1"; }

echo "=== Node :8888 (로컬만 바인딩 권장) ==="
if curl -sfS -o /dev/null "http://127.0.0.1:8888/api/health"; then
  ok "GET /api/health"
else
  fail "GET /api/health — ilkkun-node.service 또는 pm2 확인"
fi

code_banners=$(curl -sS -o /dev/null -w '%{http_code}' "http://127.0.0.1:8888/api/mobile-banners" || echo "000")
if [[ "$code_banners" == "200" ]]; then
  ok "GET /api/mobile-banners → 200"
else
  fail "GET /api/mobile-banners → $code_banners"
fi

code_stats_region=$(curl -sS -o /dev/null -w '%{http_code}' "http://127.0.0.1:8888/api/stats/signups-by-region" || echo "000")
if [[ "$code_stats_region" == "200" ]]; then
  ok "GET /api/stats/signups-by-region → 200"
else
  fail "GET /api/stats/signups-by-region → $code_stats_region"
fi

y="$(date +%Y)"
code_stats_month=$(curl -sS -o /dev/null -w '%{http_code}' "http://127.0.0.1:8888/api/stats/signups-by-month?year=${y}" || echo "000")
if [[ "$code_stats_month" == "200" ]]; then
  ok "GET /api/stats/signups-by-month?year=${y} → 200"
else
  fail "GET /api/stats/signups-by-month?year=${y} → $code_stats_month"
fi

echo ""
echo "=== Spring :9090 ==="
code_health_sp=$(curl -sS -o /dev/null -w '%{http_code}' "http://127.0.0.1:9090/api/health" || echo "000")
if [[ "$code_health_sp" == "200" ]]; then
  ok "GET /api/health → 200"
else
  fail "GET /api/health → $code_health_sp (JAR·ilkkun-api.service 확인)"
fi

code_jobs=$(curl -sS -o /dev/null -w '%{http_code}' "http://127.0.0.1:9090/api/jobs" || echo "000")
code_guin=$(curl -sS -o /dev/null -w '%{http_code}' "http://127.0.0.1:8888/api/guin" || echo "000")
code_matches=$(curl -sS -o /dev/null -w '%{http_code}' "http://127.0.0.1:8888/api/jobs/matches" || echo "000")
if [[ "$code_jobs" == "200" ]]; then
  ok "GET /api/jobs → 200"
else
  fail "GET /api/jobs → $code_jobs (DB·jobs 테이블·JAR 확인)"
fi

if [[ "$code_guin" == "200" || "$code_guin" == "304" ]]; then
  ok "GET Node :8888 /api/guin → $code_guin"
else
  fail "GET Node :8888 /api/guin → $code_guin (fiveMenuApiAliases·index.mjs·ilkkun-node)"
fi

if [[ "$code_matches" == "200" || "$code_matches" == "304" ]]; then
  ok "GET Node :8888 /api/jobs/matches → $code_matches"
else
  fail "GET Node :8888 /api/jobs/matches → $code_matches (index.mjs 라우트·ilkkun-node)"
fi

echo ""
echo "=== Nginx :80 (선택) ==="
# VITE_BASE=/mobile/ 이면 / → 301 후 /mobile/ 이므로 -L 로 따라감
if command -v curl >/dev/null && curl -sfSL -o /dev/null --max-time 4 "http://127.0.0.1/"; then
  ok "GET / (리다이렉트 포함) → 200"
elif command -v curl >/dev/null && curl -sfS -o /dev/null --max-time 2 "http://127.0.0.1/mobile/"; then
  ok "GET /mobile/ → 200 (VITE_BASE=/mobile/)"
else
  fail "GET / — dist/index.html·nginx try_files·deploy/nginx-site-vite-base-mobile.example.conf 확인"
fi

echo ""
echo "끝. 모두 OK면 브라우저에서 도메인으로 접속해 보세요."
