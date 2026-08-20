#!/usr/bin/env bash
# Surgically add a Node proxy block for GET /api/mobile/app-release to the live
# nginx site, without overwriting the whole (diverged) live conf.
set -euo pipefail

SITE="/etc/nginx/sites-available/ilkkun"
TS="$(date +%Y%m%d%H%M%S)"
BAK="${SITE}.apprelease-bak.${TS}"

if grep -q "api/mobile/app-release" "$SITE"; then
  echo "[apply] /api/mobile/app-release block already present — nothing to do"
  exit 0
fi

cp "$SITE" "$BAK"
echo "[apply] backup -> $BAK"

BLOCK="$(cat <<'EOF'
    # 모바일 앱 릴리즈(스토어 버전) — Node. 없으면 /api/ 가 Spring 으로 가 404
    location ^~ /api/mobile/app-release {
        proxy_pass http://ilkkun_node_api;
        include proxy_params;
        proxy_http_version 1.1;
        proxy_set_header Authorization $http_authorization;
    }

EOF
)"

BLOCKFILE="$(mktemp)"
printf '%s\n' "$BLOCK" > "$BLOCKFILE"

NEW="$(mktemp)"
awk -v bf="$BLOCKFILE" '
  BEGIN { while ((getline line < bf) > 0) block = block line ORS }
  /location[ \t]+\^~[ \t]+\/api\/match[ \t]*\{/ && !ins { printf "%s", block; ins=1 }
  { print }
  END { if (!ins) { print "ANCHOR_NOT_FOUND" > "/dev/stderr"; exit 3 } }
' "$SITE" > "$NEW"

if ! grep -q "api/mobile/app-release" "$NEW"; then
  echo "[apply] ERROR: insertion failed (anchor /api/match not found)" >&2
  rm -f "$BLOCKFILE" "$NEW"
  exit 3
fi

cp "$NEW" "$SITE"
rm -f "$BLOCKFILE" "$NEW"

if nginx -t; then
  systemctl reload nginx
  echo "[apply] OK: nginx reloaded with /api/mobile/app-release -> Node"
else
  echo "[apply] nginx -t FAILED — restoring backup" >&2
  cp "$BAK" "$SITE"
  nginx -t && systemctl reload nginx || true
  exit 1
fi
