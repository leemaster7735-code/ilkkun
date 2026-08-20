#!/usr/bin/env bash
# 서버에서: communityRoutes ↔ communityUtils 버전 불일치 임시 패치
# (근본 해결: PC에서 npm run deploy:node -- -AppRoot /var/www/ilkkun-mobile -Sudo)
#
#   sudo bash /var/www/ilkkun-mobile/deploy/patch-community-utils-reexport.sh
#
set -euo pipefail
F="${ILKKUN_MOBILE_ROOT:-/var/www/ilkkun-mobile}/server/lib/communityUtils.mjs"
if [[ ! -f "$F" ]]; then echo "missing $F"; exit 2; fi
if grep -q 'assertCommunityPostOwnerDeleteAllowed' "$F"; then
  echo "already patched"
  exit 0
fi
printf '\nexport { assertCommunityPostOwnerDeleteAllowed } from "./auth.mjs";\n' >>"$F"
echo "OK appended re-export to communityUtils.mjs"
