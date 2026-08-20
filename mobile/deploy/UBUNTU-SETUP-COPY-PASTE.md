# Ubuntu 서버 — 복사·붙여넣기 순서

**지금 하시는 일이 맞습니다.** 이 프로젝트는 “코드 저장소에 배포용 스크립트·설정을 두고, 서버에서 SSH로 붙여 실행”하는 방식입니다.  
아래는 **위에서부터 한 블록씩** 터미널에 붙여넣으면 됩니다.  
`########` 로 구분된 블록 단위로 복사하세요.

---

## 시작 전 (로컬 PC)

- `npm run build` 후 `dist/` 내용을 서버에 올려 두었는지 확인  
- 이 저장소 전체(또는 최소 `deploy/`, `server/`, `package.json` 등)가 서버 경로에 있는지 확인

---

## 변수 (서버에서 한 번만 설정)

아래에서 쓰는 경로·비밀번호를 **본인 값**으로 바꿉니다.

```bash
export APP_ROOT=/var/www/ilkkun-mobile
export DB_PASS='여기에_PostgreSQL_ilkkun_비밀번호'
export ADMIN_TOKEN='여기에_긴_관리자_API_토큰'
```

`APP_ROOT` 는 실제 프로젝트가 있는 경로로 맞추세요.

---

## 1) 패키지 + 방화벽

```bash
sudo apt update
sudo apt install -y nginx postgresql postgresql-contrib openjdk-17-jre-headless curl ca-certificates gnupg build-essential certbot python3-certbot-nginx
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
echo "y" | sudo ufw enable || true
sudo ufw status
node -v && npm -v
```

---

## 2) 디렉터리 권한 (APP_ROOT 가 이미 코드로 채워져 있다고 가정)

```bash
sudo mkdir -p "$APP_ROOT" /var/www/ilkkun-api
sudo chown -R "$USER:www-data" "$APP_ROOT" /var/www/ilkkun-api
```

코드를 `$USER` 홈이 아니라 `www-data`만 쓰게 할 계획이면 이후 systemd의 `User=` 와 맞춰야 합니다.

---

## 3) PostgreSQL — DB·유저·테이블

**먼저** `DB_PASS` 를 위에서 설정했는지 확인하세요.

```bash
sudo systemctl enable --now postgresql
sudo -u postgres psql -c "CREATE DATABASE ilkkun_db;" 2>/dev/null || true
sudo -u postgres psql -c "CREATE USER ilkkun WITH ENCRYPTED PASSWORD '${DB_PASS}';" 2>/dev/null || sudo -u postgres psql -c "ALTER USER ilkkun WITH ENCRYPTED PASSWORD '${DB_PASS}';"
sudo -u postgres psql -c "GRANT ALL PRIVILEGES ON DATABASE ilkkun_db TO ilkkun;"
SQLDIR="$APP_ROOT/deploy/postgresql"
sudo -u postgres psql -d ilkkun_db -f "$SQLDIR/01-users.sql"
sudo -u postgres psql -d ilkkun_db -f "$SQLDIR/02-jobs.sql"
sudo -u postgres psql -d ilkkun_db -f "$SQLDIR/03-grants-app-user.sql"
```

(선택, 스테이징만) 테스트 로그인 계정:

```bash
sudo -u postgres psql -d ilkkun_db -f "$APP_ROOT/deploy/postgresql/04-seed-test-user.sql"
```

---

## 4) Node `.env` + 설치 + systemd

`ADMIN_TOKEN` 을 위에서 설정했는지 확인하세요.

```bash
cd "$APP_ROOT"
printf '%s\n' "NODE_ENV=production" "PORT=8888" "HOST=127.0.0.1" "ILKKUN_ADMIN_TOKEN=${ADMIN_TOKEN}" > .env
npm ci
sudo cp "$APP_ROOT/deploy/systemd/ilkkun-node.service.example" /etc/systemd/system/ilkkun-node.service
sudo sed -i "s|WorkingDirectory=.*|WorkingDirectory=$APP_ROOT|g" /etc/systemd/system/ilkkun-node.service
sudo sed -i "s|EnvironmentFile=.*|EnvironmentFile=$APP_ROOT/.env|g" /etc/systemd/system/ilkkun-node.service
sudo systemctl daemon-reload
sudo systemctl enable --now ilkkun-node
sudo systemctl status ilkkun-node --no-pager
```

`User=www-data` 인데 권한 오류가 나면, `ilkkun-node.service` 의 `User`/`Group` 을 `$USER` 로 바거나 `chown` 을 맞추세요.

---

## 5) Spring JAR

JAR 파일을 서버에 올린 뒤 경로를 맞춥니다.

```bash
sudo cp /path/on/server/ilkkun-api-0.0.1-SNAPSHOT.jar /var/www/ilkkun-api/
```

DB 비밀번호·`data-dir` 가 들어 있는 설정 파일을 만듭니다 (비밀번호는 직접 수정):

