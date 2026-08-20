#!/usr/bin/env bash
# sites-available/ilkkun 에서 ilkkun_node_api 를 쓰는 location 목록
CONF="${1:-/etc/nginx/sites-available/ilkkun}"
awk '
  /^[[:space:]]*location / { loc=$0; inloc=1 }
  inloc && /proxy_pass http:\/\/ilkkun_node_api/ {
    print NR ": " loc
    print "    -> node"
    inloc=0
  }
  /^[[:space:]]*}/ && inloc { inloc=0 }
' "$CONF"
