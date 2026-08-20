# 서버 작업 순서 — **Ubuntu** (22.04 / 24.04 LTS 기준)

**복사·붙여넣기만 하려면** → [`UBUNTU-SETUP-COPY-PASTE.md`](./UBUNTU-SETUP-COPY-PASTE.md) 를 먼저 보세요.

SSH로 서버 접속 후 **번호 순서**대로 진행합니다.  
경로 예시는 `/var/www/ilkkun-mobile`(프론트+Node) · `/var/www/ilkkun-api`(Spring JAR) — 본인 환경에 맞게 바꾸세요.

---

## 0. 사전 준비 (로컬 PC)

**웹 프론트를 서버에 반영하는 표준** → [`BUILD-AND-DEPLOY-WEB-KO.txt`](./BUILD-AND-DEPLOY-WEB-KO.txt)

- PC PowerShell: `cd C:\ilkkun\mobile` → `npm run deploy:web -- -Target root@175.126.82.222`  
  (빌드 → `ilkkun-web-dist.zip` → scp → 서버에서 `unzip` 으로 `/var/www/ilkkun-mobile/` 반영)

**최초 서버에 레포·SQL·설정 예시를 넣을 때** 추가로:

1. 저장소의 `deploy/postgresql/*.sql`, `deploy/nginx-api-split.example.conf` 등을 서버에 복사해 둡니다.  
2. Node/Spring 은 아래 절차대로 배치합니다.

---

## 1. 패키지 설치·방화벽 (Ubuntu)

```bash
sudo apt update
sudo apt install -y nginx postgresql postgresql-contrib openjdk-17-jre-headless curl ca-certificates gnupg
```