```bash
sudo tee /var/www/ilkkun-api/application-prod.properties <<'EOF'
server.port=9090
server.servlet.context-path=/api
spring.datasource.url=jdbc:postgresql://127.0.0.1:5432/ilkkun_db
spring.datasource.username=ilkkun
spring.datasource.password=여기_위에서_쓴_DB_PASS_로_바꿈
ilkkun.sql.users-login=SELECT id, username, password, name, COALESCE(role,'WORKER') AS role FROM users WHERE username = ?
ilkkun.auth.bcrypt=false
ilkkun.registration.data-dir=/var/www/ilkkun-mobile/server/data
EOF
```

**위 파일에서 `spring.datasource.password=` 한 줄을 반드시 실제 비밀번호로 고치세요.**

```bash
sudo tee /etc/systemd/system/ilkkun-api.service > /dev/null <<EOF
[Unit]
Description=Ilkkun Spring API
After=network.target postgresql.service

[Service]
Type=simple
User=www-data
Group=www-data
WorkingDirectory=/var/www/ilkkun-api
ExecStart=/usr/bin/java -jar /var/www/ilkkun-api/ilkkun-api-0.0.1-SNAPSHOT.jar --spring.config.additional-location=file:/var/www/ilkkun-api/application-prod.properties
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable --now ilkkun-api
sudo systemctl status ilkkun-api --no-pager
```

---

## 6) Nginx (정적 dist + /api 분기)

`APP_ROOT` 와 맞는지 확인 후:

```bash
sudo cp "$APP_ROOT/deploy/nginx-site-full.example.conf" /etc/nginx/sites-available/ilkkun
sudo sed -i "s|root /var/www/ilkkun-mobile/dist;|root $APP_ROOT/dist;|g" /etc/nginx/sites-available/ilkkun
sudo ln -sf /etc/nginx/sites-available/ilkkun /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
```

도메인이 있으면 `server_name _;` 를 편집기로 실제 도메인으로 바꾼 뒤:

```bash
sudo nano /etc/nginx/sites-available/ilkkun
sudo nginx -t && sudo systemctl reload nginx
```

HTTPS:

```bash
sudo certbot --nginx -d your.domain.com
```

---

## 7) 점검

```bash
bash "$APP_ROOT/deploy/server-smoke-check.sh"
curl -sS http://127.0.0.1:9090/api/health
curl -sS http://127.0.0.1:8888/api/health
```

---

## 8) HTTPS 인증서 자동 갱신 확인 (certbot 쓴 뒤)

```bash
sudo certbot renew --dry-run
sudo systemctl status certbot.timer --no-pager || true
```

---

## 9) 백업 (DB + `server/data`)

한 번 실행:

```bash
sudo APP_ROOT=/var/www/ilkkun-mobile bash /var/www/ilkkun-mobile/deploy/backup-ilkkun.sh
```

(`APP_ROOT` 는 실제 프로젝트 경로로 바꾸세요.)

매일 새벽 3시 (선택) — **root** crontab 권장:

```bash
sudo crontab -e
# 아래 한 줄 추가 (경로만 본인 것으로)
# 0 3 * * * APP_ROOT=/var/www/ilkkun-mobile /bin/bash /var/www/ilkkun-mobile/deploy/backup-ilkkun.sh >> /var/log/ilkkun-backup.log 2>&1
```

---

## 10) 프론트만 다시 올릴 때 (`dist`만 갱신)

로컬 PC에서 `npm run build` 후 **`dist/` 안 파일 전부**를 서버의 `$APP_ROOT/dist/` 에 덮어업로드한 뒤:

```bash
export APP_ROOT=/var/www/ilkkun-mobile
sudo chown -R www-data:www-data "$APP_ROOT/dist" 2>/dev/null || true
# Nginx는 보통 reload 불필요; 안 보이면 Ctrl+F5 또는 캐시 비우기
```

---

## 11) Node API 코드·의존성 갱신 후

```bash
export APP_ROOT=/var/www/ilkkun-mobile
cd "$APP_ROOT"
# 코드 반영(git pull 또는 SFTP) 후:
npm ci
sudo systemctl restart ilkkun-node
sudo systemctl status ilkkun-node --no-pager
```

---

## 12) Spring JAR 갱신 후

```bash
sudo systemctl stop ilkkun-api
sudo cp /path/to/new-ilkkun-api-0.0.1-SNAPSHOT.jar /var/www/ilkkun-api/ilkkun-api-0.0.1-SNAPSHOT.jar
sudo systemctl start ilkkun-api
sudo systemctl status ilkkun-api --no-pager
curl -sS http://127.0.0.1:9090/api/health
```

---

## 정리

| 질문 | 답 |
|------|----|
| 지금 서버 세팅 중 맞나요? | **네.** 저장소는 “재료”, 실제 세팅은 **Ubuntu SSH 안에서** 합니다. |
| 복붙이 맞나요? | **네.** 이 파일(`UBUNTU-SETUP-COPY-PASTE.md`)을 블록 단위로 쓰면 됩니다. |
| 예전에 나뉜 문서는? | `00-SERVER-WORK-ORDER.md` 는 **설명·참고**, 실행은 **이 복붙 파일**이 빠릅니다. |
| 초기 세팅 끝난 뒤? | **§8~12** (갱신·백업·재배포) 순서로 진행합니다. |

`DB_PASS`, `ADMIN_TOKEN`, JAR 경로, 도메인만 반드시 본인 값으로 바꾸세요.
