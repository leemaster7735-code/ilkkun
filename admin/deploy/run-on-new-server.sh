#!/usr/bin/env bash
# 신 서버(175.126.82.222 등)에 SSH 접속한 뒤 root 로 실행
# bash run-on-new-server.sh

set -euo pipefail

echo ">>> apt 업데이트 및 Nginx·방화벽"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y nginx ufw

echo ">>> 웹 디렉터리 (모바일 /mobile + PC 관리자 분리)"
mkdir -p /var/www/ilkkun-web/mobile
mkdir -p /var/www/ilkkun-admin
chown -R root:root /var/www/ilkkun-web /var/www/ilkkun-admin

echo ">>> UFW"
ufw allow OpenSSH
ufw allow 'Nginx HTTP'
ufw allow 'Nginx Full'
ufw --force enable || true

echo ">>> Nginx 기본 사이트 비활성화(충돌 방지)"
rm -f /etc/nginx/sites-enabled/default

echo ">>> 완료. 다음:"
echo "    1) PC에서 nginx-ilkkun-sites.conf 와 (선택) 구 서버 export 폴더를 이 서버로 scp"
echo "    2) sudo cp nginx-ilkkun-sites.conf /etc/nginx/sites-available/ilkkun"
echo "    3) sudo ln -sf /etc/nginx/sites-available/ilkkun /etc/nginx/sites-enabled/ilkkun"
echo "    4) sudo nginx -t && systemctl reload nginx"
echo "    5) PC에서 mobile/admin 빌드 후 dist 업로드"
echo "    6) API(node 8888) 기동 후: certbot --nginx -d ..."
