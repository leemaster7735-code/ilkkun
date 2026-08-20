# 서버 올리기 — 한 단계씩만 (복사 → 붙여넣기)

**규칙:** 아래 번호 순서대로만 하세요. 한 칸씩 복사해서 터미널에 붙여넣고 Enter.  
**확인** 줄이 나오면 그대로 따라 하세요.

**바꿀 것:** `ubuntu` = 서버 로그인 아이디, `114.202.247.191` = 서버 IP (다르면 수정)

---

# ━━━ A. 내 PC (Windows) ━━━

## A-1. 터미널 열기

Windows 키 → `PowerShell` 검색 → **Windows PowerShell** 실행

## A-2. 프로젝트 폴더로 가기

복사 후 Enter.

```powershell
cd C:\ilkkun\mobile
```

**확인:** 글자에 `ilkkun\mobile` 이 보이면 됨.

## A-3. 개발 서버 끄기

**다른 창에서** `npm run dev` 돌아가면 그 창에서 `Ctrl+C`로 끄기. (안 켜져 있으면 건너뛰기)

## A-4. zip 파일 만들기

복사 후 Enter. (1~2분 걸릴 수 있음)

```powershell
npm run pack:server
```

**확인:** 마지막에 에러 없이 끝나야 함.

## A-5. zip 생겼는지 보기

```powershell
Get-Item .\ilkkun-server-upload.zip | Select-Object Name, Length
```

**확인:** `Length` 가 0보다 큰 숫자면 OK.

---

# ━━━ B. zip을 서버로 보내기 ━━━

## B-1. (방법 1) 명령으로 보내기 — 아이디·IP 수정 후 복사

`ubuntu` 와 IP 를 본인 것으로 바꾼 뒤 한 줄 복사.

```powershell
scp C:\ilkkun\mobile\ilkkun-server-upload.zip ubuntu@114.202.247.191:/tmp/
```

**확인:** 비밀번호 물으면 입력. 끝나면 OK.

> `scp` 가 안 되면: Windows 설정에서 **OpenSSH 클라이언트** 켜기, 또는 **방법 2** 사용.

## B-2. (방법 2) WinSCP 프로그램

1. WinSCP 설치 후 실행  
2. 호스트: `114.202.247.191`, 사용자: `ubuntu`, 비밀번호 입력 후 로그인  
3. 왼쪽(PC)에서 `C:\ilkkun\mobile\ilkkun-server-upload.zip` 찾기  
4. 오른쪽(서버)에서 `/tmp` 폴더로 가기  
5. zip 을 드래그해서 오른쪽으로 놓기  

**확인:** 서버 쪽 `/tmp` 에 `ilkkun-server-upload.zip` 보이면 OK.

---

# ━━━ C. 서버에 접속 ━━━

## C-1. SSH 접속 (PC PowerShell에서)

아이디·IP 수정 후 복사.

```powershell
ssh ubuntu@114.202.247.191
```

**확인:** `ubuntu@...:~$` 같은 줄이 보이면 **이제부터는 서버 안**입니다.

---

# ━━━ D. 서버에서 zip 풀기 ━━━

## D-1. 폴더 만들기

```bash
sudo mkdir -p /var/www/ilkkun-mobile
```

**확인:** 비밀번호 한 번 물을 수 있음. 에러 없으면 OK.

## D-2. unzip 설치

```bash
sudo apt update
```

끝나면:

```bash
sudo apt install -y unzip
```

**확인:** `done` 비슷하게 끝나면 OK.

## D-3. zip 풀기

```bash
sudo unzip -o /tmp/ilkkun-server-upload.zip -d /var/www/ilkkun-mobile
```

**확인:** `inflating` 여러 줄 나오면 OK.

## D-4. 잘 풀렸는지 확인

```bash
ls -la /var/www/ilkkun-mobile/dist/index.html
```

**확인:** `index.html` 이라는 이름이 보이면 OK.

```bash
ls -la /var/www/ilkkun-mobile/deploy/STEP-BY-STEP-복붙.md
```

**확인:** 파일이 보이면 OK.

---

# ━━━ E. 서버에 프로그램 설치 (Nginx, DB, Java, Node) ━━━

**아직 서버 SSH 안에 있어야 합니다.**

## E-1. 패키지 목록 갱신

```bash
sudo apt update
```

## E-2. 큰 패키지 한 번에 설치

```bash
sudo apt install -y nginx postgresql postgresql-contrib openjdk-17-jre-headless curl ca-certificates gnupg build-essential certbot python3-certbot-nginx
```

