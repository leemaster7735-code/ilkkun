#!/usr/bin/env bash
# 서버에서 실행: ilkkun-node 가 /var/www/ilkkun-api 로 잘못 떠 있거나
# recruitApplicantMatchPurge.mjs 누락으로 crash loop 일 때.
#
#   sudo bash /var/www/ilkkun-mobile/deploy/fix-ilkkun-node-service-path.sh
#
set -euo pipefail

APP_ROOT="${ILKKUN_APP_ROOT:-/var/www/ilkkun-mobile}"
UNIT=/etc/systemd/system/ilkkun-node.service
ENV_FILE="${APP_ROOT}/.env"

if [[ ! -f "${APP_ROOT}/server/index.mjs" ]]; then
  echo "[!!] ${APP_ROOT}/server/index.mjs 없음. PC에서 npm run deploy:node 로 번들을 먼저 올리세요."
  exit 2
fi

if [[ ! -f "${APP_ROOT}/server/lib/recruitApplicantMatchPurge.mjs" ]]; then
  echo "[!!] ${APP_ROOT}/server/lib/recruitApplicantMatchPurge.mjs 없음 — deploy:node 재실행 필요"
  exit 3
fi

if [[ ! -f "${APP_ROOT}/server/lib/recruitUiCanonical.mjs" ]]; then
  echo "[!!] ${APP_ROOT}/server/lib/recruitUiCanonical.mjs 없음 — deploy:node 재실행 필요"
  exit 3
fi

if [[ ! -f "${APP_ROOT}/services/errand/errandMatchHistoryRules.mjs" ]]; then
  echo "[!!] ${APP_ROOT}/services/errand/errandMatchHistoryRules.mjs 없음"
  echo "     WorkingDirectory 를 /var/www/ilkkun-api/server 만 쓰면 Node 가 @ilkkun/* 를 찾지 못합니다."
  echo "     sudo bash deploy/fix-ilkkun-node-use-mobile-root.sh"
  exit 3
fi

echo ">>> systemd unit → WorkingDirectory=${APP_ROOT}"
cat >"${UNIT}" <<EOF
[Unit]
Description=Ilkkun Node API (Express)
After=network.target

[Service]
Type=simple
User=www-data
Group=www-data
WorkingDirectory=${APP_ROOT}
EnvironmentFile=-${ENV_FILE}
ExecStart=/usr/bin/node server/index.mjs
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

chown root:root "${UNIT}"
systemctl daemon-reload
systemctl enable ilkkun-node
systemctl restart ilkkun-node
sleep 2

if curl -sfS "http://127.0.0.1:8888/api/health" >/dev/null; then
  echo "[OK] GET /api/health"
else
  echo "[!!] Node still down — journalctl -u ilkkun-node -n 40"
  journalctl -u ilkkun-node -n 40 --no-pager || true
  exit 4
fi

code=$(curl -sS -o /dev/null -w '%{http_code}' -X POST "http://127.0.0.1:8888/api/registrations/login" \
  -H 'Content-Type: application/json' \
  -d '{"username":"probe","password":"x"}' || echo "000")
echo "[..] POST /api/registrations/login → ${code} (401/400 이면 정상)"
echo ">>> 완료. APK·웹 로그인 다시 시도하세요."
