#!/usr/bin/env bash
# Node 8888 기동 실패 원인 1회 출력 (서버에서 실행)
#   sudo bash /var/www/ilkkun-mobile/deploy/diagnose-node-start.sh
set -euo pipefail

ROOT="${ILKKUN_MOBILE_ROOT:-/var/www/ilkkun-mobile}"
cd "${ROOT}"

echo "=== ilkkun-node diagnose ==="
echo "WorkingDirectory expected: ${ROOT}"
systemctl show ilkkun-node -p ActiveState -p SubState -p MainPID -p WorkingDirectory -p EnvironmentFiles --no-pager 2>/dev/null || true
echo ""

echo "--- required paths ---"
for f in \
  server/index.mjs \
  server/lib/routes/bannerRoutes.mjs \
  server/lib/recruitUiCanonical.mjs \
  server/lib/recruitApplicantMatchPurge.mjs \
  services/errand/errandMatchHistoryRules.mjs \
  services/jobs/listSigV1.mjs \
  services/jobs/jobsListCacheKeys.mjs \
  .env; do
  if [[ -f "${f}" ]]; then echo "OK  ${f}"; else echo "MISS ${f}"; fi
done
echo ""

echo "--- @ilkkun imports (should be empty) ---"
grep -rn "@ilkkun/" server/ 2>/dev/null || echo "OK none"
echo ""

echo "--- PORT/HOST from .env ---"
grep -E '^(PORT|HOST)=' .env 2>/dev/null || echo "(no PORT/HOST in .env)"
echo ""

echo "--- manual start (first error wins, 8s timeout) ---"
systemctl stop ilkkun-node 2>/dev/null || true
set +e
timeout 8 sudo -u www-data env NODE_ENV=production node server/index.mjs 2>&1 | head -40
ec=${PIPESTATUS[0]}
set -e
echo ""
echo "exit/manual: ${ec} (124=timeout after listen ok-ish)"
echo ""

echo "--- journalctl (last 12) ---"
journalctl -u ilkkun-node -n 12 --no-pager 2>/dev/null || true
