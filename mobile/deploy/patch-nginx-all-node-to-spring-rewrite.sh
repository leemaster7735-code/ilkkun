#!/usr/bin/env bash
# ⚠ 실험용: 모든 ilkkun_node_api → ilkkun_spring_api + rewrite
# Spring에 server.servlet.context-path=/api 가 있으면 404 — context-path 제거 후에만 사용.
set -euo pipefail
CONF="${1:-/etc/nginx/sites-available/ilkkun}"
BACKUP="${CONF}.bak.$(date +%Y%m%d%H%M%S)"
cp -a "$CONF" "$BACKUP"

python3 <<'PY' "$CONF"
import re, sys
path = sys.argv[1]
text = open(path, encoding="utf-8").read()
lines = text.splitlines(True)
out = []
i = 0
while i < len(lines):
    line = lines[i]
    out.append(line)
    if re.match(r"\s*location\s+", line) and "{" in line:
        block = [line]
        i += 1
        depth = line.count("{") - line.count("}")
        while i < len(lines) and depth > 0:
            block.append(lines[i])
            depth += lines[i].count("{") - lines[i].count("}")
            i += 1
        body = "".join(block)
        if "proxy_pass http://ilkkun_node_api" in body:
            if "rewrite ^/api/(.*)$ /$1 break;" not in body:
                block_lines = block[1:]
                insert_at = 0
                for j, bl in enumerate(block_lines):
                    if "proxy_pass http://ilkkun_node_api" in bl:
                        insert_at = j
                        break
                block_lines.insert(
                    insert_at,
                    "        rewrite ^/api/(.*)$ /$1 break;\n",
                )
                body = block[0] + "".join(block_lines)
            body = body.replace(
                "proxy_pass http://ilkkun_node_api",
                "proxy_pass http://ilkkun_spring_api",
            )
            out[-1] = body.splitlines(True)[0]
            out.extend(body.splitlines(True)[1:])
        continue
    i += 1
open(path, "w", encoding="utf-8").write("".join(out))
PY

nginx -t
systemctl reload nginx
echo "Patched (backup: $BACKUP). Verify: curl https://ilkkun.store/api/jobs?type=posting"