**확인:** 끝까지 가고 `Error` 가 크게 안 나면 OK (시간 좀 걸림).

## E-3. Node.js 20 저장소 등록

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
```

## E-4. Node 설치

```bash
sudo apt install -y nodejs
```

## E-5. 버전 확인

```bash
node -v
```

**확인:** `v20` 으로 시작하면 OK.

```bash
npm -v
```

**확인:** 숫자 나오면 OK.

## E-6. 방화벽 (SSH 허용)

```bash
sudo ufw allow OpenSSH
```

## E-7. 방화벽 (웹 허용)

```bash
sudo ufw allow 'Nginx Full'
```

## E-8. 방화벽 켜기

```bash
echo "y" | sudo ufw enable
```

## E-9. 방화벽 상태

```bash
sudo ufw status
```

**확인:** `Active: active`, `OpenSSH`, `Nginx Full` 보이면 OK.

---

# ━━━ F. 데이터베이스 만들기 ━━━

## F-1. PostgreSQL 켜기

```bash
sudo systemctl enable --now postgresql
```

## F-2. DB 만들기 (이미 있으면 무시됨)

```bash
sudo -u postgres psql -c "CREATE DATABASE ilkkun_db;" 2>/dev/null || true
```

## F-3. 비밀번호 정하기 (본인이 기억할 문자로 바꾸기)

**아래 한 줄에서 `내DB비밀번호` 만 본인 비밀번호로 바꾼 뒤** 복사해서 실행.

```bash
sudo -u postgres psql -c "CREATE USER ilkkun WITH ENCRYPTED PASSWORD '내DB비밀번호';" 2>/dev/null || sudo -u postgres psql -c "ALTER USER ilkkun WITH ENCRYPTED PASSWORD '내DB비밀번호';"
```

**확인:** `CREATE ROLE` 또는 `ALTER ROLE` 나오면 OK. **이 비밀번호는 나중에 Spring 설정에 다시 넣습니다. 적어 두세요.**

## F-4. 권한 주기

```bash
sudo -u postgres psql -c "GRANT ALL PRIVILEGES ON DATABASE ilkkun_db TO ilkkun;"
```

## F-5. 테이블 SQL 넣기

```bash
SQLDIR=/var/www/ilkkun-mobile/deploy/postgresql
sudo -u postgres psql -d ilkkun_db -f "$SQLDIR/01-users.sql"
sudo -u postgres psql -d ilkkun_db -f "$SQLDIR/02-jobs.sql"
sudo -u postgres psql -d ilkkun_db -f "$SQLDIR/03-grants-app-user.sql"
```

**확인:** `CREATE TABLE` / `GRANT` 같은 말이 나오면 OK.

---

# ━━━ G. Node API 켜기 ━━━

## G-1. 관리자 토큰 정하기

**메모장에 적기:** 긴 영문·숫자 조합 하나 (예: `sk_live_` 같은 식으로 32자 이상).  
아래 `내관리자토큰` 자리에 그대로 넣습니다.

## G-2. 폴더 주인을 본인으로

```bash
sudo chown -R $USER:$USER /var/www/ilkkun-mobile
```

## G-3. .env 만들기

**복사하기 전에** `내관리자토큰` 을 G-1에서 적은 글로 바꾸세요.

```bash
cd /var/www/ilkkun-mobile
printf '%s\n' "NODE_ENV=production" "PORT=8888" "HOST=127.0.0.1" "ILKKUN_ADMIN_TOKEN=내관리자토큰" > .env
chmod 600 .env
```

## G-4. npm 설치

```bash
cd /var/www/ilkkun-mobile
npm ci
```

**확인:** 에러 없이 끝나면 OK. (시간 걸림)

## G-5. systemd 파일 복사

```bash
sudo cp /var/www/ilkkun-mobile/deploy/systemd/ilkkun-node.service.example /etc/systemd/system/ilkkun-node.service
```

## G-6. systemd 경로 + 실행 유저(본인 계정)

```bash
sudo sed -i 's|WorkingDirectory=.*|WorkingDirectory=/var/www/ilkkun-mobile|g' /etc/systemd/system/ilkkun-node.service
sudo sed -i 's|EnvironmentFile=.*|EnvironmentFile=/var/www/ilkkun-mobile/.env|g' /etc/systemd/system/ilkkun-node.service
sudo sed -i "s/User=www-data/User=$USER/g" /etc/systemd/system/ilkkun-node.service
sudo sed -i "s/Group=www-data/Group=$USER/g" /etc/systemd/system/ilkkun-node.service
```

## G-7. Node 서비스 시작

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now ilkkun-node
```

