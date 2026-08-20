#!/bin/bash
# 서버에서 실행 (PC에서: scp 후 ssh 로 bash)
set -euo pipefail

OUT=/etc/nginx/sites-available/ilkkun-admin
ADMIN_CERT=/etc/letsencrypt/live/admin.ilkkun.store/fullchain.pem
ADMIN_KEY=/etc/letsencrypt/live/admin.ilkkun.store/privkey.pem
MAIN_CERT=/etc/letsencrypt/live/ilkkun.store/fullchain.pem
MAIN_KEY=/etc/letsencrypt/live/ilkkun.store/privkey.pem

SSL_CERT=""
SSL_KEY=""
if [ -f "$ADMIN_CERT" ] && [ -f "$ADMIN_KEY" ]; then
  SSL_CERT=$ADMIN_CERT
  SSL_KEY=$ADMIN_KEY
  echo ">>> TLS: admin 전용 인증서 사용 ($SSL_CERT)"
elif [ -f "$MAIN_CERT" ] && [ -f "$MAIN_KEY" ]; then
  SSL_CERT=$MAIN_CERT
  SSL_KEY=$MAIN_KEY
  echo ">>> TLS: admin 전용 파일 없음 — ilkkun.store 인증서로 대체"
  echo "    (브라우저 경고 없으려면 SAN 에 admin.ilkkun.store 포함 또는 아래 certbot 권장)"
  echo "    sudo certbot certonly --nginx -d admin.ilkkun.store"
  echo "    후 이 스크립트를 다시 실행해 admin 전용 경로로 바꾸세요."
else
  echo "ERROR: Let's Encrypt 파일이 없습니다."
  echo "  예: sudo certbot certonly --nginx -d admin.ilkkun.store"
  echo "  또는 메인 도메인부터: sudo certbot --nginx -d ilkkun.store -d www.ilkkun.store -d admin.ilkkun.store"
  exit 1
fi

sudo tee "$OUT" >/dev/null <<'NGINX_EOF'
server {
    listen 80;
    listen [::]:80;
    server_name admin.ilkkun.store;
    # return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    listen [::]:443 ssl;
    server_name admin.ilkkun.store;

    ssl_certificate     __SSL_CERT__;
    ssl_certificate_key __SSL_KEY__;

    root /var/www/ilkkun-admin;
    index index.html;
    client_max_body_size 30m;

    add_header X-Ilkkun-Admin-Vhost "ilkkun-admin-root" always;

    location ^~ /mobile/ {
        return 301 https://ilkkun.store$request_uri;
    }

    location /api/ {
        proxy_pass http://127.0.0.1:8888;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Authorization $http_authorization;
    }

    location ^~ /assets/ {
        try_files $uri =404;
        access_log off;
    }

    location = /admin.html {
        return 302 /;
    }

    location = / {
        try_files /index.html =404;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
NGINX_EOF

sudo sed -i "s|__SSL_CERT__|$SSL_CERT|g" "$OUT"
sudo sed -i "s|__SSL_KEY__|$SSL_KEY|g" "$OUT"

sudo ln -sf "$OUT" /etc/nginx/sites-enabled/ilkkun-admin
echo ">>> wrote $OUT and linked sites-enabled/ilkkun-admin"
sudo nginx -t
sudo systemctl reload nginx
echo ">>> nginx reloaded. Check:"
echo "    sudo nginx -T 2>/dev/null | grep -n 'server_name admin'"
echo "    curl -sSI https://admin.ilkkun.store/ | grep -i x-ilkkun"
