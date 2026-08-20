# 모바일 · PC 관리자 · DB API 통합 체크리스트

## 구조 (한 줄)

| 계층 | 역할 |
|------|------|
| **모바일** (`c:\ilkkun\mobile`) | 로그인 → Bearer `ilkkun-*` → 메뉴별 목록·CRUD |
| **PC 관리자** (`c:\ilkkun\admin`) | `admin.ilkkun.store` → 동일 `/api/*` + `ILKKUN_ADMIN_TOKEN` |
| **Node 8888** | 로그인·가입·관리자·`/guin`·`/alba`·매칭·배너·PG 읽기/쓰기 |
| **Spring 9090** | 레거시 `GET /api/jobs` 만 (운영 기본은 Node `/guin`) |
| **PostgreSQL** | `registration_docs`, `mobile_jobs_by_menu` 또는 `mobile_jobs_*` 격리 테이블 |

## 서버에서 반드시 할 일 (연동 안 될 때 1순위)

```bash
# 1) Node API 기동
sudo systemctl restart ilkkun-node
sudo systemctl status ilkkun-node --no-pager
ss -tlnp | grep -E '8888|9090'

# 2) DB URL (Node 프로세스에 주입됐는지)
sudo systemctl show ilkkun-node -p EnvironmentFiles -p Environment
# /var/www/ilkkun-api/.env 에 ILKKUN_DATABASE_URL=postgresql://...

# 3) Nginx (메뉴 분리 경로)
sudo cp /var/www/ilkkun-mobile/deploy/nginx-ilkkun-site.conf /etc/nginx/sites-available/ilkkun
sudo nginx -t && sudo systemctl reload nginx

# 4) 로컬에서 점검 (PC)
node scripts/verify-production-integration.mjs
```

**502** = Nginx는 살아 있으나 **Node(8888) 다운** → 로그인·관리자·구인 전부 실패.  
**404 on `/api/alba`** = Nginx가 Spring으로 보냄 → `nginx-ilkkun-site.conf` 에 `^~ /api/alba` 블록 필요.  
**404 on `/api/daily`** (응답에 `"path":"/api/daily"`, Express 헤더 없음) = 동일 — `^~ /api/daily` → Node(8888). PC: `.\scripts\push-nginx-daily-api-fix.ps1 -Sudo`

## 클라이언트 빌드

### 모바일

```bash
cd /var/www/ilkkun-mobile   # 또는 c:\ilkkun\mobile
# .env.production.local
#   VITE_CONFIG_API_BASE_URL=https://ilkkun.store/api
#   VITE_USE_NODE_SPLIT_JOBS_API=1
npm run build
# dist → /var/www/ilkkun-mobile (또는 ilkkun-web/mobile)
```

브라우저 **Application → Local Storage** 에 `ilkkun_api_base` 가 `127.0.0.1` 이면 삭제.

### PC 관리자

```bash
cd c:\ilkkun\admin
# .env: ILKKUN_ADMIN_TOKEN=...  → vite 가 VITE_ADMIN_API_BEARER 로 주입
npm run build
# dist → /var/www/ilkkun-admin
```

`admin.ilkkun.store` nginx: `location /api/` → `127.0.0.1:8888`.

## API 흐름 (로그인)

```mermaid
sequenceDiagram
    participant M as 모바일
    participant N as Nginx
    participant Node as Node:8888
    participant PG as PostgreSQL

    M->>N: POST /api/registrations/login
    N->>Node: proxy
    Node->>PG: registration_docs.accounts
    Node-->>M: token ilkkun-...
    M->>N: GET /api/guin + Authorization
    N->>Node: proxy
    Node->>PG: mobile_jobs_by_menu / mobile_jobs_recruit
    Node-->>M: 목록 JSON
```

## PC 관리자 흐름

1. `POST /api/admin/pc-2fa/login-request` → SMS  
2. `POST /api/admin/pc-2fa/login-verify`  
3. 이후 `GET /api/admin/*`, `GET /api/guin`, `GET /api/alba` … + Bearer `ILKKUN_ADMIN_TOKEN` (빌드 `VITE_ADMIN_API_BEARER`)

## DB 메뉴 격리 확인

```bash
cd /var/www/ilkkun-api
node server/scripts/inspect-live-db-schema.mjs
node server/scripts/verify-mobile-jobs-isolation.mjs   # 격리 테이블 있을 때
```

상세: `c:\ilkkun\docs\menu-isolation-architecture.md`
