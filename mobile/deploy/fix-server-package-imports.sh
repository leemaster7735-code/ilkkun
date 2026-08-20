#!/usr/bin/env bash
# 서버 Node crash: Cannot find package '@ilkkun/errand-rules'
# Vite alias 는 Node 런타임에 없음 — package.json "imports" 로 매핑.
#
#   sudo bash /var/www/ilkkun-mobile/deploy/fix-server-package-imports.sh
#
set -euo pipefail

ROOT="${ILKKUN_MOBILE_ROOT:-/var/www/ilkkun-mobile}"
PKG="${ROOT}/package.json"
ERRAND="${ROOT}/services/errand/errandMatchHistoryRules.mjs"

if [[ ! -f "${PKG}" ]]; then
  echo "[!!] missing ${PKG}"
  exit 2
fi
if [[ ! -f "${ERRAND}" ]]; then
  echo "[!!] missing ${ERRAND}"
  exit 3
fi

python3 <<PY
import json
from pathlib import Path
p = Path("${PKG}")
j = json.loads(p.read_text(encoding="utf-8"))
imp = dict(j.get("imports") or {})
imp["#errand-rules"] = "./services/errand/errandMatchHistoryRules.mjs"
j["imports"] = imp
p.write_text(json.dumps(j, indent=2) + "\n", encoding="utf-8")
print("[OK] package.json imports:", imp)
PY

REL="../../services/errand/errandMatchHistoryRules.mjs"
for f in \
  "${ROOT}/server/lib/adminMonitoring.mjs" \
  "${ROOT}/server/lib/bannerUtils.mjs" \
  "${ROOT}/server/lib/jobUtils.mjs" \
  "${ROOT}/server/lib/listingCategoryRulesUtils.mjs" \
  "${ROOT}/server/lib/pageNoticeUtils.mjs"; do
  if [[ -f "${f}" ]] && grep -q "@ilkkun/" "${f}" 2>/dev/null; then
    sed -i "s|from '@ilkkun/errand-rules'|from '${REL}'|g" "${f}"
    sed -i "s|from '@ilkkun/api'|from '${REL}'|g" "${f}"
    echo "[OK] patched ${f}"
  fi
done

systemctl restart ilkkun-node
sleep 3

if curl -sfS "http://127.0.0.1:8888/api/health" >/dev/null; then
  echo "[OK] GET /api/health"
else
  echo "[!!] still down — journalctl -u ilkkun-node -n 25"
  journalctl -u ilkkun-node -n 25 --no-pager || true
  exit 4
fi

code=$(curl -sS -o /dev/null -w '%{http_code}' -X POST "http://127.0.0.1:8888/api/registrations/login" \
  -H 'Content-Type: application/json' \
  -d '{"username":"probe","password":"x"}' || echo "000")
echo "[..] POST /registrations/login → ${code}"