**Node.js 20 LTS** (공식 NodeSource — 버전은 [nodejs.org](https://nodejs.org) 기준으로 조정):

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs build-essential
node -v && npm -v
```

**방화벽 (ufw)** — SSH 먼저 허용 후 켜기:

```bash
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable
sudo ufw status
```

- Spring(9090)·Node(8888)는 **외부 오픈 없이** `127.0.0.1`에서만 듣게 두고, **`/api`는 Nginx가 프록시**하는 구성을 권장합니다.

---

## 2. 디렉터리·권한 (예시)

```bash
sudo mkdir -p /var/www/ilkkun-mobile /var/www/ilkkun-api
sudo chown -R $USER:www-data /var/www/ilkkun-mobile /var/www/ilkkun-api
```

코드·`dist`·`server`·`package.json` 등은 `ilkkun-mobile` 아래에 배치합니다.

---

## 3. PostgreSQL

서비스 확인:

```bash
sudo systemctl enable --now postgresql
sudo systemctl status postgresql
```

DB·앱 유저 생성 (`postgres` 슈퍼유저 셸):

```bash
sudo -u postgres psql -c "CREATE DATABASE ilkkun_db;"
sudo -u postgres psql -c "CREATE USER ilkkun WITH ENCRYPTED PASSWORD '여기에_강한_비밀번호';"
sudo -u postgres psql -c "GRANT ALL PRIVILEGES ON DATABASE ilkkun_db TO ilkkun;"
```

스키마·권한 (SQL 파일이 있는 디렉터리에서):

```bash
cd /path/to/sql   # 01-users.sql 등 있는 곳
sudo -u postgres psql -d ilkkun_db -f 01-users.sql
sudo -u postgres psql -d ilkkun_db -f 02-jobs.sql
sudo -u postgres psql -d ilkkun_db -f 03-grants-app-user.sql
```

`03-grants-app-user.sql`의 롤명 `ilkkun`이 위 `CREATE USER`와 같아야 합니다.  
Spring `application.properties`의 `jdbc:postgresql://127.0.0.1:5432/ilkkun_db` 및 username/password를 여기에 맞춥니다.

---

## 4. Node API (Express, 포트 8888)

```bash
cd /var/www/ilkkun-mobile
npm ci
```

`/var/www/ilkkun-mobile/.env` 예:

```env
PORT=8888
HOST=127.0.0.1
ILKKUN_ADMIN_TOKEN=길고_예측불가한_토큰
```

운영에서는 **반드시** `HOST=127.0.0.1` 로 두고 Nginx만 앞에 두는 것이 안전합니다.

**상시 실행 — systemd** (예시 복사 후 경로·User 수정):

```bash
sudo cp deploy/systemd/ilkkun-node.service.example /etc/systemd/system/ilkkun-node.service
sudo nano /etc/systemd/system/ilkkun-node.service
sudo systemctl daemon-reload
sudo systemctl enable --now ilkkun-node
sudo systemctl status ilkkun-node
```

대안: **pm2** — `deploy/pm2.ecosystem.example.cjs` 참고 후 `HOST=127.0.0.1` 설정.

---

## 5. Spring API (JAR, 포트 9090)

```bash
sudo cp ilkkun-api-0.0.1-SNAPSHOT.jar /var/www/ilkkun-api/
```

`application.properties`(또는 외부 설정)에서 서버 DB·`ilkkun.registration.data-dir`(Node의 `server/data`와 동일 경로) 설정.

**systemd**:

```bash
sudo cp deploy/systemd/ilkkun-api.service.example /etc/systemd/system/ilkkun-api.service
sudo nano /etc/systemd/system/ilkkun-api.service
sudo systemctl daemon-reload
sudo systemctl enable --now ilkkun-api
sudo systemctl status ilkkun-api
```

---

## 6. Nginx + SSL

```bash
sudo apt install -y certbot python3-certbot-nginx
```

**다음 단계(권장): 한 파일로 정적+API** — 저장소의 `deploy/nginx-site-full.example.conf` 를 복사합니다.

```bash
sudo cp /var/www/ilkkun-mobile/deploy/nginx-site-full.example.conf /etc/nginx/sites-available/ilkkun
sudo nano /etc/nginx/sites-available/ilkkun   # server_name, root 확인
sudo ln -sf /etc/nginx/sites-available/ilkkun /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default   # welcome 페이지만 나오면 제거
sudo nginx -t && sudo systemctl reload nginx
```

- API만 도메인으로 쪼개려면 기존 `deploy/nginx-api-split.example.conf` 만 참고해도 됩니다.  
- 앱을 하위 경로(`VITE_BASE=/mobile/`)에 올렸고 `dist/` 없이 루트에 `index.html`·`assets/` 가 있으면 **`deploy/nginx-ilkkun-site.conf`** 를 `sites-available/ilkkun` 에 통째 복사(파일 상단 주석 참고).

Let’s Encrypt (도메인이 서버 IP를 가리킬 때):

```bash
sudo certbot --nginx -d your.domain.com
```

---

## 7. 검증

서버에 배포한 `deploy/server-smoke-check.sh` 실행:

```bash
bash /var/www/ilkkun-mobile/deploy/server-smoke-check.sh
```

수동:

```bash
curl -sS -o /dev/null -w "%{http_code}\n" http://127.0.0.1:8888/api/mobile-banners
curl -sS -o /dev/null -w "%{http_code}\n" http://127.0.0.1:9090/api/jobs
```

브라우저에서 HTTPS 사이트·로그인·공고 확인.  
개발 PC에서 `npm run verify:api` — `ILKKUN_VERIFY_API_BASE` 를 운영 `https://도메인/api` 로 지정 가능.

---

## 8. 이후

- `users`에 테스트 계정 삽입 (`ilkkun.auth.bcrypt`와 비밀번호 형식 맞출 것)  
- `jobs` 실데이터·컬럼 확장

---

## 9. 지금 단계에서 할 일 (체크리스트)

이미 **0~5**까지 끝났다면 순서대로:

1. **Nginx 통합 설정** 적용 — 위 §6 (`nginx-site-full.example.conf`)  
2. **`server-smoke-check.sh`** 로 8888·9090·80 응답 확인  
3. **도메인 DNS** A레코드 → 서버 IP  
4. **`certbot --nginx`** 로 HTTPS  
5. 모바일/PC에서 **로그인·회원가입·배너** 한 번씩 테스트  

아직 **PostgreSQL·JAR·Node** 중 하나도 안 올렸다면 **§1~5**부터 진행하세요.

---

## 10. 이번 단계(운영 마무리)

### 10.1 패키지 일괄 설치 (선택)

저장소의 `deploy/bootstrap-ubuntu-packages.sh` 를 서버에 올린 뒤:

```bash
sudo bash /var/www/ilkkun-mobile/deploy/bootstrap-ubuntu-packages.sh
```

이후 **Node 20** 은 문서 §1의 NodeSource 명령으로 설치합니다.

### 10.2 Node `.env` 템플릿

`deploy/dotenv.node.production.example` → 서버에서 `.env` 로 복사해 편집합니다.

### 10.3 Spring 운영 설정

`deploy/spring-application.production.example.properties` 를 참고해 DB 비밀번호·`ilkkun.registration.data-dir` 경로를 서버에 맞게 둡니다.

### 10.4 DB 테스트 계정 (선택)

개발·스테이징에서만 `postgresql/04-seed-test-user.sql` 적용. **평문 비밀번호**이므로 운영에서는 반드시 교체하거나 BCrypt로 전환하세요.

```bash
sudo -u postgres psql -d ilkkun_db -f 04-seed-test-user.sql
```

### 10.5 HTTPS 적용 후

- `certbot` 이 설정을 바꾼 뒤에도 **`/api` 프록시·`try_files`** 가 유지되는지 `sudo nginx -t` 로 확인합니다.  
- HTTP → HTTPS 리다이렉트는 certbot이 보통 추가합니다. 없다면 Nginx에 `return 301 https://$host$request_uri;` 를 `:80` 서버 블록에 넣습니다.

### 10.6 로그·백업

```bash
sudo journalctl -u ilkkun-node -u ilkkun-api -f
sudo tail -f /var/log/nginx/error.log
```

정기 백업 대상: PostgreSQL 덤프, **`/var/www/ilkkun-mobile/server/data/`** (배너·가입 JSON).
