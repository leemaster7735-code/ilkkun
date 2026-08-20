#!/usr/bin/env bash
# SCP 없이 서버에서만 실행:  bash <(curl -sS URL)  또는  nano로 이 파일 저장 후  sudo bash install-nginx-ilkkun-on-server.sh
# 또는:  sudo bash /var/www/ilkkun-mobile/deploy/install-nginx-ilkkun-on-server.sh  (레포에 같이 올라온 경우)
set -euo pipefail

TARGET="/etc/nginx/sites-available/ilkkun"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]:-.}")" && pwd)"
LOCAL_CONF="$HERE/nginx-ilkkun-site.conf"

if [[ -f "$LOCAL_CONF" ]]; then
  echo "Using $LOCAL_CONF"
  sudo cp "$LOCAL_CONF" "$TARGET"
else
  echo "Writing embedded config to $TARGET (no local nginx-ilkkun-site.conf next to script)"
  sudo tee "$TARGET" >/dev/null <<'NGINX_ILKKUN_EOF'
# =============================================================================
# 일꾼(ilkkun) 운영 Nginx — sites-available/ilkkun 통째 교체
# 배포: /var/www/ilkkun-mobile/{index.html,assets/,styles/,sounds/,sw.js}  URL: /mobile/
# =============================================================================

upstream ilkkun_spring_api {
    server 127.0.0.1:9090;
}

upstream ilkkun_node_api {
    server 127.0.0.1:8888;
}

server {
    listen 80;
    listen [::]:80;
    server_name ilkkun.store www.ilkkun.store;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    listen [::]:443 ssl;
    server_name ilkkun.store www.ilkkun.store;

    ssl_certificate     /etc/letsencrypt/live/ilkkun.store/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/ilkkun.store/privkey.pem;

    client_max_body_size 30m;

    location = /api/registrations {
        proxy_pass http://ilkkun_node_api;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # POST /api/registrations/login — 승인 계정 로그인(Node). 가입과 동일 upstream.
    location = /api/registrations/login {
        proxy_pass http://ilkkun_node_api;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
    location = /api/registrations/phone/send {
        proxy_pass http://ilkkun_node_api;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
    location = /api/registrations/phone/verify {
        proxy_pass http://ilkkun_node_api;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
    location = /api/auth/sms/send {
        proxy_pass http://ilkkun_node_api;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
    location = /api/auth/sms/verify {
        proxy_pass http://ilkkun_node_api;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # GET /api/auth/status · POST /api/auth/login 등 — sms/* 보다 넓은 prefix (없으면 Spring 404)
    location ^~ /api/auth/ {
        proxy_pass http://ilkkun_node_api;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Authorization $http_authorization;
        client_max_body_size 2m;
    }

    location ^~ /api/admin/ {
        proxy_pass http://ilkkun_node_api;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location ^~ /api/mobile-banners {
        proxy_pass http://ilkkun_node_api;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        client_max_body_size 30m;
    }

    location ^~ /api/mobile-page-banners {
        proxy_pass http://ilkkun_node_api;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Authorization $http_authorization;
        client_max_body_size 30m;
    }

    location = /api/users/me {
        proxy_pass http://ilkkun_node_api;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Authorization $http_authorization;
    }

    location /api/ {
        proxy_pass http://ilkkun_spring_api;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location ^~ /mobile/assets/ {
        alias /var/www/ilkkun-mobile/assets/;
        add_header Cache-Control "no-cache" always;
        access_log off;
    }

    location ^~ /mobile/styles/ {
        alias /var/www/ilkkun-mobile/styles/;
        add_header Cache-Control "no-cache" always;
        access_log off;
    }

    location ^~ /mobile/sounds/ {
        alias /var/www/ilkkun-mobile/sounds/;
        access_log off;
    }

    location = /mobile/sw.js {
        alias /var/www/ilkkun-mobile/sw.js;
        add_header Cache-Control "no-store, max-age=0" always;
    }

    location = /mobile/index.html {
        alias /var/www/ilkkun-mobile/index.html;
        add_header Cache-Control "no-cache, must-revalidate" always;
    }

    location ^~ /mobile/ {
        alias /var/www/ilkkun-mobile/;
        index index.html;
        try_files $uri $uri/ @ilkkun_mobile_spa;
    }

    location @ilkkun_mobile_spa {
        rewrite ^ /mobile/index.html last;
    }

    location = /mobile {
        return 301 /mobile/;
    }

    location = / {
        return 301 /mobile/;
    }

    location = /favicon.ico {
        return 204;
    }
}
NGINX_ILKKUN_EOF
fi

sudo mkdir -p /var/www/ilkkun-mobile/deploy
sudo cp "$TARGET" /var/www/ilkkun-mobile/deploy/nginx-ilkkun-site.conf 2>/dev/null || true

sudo ln -sf /etc/nginx/sites-available/ilkkun /etc/nginx/sites-enabled/ilkkun
sudo nginx -t
sudo systemctl reload nginx

echo "OK. Check:"
echo "  sudo nginx -T 2>/dev/null | grep mobile/assets"
echo "  curl -sS -o /dev/null -w '%{http_code}\\n' -H 'Host: ilkkun.store' http://127.0.0.1/"
echo "  curl -sS -o /dev/null -w '%{http_code}\\n' --resolve ilkkun.store:443:127.0.0.1 https://ilkkun.store/mobile/"
echo ""
echo "If error.log still shows server: _ and cycle to /index.html, fix the DEFAULT server (not ilkkun):"
echo "  sudo grep -r default_server /etc/nginx/"