## G-8. Node 잘 떴는지

```bash
sudo systemctl status ilkkun-node --no-pager
```

**확인:** `active (running)` 초록/흰 글자면 OK. `failed` 면 질문.

## G-9. 포트 확인

```bash
curl -sS -o /dev/null -w "%{http_code}\n" http://127.0.0.1:8888/api/health
```

**확인:** `200` 이면 OK.

---

# ━━━ H. Spring (JAR) — JAR 파일이 있을 때만 ━━━

**JAR 없으면 H 전체 건너뛰고 I로.**

## H-1. 폴더

```bash
sudo mkdir -p /var/www/ilkkun-api
```

## H-2. JAR 올리기

PC에서 빌드한 `ilkkun-api-0.0.1-SNAPSHOT.jar` 를 WinSCP로 `/var/www/ilkkun-api/` 에 넣으세요.  
또는 `scp` 로 보냈으면 다음 확인만.

```bash
ls -la /var/www/ilkkun-api/*.jar
```

**확인:** `.jar` 파일 보이면 OK.

## H-3. 설정 파일 (비밀번호 수정 필수)

```bash
sudo nano /var/www/ilkkun-api/application-prod.properties
```

열리면 **아래를 붙여넣고**, `spring.datasource.password=` 를 **F-3에서 쓴 DB 비밀번호**로 바꾼 뒤 `Ctrl+O` 저장, `Ctrl+X` 종료.

```
server.port=9090
server.servlet.context-path=/api
spring.datasource.url=jdbc:postgresql://127.0.0.1:5432/ilkkun_db
spring.datasource.username=ilkkun
spring.datasource.password=여기에F-3비밀번호
ilkkun.sql.users-login=SELECT id, username, password, name, COALESCE(role,'WORKER') AS role FROM users WHERE username = ?
ilkkun.auth.bcrypt=false
ilkkun.registration.data-dir=/var/www/ilkkun-mobile/server/data
```

## H-4. systemd 로 Spring 실행

**JAR 파일 이름**이 다르면 아래에서 파일명만 고치세요.

```bash
sudo tee /etc/systemd/system/ilkkun-api.service > /dev/null << 'UNIT'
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
UNIT
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now ilkkun-api
sudo systemctl status ilkkun-api --no-pager
```

**확인:** `active (running)` 이면 OK.

```bash
curl -sS -o /dev/null -w "%{http_code}\n" http://127.0.0.1:9090/api/health
```

**확인:** `200` 이면 OK.

---

# ━━━ I. Nginx (브라우저로 들어오게) ━━━

## I-1. 설정 복사

```bash
sudo cp /var/www/ilkkun-mobile/deploy/nginx-site-full.example.conf /etc/nginx/sites-available/ilkkun
```

## I-2. 웹 파일 경로 맞추기

```bash
sudo sed -i 's|root /var/www/ilkkun-mobile/dist;|root /var/www/ilkkun-mobile/dist;|g' /etc/nginx/sites-available/ilkkun
```

(경로가 다르면 `nano` 로 수정)

## I-3. 도메인 있으면 이름 넣기

```bash
sudo nano /etc/nginx/sites-available/ilkkun
```

`server_name _;` 를 본인 도메인으로 바꿀 수 있음. 없으면 `_` 그대로 두고 IP로 접속 테스트 가능.

## I-4. 사이트 켜기

```bash
sudo ln -sf /etc/nginx/sites-available/ilkkun /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
```

## I-5. 검사 후 재시작

```bash
sudo nginx -t
```

**확인:** `syntax is ok` 나오면:

```bash
sudo systemctl reload nginx
```

## I-6. 로컬에서 웹 열리는지

```bash
curl -sS -o /dev/null -w "%{http_code}\n" http://127.0.0.1/
```

**확인:** `200` 이면 OK.

---

# ━━━ J. 마지막 점검 ━━━

```bash
bash /var/www/ilkkun-mobile/deploy/server-smoke-check.sh
```

**확인:** 대부분 `[OK]` 면 됩니다.

---

# ━━━ 다음에 할 일 (나중에) ━━━

- 도메인 있으면: `sudo certbot --nginx -d 도메인`  
- 백업: `deploy/UBUNTU-SETUP-COPY-PASTE.md` 의 **9)**  
- 프론트만 수정했을 때: PC에서 다시 `npm run pack:server` → `dist` 만 서버에 덮어쓰기  

---

**막힌 단계 번호**(예: G-7)와 **터미널에 나온 글 전체**를 복사해서 보내 주세요.
