#!/usr/bin/env bash
# 구 서버(예: root@114.202.247.191)에 SSH 접속한 뒤 실행 → 설정 백업 tarball 생성
# 사용: bash export-old-server.sh
# 완료 후 ~/ilkkun-old-server-export.tar.gz 를 PC로 scp 받아 신서버 참고용으로 보관

set -euo pipefail
OUT="$HOME/ilkkun-old-server-export"
rm -rf "$OUT"
mkdir -p "$OUT"

echo ">>> nginx"
sudo cp -a /etc/nginx/nginx.conf "$OUT/nginx.conf" 2>/dev/null || true
sudo cp -a /etc/nginx/sites-enabled "$OUT/sites-enabled" 2>/dev/null || true
sudo cp -a /etc/nginx/sites-available "$OUT/sites-available" 2>/dev/null || true

echo ">>> systemd (node/pm2/nginx 등)"
systemctl list-unit-files --type=service 2>/dev/null | grep -E 'nginx|node|pm2|ilkkun' > "$OUT/systemd-units-grep.txt" || true
ls -la /etc/systemd/system/*.service 2>/dev/null | head -80 > "$OUT/systemd-system-list.txt" || true

echo ">>> pm2"
( command -v pm2 >/dev/null && pm2 list && pm2 save --dry-run 2>/dev/null ) > "$OUT/pm2-list.txt" 2>&1 || true

echo ">>> 웹 루트 목록"
sudo ls -la /var/www 2>/dev/null > "$OUT/var-www-ls.txt" || true

echo ">>> Node API 디렉터리(흔한 경로)"
for d in /var/www/ilkkun-api /opt/ilkkun /root/ilkkun-mobile/server "$HOME/ilkkun-mobile"; do
  if [ -d "$d" ]; then echo "FOUND $d"; ls -la "$d" | head -30; fi
done > "$OUT/node-api-dirs.txt" 2>&1 || true

echo ">>> listening ports"
sudo ss -tlnp 2>/dev/null > "$OUT/ss-tlnp.txt" || netstat -tlnp 2>/dev/null > "$OUT/netstat-tlnp.txt" || true

echo ">>> env / .env (이름만, 내용은 직접 확인)"
sudo find /var/www /opt /root -maxdepth 4 -name '.env' 2>/dev/null | head -20 > "$OUT/dotenv-paths.txt" || true

cd "$HOME"
tar -czvf ilkkun-old-server-export.tar.gz "$(basename "$OUT")"
echo ">>> 완료: $HOME/ilkkun-old-server-export.tar.gz"
ls -la "$HOME/ilkkun-old-server-export.tar.gz"
