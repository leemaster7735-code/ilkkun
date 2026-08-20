#!/usr/bin/env bash
# 공개 GET /api/mobile-page-notices smoke check (서버 또는 로컬에서 실행)
set -euo pipefail

LOCAL="${LOCAL_URL:-http://127.0.0.1:8888/api/mobile-page-notices}"
PUBLIC="${PUBLIC_URL:-}"

echo "=== Local Node (optional) ==="
code_local=$(curl -sS -o /dev/null -w '%{http_code}' "$LOCAL" || echo "000")
echo "GET $LOCAL -> HTTP $code_local"

if [[ -n "$PUBLIC" ]]; then
  echo "=== Public (optional) ==="
  code_pub=$(curl -sS -o /dev/null -w '%{http_code}' "$PUBLIC" || echo "000")
  echo "GET $PUBLIC -> HTTP $code_pub"
fi
